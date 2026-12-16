'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { progressService } from '@/services/progress.service';
import { useToast } from '@/components/feedback/toast-provider';
import { getErrorMessage } from '@/lib/error-message';
import type { ProgressReportItem, ReviewReportInput } from '@/types/progress';

const levels: ReviewReportInput['completionLevel'][] = ['TỐT', 'KHÁ', 'ĐẠT', 'CHƯA ĐẠT'];

function LecturerProgress() {
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const reportId = params.get('reportId');
  const { success, error } = useToast();
  const [studentId, setStudentId] = useState('');
  const [search, setSearch] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [report, setReport] = useState<ProgressReportItem | null>(null);
  const [openedLink, setOpenedLink] = useState<string | null>(null);
  const [level, setLevel] = useState<ReviewReportInput['completionLevel'] | ''>('');
  const [feedback, setFeedback] = useState('');
  const { data: students = [], isLoading, isError, error: loadError, refetch } = useQuery({
    queryKey: ['lecturer-progress'], queryFn: progressService.getAdvisedReports,
  });

  useEffect(() => {
    if (loadError) error(getErrorMessage(loadError, 'Không tải được báo cáo tuần.'));
  }, [loadError, error]);

  const openReport = (selected: ProgressReportItem) => {
    setReport(selected);
    setLevel(levels.includes(selected.completionLevel as ReviewReportInput['completionLevel'])
      ? selected.completionLevel as ReviewReportInput['completionLevel'] : '');
    setFeedback(selected.supervisorComment ?? '');
  };

  useEffect(() => {
    if (!reportId || openedLink === reportId || !students.length) return;
    const student = students.find((item) => item.reports.some((item) => item.id === reportId));
    setOpenedLink(reportId);
    if (student) {
      setStudentId(student.registrationId);
      openReport(student.reports.find((item) => item.id === reportId)!);
    } else {
      error('Báo cáo không nằm trong danh sách sinh viên bạn hướng dẫn ở học kỳ hiện tại.');
    }
  }, [reportId, students, openedLink, error]);

  const selectedStudent = students.find((item) => item.registrationId === studentId) ?? students[0];
  const visibleStudents = students.filter((item) => `${item.studentCode} ${item.studentName}`.toLocaleLowerCase('vi')
    .includes(search.toLocaleLowerCase('vi')));
  const visibleReports = selectedStudent?.reports.filter((item) => !pendingOnly || item.status === 'PENDING') ?? [];
  const pendingCount = students.reduce((sum, item) => sum + item.reports.filter((item) => item.status === 'PENDING').length, 0);

  const review = useMutation({
    mutationFn: async (input: ReviewReportInput) => {
      if (!report) throw new Error('Vui lòng chọn báo cáo.');
      await progressService.reviewReport(report.id, input);
    },
    onSuccess: () => {
      success('Đã lưu nhận xét báo cáo tuần.');
      setReport(null);
      queryClient.invalidateQueries({ queryKey: ['lecturer-progress'] });
      queryClient.invalidateQueries({ queryKey: ['lecturer-workspace'] });
      queryClient.invalidateQueries({ queryKey: ['student-weekly-reports'] });
    },
    onError: (err) => error(getErrorMessage(err, 'Không lưu được nhận xét.')),
  });

  return (
    <div className="space-y-5">
      <div className="rounded-lg border bg-white p-5">
        <h1 className="text-xl font-semibold">Báo cáo tuần sinh viên</h1>
        <p className="mt-1 text-sm text-slate-500">Xem tiến độ và nhận xét từng tuần của sinh viên bạn hướng dẫn trong học kỳ hiện tại.</p>
        <p className="mt-3 text-sm">{students.length} sinh viên · <strong>{pendingCount}</strong> báo cáo chờ nhận xét</p>
      </div>

      {isLoading ? <p className="p-6 text-center">Đang tải báo cáo tuần...</p>
        : isError ? <div className="rounded border bg-white p-6 text-red-700">Không tải được dữ liệu. <button className="underline" onClick={() => refetch()}>Thử lại</button></div>
        : students.length === 0 ? <p className="rounded border bg-white p-8 text-center text-slate-500">Bạn chưa có sinh viên hướng dẫn trong học kỳ hiện tại.</p>
        : <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <div className="rounded-lg border bg-white p-3">
            <label htmlFor="student-search" className="mb-2 block text-sm font-medium">Sinh viên hướng dẫn</label>
            <input id="student-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm tên hoặc MSSV..." className="w-full rounded border p-2 text-sm" />
            <div className="mt-3 max-h-[65vh] space-y-2 overflow-y-auto">
              {visibleStudents.map((student) => <button key={student.registrationId} onClick={() => setStudentId(student.registrationId)}
                className={`w-full rounded border p-3 text-left text-sm ${selectedStudent?.registrationId === student.registrationId ? 'border-blue-400 bg-blue-50' : 'hover:bg-slate-50'}`}>
                <span className="block font-semibold">{student.studentName}</span>
                <span className="block text-xs text-slate-500">{student.studentCode}</span>
                <span className="mt-1 block text-xs">{student.reports.length}/15 tuần · {student.reports.filter((item) => item.status === 'PENDING').length} chờ nhận xét</span>
              </button>)}
              {!visibleStudents.length && <p className="p-3 text-sm text-slate-500">Không tìm thấy sinh viên.</p>}
            </div>
          </div>

          <div className="min-w-0 rounded-lg border bg-white">
            <div className="space-y-2 border-b p-4">
              <h2 className="font-semibold">{selectedStudent?.studentName} — {selectedStudent?.studentCode}</h2>
              <p className="text-sm text-slate-500">{selectedStudent?.topicTitle}</p>
              <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)} />Chỉ xem báo cáo chờ nhận xét</label>
            </div>
            {!visibleReports.length ? <p className="p-8 text-center text-sm text-slate-500">{selectedStudent?.reports.length ? 'Không có báo cáo chờ nhận xét.' : 'Sinh viên chưa nộp báo cáo tuần nào.'}</p>
              : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="p-3">Tuần</th><th className="p-3">Ngày nộp</th><th className="p-3">Trạng thái</th><th className="p-3">Mức hoàn thành</th><th className="p-3">Thao tác</th></tr></thead>
                <tbody>{visibleReports.map((item) => <tr key={item.id} className="border-t">
                  <td className="p-3 font-semibold">Tuần {item.weekNumber}</td><td className="p-3">{item.submittedAt ?? '—'}</td>
                  <td className="p-3">{item.status === 'PENDING' ? <span className="text-amber-700">Chờ nhận xét</span> : 'Đã nhận xét'}</td>
                  <td className="p-3">{item.completionLevel ?? '—'}</td>
                  <td className="p-3"><button onClick={() => openReport(item)} className="font-medium text-blue-700 hover:underline">{item.status === 'PENDING' ? 'Xem & nhận xét' : 'Xem chi tiết'}</button></td>
                </tr>)}</tbody>
              </table></div>}
          </div>
        </div>}

      {report && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
          <div className="flex items-start justify-between gap-4"><div><h2 id="report-title" className="text-lg font-semibold">Báo cáo tuần {report.weekNumber}</h2><p className="text-sm text-slate-500">{selectedStudent?.studentName} — {selectedStudent?.studentCode}</p></div><button aria-label="Đóng báo cáo" onClick={() => setReport(null)} className="text-slate-500">Đóng</button></div>
          <dl className="my-4 space-y-3 rounded border bg-slate-50 p-4 text-sm">
            <div><dt className="font-semibold">Công việc đã hoàn thành</dt><dd className="mt-1 whitespace-pre-wrap">{report.completedTasks || 'Chưa có nội dung'}</dd></div>
            <div><dt className="font-semibold">Kế hoạch tuần tiếp theo</dt><dd className="mt-1 whitespace-pre-wrap">{report.plannedTasks || 'Chưa có nội dung'}</dd></div>
            {report.difficulties && <div><dt className="font-semibold">Khó khăn</dt><dd className="whitespace-pre-wrap">{report.difficulties}</dd></div>}
            <div><dt className="font-semibold">Tài liệu đính kèm</dt><dd>{report.attachmentUrl ? <a className="text-blue-700 underline" href={report.attachmentUrl} target="_blank" rel="noreferrer">Mở tài liệu báo cáo</a> : 'Không có tệp đính kèm'}</dd></div>
            {report.reviewedAt && <div><dt className="font-semibold">Ngày nhận xét</dt><dd>{report.reviewedAt}</dd></div>}
          </dl>
          <form noValidate onSubmit={(event) => {
            event.preventDefault();
            if (review.isPending) return;
            if (!level) return error('Vui lòng chọn mức độ hoàn thành.');
            if (!feedback.trim()) return error('Vui lòng nhập nhận xét báo cáo tuần.');
            review.mutate({ completionLevel: level, advisorFeedback: feedback.trim() });
          }} className="space-y-3 text-sm">
            <div><label htmlFor="completion-level" className="mb-1 block font-semibold">Mức độ hoàn thành *</label><select id="completion-level" value={level} onChange={(event) => setLevel(event.target.value as typeof level)} className="w-full rounded border p-2"><option value="">Chọn mức độ hoàn thành</option>{levels.map((item) => <option key={item}>{item}</option>)}</select></div>
            <div><label htmlFor="advisor-feedback" className="mb-1 block font-semibold">Nhận xét của GVHD *</label><textarea id="advisor-feedback" rows={4} value={feedback} onChange={(event) => setFeedback(event.target.value)} className="w-full rounded border p-2" placeholder="Nhập nhận xét về tiến độ và nội dung báo cáo..." /></div>
            <div className="flex justify-end gap-2 border-t pt-3"><button type="button" onClick={() => setReport(null)} className="rounded border px-4 py-2">Đóng</button><button disabled={review.isPending} type="submit" className="rounded bg-blue-600 px-4 py-2 font-medium text-white disabled:opacity-50">{review.isPending ? 'Đang lưu...' : 'Lưu nhận xét'}</button></div>
          </form>
        </div>
      </div>}
    </div>
  );
}

export default function LecturerProgressPage() {
  return <Suspense fallback={<p>Đang tải báo cáo tuần...</p>}><LecturerProgress /></Suspense>;
}
