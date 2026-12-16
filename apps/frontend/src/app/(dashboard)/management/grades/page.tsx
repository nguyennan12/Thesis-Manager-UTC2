'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { evaluationService } from '@/services/evaluation.service';
import { useAuthStore } from '@/stores/use-auth-store';

export default function ManagementGradesPage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const [activeAppeal, setActiveAppeal] = useState<any>(null);
  const [decision, setDecision] = useState<'RESOLVED' | 'REJECTED'>('RESOLVED');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [newFinalScore, setNewFinalScore] = useState('');
  const resultsQuery = useQuery({
    queryKey: ['management-grade-results'],
    queryFn: evaluationService.getGradeResults,
  });
  const calculateFinalMutation = useMutation({
    mutationFn: evaluationService.calculateFinalGrade,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['management-grade-results'] });
    },
  });
  const publishMutation = useMutation({
    mutationFn: evaluationService.publishGrade,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['management-grade-results'] });
    },
  });
  const appealsQuery = useQuery({
    queryKey: ['management-grade-appeals'],
    queryFn: evaluationService.getGradeAppeals,
  });
  const resolveMutation = useMutation({
    mutationFn: evaluationService.resolveGradeAppeal,
    onSuccess: async () => {
      setActiveAppeal(null);
      setResolutionNotes('');
      setNewFinalScore('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['management-grade-appeals'] }),
        queryClient.invalidateQueries({ queryKey: ['management-grade-results'] }),
      ]);
    },
  });
  const canCalculateFinal = Boolean(
    user?.roles?.includes('ADMIN') || user?.roles?.includes('STAFF'),
  );
  const canResolveAppeals = Boolean(
    user?.roles?.includes('ADMIN') ||
      user?.positions?.some((position) => ['FACULTY_DEAN', 'BAN_CHU_NHIEM', 'DEAN'].includes(position)),
  );
  const results = resultsQuery.data || [];
  const appeals = appealsQuery.data || [];
  const pendingAppeals = appeals.filter((appeal: any) => appeal.status === 'PENDING' || appeal.status === 'PROCESSING');

  return (
    <div className="space-y-5">
      <Card className="border-utc2-border bg-white shadow-none">
        <CardHeader>
          <CardTitle className="text-xl">Tổng hợp điểm &amp; công bố kết quả</CardTitle>
          <p className="text-xs text-utc2-text-muted">
            Theo dõi điểm học kỳ hiện tại. Công bố điểm sẽ mở thời hạn phúc khảo 7 ngày cho sinh viên.
          </p>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 border-t border-utc2-border p-4 sm:grid-cols-4">
          <div><div className="text-xs text-slate-500">Tổng hồ sơ</div><b>{results.length}</b></div>
          <div><div className="text-xs text-slate-500">Đã có điểm tổng kết</div><b>{results.filter((r: any) => r.scoreFinal != null).length}</b></div>
          <div><div className="text-xs text-slate-500">Đã công bố</div><b>{results.filter((r: any) => r.gradesPublishedAt).length}</b></div>
          <div><div className="text-xs text-slate-500">Chưa công bố</div><b>{results.filter((r: any) => !r.gradesPublishedAt).length}</b></div>
        </CardContent>
      </Card>

      {resultsQuery.isError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Không tải được bảng điểm tổng hợp.
        </div>
      )}
      {calculateFinalMutation.isError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {(calculateFinalMutation.error as any)?.response?.data?.message || 'Không chốt được điểm tổng kết.'}
        </div>
      )}
      {publishMutation.isError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {(publishMutation.error as any)?.response?.data?.message || 'Không công bố được điểm.'}
        </div>
      )}
      {appealsQuery.isError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Không tải được danh sách đơn phúc khảo.
        </div>
      )}
      {resolveMutation.isError && (
        <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {(resolveMutation.error as any)?.response?.data?.message || 'Không giải quyết được đơn phúc khảo.'}
        </div>
      )}

      <Card className="overflow-hidden border-utc2-border bg-white shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold uppercase tracking-wider">Danh sách kết quả sinh viên</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-utc2-border bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">Sinh viên</th>
                  <th className="p-3">Đề tài</th>
                  <th className="p-3 text-center">GVHD 30%</th>
                  <th className="p-3 text-center">GVPB 20%</th>
                  <th className="p-3 text-center">Hội đồng 50%</th>
                  <th className="p-3 text-center">Tổng / 10</th>
                  <th className="p-3 text-center">Thang 4</th>
                  <th className="p-3 text-center">Điểm chữ</th>
                  <th className="p-3">Công bố</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-utc2-border">
                {resultsQuery.isLoading ? (
                  <tr><td colSpan={10} className="p-8 text-center text-slate-500">Đang tải bảng điểm...</td></tr>
                ) : results.length === 0 ? (
                  <tr><td colSpan={10} className="p-8 text-center text-slate-500">Học kỳ hiện tại chưa có hồ sơ điểm.</td></tr>
                ) : results.map((result: any) => {
                  const readyToCalculate =
                    result.scoreProcess != null &&
                    result.scoreReviewer != null &&
                    result.scoreCouncilAvg != null;
                  const ready = result.scoreFinal != null && result.gradeScale4 != null && result.gradeLetter;
                  return (
                    <tr key={result.id}>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{result.student.fullName}</div>
                        <div className="font-mono text-slate-500">{result.student.code}</div>
                      </td>
                      <td className="max-w-xs p-3">
                        <div className="font-medium">{result.topic.code}</div>
                        <div className="line-clamp-2 text-slate-600">{result.topic.titleVi}</div>
                      </td>
                      <td className="p-3 text-center">{result.scoreProcess ?? '—'}</td>
                      <td className="p-3 text-center">{result.scoreReviewer ?? '—'}</td>
                      <td className="p-3 text-center">{result.scoreCouncilAvg ?? '—'}</td>
                      <td className="p-3 text-center font-bold">{result.scoreFinal ?? '—'}</td>
                      <td className="p-3 text-center">{result.gradeScale4 ?? '—'}</td>
                      <td className="p-3 text-center font-bold">{result.gradeLetter || '—'}</td>
                      <td className="p-3">
                        {result.gradesPublishedAt
                          ? new Date(result.gradesPublishedAt).toLocaleDateString('vi-VN')
                          : 'Chưa công bố'}
                      </td>
                      <td className="p-3 text-right">
                        {result.gradesPublishedAt ? (
                          <span className="font-semibold text-emerald-700">Đã công bố</span>
                        ) : !ready && canCalculateFinal ? (
                          <button
                            type="button"
                            disabled={!readyToCalculate || calculateFinalMutation.isPending}
                            onClick={() => calculateFinalMutation.mutate(result.id)}
                            className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 font-semibold text-[#0043ce] disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Chốt điểm
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!ready || publishMutation.isPending}
                            onClick={() => publishMutation.mutate(result.id)}
                            className="rounded-md bg-[#0f62fe] px-3 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Công bố điểm
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-utc2-border bg-white shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold uppercase tracking-wider">
            Đơn phúc khảo cần xem xét ({pendingAppeals.length})
          </CardTitle>
          <p className="text-xs text-utc2-text-muted">
            Giáo vụ theo dõi hồ sơ; Ban Chủ nhiệm Khoa quyết định chấp thuận hoặc từ chối.
          </p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-y border-utc2-border bg-slate-50 text-slate-600">
                <tr>
                  <th className="p-3">Ngày gửi</th>
                  <th className="p-3">Sinh viên</th>
                  <th className="p-3">Đề tài</th>
                  <th className="p-3">Lý do</th>
                  <th className="p-3 text-center">Điểm cũ</th>
                  <th className="p-3">Trạng thái</th>
                  <th className="p-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-utc2-border">
                {appealsQuery.isLoading ? (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-500">Đang tải đơn phúc khảo...</td></tr>
                ) : appeals.length === 0 ? (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-500">Học kỳ này chưa có đơn phúc khảo.</td></tr>
                ) : appeals.map((appeal: any) => {
                  const pending = appeal.status === 'PENDING' || appeal.status === 'PROCESSING';
                  return (
                    <tr key={appeal.id}>
                      <td className="whitespace-nowrap p-3">{new Date(appeal.createdAt).toLocaleDateString('vi-VN')}</td>
                      <td className="p-3">
                        <div className="font-semibold">{appeal.registration.student.fullName}</div>
                        <div className="font-mono text-slate-500">{appeal.registration.student.code}</div>
                      </td>
                      <td className="max-w-xs p-3">
                        <div className="font-medium">{appeal.registration.topic.code}</div>
                        <div className="line-clamp-2 text-slate-600">{appeal.registration.topic.titleVi}</div>
                      </td>
                      <td className="max-w-sm whitespace-pre-wrap p-3 text-slate-700">{appeal.reason}</td>
                      <td className="p-3 text-center font-semibold">{Number(appeal.oldScore).toFixed(2)}</td>
                      <td className="p-3">
                        <span className={pending ? 'font-semibold text-amber-700' : appeal.status === 'RESOLVED' ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                          {appeal.status === 'PENDING' ? 'CHỜ DUYỆT' : appeal.status === 'PROCESSING' ? 'ĐANG XỬ LÝ' : appeal.status === 'RESOLVED' ? 'ĐÃ CHẤP THUẬN' : 'ĐÃ TỪ CHỐI'}
                        </span>
                        {appeal.resolutionNotes && <div className="mt-1 text-slate-500">{appeal.resolutionNotes}</div>}
                      </td>
                      <td className="p-3 text-right">
                        {pending && canResolveAppeals ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveAppeal(appeal);
                              setDecision('RESOLVED');
                              setResolutionNotes('');
                              setNewFinalScore('');
                            }}
                            className="rounded-md bg-[#0f62fe] px-3 py-2 font-semibold text-white"
                          >
                            Xem xét đơn
                          </button>
                        ) : pending ? (
                          <span className="text-slate-500">Chờ Ban Chủ nhiệm Khoa</span>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {activeAppeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl space-y-4 rounded-lg border border-utc2-border bg-white p-5 shadow-xl">
            <div>
              <h2 className="text-base font-semibold">Giải quyết đơn phúc khảo</h2>
              <p className="mt-1 text-xs text-slate-600">
                {activeAppeal.registration.student.fullName} • Điểm hiện tại {Number(activeAppeal.oldScore).toFixed(2)}
              </p>
            </div>
            <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-700">{activeAppeal.reason}</p>
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              Kết quả xử lý
              <select
                value={decision}
                onChange={(event) => setDecision(event.target.value as 'RESOLVED' | 'REJECTED')}
                className="w-full rounded-md border border-utc2-border px-3 py-2 text-sm"
              >
                <option value="RESOLVED">Chấp thuận</option>
                <option value="REJECTED">Từ chối</option>
              </select>
            </label>
            {decision === 'RESOLVED' && (
              <label className="block space-y-1 text-xs font-medium text-slate-700">
                Điểm tổng kết mới (để trống nếu giữ nguyên điểm)
                <input
                  type="number"
                  min="0"
                  max="10"
                  step="0.01"
                  value={newFinalScore}
                  onChange={(event) => setNewFinalScore(event.target.value)}
                  className="w-full rounded-md border border-utc2-border px-3 py-2 text-sm"
                />
              </label>
            )}
            <label className="block space-y-1 text-xs font-medium text-slate-700">
              Phản hồi cho sinh viên
              <textarea
                rows={3}
                minLength={10}
                maxLength={2000}
                value={resolutionNotes}
                onChange={(event) => setResolutionNotes(event.target.value)}
                className="w-full rounded-md border border-utc2-border px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setActiveAppeal(null)} className="rounded-md border px-4 py-2 text-xs font-medium">
                Đóng
              </button>
              <button
                type="button"
                disabled={resolveMutation.isPending || resolutionNotes.trim().length < 10 || (newFinalScore !== '' && (Number(newFinalScore) < 0 || Number(newFinalScore) > 10))}
                onClick={() => resolveMutation.mutate({
                  appealId: activeAppeal.id,
                  decision,
                  resolutionNotes,
                  ...(decision === 'RESOLVED' && newFinalScore !== '' ? { newFinalScore: Number(newFinalScore) } : {}),
                })}
                className="rounded-md bg-[#0f62fe] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {resolveMutation.isPending ? 'Đang lưu...' : 'Lưu kết quả duyệt'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
