import type { ProgressReportItem } from '../types/progress';

export interface ProgressReportResponse {
  id: string;
  weekNumber: number;
  tasksCompleted?: string;
  completedTasks?: string;
  nextWeekPlan?: string;
  plannedTasks?: string;
  difficulties?: string;
  attachmentUrl?: string;
  reportDate?: string;
  createdAt?: string;
  status?: string;
  completionLevel?: string | null;
  advisorFeedback?: string | null;
  supervisorComment?: string;
  reviewedAt?: string;
}

export function mapProgressReport(report: ProgressReportResponse): ProgressReportItem {
  const reviewed = ['REVIEWED', 'APPROVED', 'REJECTED'].includes(report.status ?? '');
  return {
    id: report.id,
    weekNumber: report.weekNumber,
    completedTasks: report.tasksCompleted ?? report.completedTasks ?? '',
    plannedTasks: report.nextWeekPlan ?? report.plannedTasks ?? '',
    difficulties: report.difficulties ?? '',
    attachmentUrl: report.attachmentUrl,
    submittedAt: report.reportDate || report.createdAt
      ? new Date((report.reportDate || report.createdAt)!).toLocaleDateString('vi-VN') : undefined,
    status: !reviewed ? 'PENDING'
      : report.status === 'REJECTED' || report.completionLevel === 'CHƯA ĐẠT' ? 'REJECTED' : 'APPROVED',
    completionLevel: report.completionLevel ?? undefined,
    supervisorComment: report.advisorFeedback ?? report.supervisorComment ?? '',
    reviewedAt: report.reviewedAt ? new Date(report.reviewedAt).toLocaleDateString('vi-VN') : undefined,
  };
}
