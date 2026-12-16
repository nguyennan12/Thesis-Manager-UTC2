import { PrismaClient } from '@prisma/client';
import { GradeCalculatorHelper } from '../../src/modules/councils/helpers/grade-calculator.helper';

export async function auditCouncilScenarios(prisma: PrismaClient) {
  const registrations = await prisma.registration.findMany({ where: { code: { startsWith: 'DEMO-REG-' } }, include: {
    student: { include: { class: true, account: { include: { accountRoles: { include: { role: true } } } } } },
    topic: true, council: { include: { members: true } }, progressReports: true, detailedScores: true, gradeAppeals: true, changeRequests: true,
  } });
  const ids = registrations.flatMap((reg) => [reg.id, reg.topicId, ...(reg.councilId ? [reg.councilId] : []), ...reg.progressReports.map((report) => report.id), ...reg.changeRequests.map((request) => request.id)]);
  const [attachments, histories, audits, notifications] = await Promise.all([
    prisma.attachment.findMany({ where: { entityId: { in: ids } } }),
    prisma.statusHistory.findMany({ where: { entityId: { in: ids } } }),
    prisma.auditLog.findMany({ where: { action: { startsWith: 'DEMO_' }, payload: { path: ['demo'], equals: true } } }),
    prisma.notification.findMany({ where: { OR: [{ title: { startsWith: '[Demo 6551071' } }, { title: { startsWith: '[Demo DEMO-HD-' } }] } }),
  ]);
  const issues: string[] = [];
  for (const reg of registrations) {
    const check = (condition: unknown, message: string) => { if (!condition) issues.push(`${reg.student.code}: ${message}`); };
    check(reg.student.account?.accountRoles.some((role) => role.isActive && role.role.code === 'STUDENT'), 'Thiếu tài khoản/quyền STUDENT.');
    check(reg.topic.semesterId === reg.semesterId && reg.topic.majorId === reg.student.class.majorId, 'Đề tài khác học kỳ/ngành của hồ sơ.');
    check(reg.advisorLecturerId === reg.topic.proposerLecturerId, 'GVHD không khớp người đề xuất.');
    check(reg.topic.reviewerLecturerId && reg.topic.reviewerLecturerId !== reg.advisorLecturerId, 'Thiếu GVPB hoặc GVPB trùng GVHD.');
    check(histories.some((history) => history.entityId === reg.id && history.toStatus === 'REGISTERED'), 'Thiếu lịch sử đăng ký.');
    check(histories.some((history) => history.entityId === reg.topicId && history.toStatus === 'APPROVED'), 'Thiếu lịch sử duyệt đề tài.');
    const events = audits.filter((audit) => (audit.payload as { registrationId?: string } | null)?.registrationId === reg.id);
    check(events.some((audit) => audit.action === 'DEMO_STUDENT_TOPIC_REGISTERED'), 'Thiếu audit đăng ký.');
    check(notifications.some((notification) => notification.recipientAccountId === reg.student.account?.id && notification.type === 'REGISTRATION'), 'Thiếu thông báo đăng ký.');
    if (['SUBMITTED', 'QUALIFIED_DEFENSE', 'DISQUALIFIED', 'DEFENDED', 'COMPLETED', 'FAILED'].includes(reg.status)) {
      check(reg.progressReports.length === 15, 'Hồ sơ đã tới toàn văn/bảo vệ nhưng chưa đủ 15 báo cáo tuần.');
      check(reg.progressReports.every((report) => report.status === 'REVIEWED' && report.reviewedAt && report.advisorFeedback), 'Báo cáo trước giai đoạn bảo vệ chưa được GVHD nhận xét đầy đủ.');
      check(reg.reportSubmissionUrl && reg.submittedAt, 'Thiếu báo cáo toàn văn/thời điểm nộp.');
      check(attachments.some((attachment) => attachment.entityId === reg.id && attachment.uploadedById === reg.student.account?.id), 'Thiếu metadata file toàn văn/người tải.');
      check(events.some((audit) => audit.action === 'DEMO_THESIS_FINAL_SUBMITTED'), 'Thiếu audit nộp toàn văn.');
    }
    for (const report of reg.progressReports) {
      check(report.reviewerLecturerId === reg.advisorLecturerId, `Tuần ${report.weekNumber}: người nhận xét không phải GVHD.`);
      check(attachments.some((attachment) => attachment.entityId === report.id && attachment.storagePath === report.attachmentUrl), `Tuần ${report.weekNumber}: thiếu tệp liên kết.`);
    }
    if (reg.council) {
      check(reg.council.semesterId === reg.semesterId, 'Hội đồng khác học kỳ.');
      check(reg.council.members.length >= 3 && reg.council.members.some((member) => member.role === 'CHAIRMAN') && reg.council.members.some((member) => member.role === 'SECRETARY'), 'Hội đồng thiếu cơ cấu nhân sự.');
      check(!reg.council.members.some((member) => member.role === 'CHAIRMAN' && member.lecturerId === reg.advisorLecturerId), 'Đã phân công nhưng GVHD trùng Chủ tịch.');
      check(events.some((audit) => audit.action === 'DEMO_STUDENTS_ASSIGNED_TO_COUNCIL'), 'Thiếu audit phân công hội đồng.');
      check(audits.some((audit) => audit.action === 'DEMO_COUNCIL_CREATED' && (audit.payload as { councilId?: string })?.councilId === reg.councilId), 'Thiếu audit thành lập hội đồng.');
    }
    if (reg.scoreFinal !== null) {
      check(reg.council && reg.scoreProcess !== null && reg.scoreReviewer !== null && reg.scoreCouncilAvg !== null, 'Điểm tổng kết thiếu thành phần/hội đồng.');
      const criteriaCount = new Set(reg.detailedScores.map((score) => score.criterionId)).size;
      check(criteriaCount > 0 && reg.detailedScores.length === criteriaCount * (reg.council?.members.length || 0), 'Thiếu phiếu điểm thành viên/tiêu chí.');
      check(reg.detailedScores.every((score) => reg.council?.members.some((member) => member.lecturerId === score.lecturerId)), 'Điểm chi tiết có người ngoài hội đồng.');
      const councilAverage = Math.round(reg.detailedScores.reduce((sum, score) => sum + Number(score.score), 0) / reg.detailedScores.length * 100) / 100;
      check(councilAverage === Number(reg.scoreCouncilAvg), 'Điểm hội đồng không khớp phiếu chi tiết.');
      check(GradeCalculatorHelper.calculateFinalScore(Number(reg.scoreProcess), Number(reg.scoreReviewer), councilAverage) === Number(reg.scoreFinal), 'Điểm tổng kết sai công thức.');
      const grade = GradeCalculatorHelper.convertToScale4AndLetter(Number(reg.scoreFinal));
      check(grade.letter === reg.gradeLetter && grade.scale4 === Number(reg.gradeScale4), 'Điểm chữ/thang 4 không khớp tổng kết.');
      check(events.some((audit) => audit.action === 'DEMO_FINAL_GRADE_CALCULATED'), 'Thiếu audit tổng kết điểm.');
    }
    if (reg.gradesPublishedAt) {
      check(reg.scoreFinal !== null, 'Đã công bố nhưng chưa có tổng kết.');
      check(events.some((audit) => audit.action === 'DEMO_FINAL_GRADE_PUBLISHED'), 'Thiếu audit công bố.');
      check(notifications.some((notification) => notification.recipientAccountId === reg.student.account?.id && notification.type === 'GRADE'), 'Thiếu thông báo điểm.');
    }
    for (const appeal of reg.gradeAppeals) check(reg.gradesPublishedAt && appeal.createdAt >= reg.gradesPublishedAt && Number(appeal.oldScore) === Number(reg.scoreFinal), 'Phúc khảo chưa gắn đúng điểm đã công bố.');
  }
  return { registrations: registrations.length, weeklyReports: registrations.reduce((sum, reg) => sum + reg.progressReports.length, 0),
    attachments: attachments.length, histories: histories.length, demoAuditEvents: audits.length, notifications: notifications.length,
    detailedScores: registrations.reduce((sum, reg) => sum + reg.detailedScores.length, 0),
    appeals: registrations.reduce((sum, reg) => sum + reg.gradeAppeals.length, 0),
    changeRequests: registrations.reduce((sum, reg) => sum + reg.changeRequests.length, 0), issues };
}
