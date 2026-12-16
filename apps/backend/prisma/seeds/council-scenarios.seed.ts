import { CouncilRole, Prisma, PrismaClient, RegistrationStatus } from '@prisma/client';
import { GradeCalculatorHelper } from '../../src/modules/councils/helpers/grade-calculator.helper';
import { seedCouncilScenarioRelations } from './council-scenario-relations.seed';

const subjects = [
  'Quản lý vận tải hành khách', 'Theo dõi bảo trì cầu đường', 'Điều phối xe điện', 'Quản lý kho thông minh',
  'Phân tích an toàn giao thông', 'Đặt vé đường sắt', 'Giám sát chất lượng không khí', 'Quản lý thực tập sinh viên',
  'Tối ưu giao hàng nội đô', 'Tra cứu tài liệu thư viện', 'Dự báo nhu cầu vận tải', 'Quản lý bãi đỗ xe',
];

function scenario(index: number): { status: RegistrationStatus; label: string; assigned?: boolean; graded?: boolean; published?: boolean; appeal?: boolean; conflict?: boolean } {
  if (index < 12) return { status: 'QUALIFIED_DEFENSE', label: 'Đủ điều kiện, chờ phân công' };
  if (index < 16) return { status: 'QUALIFIED_DEFENSE', label: 'GVHD trùng Chủ tịch hội đồng demo', conflict: true };
  if (index < 20) return { status: 'SUBMITTED', label: 'Đã nộp toàn văn, chờ GVHD duyệt' };
  if (index < 24) return { status: 'IN_PROGRESS', label: 'Đang thực hiện, theo dõi báo cáo tuần' };
  if (index < 27) return { status: 'REGISTERED', label: 'Mới đăng ký, chưa nộp báo cáo tuần' };
  if (index < 30) return { status: 'DISQUALIFIED', label: 'GVHD từ chối cho bảo vệ' };
  if (index < 33) return { status: 'QUALIFIED_DEFENSE', label: 'Đã phân công hội đồng demo', assigned: true };
  if (index === 33) return { status: 'DEFENDED', label: 'Đã bảo vệ, chờ công bố điểm', assigned: true, graded: true };
  if (index === 34) return { status: 'COMPLETED', label: 'Đã công bố điểm, có đơn phúc khảo', assigned: true, graded: true, published: true, appeal: true };
  if (index === 35) return { status: 'COMPLETED', label: 'Đã công bố điểm, trong hạn phúc khảo', assigned: true, graded: true, published: true };
  if (index < 38) return { status: 'FAILED', label: 'Điểm tổng kết không đạt', assigned: true, graded: true, published: true };
  return { status: 'CANCELLED', label: 'Đã hủy đăng ký' };
}

