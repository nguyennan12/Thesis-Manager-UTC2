import type { CouncilItem } from '../types/council';

export interface CouncilRegistration {
  id: string;
  status: string;
  advisorLecturerId?: string;
  councilId?: string | null;
  semesterId?: string;
  scoreReviewer?: number | string | null;
  student?: { code: string; fullName: string };
  topic?: { titleVi?: string; titleEn?: string };
}

const statusLabels: Record<string, string> = {
  REGISTERED: 'Đã đăng ký đề tài', IN_PROGRESS: 'Đang thực hiện', SUBMITTED: 'Đã nộp toàn văn',
  QUALIFIED_DEFENSE: 'Đủ điều kiện bảo vệ', DISQUALIFIED: 'Không đủ điều kiện bảo vệ',
  DEFENDED: 'Đã bảo vệ', COMPLETED: 'Đã hoàn thành', FAILED: 'Không đạt', CANCELLED: 'Đã hủy',
};

export function registrationStatusLabel(status: string) {
  return statusLabels[status] || status;
}

export function councilAssignmentBlockReason(registration: CouncilRegistration, council: CouncilItem): string | null {
  if (registration.status !== 'QUALIFIED_DEFENSE') {
    if (registration.status === 'DEFENDED' || registration.status === 'COMPLETED') return 'Sinh viên đã bảo vệ, không thể phân công thêm.';
    if (registration.status === 'DISQUALIFIED') return 'GVHD xác nhận không đủ điều kiện bảo vệ.';
    if (registration.status === 'CANCELLED' || registration.status === 'FAILED') return 'Hồ sơ đã hủy hoặc không đạt.';
    return 'Chưa được GVHD xác nhận đủ điều kiện bảo vệ.';
  }
  if (registration.scoreReviewer === null || registration.scoreReviewer === undefined) {
    return 'Chưa có điểm Giảng viên phản biện.';
  }
  if (Number(registration.scoreReviewer) < 5.0) {
    return 'Điểm phản biện dưới 5.0 (không đạt), không đủ điều kiện ra Hội đồng.';
  }
  if (council.semesterId && registration.semesterId && council.semesterId !== registration.semesterId) return 'Hồ sơ thuộc học kỳ khác với hội đồng.';
  if (registration.councilId === council.id || council.students.some((student) => student.registrationId === registration.id)) return 'Đã có trong hội đồng này.';
  if (registration.councilId) return 'Đã được phân công vào hội đồng khác.';
  const chairman = council.members.find((member) => member.role === 'PRESIDENT' || member.role === 'CHAIRMAN');
  if (chairman?.lecturerId && chairman.lecturerId === registration.advisorLecturerId) return 'GVHD đang là Chủ tịch hội đồng này.';
  return null;
}
