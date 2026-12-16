import { apiClient } from '@/lib/api-client';

export interface CriterionScoreItem {
  criterionId: string;
  criterionName?: string;
  weight?: string;
  score: number;
  notes?: string;
}

export interface SubmitScoresInput {
  registrationId: string;
  scores: CriterionScoreItem[];
}

export const evaluationService = {
  submitScores: async (input: SubmitScoresInput): Promise<any> => {
    const res = await apiClient.post('/evaluation/scores', input);
    return res.data?.data || res.data;
  },

  calculateFinalGrade: async (regId: string): Promise<any> => {
    const res = await apiClient.post(`/evaluation/${regId}/calculate-final`);
    return res.data?.data || res.data;
  },

  getActiveRubric: async (topicType: string = 'MAJOR', academicYear: string = '2025-2026'): Promise<any> => {
    try {
      const res = await apiClient.get('/grading/rubrics/active', {
        params: { topicType, academicYear },
      });
      return res.data?.data || res.data;
    } catch {
      return null;
    }
  },

  getMyGradeAppeals: async (): Promise<any[]> => {
    const res = await apiClient.get<any>('/evaluation/my-appeals');
    const data = res.data?.data || res.data;
    return Array.isArray(data) ? data : [];
  },

  submitGradeAppeal: async (reason: string): Promise<any> => {
    const res = await apiClient.post('/evaluation/appeals', { reason });
    return res.data?.data || res.data;
  },

  getGradeResults: async (): Promise<any[]> => {
    const res = await apiClient.get('/evaluation/results');
    const data = res.data?.data || res.data;
    return Array.isArray(data) ? data : [];
  },

  getGradeAppeals: async (): Promise<any[]> => {
    const res = await apiClient.get('/evaluation/appeals');
    const data = res.data?.data || res.data;
    return Array.isArray(data) ? data : [];
  },

  resolveGradeAppeal: async (input: {
    appealId: string;
    decision: 'RESOLVED' | 'REJECTED';
    resolutionNotes: string;
    newFinalScore?: number;
  }): Promise<any> => {
    const { appealId, ...body } = input;
    const res = await apiClient.patch(`/evaluation/appeals/${appealId}/resolve`, body);
    return res.data?.data || res.data;
  },

  publishGrade: async (registrationId: string): Promise<any> => {
    const res = await apiClient.post(`/evaluation/${registrationId}/publish`);
    return res.data?.data || res.data;
  },
};
