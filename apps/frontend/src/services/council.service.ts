import { apiClient } from '@/lib/api-client';
import { CouncilItem, ReviewAssignmentItem, ScoreReviewerInput } from '@/types/council';

export const councilService = {
  getCouncils: async (params?: { semesterId?: string }): Promise<CouncilItem[]> => {
    try {
      const res = await apiClient.get<any>('/councils', { params: { limit: 50, ...params } });
      const raw = res.data?.data?.items || res.data?.items || res.data?.data || res.data || [];
      const list = Array.isArray(raw) ? raw : [];

      return list.map((c: any) => ({
        id: c.id,
        semesterId: c.semesterId,
        code: c.code,
        name: c.name,
        defenseDate: c.defenseDate ? new Date(c.defenseDate).toLocaleDateString('vi-VN') : 'Chưa có lịch',
        location: c.defenseRoom || 'Chưa xếp phòng',
        status: c.status || 'ESTABLISHED',
        members: Array.isArray(c.members)
          ? c.members.map((m: any) => ({
              id: m.id,
              lecturerId: m.lecturerId || m.lecturer?.id,
              lecturerName: m.lecturer?.fullName || 'Giảng viên',
              lecturerCode: m.lecturer?.code || '',
              role: m.role,
              departmentName: m.lecturer?.department?.name || '',
            }))
          : [],
        students: Array.isArray(c.registrations)
          ? c.registrations.map((r: any) => {
              const detailedScores = Array.isArray(r.detailedScores) ? r.detailedScores : [];
              const scoredLecturers = new Set<string>(
                detailedScores
                  .map((d: any) => d.lecturerId)
                  .filter((id: any): id is string => typeof id === 'string' && id.length > 0),
              );
              let computedCouncilGrade: number | undefined;
              if (r.scoreCouncilAvg !== null && r.scoreCouncilAvg !== undefined) {
                computedCouncilGrade = Number(r.scoreCouncilAvg);
              } else if (detailedScores.length > 0) {
                const byLecturer = new Map<string, Array<{ score: number; weight: number }>>();
                for (const item of detailedScores) {
                  const arr = byLecturer.get(item.lecturerId) ?? [];
                  arr.push({
                    score: Number(item.score),
                    weight: item.criterion?.weight !== undefined && item.criterion?.weight !== null ? Number(item.criterion.weight) : 0,
                  });
                  byLecturer.set(item.lecturerId, arr);
                }
                const memberScores = Array.from(byLecturer.values()).map((items) => {
                  const wSum = items.reduce((a, b) => a + b.weight, 0);
                  if (wSum > 0) return items.reduce((a, b) => a + b.score * b.weight, 0) / wSum;
                  return items.reduce((a, b) => a + b.score, 0) / items.length;
                });
                computedCouncilGrade =
                  Math.round((memberScores.reduce((a, b) => a + b, 0) / memberScores.length) * 100) / 100;
              }
              return {
                registrationId: r.id,
                studentName: r.student?.fullName || 'Sinh viên',
                studentCode: r.student?.code || '',
                topicTitle: r.topic?.titleVi || 'Đồ án tốt nghiệp',
                supervisorName: r.advisorLecturer?.fullName || 'GVHD',
                defenseTime: `${c.startTime || '08:00'} - ${c.endTime || '11:30'}`,
                processGrade: r.scoreProcess !== null && r.scoreProcess !== undefined ? Number(r.scoreProcess) : undefined,
                reviewerGrade: r.scoreReviewer !== null && r.scoreReviewer !== undefined ? Number(r.scoreReviewer) : undefined,
                councilGrade: computedCouncilGrade,
                finalGrade: r.scoreFinal !== null && r.scoreFinal !== undefined ? Number(r.scoreFinal) : undefined,
                scoredMemberCount: scoredLecturers.size,
                totalMemberCount: Array.isArray(c.members) ? c.members.length : 0,
                scoredLecturerIds: Array.from(scoredLecturers),
                gradesPublishedAt: r.gradesPublishedAt || undefined,
                status: r.status,
              };
            })
          : [],
      }));
    } catch {
      return [];
    }
  },

  getReviewAssignments: async (): Promise<ReviewAssignmentItem[]> => {
    try {
      const res = await apiClient.get<{ data: any[] }>('/reviewers/my-assignments');
      const raw = res.data?.data || (res.data as unknown as any[]) || [];
      if (!Array.isArray(raw)) return [];
      return raw.map((r) => ({
        ...r,
        supervisorName: r.supervisorName || r.proposerName || 'GV Hướng dẫn',
      }));
    } catch {
      return [];
    }
  },

  scoreReviewer: async (regId: string, input: ScoreReviewerInput): Promise<void> => {
    await apiClient.patch(`/reviewers/${regId}/score`, {
      scoreReviewer: input.score,
      notes: input.comment,
    });
  },

  assignReviewer: async (dto: { topicId: string; reviewerLecturerId: string }): Promise<void> => {
    await apiClient.post('/reviewers/assign', dto);
  },

  createCouncil: async (dto: any): Promise<any> => {
    const res = await apiClient.post('/councils', dto);
    return res.data?.data || res.data;
  },

  assignStudents: async (councilId: string, registrationIds: string[]): Promise<any> => {
    const res = await apiClient.post(`/councils/${councilId}/assign-students`, { registrationIds });
    return res.data?.data || res.data;
  },

  getLecturers: async (params?: { departmentId?: string; search?: string }): Promise<any[]> => {
    try {
      const res = await apiClient.get('/lecturers', { params });
      const raw = res.data?.data?.items || res.data?.data || res.data || [];
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  },
};
