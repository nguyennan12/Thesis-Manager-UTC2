import { apiClient } from '@/lib/api-client';

export interface MyRegistrationData {
  id: string;
  topicId: string;
  topicCode: string;
  topicTitle: string;
  supervisorName: string;
  supervisorEmail: string;
  supervisorDegree: string;
  departmentName: string;
  status: string;
  registeredAt: string;
  currentWeek: number;
  totalWeeks: number;
  scoreProcess?: number;
  scoreReviewer?: number;
  scoreCouncilAvg?: number;
  scoreFinal?: number;
  gradeScale4?: number;
  gradeLetter?: string;
  gradesPublishedAt?: string;
  isReviewerScored?: boolean;
  isCouncilScored?: boolean;
  detailedScores: Array<{
    criterionId: string;
    criterionCode: string;
    criterionName: string;
    weight: number;
    orderIndex: number;
    lecturerId: string;
    lecturerName: string;
    score: number;
    notes?: string;
  }>;
}

export const registrationService = {
  getMyRegistration: async (): Promise<MyRegistrationData | null> => {
    try {
      const res = await apiClient.get<any>('/registrations/my-registration');
      const data = res.data?.data || res.data;
      if (!data || !data.id) return null;

      return {
        id: data.id,
        topicId: data.topic?.id || data.topicId,
        topicCode: data.topic?.code || data.code || 'DT-KLTN',
        topicTitle: data.topic?.titleVi || data.topic?.titleEn || 'Đồ án tốt nghiệp',
        supervisorName: data.advisorLecturer?.fullName || 'Chưa phân công',
        supervisorEmail: data.advisorLecturer?.email || '',
        supervisorDegree: data.advisorLecturer?.degree || 'Giảng viên',
        departmentName: data.topic?.department?.name || data.advisorLecturer?.department?.name || 'Khoa CNTT',
        status: data.status,
        registeredAt: data.createdAt ? new Date(data.createdAt).toLocaleDateString('vi-VN') : '',
        currentWeek: data.currentWeek || 15,
        totalWeeks: 15,
        scoreProcess: data.scoreProcess !== null && data.scoreProcess !== undefined ? Number(data.scoreProcess) : undefined,
        scoreReviewer: data.scoreReviewer !== null && data.scoreReviewer !== undefined ? Number(data.scoreReviewer) : undefined,
        scoreCouncilAvg: data.scoreCouncilAvg !== null && data.scoreCouncilAvg !== undefined ? Number(data.scoreCouncilAvg) : undefined,
        scoreFinal: data.scoreFinal !== null && data.scoreFinal !== undefined ? Number(data.scoreFinal) : undefined,
        gradeScale4: data.gradeScale4 !== null && data.gradeScale4 !== undefined ? Number(data.gradeScale4) : undefined,
        gradeLetter: data.gradeLetter || undefined,
        gradesPublishedAt: data.gradesPublishedAt || undefined,
        isReviewerScored: Boolean(data.isReviewerScored || (data.scoreReviewer !== null && data.scoreReviewer !== undefined)),
        isCouncilScored: Boolean(
          data.isCouncilScored ||
            (data.scoreCouncilAvg !== null && data.scoreCouncilAvg !== undefined) ||
            (Array.isArray(data.detailedScores) && data.detailedScores.length > 0),
        ),
        detailedScores: Array.isArray(data.detailedScores)
          ? data.detailedScores.map((item: any) => ({
              criterionId: item.criterion?.id || item.criterionId,
              criterionCode: item.criterion?.code || '',
              criterionName: item.criterion?.name || '',
              weight: Number(item.criterion?.weight || 0),
              orderIndex: Number(item.criterion?.orderIndex || 0),
              lecturerId: item.lecturer?.id || item.lecturerId,
              lecturerName: item.lecturer?.fullName || 'Thành viên Hội đồng',
              score: Number(item.score),
              notes: item.notes || undefined,
            }))
          : [],
      };
    } catch (error: unknown) {
      // A 404 means the student has no registration in the active semester.
      // Keep that as an empty result, but let connectivity/server errors reach
      // the page instead of disguising them as missing grades.
      const status =
        typeof error === 'object' && error !== null && 'response' in error
          ? (error as { response?: { status?: number } }).response?.status
          : undefined;
      if (status === 404) return null;
      throw error;
    }
  },

  registerTopic: async (topicId: string): Promise<void> => {
    await apiClient.post('/registrations', { topicId });
  },

  getAllRegistrations: async (params?: { semesterId?: string; status?: string; limit?: number }): Promise<any[]> => {
    try {
      const res = await apiClient.get<any>('/registrations', { params });
      const raw = res.data?.data?.items || res.data?.data || res.data?.items || (res.data as unknown as any[]) || [];
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  },
};
