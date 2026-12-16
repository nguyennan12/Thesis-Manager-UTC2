import { apiClient } from '@/lib/api-client';
import { CurrentSemester } from '@/types/academic';

export const academicService = {
  getMajors: async (facultyId?: string): Promise<Array<{ id: string; code: string; name: string }>> => {
    const res = await apiClient.get('/academic/majors', { params: { facultyId } });
    const data = res.data?.data || res.data;
    return Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  },
  getCurrentSemester: async (): Promise<CurrentSemester | null> => {
    try {
      const res = await apiClient.get<{ data: CurrentSemester }>('/academic/semesters/current');
      return res.data?.data || (res.data as unknown as CurrentSemester);
    } catch (error) {
      // Fallback fallback metadata if no active semester configured in DB yet
      return {
        id: 'sem-current',
        code: '2026_2027_HK1',
        name: 'Học kỳ 1',
        academicYear: '2026-2027',
        startDate: '2026-09-01',
        endDate: '2027-01-15',
        isCurrent: true,
      };
    }
  },
};
