import { apiClient } from '@/lib/api-client';
import { ProgressReportItem, CreateReportInput, ReviewReportInput, LecturerProgressStudent } from '@/types/progress';
import { mapProgressReport } from '@/lib/progress-report';

export const progressService = {
  getReportsByRegistrationId: async (regId: string): Promise<ProgressReportItem[]> => {
    const res = await apiClient.get<any>(`/progress/registrations/${regId}/reports`);
    const raw = res.data?.data || res.data || [];
    const list = Array.isArray(raw) ? raw : [];

    return list.map(mapProgressReport);
  },

  getAdvisedReports: async (): Promise<LecturerProgressStudent[]> => {
    const res = await apiClient.get('/progress/advised-reports');
    const registrations = res.data?.data ?? res.data;
    return registrations.map((registration: any) => ({
      registrationId: registration.id,
      studentCode: registration.student.code,
      studentName: registration.student.fullName,
      topicTitle: registration.topic.titleVi,
      status: registration.status,
      reports: registration.progressReports.map(mapProgressReport),
    }));
  },

  createReport: async (input: CreateReportInput): Promise<ProgressReportItem> => {
    const res = await apiClient.post<any>('/progress/reports', {
      weekNumber: Number(input.weekNumber),
      tasksCompleted: input.completedTasks,
      nextWeekPlan: input.plannedTasks,
      attachmentUrl: input.attachmentUrl || undefined,
    });
    return res.data?.data || res.data;
  },

  reviewReport: async (reportId: string, input: ReviewReportInput): Promise<void> => {
    await apiClient.patch(`/progress/reports/${reportId}/review`, input);
  },
};
