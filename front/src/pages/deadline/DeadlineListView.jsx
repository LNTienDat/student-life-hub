import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { AlertTriangle, CheckCircle2, Circle, Clock, Edit2, ExternalLink, FileText, Trash2 } from 'lucide-react';
import { badgeUuTien } from './deadlineUtils';
import { useEffect, useRef, useState } from 'react';
import { formatDeadlineDate, deadlineCountdown } from './deadlineDate';
import { completionCountdown } from './completionTime';
import { getDeadlineAlert } from '../dashboard/todayUtils';
import { decodeDeadlineMeta } from '../../utils/deadlineMeta';

const actionStyle = 'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 transition-colors disabled:opacity-50';

function DeadlineRow({ item, completed = false, onHoanThanh, onOpenDetail, onSua, onXoa, disabled, now, autoDelete, highlighted = false }) {
  useLanguage();
  const countdownWarning = !completed && Boolean(getDeadlineAlert(item, now));
  const meta = decodeDeadlineMeta(item.moTa);
  const checklist = Array.isArray(item.checklist) ? item.checklist : [];
  const doneSteps = checklist.filter((s) => s.done).length;
  if (completed) return <article id={`deadline-${item.id}`} className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg py-3 transition-[background-color,box-shadow] duration-300 ${highlighted ? 'bg-amber-50/70 ring-1 ring-amber-400/80 dark:bg-amber-950/25 dark:ring-amber-400/70' : ''}`}>
    <button type="button" disabled={disabled} onClick={()=>onHoanThanh(item.id,true)} aria-label={tr("Đánh dấu chưa hoàn thành: {0}", item.tieuDe)} title={tr("Hoàn tác")} className={actionStyle+' shrink-0 text-emerald-500 hover:bg-emerald-50 dark:hover:bg-slate-700'}><CheckCircle2 className="h-5 w-5"/></button>
    <h3 className="min-w-0 flex-1 break-words [overflow-wrap:anywhere] text-sm font-semibold text-slate-500 line-through dark:text-slate-400">{item.tieuDe}</h3>
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300"><Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />{formatDeadlineDate(item.hanChot)}</span>
      {autoDelete&&<span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-200">{tr(completionCountdown(item,now))}</span>}
      <button type="button" disabled={disabled} onClick={()=>onXoa(item)} title={tr("Xóa")} aria-label={tr("Xóa deadline: {0}", item.tieuDe)} className={actionStyle+' shrink-0 hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/20'}><Trash2 className="h-4 w-4"/></button>
    </div>
  </article>;
  return <article id={`deadline-${item.id}`} className={`grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1 rounded-xl border px-3 py-2 transition-[background-color,box-shadow] duration-300 sm:flex sm:items-center sm:gap-3 ${highlighted ? 'bg-amber-50/70 ring-1 ring-amber-400/80 dark:bg-amber-950/25 dark:ring-amber-400/70' : ''} ${completed
    ? 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/50'
    : 'border-slate-200 bg-white shadow-sm dark:border-slate-700/60 dark:bg-slate-800'}`}>
    <button type="button" disabled={disabled} onClick={() => onHoanThanh(item.id, completed)}
      title={completed ? tr('Hoàn tác') : tr('Đánh dấu hoàn thành')}
      aria-label={`${completed ? 'Đánh dấu chưa hoàn thành' : 'Đánh dấu hoàn thành'}: ${item.tieuDe}`}
      className={actionStyle + ' shrink-0 hover:bg-emerald-50 dark:hover:bg-slate-700'}>
      {completed ? <CheckCircle2 className="h-5 w-5 text-emerald-500" />
        : <Circle className="h-6 w-6 text-slate-300 hover:text-emerald-500 dark:text-slate-500" />}
    </button>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {meta.isExam && (
          <span className="rounded-md bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
            {tr('Lịch thi')}
          </span>
        )}
        {meta.isExam && meta.examRoom && (
          <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
            {tr('Phòng')} {meta.examRoom}
          </span>
        )}
        <button
          type="button"
          onClick={() => onOpenDetail?.(item)}
          className={'min-w-0 text-left break-words [overflow-wrap:anywhere] text-sm font-semibold hover:text-violet-600 dark:hover:text-violet-300 ' + (completed ? 'text-slate-500 line-through dark:text-slate-400' : 'text-slate-900 dark:text-white')}
        >
          {item.tieuDe}
        </button>
      </div>
      {(checklist.length > 0 || meta.briefUrl || meta.submitUrl) && (
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
          {checklist.length > 0 && (
            <span className="text-slate-500 dark:text-slate-400">
              {tr('{0}/{1} bước', doneSteps, checklist.length)}
            </span>
          )}
          {meta.briefUrl && (
            <a
              href={meta.briefUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              <FileText className="h-3 w-3" aria-hidden="true" />
              {tr('Đề bài')}
            </a>
          )}
          {meta.submitUrl && (
            <a
              href={meta.submitUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              {tr('Nộp bài')}
            </a>
          )}
        </div>
      )}
    </div>
    <div className="col-span-2 flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-2 sm:ml-2">
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"><Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />{formatDeadlineDate(item.hanChot)}</span>
      {!completed&&<span className={`min-w-[6.5rem] rounded-full px-2 py-0.5 text-center text-[11px] font-medium ${countdownWarning ? badgeUuTien('cao') : 'border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-600 dark:bg-slate-900/40 dark:text-slate-300'}`}>{tr(deadlineCountdown(item.hanChot,now))}</span>}
      <div className="flex shrink-0">
      {!completed && <button type="button" disabled={disabled} onClick={() => onSua(item)} title={tr("Sửa")} aria-label={tr("Sửa deadline: {0}", item.tieuDe)}
        className={actionStyle + ' hover:bg-slate-100 hover:text-ink-600 dark:hover:bg-slate-700 dark:hover:text-ink-300'}><Edit2 className="h-4 w-4" /></button>}
      <button type="button" disabled={disabled} onClick={() => onXoa(item)} title={tr("Xóa")} aria-label={tr("Xóa deadline: {0}", item.tieuDe)}
        className={actionStyle + ' hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-900/20'}><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  </article>;
}

export default function DeadlineListView({ dangDienHanh = [], daHoanThanh = [], onHoanThanh, onOpenDetail, onSua, onXoa, autoDelete = false, disabled = false, emptyMessage = 'Không còn công việc cần hoàn thành.', highlightedId = null, highlightRequestKey = '' }) {
  useLanguage();
  const [now,setNow]=useState(Date.now);
  const completedDetailsRef = useRef(null);
  const highlightedCompleted = daHoanThanh.find((item) => String(item.id) === String(highlightedId));
  useEffect(() => {
    if (highlightedCompleted && completedDetailsRef.current) completedDetailsRef.current.open = true;
  }, [highlightRequestKey, highlightedCompleted]);
  useEffect(()=>{const refresh=()=>setNow(Date.now());const timer=setInterval(refresh,60000);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh);};},[]);
  const actions = { onHoanThanh, onOpenDetail, onSua, onXoa, disabled, now, autoDelete, highlightedId };
  return <div className="space-y-3.5">
    <section aria-label={tr("Công việc cần hoàn thành")}>
      <h2 className="mb-2.5 flex items-center gap-2 font-display text-lg font-semibold text-slate-800 dark:text-slate-200"><AlertTriangle className="h-5 w-5 text-amber-500" />{tr("Cần hoàn thành (")}{dangDienHanh.length})</h2>
      {dangDienHanh.length ? <div className="grid gap-2">{dangDienHanh.map(item => <DeadlineRow key={item.id} item={item} highlighted={String(item.id) === String(highlightedId)} {...actions} />)}</div>
        : <p className="rounded-xl border border-slate-200 bg-white px-4 py-5 text-sm text-slate-500 dark:border-slate-700/60 dark:bg-slate-800">{tr(emptyMessage)}</p>}
    </section>
    <section aria-label={tr("Công việc đã hoàn thành")}><details ref={completedDetailsRef} className="rounded-xl border border-slate-200 bg-white px-3 py-1 dark:border-slate-700 dark:bg-slate-800">
      <summary className="min-h-11 cursor-pointer py-2 text-base font-semibold text-slate-600 dark:text-slate-300">{tr("Đã hoàn thành (")}{daHoanThanh.length})</summary>
      <div className="divide-y divide-slate-100 dark:divide-slate-700">{daHoanThanh.map(item => <DeadlineRow key={item.id} item={item} completed highlighted={String(item.id) === String(highlightedId)} {...actions} />)}
        {!daHoanThanh.length && <p className="text-sm text-slate-500">{tr("Chưa có việc đã hoàn thành.")}</p>}
      </div>
    </details></section>
  </div>;
}
