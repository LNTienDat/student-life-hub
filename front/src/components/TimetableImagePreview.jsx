import { useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Clock, Edit2, EyeOff, Trash2, User } from 'lucide-react';
import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { CAC_THU, mauChoMon } from '../pages/thoikhoabieu/timetableUtils';
import ModalDialog from './ModalDialog';

const SESSIONS = [
  { key: 'sang', label: 'Sáng', hint: '06:00 – 12:00', match: (time) => time < '12:00' },
  { key: 'chieu', label: 'Chiều', hint: '12:00 – 18:00', match: (time) => time >= '12:00' && time < '18:00' },
  { key: 'toi', label: 'Tối', hint: '18:00 – 23:59', match: (time) => time >= '18:00' },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const inputStyle = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white';

function isGridReady(row) {
  const thu = Number(row?.thu);
  const validDay = [2, 3, 4, 5, 6, 7, 8].includes(thu);
  const validTime = TIME_PATTERN.test(row?.gioBatDau || '')
    && TIME_PATTERN.test(row?.gioKetThuc || '')
    && row.gioKetThuc > row.gioBatDau;
  const validTitle = Boolean(String(row?.tenMon || '').trim()) && String(row?.tenMon || '').length <= 100;
  return validDay && validTime && validTitle;
}

function formatRoom(phongHoc) {
  const raw = String(phongHoc || '').trim();
  if (!raw) return '';
  return /^phòng\b/i.test(raw) ? raw : `${tr('Phòng')} ${raw}`;
}

function DraftSessionCard({ row, check, saving, onEdit, onToggleSelect }) {
  const conflict = check?.conflict;
  const isDuplicate = Boolean(check?.duplicate && row.selected);
  const nonConflictErrors = (check?.errors || []).filter((err) => !String(err).startsWith('Trùng '));
  const colorClass = !row.selected
    ? 'border-dashed border-slate-300 bg-slate-50/70 text-slate-500 opacity-70 dark:border-slate-600 dark:bg-slate-900/40 dark:text-slate-400'
    : conflict
      ? 'border-rose-500 bg-rose-50/90 text-rose-950 ring-1 ring-rose-400/70 dark:border-rose-500 dark:bg-rose-950/40 dark:text-rose-100'
      : mauChoMon(row.tenMon || 'Môn học');

  const timeAndRoom = [`${row.gioBatDau}–${row.gioKetThuc}`, formatRoom(row.phongHoc)].filter(Boolean).join(' · ');

  return (
    <article
      className={`group relative flex flex-col rounded-xl border p-2.5 text-left transition-all ${colorClass}`}
    >
      <button
        type="button"
        disabled={saving}
        onClick={() => onEdit(row.id)}
        className="w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 rounded-lg"
      >
        <h4 className="font-bold text-sm leading-snug break-words [overflow-wrap:anywhere]">
          {row.tenMon || tr('Chưa có tên môn')}
        </h4>
        <p className="mt-1 flex items-center gap-1 text-xs font-medium opacity-90">
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{timeAndRoom}</span>
        </p>
        {row.giangVien && (
          <p className="mt-0.5 flex items-center gap-1 text-[11px] opacity-80">
            <User className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{row.giangVien}</span>
          </p>
        )}
      </button>

      {isDuplicate && (
        <p className="mt-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {check.duplicateSource === 'draft' ? tr('Bản sao trong ảnh, sẽ bỏ qua.') : tr('Đã có trong lịch, sẽ bỏ qua.')}
        </p>
      )}
      {conflict && row.selected && (
        <p role="alert" className="mt-1.5 flex items-start gap-1 rounded-md bg-rose-100 px-2 py-1 text-[11px] font-semibold text-rose-800 dark:bg-rose-900/60 dark:text-rose-100">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{check.errors.find((e) => String(e).startsWith('Trùng ')) || tr('Trùng giờ học.')}</span>
        </p>
      )}
      {nonConflictErrors.length > 0 && row.selected && (
        <p role="alert" className="mt-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
          {nonConflictErrors.map((e) => tr(e)).join(' ')}
        </p>
      )}
      {row.warning && (
        <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">{tr(row.warning)}</p>
      )}

      <div className="mt-2 flex items-center justify-end gap-1 border-t border-current/10 pt-1.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => onEdit(row.id)}
          aria-label={tr('Sửa {0}', row.tenMon || 'buổi học')}
          title={tr('Sửa')}
          className="inline-flex h-7 items-center gap-1 rounded-lg bg-white/75 px-2 text-xs font-medium text-slate-700 hover:bg-white dark:bg-black/25 dark:text-slate-200 dark:hover:bg-black/40"
        >
          <Edit2 className="h-3 w-3" aria-hidden="true" />
          <span>{tr('Sửa')}</span>
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => onToggleSelect(row.id, !row.selected)}
          aria-label={row.selected ? tr('Bỏ chọn {0}', row.tenMon || 'buổi học') : tr('Chọn lại {0}', row.tenMon || 'buổi học')}
          className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors ${
            row.selected
              ? 'bg-white/75 text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:bg-black/25 dark:text-slate-300 dark:hover:text-rose-300'
              : 'bg-emerald-600 text-white hover:bg-emerald-700'
          }`}
        >
          {row.selected ? <EyeOff className="h-3 w-3" aria-hidden="true" /> : <Check className="h-3 w-3" aria-hidden="true" />}
          <span>{row.selected ? tr('Bỏ chọn') : tr('Chọn lại')}</span>
        </button>
      </div>
    </article>
  );
}

export default function TimetableImagePreview({
  rows = [],
  checks = [],
  saving = false,
  editingId = null,
  onEditingIdChange = null,
  onUpdate,
  onRemove,
}) {
  useLanguage();
  const [internalEditId, setInternalEditId] = useState(null);
  const activeEditId = onEditingIdChange ? editingId : internalEditId;
  const setActiveEditId = onEditingIdChange || setInternalEditId;

  const { gridRows, reviewRows, byDay, activeSessionBands, firstActiveDay } = useMemo(() => {
    const grid = [];
    const review = [];
    const map = Object.fromEntries(CAC_THU.map((d) => [d.gia, []]));
    rows.forEach((row, index) => {
      const check = checks[index] || { errors: [], duplicate: false, conflict: null };
      if (isGridReady(row)) {
        const entry = { row, index, check };
        grid.push(entry);
        map[Number(row.thu)].push(entry);
      } else {
        review.push({ row, index, check });
      }
    });
    for (const day of CAC_THU) {
      map[day.gia].sort((a, b) => String(a.row.gioBatDau).localeCompare(String(b.row.gioBatDau)));
    }
    const bands = SESSIONS.filter((session) =>
      grid.some((entry) => session.match(entry.row.gioBatDau || '07:00'))
    );
    const firstDay = CAC_THU.find((d) => map[d.gia].length > 0)?.gia || 2;
    return {
      gridRows: grid,
      reviewRows: review,
      byDay: map,
      activeSessionBands: bands.length ? bands : SESSIONS.slice(0, 2),
      firstActiveDay: firstDay,
    };
  }, [rows, checks]);

  const [selectedMobileDay, setSelectedMobileDay] = useState(null);
  const mobileDay = selectedMobileDay && byDay[selectedMobileDay] ? selectedMobileDay : firstActiveDay;
  const mobileDayIndex = CAC_THU.findIndex((d) => d.gia === mobileDay);

  const editingEntry = useMemo(() => {
    if (!activeEditId) return null;
    const idx = rows.findIndex((r) => r.id === activeEditId);
    if (idx < 0) return null;
    return { row: rows[idx], check: checks[idx] || { errors: [], duplicate: false, conflict: null } };
  }, [activeEditId, rows, checks]);

  const columnTemplate = `78px ${CAC_THU.map((day) => (byDay[day.gia].length > 0 ? 'minmax(0, 1.45fr)' : 'minmax(64px, 0.55fr)')).join(' ')}`;

  return (
    <fieldset disabled={saving} className="space-y-4" aria-label={tr('Xem trước lịch từ ảnh')}>
      {gridRows.length > 0 && (
        <>
          {/* Lưới tuần 7 cột trên máy tính */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700/60">
            <div className="min-w-[820px]">
              <div
                className="grid border-b border-slate-200 bg-slate-50 dark:border-slate-700/60 dark:bg-slate-900/50"
                style={{ gridTemplateColumns: columnTemplate }}
              >
                <div className="flex items-center justify-center border-r border-slate-200 px-2 py-3 dark:border-slate-700/60">
                  <span className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {tr('Buổi')}
                  </span>
                </div>
                {CAC_THU.map((day) => {
                  const hasClass = byDay[day.gia].length > 0;
                  return (
                    <div
                      key={day.gia}
                      className="border-r border-slate-200 px-2 py-3 text-center last:border-r-0 dark:border-slate-700/60"
                    >
                      <span className={`font-display text-sm font-bold ${hasClass ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'}`}>
                        {tr(hasClass ? day.ten : day.tat)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {activeSessionBands.map((session) => (
                <div
                  key={session.key}
                  className="grid border-b border-slate-100 last:border-b-0 dark:border-slate-700/50"
                  style={{ gridTemplateColumns: columnTemplate }}
                >
                  <div className="flex flex-col items-center justify-center border-r border-slate-200 bg-slate-50/60 px-2 py-3 text-center dark:border-slate-700/60 dark:bg-slate-900/30">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{tr(session.label)}</span>
                    <span className="mt-0.5 text-[10px] text-slate-400">{session.hint}</span>
                  </div>
                  {CAC_THU.map((day) => {
                    const items = byDay[day.gia].filter((entry) => session.match(entry.row.gioBatDau));
                    return (
                      <div
                        key={day.gia}
                        className="min-h-[84px] space-y-2 border-r border-slate-100 p-2 last:border-r-0 dark:border-slate-700/50"
                      >
                        {items.map(({ row, check }) => (
                          <DraftSessionCard
                            key={row.id}
                            row={row}
                            check={check}
                            saving={saving}
                            onEdit={setActiveEditId}
                            onToggleSelect={(id, val) => onUpdate(id, 'selected', val)}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Thẻ theo ngày + nút chuyển ngày trên điện thoại */}
          <div className="md:hidden space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-900/50">
              <button
                type="button"
                disabled={mobileDayIndex <= 0}
                onClick={() => setSelectedMobileDay(CAC_THU[Math.max(0, mobileDayIndex - 1)].gia)}
                aria-label={tr('Ngày trước')}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex flex-1 items-center justify-center gap-1 overflow-x-auto">
                {CAC_THU.map((day) => {
                  const count = byDay[day.gia].length;
                  const active = day.gia === mobileDay;
                  const hasConflict = byDay[day.gia].some((e) => e.row.selected && e.check?.conflict);
                  return (
                    <button
                      key={day.gia}
                      type="button"
                      onClick={() => setSelectedMobileDay(day.gia)}
                      aria-pressed={active}
                      className={`relative inline-flex min-h-9 min-w-[2.4rem] flex-col items-center justify-center rounded-lg px-2 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : count > 0
                            ? 'bg-white text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                            : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      <span>{tr(day.tat)}</span>
                      {count > 0 && (
                        <span className={`text-[10px] leading-none ${active ? 'text-indigo-100' : hasConflict ? 'text-rose-600 font-bold' : 'text-slate-500 dark:text-slate-400'}`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={mobileDayIndex >= CAC_THU.length - 1}
                onClick={() => setSelectedMobileDay(CAC_THU[Math.min(CAC_THU.length - 1, mobileDayIndex + 1)].gia)}
                aria-label={tr('Ngày sau')}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2.5">
              {byDay[mobileDay].length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 px-3 py-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {tr('Không có buổi học trong {0}.', tr(CAC_THU[mobileDayIndex]?.ten || ''))}
                </p>
              ) : (
                byDay[mobileDay].map(({ row, check }) => (
                  <DraftSessionCard
                    key={row.id}
                    row={row}
                    check={check}
                    saving={saving}
                    onEdit={setActiveEditId}
                    onToggleSelect={(id, val) => onUpdate(id, 'selected', val)}
                  />
                ))
              )}
            </div>
          </div>
        </>
      )}

      {/* Khu vực Cần kiểm tra cho các buổi chưa đọc chắc thứ/giờ hoặc thiếu thông tin bắt buộc */}
      {reviewRows.length > 0 && (
        <section aria-label={tr('Cần kiểm tra')} className="space-y-2.5 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-3.5 dark:border-amber-700/60 dark:bg-amber-950/25">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <h3 className="font-semibold text-sm">
              {tr('Cần kiểm tra ({0})', reviewRows.length)}
            </h3>
          </div>
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {tr('Các buổi dưới đây chưa xác định chắc thứ, giờ học hoặc tên môn. Hãy sửa hoặc bỏ chọn trước khi lưu.')}
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {reviewRows.map(({ row, check }) => (
              <div
                key={row.id}
                className={`rounded-xl border p-3 bg-white dark:bg-slate-800 ${
                  !row.selected
                    ? 'border-dashed border-slate-300 opacity-65 dark:border-slate-600'
                    : 'border-amber-300 dark:border-amber-700/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white break-words">
                      {row.tenMon || tr('Chưa đọc được tên môn')}
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      {[
                        row.thu ? tr(CAC_THU.find((d) => d.gia === Number(row.thu))?.ten || '') : tr('Chưa rõ thứ'),
                        row.gioBatDau && row.gioKetThuc ? `${row.gioBatDau}–${row.gioKetThuc}` : tr('Chưa rõ giờ'),
                        row.phongHoc ? formatRoom(row.phongHoc) : '',
                      ].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
                {row.warning && (
                  <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-300">{tr(row.warning)}</p>
                )}
                {row.selected && check.errors.length > 0 && (
                  <p role="alert" className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-300">
                    {check.errors.map((e) => tr(e)).join(' ')}
                  </p>
                )}
                <div className="mt-2.5 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setActiveEditId(row.id)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Edit2 className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Sửa')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onUpdate(row.id, 'selected', !row.selected)}
                    className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold ${
                      row.selected
                        ? 'border border-slate-200 bg-white text-slate-600 hover:text-rose-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700'
                    }`}
                  >
                    {row.selected ? tr('Bỏ chọn') : tr('Chọn lại')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Modal nhỏ sửa buổi học nháp */}
      <ModalDialog
        open={Boolean(editingEntry)}
        onClose={() => setActiveEditId(null)}
        title={tr('Sửa buổi học nháp')}
      >
        {editingEntry && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Tên môn')}
                <input
                  value={editingEntry.row.tenMon}
                  maxLength={100}
                  onChange={(e) => onUpdate(editingEntry.row.id, 'tenMon', e.target.value)}
                  placeholder={tr('Ví dụ: Vật lý')}
                  className={inputStyle}
                />
              </label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Thứ')}
                <select
                  value={editingEntry.row.thu}
                  onChange={(e) => onUpdate(editingEntry.row.id, 'thu', e.target.value)}
                  className={inputStyle}
                >
                  <option value="">{tr('Chọn thứ')}</option>
                  {CAC_THU.map((day) => (
                    <option key={day.gia} value={day.gia}>{tr(day.ten)}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Phòng')}
                <input
                  value={editingEntry.row.phongHoc}
                  maxLength={50}
                  onChange={(e) => onUpdate(editingEntry.row.id, 'phongHoc', e.target.value)}
                  placeholder={tr('Ví dụ: D2')}
                  className={inputStyle}
                />
              </label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Giờ bắt đầu')}
                <input
                  type="time"
                  value={editingEntry.row.gioBatDau}
                  onChange={(e) => onUpdate(editingEntry.row.id, 'gioBatDau', e.target.value)}
                  className={inputStyle}
                />
              </label>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Giờ kết thúc')}
                <input
                  type="time"
                  value={editingEntry.row.gioKetThuc}
                  onChange={(e) => onUpdate(editingEntry.row.id, 'gioKetThuc', e.target.value)}
                  className={inputStyle}
                />
              </label>
              <label className="sm:col-span-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Giảng viên')}
                <input
                  value={editingEntry.row.giangVien}
                  maxLength={100}
                  onChange={(e) => onUpdate(editingEntry.row.id, 'giangVien', e.target.value)}
                  className={inputStyle}
                />
              </label>
            </div>

            {editingEntry.row.selected && editingEntry.check.errors.length > 0 && (
              <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
                {editingEntry.check.errors.map((e) => tr(e)).join(' ')}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUpdate(editingEntry.row.id, 'selected', !editingEntry.row.selected);
                    if (editingEntry.row.selected) setActiveEditId(null);
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{editingEntry.row.selected ? tr('Bỏ chọn') : tr('Chọn lại')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRemove(editingEntry.row.id);
                    setActiveEditId(null);
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-800/70 dark:text-rose-300 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Xóa khỏi nháp')}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveEditId(null)}
                className="inline-flex min-h-10 items-center rounded-xl bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                {tr('Xong')}
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </fieldset>
  );
}
