import { useState } from 'react';
import { t as tr, getLocale } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Edit2, Trash2, Plus, Calculator, ChevronDown, AlertTriangle, FileCheck2 } from 'lucide-react';
import {
  toGpa4,
  convertInputTo10,
  resolveSubjectGrade,
  LETTER_GRADE_OPTIONS,
} from '../../utils/gradeScale';

const GRADE_LABEL_CHIPS = ['Chuyên cần', 'Quá trình', 'Giữa kỳ', 'Thực hành', 'Cuối kỳ', 'Tổng kết'];

function SubjectCard({
  mon,
  expanded = false,
  onToggleExpand,
  scaleId = '8_level',
  customTiers = null,
  displayMode = '10',
  defaultInputScale = '10',
  monThemDiemId,
  dangSuaDiemId,
  loaiDanhGia,
  diemSo,
  trongSo,
  onOpenAddGrade,
  onOpenEditGrade,
  onCloseGradeForm,
  onLoaiDanhGiaChange,
  onDiemSoChange,
  onTrongSoChange,
  onSubmitGrade,
  onOpenPredict,
  onEditSummary,
  onSwitchGradeSource,
  saving = false,
  onDeleteGrade,
  onEditSubject,
  onDeleteSubject,
}) {
  useLanguage();
  const locale = getLocale();
  const [gradeScale, setGradeScale] = useState(() => (dangSuaDiemId ? '10' : defaultInputScale));
  const [conflictOpen, setConflictOpen] = useState(false);

  const resolved = resolveSubjectGrade(mon, scaleId, customTiers);
  const hasScore = resolved.sourceMode !== 'none';
  const totalWeight = resolved.totalWeight;
  const complete = resolved.compComplete;
  const maxWeight = Math.max(
    0,
    Math.round(
      (100 -
        (mon.diems || [])
          .filter((item) => item.id !== dangSuaDiemId)
          .reduce((sum, item) => sum + Number(item.trongSo), 0)) *
        100
    ) / 100
  );
  const isEditingGradeForThisSubject = monThemDiemId === mon.id;

  const converted10 = convertInputTo10(diemSo, gradeScale, scaleId, customTiers);
  const isConvertedValid = Number.isFinite(converted10);
  const parsedWeight = Number(String(trongSo ?? '').replace(',', '.'));
  const isWeightOver = String(trongSo ?? '').trim() !== '' && Number.isFinite(parsedWeight) && parsedWeight > maxWeight + 1e-8;
  const isWeightInvalid = String(trongSo ?? '').trim() !== '' && (!Number.isFinite(parsedWeight) || parsedWeight <= 0);

  const formatScore = (val, digits = 2) =>
    val.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  function handleGradeScaleSwitch(nextScale) {
    setGradeScale(nextScale);
    if (nextScale === 'letter') {
      const cur10 = convertInputTo10(diemSo, gradeScale, scaleId, customTiers);
      onDiemSoChange(Number.isFinite(cur10) ? resolveSubjectGrade({ tongKetDiem10: cur10, nguonDiem: 'tong_ket' }, scaleId, customTiers).diemChu || 'B+' : 'B+');
    } else if (nextScale === '4') {
      const cur10 = convertInputTo10(diemSo, gradeScale, scaleId, customTiers);
      onDiemSoChange(Number.isFinite(cur10) ? String(toGpa4(cur10, scaleId, customTiers)) : '');
    } else {
      const cur10 = convertInputTo10(diemSo, gradeScale, scaleId, customTiers);
      onDiemSoChange(Number.isFinite(cur10) ? String(cur10) : '');
    }
  }

  const scoreSummaryText = !hasScore
    ? tr('Chưa có điểm')
    : displayMode === '4'
      ? (resolved.diem4 !== null
          ? `${formatScore(resolved.diem4, 2)} / 4`
          : (resolved.diemChu || tr('Chưa có điểm hệ 4')))
      : (resolved.diem10 !== null
          ? `${formatScore(resolved.diem10, 2)} / 10`
          : tr('Chưa có điểm hệ 10'));

  const contextLabel = !hasScore
    ? ''
    : resolved.sourceMode === 'tong_ket'
      ? tr('Tổng kết')
      : totalWeight > 100 + 1e-8
        ? tr('Vượt 100%')
        : complete
          ? tr('Đủ 100%')
          : tr('Tạm tính ({0}%)', totalWeight);

  const scoreColorClass = !hasScore
    ? 'text-slate-400 dark:text-slate-500'
    : (resolved.sourceMode === 'thanh_phan' && totalWeight > 100 + 1e-8) || resolved.quaMon === false
      ? 'text-rose-600 dark:text-rose-400'
      : resolved.quaMon === true && (resolved.sourceMode === 'tong_ket' || complete)
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-amber-600 dark:text-amber-400';

  const canEnterMoreGrades = resolved.sourceMode !== 'tong_ket' && maxWeight > 0 && !complete;
  const primaryActionIsEnter = !hasScore || canEnterMoreGrades;

  function handlePrimaryAction() {
    if (primaryActionIsEnter) {
      setGradeScale(defaultInputScale);
      onOpenAddGrade(mon.id);
    } else {
      onToggleExpand?.();
    }
  }

  const datalistId = `grade-labels-${mon.id}`;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition-shadow hover:shadow-md dark:border-slate-700/60 dark:bg-slate-800">
      {/* Một dòng cho mỗi môn (2 dòng trên mobile 375px) */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1.2fr)] sm:items-center sm:gap-4">
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => onToggleExpand?.()}
            className="text-left font-display text-sm sm:text-[15px] font-semibold text-slate-900 hover:text-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-500 dark:text-white dark:hover:text-blue-400 break-words"
          >
            {mon.ten}
          </button>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:mt-0 sm:contents">
            <span className="whitespace-nowrap font-medium text-slate-500 dark:text-slate-400">
              {mon.tinChi} {tr('tín chỉ')}
            </span>

            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className={`font-semibold tabular-nums ${scoreColorClass}`}>
                {scoreSummaryText}
              </span>
              {contextLabel && (
                <span className="text-slate-500 dark:text-slate-400">
                  · {contextLabel}
                </span>
              )}
              {!resolved.includedInGpa && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                  {tr('Không tính GPA')}
                </span>
              )}
              {resolved.conflicts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setConflictOpen((v) => !v);
                    if (!expanded) onToggleExpand?.();
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{tr('Kiểm tra quy đổi')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          {primaryActionIsEnter ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={handlePrimaryAction}
                aria-label={tr('Nhập điểm cho môn {0}', mon.ten)}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 dark:hover:bg-blue-900/60"
              >
                <span>{tr('Nhập điểm')}</span>
              </button>
              {hasScore && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={tr('Xem chi tiết điểm môn {0}', mon.ten)}
                  onClick={() => onToggleExpand?.()}
                  className="inline-flex min-h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={handlePrimaryAction}
              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <span>{expanded ? tr('Ẩn điểm') : tr('Xem điểm')}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700/60 flex flex-col space-y-3">
          {resolved.conflicts.length > 0 && (conflictOpen || resolved.conflicts.length > 0) && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200 space-y-1">
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('Chênh lệch với bảng quy đổi:')}</span>
                </span>
              </div>
              {resolved.conflicts.map((msg, idx) => (
                <p key={idx}>{msg}</p>
              ))}
            </div>
          )}

          {resolved.hasOfficialAny && resolved.hasComponents && typeof onSwitchGradeSource === 'function' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-800 dark:bg-indigo-950/30">
              <span className="font-medium text-indigo-900 dark:text-indigo-200">{tr('Tính GPA từ:')}</span>
              <div className="inline-flex rounded-lg border border-indigo-200 bg-white p-0.5 dark:border-indigo-700 dark:bg-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onSwitchGradeSource(mon, 'tong_ket')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${resolved.sourceMode === 'tong_ket' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  {tr('Điểm tổng kết')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onSwitchGradeSource(mon, 'thanh_phan')}
                  className={`rounded-md px-2.5 py-1 font-semibold ${resolved.sourceMode === 'thanh_phan' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  {tr('Điểm thành phần')}
                </button>
              </div>
            </div>
          )}

          {resolved.hasOfficialAny && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-700/60 dark:bg-slate-900/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <FileCheck2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  {tr('Điểm tổng kết trường công bố')}
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onEditSummary?.(mon)}
                  className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {tr('Sửa điểm tổng kết')}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-white px-2 py-1.5 dark:bg-slate-800">
                  <span className="block text-[11px] text-slate-400">{tr('Hệ 10')}</span>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {resolved.off10 !== null ? formatScore(resolved.off10, 2) : '—'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white px-2 py-1.5 dark:bg-slate-800">
                  <span className="block text-[11px] text-slate-400">{tr('Hệ 4')}</span>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {resolved.off4 !== null
                      ? formatScore(resolved.off4, 2)
                      : resolved.diem4 !== null && resolved.sourceMode === 'tong_ket'
                        ? `${formatScore(resolved.diem4, 1)}*`
                        : '—'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white px-2 py-1.5 dark:bg-slate-800">
                  <span className="block text-[11px] text-slate-400">{tr('Điểm chữ')}</span>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {resolved.offLetter || (resolved.sourceMode === 'tong_ket' && resolved.diemChu ? `${resolved.diemChu}*` : '—')}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Bảng điểm thành phần */}
          {mon.diems && mon.diems.length > 0 && (
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-400 dark:border-slate-700 dark:text-slate-500">
                  <th className="pb-1.5 text-left font-medium">{tr('Khoản điểm')}</th>
                  <th className="pb-1.5 text-right font-medium w-24">{tr('Tỷ lệ')}</th>
                  <th className="pb-1.5 text-right font-medium w-16">{tr('Điểm')}</th>
                  <th className="pb-1.5 w-16"><span className="sr-only">{tr('Thao tác')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                {mon.diems.map((d) => (
                  <tr key={d.id}>
                    <td className="py-1.5 pr-2 font-medium text-slate-700 dark:text-slate-200 break-words">
                      {d.loaiDanhGia}
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                      {d.trongSo}%
                    </td>
                    <td className="py-1.5 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                      {displayMode === '4' ? toGpa4(d.diem, scaleId, customTiers).toFixed(1) : d.diem}
                    </td>
                    <td className="py-1 pl-1.5 text-right whitespace-nowrap">
                      <button
                        disabled={saving}
                        type="button"
                        onClick={() => { setGradeScale('10'); onOpenEditGrade(mon.id, d); }}
                        className="h-7 w-7 inline-flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-blue-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                        title={tr('Sửa điểm')}
                        aria-label={tr('Sửa điểm {0} môn {1}', d.loaiDanhGia, mon.ten)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        disabled={saving}
                        type="button"
                        onClick={() => onDeleteGrade(mon, d)}
                        className="h-7 w-7 inline-flex items-center justify-center text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        title={tr('Xóa điểm')}
                        aria-label={tr('Xóa điểm {0} môn {1}', d.loaiDanhGia, mon.ten)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {/* Form nhập điểm thành phần (3 ô + 2 nút) */}
          {isEditingGradeForThisSubject ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (isWeightOver || isWeightInvalid || !isConvertedValid) return;
                onSubmitGrade(e, mon.id, converted10);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/50 space-y-2.5"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <div>
                  <label htmlFor={`grade-label-${mon.id}`} className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tr('Khoản điểm')}
                  </label>
                  <input
                    id={`grade-label-${mon.id}`}
                    list={datalistId}
                    disabled={saving}
                    type="text"
                    placeholder={tr('VD: Giữa kỳ')}
                    value={loaiDanhGia}
                    onChange={(e) => onLoaiDanhGiaChange(e.target.value)}
                    className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                    required
                  />
                  <datalist id={datalistId}>
                    {GRADE_LABEL_CHIPS.map((label) => (
                      <option key={label} value={tr(label)} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <label htmlFor={`grade-score-${mon.id}`} className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {gradeScale === '10' ? tr('Điểm (hệ 10)') : gradeScale === '4' ? tr('Điểm (hệ 4)') : tr('Điểm chữ')}
                    </label>
                    <select
                      aria-label={tr('Hệ điểm nhập')}
                      value={gradeScale}
                      onChange={(e) => handleGradeScaleSwitch(e.target.value)}
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <option value="10">{tr('Hệ 10')}</option>
                      <option value="4">{tr('Hệ 4')}</option>
                      <option value="letter">{tr('Điểm chữ')}</option>
                    </select>
                  </div>
                  {gradeScale === 'letter' ? (
                    <select
                      id={`grade-score-${mon.id}`}
                      disabled={saving}
                      value={String(diemSo || '').toUpperCase()}
                      onChange={(e) => onDiemSoChange(e.target.value)}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                      required
                    >
                      <option value="">{tr('Chọn điểm chữ')}</option>
                      {LETTER_GRADE_OPTIONS.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  ) : (
                    <input
                      id={`grade-score-${mon.id}`}
                      disabled={saving}
                      type="number"
                      step="0.01"
                      placeholder={gradeScale === '4' ? '0–4' : '0–10'}
                      value={diemSo}
                      onChange={(e) => onDiemSoChange(e.target.value)}
                      min="0"
                      max={gradeScale === '4' ? '4' : '10'}
                      className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                      required
                    />
                  )}
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between gap-1">
                    <label htmlFor={`grade-weight-${mon.id}`} className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {tr('Tỷ lệ trong điểm môn')}
                    </label>
                    {maxWeight > 0 && (
                      <button
                        type="button"
                        onClick={() => onTrongSoChange(String(maxWeight))}
                        className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {tr('Dùng {0}% còn lại', maxWeight)}
                      </button>
                    )}
                  </div>
                  <input
                    id={`grade-weight-${mon.id}`}
                    disabled={saving}
                    type="number"
                    placeholder="%"
                    value={trongSo}
                    onChange={(e) => onTrongSoChange(e.target.value)}
                    min="0.01"
                    step="0.01"
                    className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                    required
                  />
                </div>
              </div>

              {gradeScale !== '10' && isConvertedValid && (
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-300">
                  {tr('Quy đổi sang hệ 10:')} {converted10} / 10
                </p>
              )}

              {isWeightOver && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {tr('Tổng tỷ lệ vượt quá 100% (tối đa còn lại {0}%).', maxWeight)}
                </p>
              )}
              {isWeightInvalid && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {tr('Tỷ lệ phải lớn hơn 0%.')}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  disabled={saving}
                  type="button"
                  onClick={onCloseGradeForm}
                  className="min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  {tr('Hủy')}
                </button>
                <button
                  disabled={saving || !isConvertedValid || isWeightOver || isWeightInvalid}
                  type="submit"
                  aria-busy={saving}
                  className="min-h-9 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {tr('Lưu điểm')}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                {maxWeight > 0 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => { setGradeScale(defaultInputScale); onOpenAddGrade(mon.id); }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Thêm điểm')}</span>
                  </button>
                )}
                {resolved.sourceMode !== 'tong_ket' && totalWeight > 0 && totalWeight < 100 - 1e-8 && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onOpenPredict?.(mon)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-300"
                  >
                    <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Dự đoán điểm cần đạt')}</span>
                  </button>
                )}
                {!resolved.hasOfficialAny && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onEditSummary?.(mon)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:underline dark:text-slate-300"
                  >
                    <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Nhập tổng kết')}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onEditSubject(mon)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  title={tr('Sửa môn học')}
                  aria-label={tr('Sửa môn học {0}', mon.ten)}
                >
                  <Edit2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onDeleteSubject(mon)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                  title={tr('Xóa môn học')}
                  aria-label={tr('Xóa môn học {0}', mon.ten)}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default SubjectCard;
