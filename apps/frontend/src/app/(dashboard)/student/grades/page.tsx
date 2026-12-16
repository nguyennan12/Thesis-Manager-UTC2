'use client';

import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStudentGrades } from '@/hooks/use-student-grades';
import { evaluationService } from '@/services/evaluation.service';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';

export default function StudentGradesPage() {
  const {
    myRegistration,
    processGrade,
    reviewerGrade,
    councilGrade,
    finalGrade,
    status,
    rubrics,
    isLoading,
    isRegistrationError,
    registrationError,
  } = useStudentGrades();
  const queryClient = useQueryClient();
  const [appealReason, setAppealReason] = useState('');
  const appealsQuery = useQuery({
    queryKey: ['student-grade-appeals'],
    queryFn: evaluationService.getMyGradeAppeals,
    enabled: Boolean(myRegistration?.gradesPublishedAt),
  });
  const submitAppeal = useMutation({
    mutationFn: () => evaluationService.submitGradeAppeal(appealReason),
    onSuccess: async () => {
      setAppealReason('');
      await queryClient.invalidateQueries({ queryKey: ['student-grade-appeals'] });
    },
  });
  const members = useMemo(() => {
    const unique = new Map<string, string>();
    for (const score of rubrics.flatMap((criterion) => criterion.memberScores)) {
      unique.set(score.lecturerId, score.lecturerName);
    }
    return Array.from(unique, ([id, name]) => ({ id, name }));
  }, [rubrics]);
  const publishedAt = myRegistration?.gradesPublishedAt
    ? new Date(myRegistration.gradesPublishedAt)
    : null;
  const appealDeadline = publishedAt
    ? new Date(publishedAt.getTime() + 7 * 24 * 60 * 60 * 1000)
    : null;
  const appealWindowOpen = Boolean(appealDeadline && Date.now() <= appealDeadline.getTime());
  const appealDaysLeft = appealDeadline
    ? Math.max(0, Math.ceil((appealDeadline.getTime() - Date.now()) / (24 * 60 * 60 * 1000)))
    : 0;
  const hasActiveAppeal = (appealsQuery.data || []).some(
    (appeal: any) => appeal.status === 'PENDING' || appeal.status === 'PROCESSING',
  );

  if (isLoading) {
    return (
      <div className="p-8 text-center text-xs text-utc2-text-muted">
        Đang tải kết quả đánh giá từ máy chủ...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-utc2-border bg-white p-5">
        <div>
          <h1 className="text-xl font-semibold text-utc2-text-main">
            Bảng Điểm & Kết Quả Đồ Án Tốt Nghiệp
          </h1>
          <p className="text-xs text-utc2-text-muted mt-0.5">
            Điểm quá trình GVHD, Điểm phản biện GVPB và Điểm đánh giá Hội đồng bảo vệ
          </p>
        </div>

        <div className="text-xs font-semibold text-[#0043ce] bg-blue-50 border border-blue-200 px-3 py-1.5 rounded self-start sm:self-auto">
          {status}
        </div>
      </div>

      {isRegistrationError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Không tải được điểm từ máy chủ
          {registrationError instanceof Error ? `: ${registrationError.message}` : '.'}
        </div>
      )}

      {!isRegistrationError && !myRegistration && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Chưa tìm thấy hồ sơ đăng ký trong học kỳ hiện tại, nên chưa thể hiển thị điểm.
        </div>
      )}

      {/* 2. Thẻ Tổng Hợp Điểm Số (4 Thẻ Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Điểm GVHD */}
        <Card className="border-utc2-border bg-white shadow-none">
          <CardContent className="p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-utc2-text-muted">
              Điểm GV Hướng Dẫn (30%)
            </div>
            <div className="text-2xl font-bold text-utc2-text-main">
              {processGrade !== null ? processGrade.toFixed(1) : '—'}
            </div>
            <p className="text-[11px] text-utc2-text-muted">
              Đánh giá quá trình 15 tuần làm việc
            </p>
          </CardContent>
        </Card>

        {/* Điểm GVPB */}
        <Card className="border-utc2-border bg-white shadow-none">
          <CardContent className="p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-utc2-text-muted">
              Điểm GV Phản Biện (20%)
            </div>
            <div className="text-2xl font-bold text-utc2-text-main">
              {reviewerGrade !== null ? reviewerGrade.toFixed(1) : '—'}
            </div>
            <p className="text-[11px] text-utc2-text-muted">
              Thẩm định thuyết minh & mã nguồn
            </p>
          </CardContent>
        </Card>

        {/* Điểm Hội Đồng */}
        <Card className="border-utc2-border bg-white shadow-none">
          <CardContent className="p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-utc2-text-muted">
              Điểm Hội Đồng (50%)
            </div>
            <div className="text-2xl font-bold text-utc2-text-main">
              {councilGrade !== null ? councilGrade.toFixed(1) : '—'}
            </div>
            <p className="text-[11px] text-utc2-text-muted">
              Điểm trung bình các thành viên HĐ
            </p>
          </CardContent>
        </Card>

        {/* Điểm Tổng Kết */}
        <Card className="border-blue-200 bg-blue-50/40 shadow-none">
          <CardContent className="p-4 space-y-1.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#0043ce]">
              Điểm Tổng Kết (Thang 10)
            </div>
            <div className="text-2xl font-bold text-[#0043ce]">
              {finalGrade !== null ? `${finalGrade} / 10` : 'Đang chấm'}
            </div>
            <p className="text-[11px] text-slate-600 font-medium">
              {myRegistration?.gradeLetter
                ? `Thang 4: ${myRegistration.gradeScale4?.toFixed(2) ?? '—'} • Điểm chữ: ${myRegistration.gradeLetter}`
                : finalGrade !== null
                ? 'Điểm quy đổi đang được cập nhật'
                : 'Đang tổng hợp'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Chi Tiết Phiếu Đánh Giá Rubric */}
      <Card className="border-utc2-border bg-white shadow-none">
        <CardHeader className="pb-3 border-b border-utc2-border">
          <CardTitle className="text-sm font-bold uppercase tracking-wider text-utc2-text-main">
            Chi Tiết Tiêu Chí Đánh Giá Chuẩn Rubric UTC2
          </CardTitle>
          <p className="text-xs text-utc2-text-muted mt-0.5">
            Theo Quy chế Đào tạo và Quản lý Đồ án Tốt nghiệp Phân hiệu Trường ĐH Giao thông Vận tải tại TP.HCM
          </p>
        </CardHeader>

        <CardContent className="p-0">
          {!publishedAt && (
            <p className="border-b border-utc2-border bg-amber-50 px-4 py-3 text-xs text-amber-800">
              Bảng điểm chi tiết sẽ hiển thị sau khi Giáo vụ Khoa công bố kết quả.
            </p>
          )}
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-64">Tiêu chí đánh giá</TableHead>
                  <TableHead className="w-24 text-center">Trọng số</TableHead>
                  {members.map((member) => (
                    <TableHead key={member.id} className="min-w-36 text-center">
                      {member.name}
                    </TableHead>
                  ))}
                  <TableHead className="w-28 text-center">Điểm TB</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rubrics.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={members.length + 3} className="p-6 text-center text-xs text-slate-500">
                      Chưa có tiêu chí Rubric hoặc bảng điểm chưa được công bố.
                    </TableCell>
                  </TableRow>
                ) : (
                  rubrics.map((criterion) => (
                    <TableRow key={criterion.id}>
                      <TableCell className="font-medium text-xs text-slate-900">{criterion.criterion}</TableCell>
                      <TableCell className="text-center text-xs font-mono text-slate-600">{criterion.weight}</TableCell>
                      {members.map((member) => {
                        const score = criterion.memberScores.find((item) => item.lecturerId === member.id);
                        return (
                          <TableCell
                            key={member.id}
                            title={score?.notes || undefined}
                            className="text-center text-xs text-slate-700"
                          >
                            {score ? `${score.score.toFixed(1)} / 10` : '—'}
                          </TableCell>
                        );
                      })}
                      <TableCell className="text-center font-bold text-xs text-[#0043ce]">
                        {criterion.actualScore !== null ? `${criterion.actualScore.toFixed(1)} / 10` : '—'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Card className="border-utc2-border bg-white shadow-none">
        <CardHeader className="pb-3 border-b border-utc2-border">
          <CardTitle className="text-sm font-bold uppercase tracking-wider text-utc2-text-main">
            Khiếu nại &amp; phúc khảo điểm
          </CardTitle>
          <p className="mt-0.5 text-xs text-utc2-text-muted">
            Sinh viên gửi yêu cầu trong vòng 7 ngày kể từ ngày Giáo vụ Khoa công bố điểm.
          </p>
        </CardHeader>
        <CardContent className="space-y-4 p-4">
          {!publishedAt ? (
            <p className="text-xs text-slate-600">Chưa công bố điểm. Thời hạn phúc khảo sẽ bắt đầu khi kết quả được công bố.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">Ngày công bố: <b>{publishedAt.toLocaleString('vi-VN')}</b></span>
                <span className={appealWindowOpen ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>
                  {appealWindowOpen
                    ? `Còn ${appealDaysLeft} ngày • hạn ${appealDeadline?.toLocaleDateString('vi-VN')}`
                    : 'Đã hết thời hạn phúc khảo 7 ngày'}
                </span>
              </div>

              {appealWindowOpen && !hasActiveAppeal && (
                <form
                  className="space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitAppeal.mutate();
                  }}
                >
                  <label htmlFor="grade-appeal-reason" className="block text-xs font-medium text-slate-700">
                    Lý do khiếu nại / phúc khảo
                  </label>
                  <textarea
                    id="grade-appeal-reason"
                    value={appealReason}
                    onChange={(event) => setAppealReason(event.target.value)}
                    minLength={10}
                    maxLength={2000}
                    required
                    rows={4}
                    className="w-full rounded-md border border-utc2-border px-3 py-2 text-sm outline-none focus:border-blue-500"
                    placeholder="Nêu rõ tiêu chí hoặc phần điểm cần xem xét lại (tối thiểu 10 ký tự)..."
                  />
                  <p className={`text-xs ${appealReason.trim().length < 10 ? 'text-amber-700' : 'text-slate-500'}`}>
                    {appealReason.trim().length}/10 ký tự tối thiểu
                    {appealReason.trim().length < 10 ? ' — nhập thêm nội dung để bật nút nộp đơn.' : ''}
                  </p>
                  {submitAppeal.isError && (
                    <p role="alert" className="text-xs text-red-700">
                      {(submitAppeal.error as any)?.response?.data?.message || 'Không gửi được đơn phúc khảo. Vui lòng thử lại.'}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={submitAppeal.isPending || appealReason.trim().length < 10}
                    className="rounded-md bg-[#0f62fe] px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitAppeal.isPending ? 'Đang gửi...' : 'Nộp đơn khiếu nại / phúc khảo'}
                  </button>
                </form>
              )}
              {hasActiveAppeal && (
                <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                  Đơn phúc khảo của bạn đang được xử lý. Bạn có thể theo dõi trạng thái bên dưới.
                </p>
              )}
              {submitAppeal.isSuccess && (
                <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  Đã tiếp nhận đơn phúc khảo của bạn.
                </p>
              )}

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">Lịch sử yêu cầu</h3>
                {appealsQuery.isLoading ? (
                  <p className="text-xs text-slate-500">Đang tải lịch sử phúc khảo...</p>
                ) : (appealsQuery.data || []).length === 0 ? (
                  <p className="text-xs text-slate-500">Bạn chưa gửi đơn phúc khảo nào.</p>
                ) : (
                  (appealsQuery.data || []).map((appeal: any) => (
                    <div key={appeal.id} className="rounded-md border border-utc2-border p-3 text-xs">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span className="font-medium text-slate-800">{new Date(appeal.createdAt).toLocaleString('vi-VN')}</span>
                        <span className="font-semibold text-blue-700">{appeal.status === 'PENDING' ? 'CHỜ XỬ LÝ' : appeal.status}</span>
                      </div>
                      <p className="mt-1 text-slate-600">{appeal.reason}</p>
                      <p className="mt-1 text-slate-500">Điểm tại thời điểm gửi đơn: {Number(appeal.oldScore).toFixed(2)}</p>
                      {appeal.resolutionNotes && <p className="mt-1 text-slate-700">Phản hồi: {appeal.resolutionNotes}</p>}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
