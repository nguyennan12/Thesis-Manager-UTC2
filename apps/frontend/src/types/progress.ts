export interface ProgressReportItem {
  id: string;
  weekNumber: number;
  startDate?: string;
  endDate?: string;
  completedTasks: string;
  plannedTasks: string;
  difficulties?: string;
  attachmentUrl?: string;
  submittedAt?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'NOT_SUBMITTED';
  supervisorComment?: string;
  reviewedAt?: string;
  completionLevel?: string;
}

export interface CreateReportInput {
  registrationId: string;
  weekNumber: number;
  completedTasks: string;
  plannedTasks: string;
  difficulties?: string;
  attachmentUrl?: string;
}

export interface ReviewReportInput {
  completionLevel: 'TỐT' | 'KHÁ' | 'ĐẠT' | 'CHƯA ĐẠT';
  advisorFeedback: string;
}

export interface LecturerProgressStudent {
  registrationId: string;
  studentCode: string;
  studentName: string;
  topicTitle: string;
  status: string;
  reports: ProgressReportItem[];
}
