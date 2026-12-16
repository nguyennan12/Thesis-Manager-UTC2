import { Prisma, PrismaClient, RegistrationStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const VERSION = 'council-relations-v2';
const DAY = 86400000;
const matureStatuses: RegistrationStatus[] = ['SUBMITTED', 'QUALIFIED_DEFENSE', 'DISQUALIFIED', 'DEFENDED', 'COMPLETED', 'FAILED'];

/** Complete the related records for each demo lifecycle once, without replaying user actions. */
export async function seedCouncilScenarioRelations(prisma: PrismaClient, semesterId?: string) {
  const reportFile = readFileSync(path.resolve(__dirname, '../../../frontend/public/demo/council-report.pdf'));
  const reportChecksum = createHash('md5').update(reportFile).digest('hex');
  const result = { enriched: 0, preserved: 0, reportsAdded: 0, attachmentsAdded: 0, historiesAdded: 0, notificationsAdded: 0, auditsAdded: 0, changesAdded: 0 };

  await prisma.$transaction(async (tx) => {
    const accounts = await tx.account.findMany({
      where: { isActive: true },
      select: { id: true, username: true, studentId: true, lecturerId: true, accountRoles: { include: { role: true } } },
    });
    const admin = accounts.find((account) => account.accountRoles.some((role) => role.role.code === 'ADMIN' && role.isActive));
    const affairs = accounts.find((account) => account.username === 'gvk_cntt') || admin;
    const dean = accounts.find((account) => account.username === 'dean_cntt') || admin;
    if (!admin || !affairs || !dean) throw new Error('Demo relations require active administrative accounts.');
    const lecturerAccount = (id: string) => accounts.find((account) => account.lecturerId === id)?.id || admin.id;
    const registrations = await tx.registration.findMany({
      where: { code: { startsWith: 'DEMO-REG-' }, ...(semesterId ? { semesterId } : {}) },
      include: {
        student: true, semester: true, topic: { include: { department: true } },
        council: { include: { members: true } }, detailedScores: true, gradeAppeals: true,
      }, orderBy: { code: 'asc' },
    });

    for (const council of await tx.council.findMany({ where: { code: { startsWith: 'DEMO-HD-' }, ...(semesterId ? { semesterId } : {}) }, include: { members: true } })) {
      const key = `${VERSION}:council:${council.id}`;
      if (await tx.auditLog.findFirst({ where: { action: 'DEMO_COUNCIL_CREATED', payload: { path: ['fixtureKey'], equals: key } } })) continue;
      const firstSubmission = registrations.filter((reg) => reg.councilId === council.id && reg.submittedAt).map((reg) => reg.submittedAt!.getTime());
      const createdAt = new Date((firstSubmission.length ? Math.min(...firstSubmission) : Date.now()) - DAY);
      await tx.council.update({ where: { id: council.id }, data: { createdAt } });
      await tx.statusHistory.create({ data: { entityType: 'Council', entityId: council.id, fromStatus: 'NONE', toStatus: 'PREPARING', actorAccountId: affairs.id, reason: `[Demo ${VERSION}] Thành lập và phân công nhân sự hội đồng.`, createdAt } });
      await tx.auditLog.create({ data: { accountId: affairs.id, action: 'DEMO_COUNCIL_CREATED', endpoint: '/api/v1/councils', httpMethod: 'POST', responseStatus: 201, createdAt,
        payload: { demo: true, fixtureKey: key, councilId: council.id, members: council.members.map((member) => ({ lecturerId: member.lecturerId, role: member.role })) },
      } });
      result.historiesAdded++;
      result.auditsAdded++;
      for (const member of council.members) {
        await tx.notification.create({ data: { recipientAccountId: lecturerAccount(member.lecturerId), type: 'DEFENSE',
          title: `[Demo ${council.code}] Phân công thành viên hội đồng`,
          content: `${council.name}: vai trò ${member.role}; ${council.defenseRoom}; ${council.startTime}–${council.endTime}.`,
          linkUrl: '/lecturer/councils', createdAt,
        } });
        result.notificationsAdded++;
      }
    }

    for (const reg of registrations) {
      const fixtureKey = `${VERSION}:${reg.id}`;
      if (await tx.auditLog.findFirst({ where: { action: 'DEMO_FIXTURE_COMPLETED', payload: { path: ['fixtureKey'], equals: fixtureKey } } })) {
        result.preserved++;
        continue;
      }
      const studentAccount = accounts.find((account) => account.studentId === reg.studentId);
      if (!studentAccount?.accountRoles.some((role) => role.isActive && role.role.code === 'STUDENT')) {
        throw new Error(`Missing STUDENT account/role for demo student ${reg.student.code}.`);
      }
      const advisorId = lecturerAccount(reg.advisorLecturerId);
      const reviewerId = reg.topic.reviewerLecturerId ? lecturerAccount(reg.topic.reviewerLecturerId) : null;
      const hodId = reg.topic.department.headLecturerId ? lecturerAccount(reg.topic.department.headLecturerId) : admin.id;
      const submittedAt = reg.submittedAt || reg.createdAt;
      const start = new Date(submittedAt.getTime() - 15 * 7 * DAY);
      const at = (days: number) => new Date(start.getTime() + days * DAY);
      const afterSubmit = (hours: number) => new Date(submittedAt.getTime() + hours * 3600000);

      const event = async (action: string, accountId: string, endpoint: string, createdAt: Date, extra: Prisma.InputJsonObject = {}, httpMethod = 'POST') => {
        const key = `${fixtureKey}:${action}:${endpoint}`;
        if (await tx.auditLog.findFirst({ where: { action: `DEMO_${action}`, payload: { path: ['eventKey'], equals: key } } })) return;
        await tx.auditLog.create({ data: { accountId, action: `DEMO_${action}`, endpoint, httpMethod, createdAt,
          responseStatus: httpMethod === 'POST' ? 201 : 200,
          payload: { demo: true, fixtureKey, eventKey: key, registrationId: reg.id, ...extra },
        } });
        result.auditsAdded++;
      };
      const notify = async (recipientAccountId: string, key: string, content: string, type: 'TOPIC' | 'PROGRESS' | 'DEFENSE' | 'GRADE' | 'REGISTRATION', createdAt: Date, linkUrl: string) => {
        const title = `[Demo ${reg.student.code}] ${key}`;
        if (await tx.notification.findFirst({ where: { recipientAccountId, title } })) return;
        await tx.notification.create({ data: { recipientAccountId, title, content, type, createdAt, linkUrl, isRead: false, isEmailSent: false } });
        result.notificationsAdded++;
      };
      const history = async (entityType: string, entityId: string, fromStatus: string, toStatus: string, actorAccountId: string, createdAt: Date) => {
        const reason = `[Demo ${VERSION}] ${reg.code}`;
        if (await tx.statusHistory.findFirst({ where: { entityType, entityId, fromStatus, toStatus, reason } })) return;
        await tx.statusHistory.create({ data: { entityType, entityId, fromStatus, toStatus, actorAccountId, createdAt, reason } });
        result.historiesAdded++;
      };
      const attachment = async (entityType: string, entityId: string, uploadedById: string, createdAt: Date) => {
        if (await tx.attachment.findFirst({ where: { entityType, entityId, storagePath: '/demo/council-report.pdf' } })) return;
        await tx.attachment.create({ data: { entityType, entityId, uploadedById, storagePath: '/demo/council-report.pdf',
          originalName: `Demo_${reg.student.code}_${entityType}.pdf`, mimeType: 'application/pdf',
          fileSizeBytes: BigInt(reportFile.length), md5Checksum: reportChecksum, createdAt,
        } });
        result.attachmentsAdded++;
      };

      // Establish prerequisite workload records without changing existing quotas.
      for (const lecturerId of [reg.advisorLecturerId, reg.topic.reviewerLecturerId].filter((id): id is string => !!id)) {
        await tx.lecturerSemesterQuota.upsert({ where: { lecturerId_semesterId: { lecturerId, semesterId: reg.semesterId } },
          update: {}, create: { lecturerId, semesterId: reg.semesterId, maxQuota: 5 },
        });
      }
      await tx.topic.update({ where: { id: reg.topicId }, data: { createdAt: at(-7), updatedAt: at(0) } });
      await tx.registration.update({ where: { id: reg.id }, data: { createdAt: start, updatedAt: reg.updatedAt } });
      await history('Topic', reg.topicId, 'NONE', 'DRAFT', advisorId, at(-7));
      await history('Topic', reg.topicId, 'DRAFT', 'PENDING_REVIEW', advisorId, at(-6));
      await history('Topic', reg.topicId, 'PENDING_REVIEW', 'PENDING_DEAN', hodId, at(-5));
      await history('Topic', reg.topicId, 'PENDING_DEAN', 'APPROVED', dean.id, at(-4));
      await event('TOPIC_CREATED', advisorId, '/api/v1/topics', at(-7), { topicId: reg.topicId });
      await event('TOPIC_SUBMITTED', advisorId, `/api/v1/topics/${reg.topicId}/submit`, at(-6), {}, 'PATCH');
      await event('TOPIC_APPROVED_BY_HOD', hodId, `/api/v1/topics/${reg.topicId}/review`, at(-5), {}, 'PATCH');
      await event('TOPIC_APPROVED_BY_DEAN', dean.id, `/api/v1/topics/${reg.topicId}/dean-approval`, at(-4), {}, 'PATCH');
      await event('STUDENT_TOPIC_REGISTERED', studentAccount.id, '/api/v1/registrations', start, { topicId: reg.topicId });
      await history('Registration', reg.id, 'NONE', 'REGISTERED', studentAccount.id, start);
      if (reg.status !== 'CANCELLED') await history('Topic', reg.topicId, 'APPROVED', 'ASSIGNED', studentAccount.id, start);
      await notify(studentAccount.id, 'Đăng ký đề tài thành công', `Đề tài: ${reg.topic.titleVi}. GVHD đã được phân công.`, 'REGISTRATION', start, '/student/topics');

      if (reg.topic.reviewerLecturerId) await event('REVIEWER_ASSIGNED', hodId, '/api/v1/reviewers/assign', at(7), { reviewerLecturerId: reg.topic.reviewerLecturerId, topicId: reg.topicId });
      if (reg.status === 'CANCELLED') {
        await history('Registration', reg.id, 'REGISTERED', 'CANCELLED', studentAccount.id, at(1));
        await event('STUDENT_REGISTRATION_CANCELLED', studentAccount.id, `/api/v1/registrations/${reg.id}/cancel`, at(1), {}, 'DELETE');
      } else if (reg.status !== 'REGISTERED') {
        await history('Registration', reg.id, 'REGISTERED', 'IN_PROGRESS', studentAccount.id, at(1));
      }

      const requiredWeeks = matureStatuses.includes(reg.status) ? 15 : reg.status === 'IN_PROGRESS' ? (Number(reg.student.code.slice(-3)) - 41) % 4 : 0;
      for (let weekNumber = 1; weekNumber <= requiredWeeks; weekNumber++) {
        const reportDate = at((weekNumber - 1) * 7 + 1);
        const reviewed = matureStatuses.includes(reg.status) || weekNumber < requiredWeeks;
        const record = await tx.progressReport.findUnique({ where: { registrationId_weekNumber: { registrationId: reg.id, weekNumber } } });
        const data = { reviewerLecturerId: reg.advisorLecturerId, reportDate, attachmentUrl: '/demo/council-report.pdf',
          tasksCompleted: `[Demo] Tuần ${weekNumber}: ${['Khảo sát yêu cầu', 'Thiết kế giải pháp', 'Xây dựng chức năng', 'Kiểm thử và đánh giá', 'Hoàn thiện báo cáo'][Math.floor((weekNumber - 1) / 3)]}.`,
          nextWeekPlan: weekNumber === 15 ? 'Chuẩn bị bảo vệ.' : `Thực hiện kế hoạch tuần ${weekNumber + 1}.`,
          status: reviewed ? 'REVIEWED' as const : 'PENDING' as const,
          advisorFeedback: reviewed ? '[Demo] Đã kiểm tra tài liệu, kết quả và tiến độ tuần.' : null,
          completionLevel: reviewed ? 'ĐẠT' : null, reviewedAt: reviewed ? new Date(reportDate.getTime() + DAY) : null,
        };
        const report = record
          ? (record.tasksCompleted?.startsWith('[Demo]') ? await tx.progressReport.update({ where: { id: record.id }, data }) : record)
          : await tx.progressReport.create({ data: { registrationId: reg.id, weekNumber, ...data, createdAt: reportDate } });
        if (!record) result.reportsAdded++;
        await attachment('ProgressReport', report.id, studentAccount.id, reportDate);
        await event('PROGRESS_REPORT_SUBMITTED', studentAccount.id, `/api/v1/progress/reports?week=${weekNumber}`, reportDate, { reportId: report.id, weekNumber });
        if (reviewed) await event('PROGRESS_REPORT_REVIEWED', advisorId, `/api/v1/progress/reports/${report.id}/review`, data.reviewedAt!, { weekNumber }, 'PATCH');
        if (!reviewed) await notify(advisorId, `Báo cáo tuần ${weekNumber} chờ nhận xét`, `Sinh viên ${reg.student.code} đã nộp báo cáo tuần.`, 'PROGRESS', reportDate, '/lecturer/topics');
      }

      if (matureStatuses.includes(reg.status)) {
        if (!reg.reportSubmissionUrl || !reg.submittedAt) throw new Error(`Missing full-text submission for ${reg.code}.`);
        await attachment('Registration', reg.id, studentAccount.id, submittedAt);
        await history('Registration', reg.id, 'IN_PROGRESS', 'SUBMITTED', studentAccount.id, submittedAt);
        await event('THESIS_FINAL_SUBMITTED', studentAccount.id, '/api/v1/submissions', submittedAt, { reportSubmissionUrl: reg.reportSubmissionUrl });
        await notify(advisorId, 'Hồ sơ toàn văn chờ xét duyệt', `Sinh viên ${reg.student.code} đã nộp báo cáo toàn văn.`, 'DEFENSE', submittedAt, '/lecturer/qualify');
      }
      const qualified = ['QUALIFIED_DEFENSE', 'DEFENDED', 'COMPLETED', 'FAILED'].includes(reg.status);
      if (qualified || reg.status === 'DISQUALIFIED') {
        const next = qualified ? 'QUALIFIED_DEFENSE' : 'DISQUALIFIED';
        await history('Registration', reg.id, 'SUBMITTED', next, advisorId, afterSubmit(1));
        await event(qualified ? 'DEFENSE_QUALIFIED' : 'DEFENSE_DISQUALIFIED', advisorId, `/api/v1/submissions/${reg.id}/qualify`, afterSubmit(1), { scoreProcess: Number(reg.scoreProcess), isQualified: qualified }, 'PATCH');
        await notify(studentAccount.id, qualified ? 'Đủ điều kiện bảo vệ' : 'Chưa đủ điều kiện bảo vệ', reg.advisorFeedback || '[Demo] Kết quả xét duyệt GVHD.', 'DEFENSE', afterSubmit(1), '/student/submission');
      }
      if (reg.scoreReviewer !== null && reviewerId) await event('REVIEWER_SCORE_SUBMITTED', reviewerId, `/api/v1/reviewers/${reg.id}/score`, afterSubmit(2), { scoreReviewer: Number(reg.scoreReviewer) }, 'PATCH');
      if (reg.council) {
        const chairman = reg.council.members.find((member) => member.role === 'CHAIRMAN');
        if (chairman?.lecturerId === reg.advisorLecturerId) throw new Error(`Demo council chairman must differ from advisor for assigned student ${reg.student.code}.`);
        await event('STUDENTS_ASSIGNED_TO_COUNCIL', affairs.id, `/api/v1/councils/${reg.council.id}/assign-students`, afterSubmit(3), { councilId: reg.council.id });
        await notify(studentAccount.id, 'Lịch bảo vệ đã được phân công', `${reg.council.name}; ${reg.council.defenseRoom}; ${reg.council.startTime}–${reg.council.endTime}.`, 'DEFENSE', afterSubmit(3), '/student/submission');
        if (reg.scoreFinal !== null) {
          for (const member of reg.council.members) {
            await event('COUNCIL_DETAILED_SCORES_SUBMITTED', lecturerAccount(member.lecturerId), `/api/v1/evaluation/scores?lecturer=${member.lecturerId}`, afterSubmit(4), { councilId: reg.council.id });
          }
          await tx.detailedScore.updateMany({ where: { registrationId: reg.id, notes: { startsWith: '[Demo]' } }, data: { scoredAt: afterSubmit(4), createdAt: afterSubmit(4) } });
          await history('Registration', reg.id, 'QUALIFIED_DEFENSE', reg.status, lecturerAccount(reg.council.members.find((member) => member.role === 'SECRETARY')?.lecturerId || reg.advisorLecturerId), afterSubmit(5));
          await event('FINAL_GRADE_CALCULATED', affairs.id, `/api/v1/evaluation/${reg.id}/calculate-final`, afterSubmit(5), { scoreFinal: Number(reg.scoreFinal), gradeLetter: reg.gradeLetter });
        }
      }
      if (reg.gradesPublishedAt) {
        await event('FINAL_GRADE_PUBLISHED', affairs.id, `/api/v1/evaluation/${reg.id}/publish`, reg.gradesPublishedAt);
        await notify(studentAccount.id, 'Điểm chính thức đã công bố', `Tổng kết ${reg.scoreFinal}, điểm chữ ${reg.gradeLetter}. Có thể phúc khảo trong 7 ngày.`, 'GRADE', reg.gradesPublishedAt, '/student/grades');
      }
      for (const appeal of reg.gradeAppeals) {
        await event('GRADE_APPEAL_SUBMITTED', studentAccount.id, '/api/v1/evaluation/appeals', appeal.createdAt, { appealId: appeal.id });
        await notify(dean.id, 'Có đơn phúc khảo chờ xử lý', `Sinh viên ${reg.student.code}: ${appeal.reason}`, 'GRADE', appeal.createdAt, '/management/grades');
      }
      // Separate requests exercise pending/approved/rejected decisions without changing topics or grades.
      const sampleIndex = Number(reg.student.code.slice(-3));
      if ([61, 62, 63].includes(sampleIndex)) {
        const reason = `[Demo ${VERSION}] Xin gia hạn để hoàn thiện kiểm thử và tài liệu.`;
        let request = await tx.changeRequest.findFirst({ where: { registrationId: reg.id, reason } });
        if (!request) {
          request = await tx.changeRequest.create({ data: {
            registrationId: reg.id, requestType: 'EXTENSION', reason, createdAt: at(14),
            status: sampleIndex === 61 ? 'PENDING' : sampleIndex === 62 ? 'REJECTED' : 'APPROVED',
            approvedById: sampleIndex === 63 ? affairs.id : null,
            rejectionReason: sampleIndex === 62 ? '[Demo] Cần bổ sung kế hoạch thực hiện trước khi xin gia hạn.' : null,
            requestedData: { demo: true, extensionDays: 7 },
          } });
          result.changesAdded++;
        }
        await event('CHANGE_REQUEST_CREATED', studentAccount.id, '/api/v1/registrations/change-requests', at(14), { requestId: request.id });
        if (request.status !== 'PENDING') await event(`CHANGE_REQUEST_${request.status}`, affairs.id, `/api/v1/registrations/change-requests/${request.id}/review`, at(15), { requestId: request.id }, 'PATCH');
        await notify(studentAccount.id, 'Trạng thái đơn điều chỉnh', `Đơn gia hạn: ${request.status}.`, 'REGISTRATION', at(15), '/student/change-requests');
      }
      await tx.auditLog.create({ data: { accountId: admin.id, action: 'DEMO_FIXTURE_COMPLETED',
        endpoint: '/seed/council-scenarios', httpMethod: 'SEED', responseStatus: 200,
        payload: { demo: true, fixtureKey, registrationId: reg.id, version: VERSION },
      } });
      result.auditsAdded++;
      result.enriched++;
    }

    // Request/appeal histories are separate from registration states.
    for (const request of await tx.changeRequest.findMany({ where: { registrationId: { in: registrations.map((reg) => reg.id) }, reason: { startsWith: `[Demo ${VERSION}]` } }, include: { registration: { include: { student: { include: { account: true } } } } } })) {
      const reason = `[Demo ${VERSION}] ${request.id}`;
      const transitions = [{ fromStatus: 'NONE', toStatus: 'PENDING', actorAccountId: request.registration.student.account!.id, createdAt: request.createdAt }];
      if (request.status !== 'PENDING') transitions.push({ fromStatus: 'PENDING', toStatus: request.status, actorAccountId: affairs.id, createdAt: new Date(request.createdAt.getTime() + DAY) });
      for (const transition of transitions) {
        if (await tx.statusHistory.findFirst({ where: { entityType: 'ChangeRequest', entityId: request.id, fromStatus: transition.fromStatus, toStatus: transition.toStatus, reason } })) continue;
        await tx.statusHistory.create({ data: { entityType: 'ChangeRequest', entityId: request.id, reason, ...transition } });
        result.historiesAdded++;
      }
    }
  }, { timeout: 120000 });
  return result;
}
