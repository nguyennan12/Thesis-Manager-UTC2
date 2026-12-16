'use client';

import type { FormEvent } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';
import type { CouncilItem } from '@/types/council';
import { councilAssignmentBlockReason, CouncilRegistration, registrationStatusLabel } from '@/lib/council-assignment';

interface Props {
  council: CouncilItem;
  registrations: CouncilRegistration[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  isLoading: boolean;
  isSubmitting: boolean;
}

export function AssignStudentsDialog({ council, registrations, selectedIds, onSelectionChange, onClose, onSubmit, isLoading, isSubmitting }: Props) {
  const candidates = registrations.map((registration) => ({ registration, reason: councilAssignmentBlockReason(registration, council) }));
  const eligible = candidates.filter((item) => item.reason === null);
  const ineligible = candidates.filter((item) => item.reason !== null);
  const selectedCount = eligible.filter(({ registration }) => selectedIds.includes(registration.id)).length;
  const validSelection = selectedCount > 0 && selectedCount === selectedIds.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-6">
      <div role="dialog" aria-modal="true" aria-labelledby="assign-students-title" className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-utc2-border bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-utc2-border p-4 sm:p-5">
          <div className="min-w-0">
            <h3 id="assign-students-title" className="text-base font-semibold leading-snug text-utc2-text-main">Phân công sinh viên vào hội đồng</h3>
            <p className="mt-1 break-words text-sm text-slate-700">{council.name}</p>
            <p className="mt-1 text-xs text-slate-500">Chỉ chọn sinh viên đã được GVHD duyệt bảo vệ và phù hợp với hội đồng này.</p>
          </div>
          <button type="button" onClick={onClose} disabled={isSubmitting} aria-label="Đóng phân công sinh viên" className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50"><X className="h-5 w-5" /></button>
        </div>

        <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
          {isLoading ? (
            <div role="status" className="p-10 text-center text-sm text-slate-500">Đang cập nhật danh sách sinh viên...</div>
          ) : (
            <div className="grid min-h-0 grid-cols-1 gap-4 overflow-y-auto p-4 sm:p-5 md:grid-cols-2">
              <section aria-labelledby="eligible-students-title" className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50/30">
                <div className="border-b border-emerald-200 p-3">
                  <h4 id="eligible-students-title" className="flex items-center gap-2 text-sm font-semibold text-emerald-800"><CheckCircle2 className="h-4 w-4" />Đủ điều kiện <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-xs">{eligible.length}</span></h4>
                  <p className="mt-1 text-xs text-slate-600">Chọn sinh viên để bổ sung vào hội đồng.</p>
                </div>
                <div className="max-h-[42dvh] space-y-2 overflow-y-auto p-3">
                  {eligible.length === 0 ? <p className="py-6 text-center text-xs text-slate-500">Chưa có sinh viên đủ điều kiện để phân công.</p> : eligible.map(({ registration: r }) => (
                    <label key={r.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border bg-white p-3 ${selectedIds.includes(r.id) ? 'border-blue-400 ring-1 ring-blue-100' : 'border-slate-200 hover:border-blue-300'}`}>
                      <input type="checkbox" checked={selectedIds.includes(r.id)} disabled={isSubmitting}
                        onChange={(event) => onSelectionChange(event.target.checked ? [...selectedIds, r.id] : selectedIds.filter((id) => id !== r.id))}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#0f62fe]" />
                      <div className="min-w-0 text-xs">
                        <div className="font-semibold text-slate-900">{r.student?.code} — {r.student?.fullName}</div>
                        <p className="mt-1 break-words leading-relaxed text-slate-600">{r.topic?.titleVi || r.topic?.titleEn || 'Chưa cập nhật đề tài'}</p>
                        <p className="mt-1 text-emerald-700">Đã được GVHD duyệt bảo vệ</p>
                      </div>
                    </label>
                  ))}
                </div>
              </section>

              <section aria-labelledby="ineligible-students-title" className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                <div className="border-b border-slate-200 p-3">
                  <h4 id="ineligible-students-title" className="flex items-center gap-2 text-sm font-semibold text-slate-700"><CircleAlert className="h-4 w-4" />Không đủ điều kiện <span className="ml-auto rounded-full bg-slate-200 px-2 py-0.5 text-xs">{ineligible.length}</span></h4>
                  <p className="mt-1 text-xs text-slate-600">Không thể chọn vào đợt phân công này.</p>
                </div>
                <div className="max-h-[42dvh] space-y-2 overflow-y-auto p-3">
                  {ineligible.length === 0 ? <p className="py-6 text-center text-xs text-slate-500">Không có sinh viên bị loại khỏi danh sách phân công.</p> : ineligible.map(({ registration: r, reason }) => (
                    <div key={r.id} className="rounded-lg border border-slate-200 bg-white p-3 text-xs">
                      <div className="font-semibold text-slate-700">{r.student?.code} — {r.student?.fullName}</div>
                      <p className="mt-1 break-words leading-relaxed text-slate-500">{r.topic?.titleVi || r.topic?.titleEn || 'Chưa cập nhật đề tài'}</p>
                      <p className="mt-1 text-slate-500">{registrationStatusLabel(r.status)}</p>
                      <p className="mt-2 font-medium leading-relaxed text-amber-800">{reason}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-utc2-border p-4 sm:px-5">
            <p className="text-xs text-slate-600">Đã chọn <b className="text-[#0043ce]">{selectedCount}</b> sinh viên</p>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Hủy bỏ</button>
              <button type="submit" disabled={isSubmitting || isLoading || !validSelection} className="rounded-lg bg-[#0f62fe] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0043ce] disabled:cursor-not-allowed disabled:opacity-50">{isSubmitting ? 'Đang lưu...' : 'Lưu phân công'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
