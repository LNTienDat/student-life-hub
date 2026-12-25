import { useId, useState } from 'react';
import { Edit2, Trash2, ChevronDown, AlertTriangle } from 'lucide-react';
import { t as tr, getLocale } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { resolveSubjectGrade, SUMMARY_LETTER_OPTIONS, summaryInputForScale, validateSummaryInputs } from '../../utils/gradeScale';

export default function SubjectCard({
  mon,
  expanded = false,
  onToggleExpand,
  scaleId = '9_level',
  customTiers = null,
  displayMode = '10',
  onSubmitSummary,
  saving = false,
  onEditSubject,
  onDeleteSubject,
}) {
  useLanguage();
  const [editing, setEditing] = useState(false);
  const [inputScale, setInputScale] = useState('10');
  const [inputValue, setInputValue] = useState('');
  const id = useId();
  const resolved = resolveSubjectGrade(mon, scaleId, customTiers);
  const hasOfficialGrade = resolved.hasOfficialAny;
  const hasScore = resolved.sourceMode === 'tong_ket' || (resolved.sourceMode === 'thanh_phan' && resolved.compComplete);
  const isLegacyReference = !hasOfficialGrade && resolved.sourceMode === 'thanh_phan' && resolved.compComplete;
  const locale = getLocale();
  const formatScore = (value) => value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const shownScore = displayMode === 'letter' ? resolved.diemChu : displayMode === '4' ? resolved.diem4 : resolved.diem10;
  const shownSource = displayMode === 'letter' ? resolved.sourceLetter : displayMode === '4' ? resolved.source4 : resolved.source10;
  const scoreLabel = hasScore && shownScore !== null
    ? displayMode === 'letter' ? shownScore : `${formatScore(shownScore)} / ${displayMode}`
    : displayMode === '10' && resolved.diem4 !== null
      ? tr('Chưa có điểm hệ 10')
      : resolved.offLetter || tr('Chưa có điểm tổng kết');
  const scoreClass = !hasScore
    ? 'text-slate-500 dark:text-slate-400'
    : resolved.quaMon === false
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-emerald-600 dark:text-emerald-400';
  const validation = validateSummaryInputs(summaryInputForScale(inputValue, inputScale), scaleId, customTiers);

  function beginEdit() {
    const nextScale = mon.tongKetDiem10 != null ? '10' : mon.tongKetDiem4 != null ? '4' : 'letter';
    setInputScale(nextScale);
    setInputValue(mon.tongKetDiem10 != null ? String(mon.tongKetDiem10) : mon.tongKetDiem4 != null ? String(mon.tongKetDiem4) : mon.tongKetDiemChu || '');
    setEditing(true);
    if (!expanded) onToggleExpand?.();
  }

  async function save(e) {
    e.preventDefault();
    if (!validation.valid) return;
    const saved = await onSubmitSummary?.(mon, {
      tongKetDiem10: inputScale === '10' ? validation.tongKetDiem10 : mon.tongKetDiem10 ?? null,
      tongKetDiem4: inputScale === '4' ? validation.tongKetDiem4 : mon.tongKetDiem4 ?? null,
      tongKetDiemChu: inputScale === 'letter' ? validation.tongKetDiemChu : mon.tongKetDiemChu ?? null,
      nguonDiem: 'tong_ket',
    });
    if (saved !== false) setEditing(false);
  }

  return (
    <article className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700/60 dark:bg-slate-800">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="grid min-w-0 flex-1 gap-1 sm:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1.2fr)] sm:items-center sm:gap-4">
          <h3 className="break-words font-display text-sm font-semibold text-slate-900 dark:text-white">{mon.ten}</h3>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{mon.tinChi} {tr('tín chỉ')}</span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <strong className={`font-semibold tabular-nums ${scoreClass}`}>{scoreLabel}</strong>
            {hasScore && shownScore !== null && shownSource === 'converted' && (
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">· {tr('Quy đổi theo LifeHub')}</span>
            )}
            {isLegacyReference && <span className="text-slate-500 dark:text-slate-400">· {tr('Từ điểm cũ')}</span>}
            {!resolved.includedInGpa && <span className="text-slate-500 dark:text-slate-400">· {tr('Không tính GPA')}</span>}
            {resolved.conflicts.length > 0 && <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3 w-3" aria-hidden="true" />{tr('Kiểm tra')}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={beginEdit}
            className="inline-flex min-h-9 items-center rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/60"
          >
            {hasOfficialGrade ? tr('Sửa điểm') : tr('Nhập điểm')}
          </button>
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={expanded ? tr('Ẩn tùy chọn môn {0}', mon.ten) : tr('Hiện tùy chọn môn {0}', mon.ten)}
            onClick={() => onToggleExpand?.()}
            className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <span>{tr('Tùy chọn')}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      {(editing || expanded) && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700/60">
          {editing && (
            <form onSubmit={save} className="space-y-2.5 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/50">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor={`${id}-scale`}>
                  {tr('Thang điểm')}
                  <select id={`${id}-scale`} disabled={saving} value={inputScale} onChange={(e) => { setInputScale(e.target.value); setInputValue(''); }} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                    <option value="10">{tr('Hệ 10')}</option><option value="4">{tr('Hệ 4')}</option><option value="letter">{tr('Điểm chữ')}</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor={`${id}-grade`}>
                  {tr('Điểm tổng kết')} ({inputScale === '10' ? tr('Hệ 10') : inputScale === '4' ? tr('Hệ 4') : tr('Điểm chữ')})
                  {inputScale === 'letter' ? <select id={`${id}-grade`} disabled={saving} value={inputValue} onChange={(e) => setInputValue(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white"><option value="">{tr('Chọn điểm chữ')}</option>{SUMMARY_LETTER_OPTIONS.map((grade) => <option key={grade} value={grade}>{grade}</option>)}</select>
                    : <input id={`${id}-grade`} disabled={saving} type="number" min="0" max={inputScale === '10' ? 10 : 4} step="any" value={inputValue} onChange={(e) => setInputValue(e.target.value)} placeholder={inputScale === '10' ? '0–10' : '0–4'} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />}
                </label>
              </div>
              {!validation.valid && <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">{tr(validation.error)}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" disabled={saving} onClick={() => setEditing(false)} className="min-h-9 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700">{tr('Hủy')}</button>
                <button type="submit" disabled={saving || !validation.valid} className="min-h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{tr('Lưu điểm')}</button>
              </div>
            </form>
          )}

          {expanded && !editing && (
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={saving} onClick={() => onEditSubject?.(mon)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"><Edit2 className="h-3.5 w-3.5" aria-hidden="true" />{tr('Sửa môn')}</button>
              <button type="button" disabled={saving} onClick={() => onDeleteSubject?.(mon)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{tr('Xóa môn')}</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
