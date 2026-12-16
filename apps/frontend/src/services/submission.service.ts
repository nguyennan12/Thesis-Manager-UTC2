import { apiClient } from '@/lib/api-client';
import { mapStudentSubmission, type StudentSubmissionItem } from '@/lib/student-submission';
export type { StudentSubmissionItem } from '@/lib/student-submission';

export interface SubmitThesisInput {
  reportSubmissionUrl: string;
  presentationUrl?: string;
  sourceCodeUrl?: string;
  demoUrl?: string;
}

export interface QualifyDefenseInput {
  isQualified: boolean;
  scoreProcess: number;
  advisorFeedback?: string;
}

export const submissionService = {
  submitThesis: async (input: SubmitThesisInput): Promise<any> => {
    const res = await apiClient.post('/submissions', input);
    return res.data?.data || res.data;
  },

  qualifyDefense: async (regId: string, input: QualifyDefenseInput): Promise<any> => {
    const res = await apiClient.patch(`/submissions/${regId}/qualify`, input);
    return res.data?.data || res.data;
  },

  getAdvisedSubmissions: async (): Promise<StudentSubmissionItem[]> => {
    const res = await apiClient.get<any>('/registrations', {
      params: { limit: 100 },
    });
    const raw = res.data?.data?.items || res.data?.items || res.data?.data || [];
    const list = Array.isArray(raw) ? raw : [];
    return list.map(mapStudentSubmission);
  },
};
