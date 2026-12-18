import { useState } from 'react';
import { Bell, Calendar, CheckCircle2, Clock, Edit2, ExternalLink, FileText, MapPin, Moon } from 'lucide-react';
import ModalDialog from './ModalDialog';
import ChecklistEditor from './ChecklistEditor';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import { REMIND_OPTIONS, decodeDeadlineMeta } from '../utils/deadlineMeta';
import { formatDeadlineDate, deadlineCountdown } from '../pages/deadline/deadlineDate';

export default function DeadlineDetailModal({
  item,
  open,
  onClose,
  onUpdateChecklist,
  onUpdateRemindMinutes,
  onUpdateExamRoom,
  onSnoozeTonight,
  onEdit,
  onToggleDone,
  saving = false,
}) {
  useLanguage();
  const [nowTs] = useState(() => Date.now());
  const [roomDraft, setRoomDraft] = useState('');
  if (!item) return null;

  const meta = decodeDeadlineMeta(item.moTa);
  const completed = item.trangThai === 'hoan_thanh';
  const checklist = Array.isArray(item.checklist) ? item.checklist : [];
  const snoozed = meta.snoozeUntil && new Date(meta.snoozeUntil).getTime() > nowTs;

  return (
    <ModalDialog open={open} onClose={onClose} title={item.tieuDe} wide>
      <div className="space-y-4">
        {/* Tóm tắt hạn chót & loại công việc */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {meta.isExam && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('Lịch thi')}
            </span>
          )}
          {meta.isExam && meta.examRoom && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 border border-rose-200 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('Phòng')} {meta.examRoom}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {formatDeadlineDate(item.hanChot)}{meta.isExam && meta.examEndTime ? ` – ${meta.examEndTime}` : ''}
          </span>
          {!completed && (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
              {tr(deadlineCountdown(item.hanChot, nowTs))}
            </span>
          )}
        </div>

        {meta.isExam && !meta.examRoom && !completed && typeof onUpdateExamRoom === 'function' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!roomDraft.trim()) return;
              onUpdateExamRoom(item, roomDraft.trim());
              setRoomDraft('');
            }}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200/80 bg-rose-50/50 px-3 py-2 text-xs dark:border-rose-800/60 dark:bg-rose-950/20"
          >
            <MapPin className="h-4 w-4 text-rose-600 dark:text-rose-300 shrink-0" aria-hidden="true" />
            <input
              type="text"
              maxLength={60}
              value={roomDraft}
              onChange={(e) => setRoomDraft(e.target.value)}
              placeholder={tr('Bổ sung phòng thi (VD: B203)')}
              aria-label={tr('Bổ sung phòng thi')}
              className="min-w-[160px] flex-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-rose-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={saving || !roomDraft.trim()}
              className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {tr('Lưu phòng')}
            </button>
          </form>
        )}

        {/* Link đề bài & Link nộp bài */}
        {(meta.briefUrl || meta.submitUrl) && (
          <div className="flex flex-wrap gap-2">
            {meta.briefUrl && (
              <a
                href={meta.briefUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <span>{tr('Mở link đề bài')}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              </a>
            )}
            {meta.submitUrl && (
              <a
                href={meta.submitUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <span>{tr('Mở trang nộp bài')}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {meta.note && (
          <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-900/50 dark:text-slate-200">
            {meta.note}
          </p>
        )}

        {/* Các bước thực hiện */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-700 dark:bg-slate-900/40">
          <ChecklistEditor
            items={checklist}
            disabled={saving}
            onChange={(next) => onUpdateChecklist?.(item, next)}
          />
        </div>

        {/* Tùy chọn nhắc nhở */}
        {!completed && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <Bell className="h-4 w-4 text-amber-500" aria-hidden="true" />
              <span>{tr('Nhắc trước:')}</span>
              <select
                value={meta.remindMinutes ? String(meta.remindMinutes) : ''}
                disabled={saving}
                onChange={(e) => onUpdateRemindMinutes?.(item, e.target.value ? Number(e.target.value) : null)}
                className="min-h-9 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-800 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
              >
                {REMIND_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{tr(opt.label)}</option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => onSnoozeTonight?.(item)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                snoozed
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{snoozed ? tr('Đã hẹn nhắc tối nay (20:00)') : tr('Nhắc lại tối nay')}</span>
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-700">
          <button
            type="button"
            disabled={saving}
            onClick={() => onEdit?.(item)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Sửa thông tin')}</span>
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => onToggleDone?.(item)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white ${
              completed ? 'bg-slate-600 hover:bg-slate-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>{completed ? tr('Mở lại công việc') : tr('Đánh dấu hoàn thành')}</span>
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