/** Adds only missing demo fixtures. Existing registrations and completed user actions are never reset. */
export async function seedCouncilScenarios(prisma: PrismaClient, semesterId?: string) {
  const semester = semesterId
    ? await prisma.semester.findUniqueOrThrow({ where: { id: semesterId } })
    : await prisma.semester.findFirstOrThrow({ where: { isCurrent: true }, orderBy: { startDate: 'desc' } });
  const departments = await prisma.department.findMany({
    include: { lecturers: { where: { isActive: true }, orderBy: { code: 'asc' } } }, orderBy: { code: 'asc' },
  });
  const demoDepartments = departments.filter((department) => department.lecturers.length >= 3).slice(0, 3);
  if (demoDepartments.length === 0) throw new Error('Seed requires a department with at least three active lecturers.');
  const students = await prisma.student.findMany({
    where: { code: { in: Array.from({ length: 40 }, (_, index) => `6551071${String(index + 41).padStart(3, '0')}`) } },
    include: { class: { include: { major: true } } }, orderBy: { code: 'asc' },
  });
  if (students.length !== 40) throw new Error('Seed requires the existing demo students 6551071041 through 6551071080.');
  const rubric = await prisma.rubricSet.findFirst({
    where: { isActive: true, topicType: 'MAJOR' }, orderBy: { academicYear: 'desc' },
    include: { criteria: { orderBy: { orderIndex: 'asc' } } },
  });
  if (!rubric?.criteria.length) throw new Error('Seed requires an active MAJOR rubric with criteria.');

  const summary = await prisma.$transaction(async (tx) => {
    const demoCouncils = [];
    const now = new Date();
    for (const [index, department] of demoDepartments.entries()) {
      const members = department.lecturers.slice(0, 3);
      const code = `DEMO-HD-${department.code}`.slice(0, 30);
      const council = await tx.council.upsert({
        where: { code }, update: {},
        create: {
          code, name: `[Demo] Hội đồng kiểm thử ${department.name}`,
          departmentId: department.id, semesterId: semester.id,
          defenseDate: semester.defenseStart || new Date(now.getTime() + 14 * 86400000),
          defenseRoom: `Phòng Demo ${index + 1}`, startTime: '13:00', endTime: '16:30',
          members: { create: members.map((lecturer, memberIndex) => ({
            lecturerId: lecturer.id, role: [CouncilRole.CHAIRMAN, CouncilRole.SECRETARY, CouncilRole.MEMBER][memberIndex],
          })) },
        }, include: { members: true },
      });
      if (council.semesterId !== semester.id) throw new Error(`Demo council ${code} belongs to another semester; use a separate fixture namespace.`);
      const chairman = council.members.find((member) => member.role === 'CHAIRMAN');
      if (!chairman) throw new Error(`Demo council ${code} has no chairman.`);
      demoCouncils.push({ council, department, chairmanId: chairman.lecturerId });
    }

    const loads = new Map<string, number>();
    for (const item of await tx.registration.groupBy({ by: ['advisorLecturerId'], where: { semesterId: semester.id, status: { not: 'CANCELLED' } }, _count: true })) {
      loads.set(item.advisorLecturerId, item._count);
    }
    const summary = { created: 0, preserved: 0, skipped: [] as string[], scenarios: [] as { studentCode: string; registrationCode: string; scenario: string; councilCode: string }[] };
    for (const [index, student] of students.entries()) {
      const fixture = scenario(index);
      const registrationCode = `DEMO-REG-${student.code}`;
      const existing = await tx.registration.findUnique({ where: { studentId_semesterId: { studentId: student.id, semesterId: semester.id } } });
      const target = demoCouncils[index % demoCouncils.length];
      summary.scenarios.push({ studentCode: student.code, registrationCode, scenario: fixture.label, councilCode: target.council.code });
      if (existing) {
        if (existing.code === registrationCode) summary.preserved++;
        else summary.skipped.push(student.code);
        continue;
      }
      // Keep the advisor in the student's faculty and distribute demo workloads.
      const facultyLecturers = departments.filter((department) => department.facultyId === student.class.major.facultyId).flatMap((department) => department.lecturers);
      const candidates = facultyLecturers.filter((lecturer) => lecturer.id !== target.chairmanId);
      candidates.sort((a, b) => (loads.get(a.id) || 0) - (loads.get(b.id) || 0) || a.code.localeCompare(b.code));
      const advisor = fixture.conflict ? facultyLecturers.find((lecturer) => lecturer.id === target.chairmanId) : candidates[0];
      if (!advisor) throw new Error(`No suitable advisor for ${student.code}.`);
      const reviewer = facultyLecturers.find((lecturer) => lecturer.id !== advisor.id);
      if (!reviewer) throw new Error(`No suitable reviewer for ${student.code}.`);
      const hasSubmission = !['REGISTERED', 'IN_PROGRESS', 'CANCELLED'].includes(fixture.status);
      const isQualified = ['QUALIFIED_DEFENSE', 'DEFENDED', 'COMPLETED', 'FAILED'].includes(fixture.status);
      const hasProcess = isQualified || fixture.status === 'DISQUALIFIED';
      const scoreProcess = fixture.status === 'FAILED' ? 4 : 8;
      const scoreReviewer = fixture.status === 'FAILED' ? 4 : 7;
      const scoreCouncilAvg = fixture.status === 'FAILED' ? 4 : index === 35 ? 9.5 : 9;
      const scoreFinal = GradeCalculatorHelper.calculateFinalScore(scoreProcess, scoreReviewer, scoreCouncilAvg);
      const grade = GradeCalculatorHelper.convertToScale4AndLetter(scoreFinal);
      const topic = await tx.topic.create({ data: {
        code: `DEMO-DT-${student.code}`, titleVi: `[Demo ${index + 1}] ${subjects[index % subjects.length]}`,
        description: `Dữ liệu kiểm thử: ${fixture.label}. Hội đồng tham chiếu: ${target.council.code}.`,
        objectives: 'Kiểm thử quy trình nộp báo cáo, xét điều kiện bảo vệ, phân công, chấm điểm và phúc khảo.',
        expectedResults: 'Báo cáo thuyết minh, mã nguồn và sản phẩm demo.', requirements: 'TypeScript, PostgreSQL',
        topicType: 'MAJOR', maxStudents: 1, status: fixture.status === 'CANCELLED' ? 'APPROVED' : 'ASSIGNED',
        departmentId: advisor.departmentId, majorId: student.class.majorId, semesterId: semester.id,
        proposerLecturerId: advisor.id, reviewerLecturerId: reviewer.id,
      } });
      const registration = await tx.registration.create({ data: {
        code: registrationCode, studentId: student.id, topicId: topic.id, semesterId: semester.id,
        advisorLecturerId: advisor.id, status: fixture.status, isQualifiedForDefense: isQualified,
        councilId: fixture.assigned ? target.council.id : null,
        advisorFeedback: fixture.status === 'DISQUALIFIED' ? '[Demo] Chưa hoàn thiện thực nghiệm, cần bổ sung kết quả trước khi bảo vệ.' : `[Demo] ${fixture.label}`,
        reportSubmissionUrl: hasSubmission ? '/demo/council-report.pdf' : null,
        submittedAt: hasSubmission ? new Date(now.getTime() - 2 * 86400000) : null,
        scoreProcess: hasProcess ? scoreProcess : null,
        scoreReviewer: isQualified ? scoreReviewer : null,
        ...(fixture.graded ? {
          scoreCouncilAvg, scoreFinal, gradeScale4: grade.scale4, gradeLetter: grade.letter,
          gradesPublishedAt: fixture.published ? new Date(now.getTime() - 86400000) : null,
        } : {}),
      } });
      if (fixture.status !== 'CANCELLED') loads.set(advisor.id, (loads.get(advisor.id) || 0) + 1);
      if (fixture.status === 'IN_PROGRESS' || fixture.status === 'SUBMITTED') {
        const reportCount = index % 4; // Includes no report, one pending report, and several reviewed reports.
        if (reportCount) await tx.progressReport.createMany({ data: Array.from({ length: reportCount }, (_, reportIndex) => ({
          registrationId: registration.id, reviewerLecturerId: advisor.id, weekNumber: reportIndex + 1,
          tasksCompleted: `[Demo] Hoàn thành công việc tuần ${reportIndex + 1}`,
          nextWeekPlan: 'Bổ sung kiểm thử và tài liệu.', status: reportIndex === reportCount - 1 ? 'PENDING' : 'REVIEWED',
          ...(reportIndex === reportCount - 1 ? {} : { advisorFeedback: 'Đã kiểm tra kết quả.', completionLevel: 'ĐẠT', reviewedAt: now }),
        })) });
      }
      if (fixture.graded) {
        await tx.detailedScore.createMany({ data: target.council.members.flatMap((member) => rubric.criteria.map((criterion) => ({
          registrationId: registration.id, lecturerId: member.lecturerId, criterionId: criterion.id,
          score: scoreCouncilAvg, notes: '[Demo] Phiếu điểm mẫu để kiểm tra hiển thị và tổng kết.',
        }))) });
      }
      if (fixture.appeal) await tx.gradeAppeal.create({ data: {
        registrationId: registration.id, oldScore: new Prisma.Decimal(scoreFinal),
        reason: '[Demo] Đề nghị kiểm tra lại phần đánh giá kết quả thực nghiệm.', status: 'PENDING',
      } });
      summary.created++;
    }
    return summary;
  }, { timeout: 60000 });
  const relations = await seedCouncilScenarioRelations(prisma, semester.id);
  return { ...summary, relations };
}
