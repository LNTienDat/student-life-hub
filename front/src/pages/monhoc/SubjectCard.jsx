import { useState } from 'react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Edit2, Trash2, Plus, Calculator, ChevronDown, AlertTriangle, FileCheck2 } from 'lucide-react';
import {
  toGpa4,
  convertInputTo10,
  resolveSubjectGrade,
  LETTER_GRADE_OPTIONS,
} from '../../utils/gradeScale';

const GRADE_LABEL_CHIPS = ['Chuyên cần', 'Quá trình', 'Giữa kỳ', 'Thực hành', 'Cuối kỳ', 'Tổng kết'];
const WEIGHT_CHIPS = [10, 20, 30, 50, 70, 100];

function SubjectCard({
  mon,
  expanded = false,
  onToggleExpand,
  scaleId = '8_level',
  customTiers = null,
  hideSemester = false,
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
  const [gradeScale, setGradeScale] = useState(() => (dangSuaDiemId ? '10' : defaultInputScale));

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
          ? `${resolved.diem4.toFixed(1)}/4`
          : (resolved.diemChu || tr('Chưa quy đổi hệ 4')))
      : (resolved.diem10 !== null
          ? `${resolved.diem10.toFixed(2)}/10`
          : tr('Chưa có điểm hệ 10'));

  const statusLabel = !hasScore
    ? ''
    : resolved.sourceMode === 'tong_ket'
      ? (resolved.quaMon === true ? tr('Đạt') : resolved.quaMon === false ? tr('Chưa đạt') : (resolved.diemChu || tr('Tổng kết')))
      : totalWeight > 100 + 1e-8
        ? tr('Vượt 100%')
        : complete
          ? (resolved.quaMon ? tr('Đạt') : tr('Chưa đạt'))
          : tr('Tạm tính ({0}%)', totalWeight);

  const scoreColorClass = !hasScore
    ? 'text-slate-400 dark:text-slate-500'
    : (resolved.sourceMode === 'thanh_phan' && totalWeight > 100 + 1e-8) || resolved.quaMon === false
      ? 'text-rose-600 dark:text-rose-400'
      : resolved.quaMon === true && (resolved.sourceMode === 'tong_ket' || complete)
        ? 'text-emerald-600 dark:text-emerald-400'
        : 'text-amber-600 dark:text-amber-400';

  const activeScaleSourceTag = !hasScore
    ? ''
    : resolved.sourceMode === 'thanh_phan'
      ? (displayMode === '4' ? `${tr('Tạm tính từ thành phần')} · ${tr('Quy đổi theo cấu hình')}` : tr('Tạm tính từ thành phần'))
      : displayMode === '4'
        ? (resolved.source4 === 'official'
            ? tr('Trường công bố')
            : resolved.source4 === 'converted'
              ? tr('Quy đổi theo cấu hình')
              : resolved.unmappedLetter
                ? tr('Chưa có ánh xạ hệ 4')
                : '')
        : (resolved.source10 === 'official' ? tr('Trường công bố') : tr('Thiếu điểm hệ 10'));

  return (
    <div className="bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 flex flex-col hover:shadow-md transition-shadow">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => onToggleExpand?.()}
        className="flex w-full items-start justify-between gap-2 text-left rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink-500"
      >
        <div className="min-w-0 flex-1">
          <div className="sm:min-h-[3rem]">
            <h3
              className="font-display font-bold text-slate-900 dark:text-white text-base leading-6 line-clamp-2"
              title={mon.ten}
            >
              {mon.ten}
            </h3>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <span className="font-medium text-slate-500 dark:text-slate-400">
              {mon.tinChi} {tr('tín chỉ')}
            </span>
            {!hideSemester && mon.hocKy && (
              <>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <span className="truncate text-slate-500 dark:text-slate-400">{mon.hocKy}</span>
              </>
            )}
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className={`font-bold tabular-nums ${scoreColorClass}`}>
              {scoreSummaryText}
            </span>
          </div>
        </div>
        <ChevronDown
          className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700/60 flex flex-col space-y-3">
          {hasScore && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`font-semibold ${scoreColorClass}`}>
                  {statusLabel}
                  {displayMode === '4' && resolved.diemChu && resolved.diemChu !== statusLabel ? ` · ${resolved.diemChu}` : ''}
                </span>
                {resolved.tichLuy === true && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    {tr('Tích lũy')}
                  </span>
                )}
                {!resolved.includedInGpa && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {tr('Không tính GPA')}
                  </span>
                )}
              </div>
              {activeScaleSourceTag && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700/70 dark:text-slate-300">
                  {activeScaleSourceTag}
                </span>
              )}
            </div>
          )}

          {resolved.conflicts.length > 0 && (
            <div role="status" className="rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Cần đối chiếu với cấu hình quy đổi:')}</span>
              </div>
              {resolved.conflicts.map((msg, idx) => (
                <p key={idx}>{msg}</p>
              ))}
            </div>
          )}

          {resolved.hasOfficialAny && resolved.hasComponents && typeof onSwitchGradeSource === 'function' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/60 px-2.5 py-2 text-[11px] dark:border-indigo-800 dark:bg-indigo-950/30">
              <span className="font-medium text-indigo-900 dark:text-indigo-200">{tr('Nguồn tính GPA:')}</span>
              <div className="inline-flex rounded-lg border border-indigo-200 bg-white p-0.5 dark:border-indigo-700 dark:bg-slate-800">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onSwitchGradeSource(mon, 'tong_ket')}
                  className={`rounded-md px-2 py-0.5 font-semibold ${resolved.sourceMode === 'tong_ket' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  {tr('Trường công bố')}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onSwitchGradeSource(mon, 'thanh_phan')}
                  className={`rounded-md px-2 py-0.5 font-semibold ${resolved.sourceMode === 'thanh_phan' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                >
                  {tr('Tạm tính từ thành phần')}
                </button>
              </div>
            </div>
          )}

          {resolved.hasOfficialAny && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 dark:border-slate-700/60 dark:bg-slate-900/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <FileCheck2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  {tr('Kết quả trường công bố')}
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onEditSummary?.(mon)}
                  className="text-[11px] font-semibold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {tr('Sửa điểm tổng kết')}
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-white px-2 py-1.5 dark:bg-slate-800">
                  <span className="block text-[10px] text-slate-400">{tr('Hệ 10')}</span>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {resolved.off10 !== null ? resolved.off10.toFixed(2) : tr('Chưa có')}
                  </strong>
                </div>
                <div className="rounded-lg bg-white px-2 py-1.5 dark:bg-slate-800">
                  <span className="block text-[10px] text-slate-400">{tr('Hệ 4')}</span>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {resolved.off4 !== null
                      ? resolved.off4.toFixed(2)
                      : resolved.diem4 !== null && resolved.sourceMode === 'tong_ket'
                        ? `${resolved.diem4.toFixed(1)}*`
                        : '—'}
                  </strong>
                </div>
                <div className="rounded-lg bg-white px-2 py-1.5 dark:bg-slate-800">
                  <span className="block text-[10px] text-slate-400">{tr('Điểm chữ')}</span>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {resolved.offLetter || (resolved.sourceMode === 'tong_ket' && resolved.diemChu ? `${resolved.diemChu}*` : '—')}
                  </strong>
                </div>
              </div>
            </div>
          )}

          {/* Bảng 3 cột điểm thành phần: Loại điểm · Trọng số · Điểm */}
          <div>
            {mon.diems && mon.diems.length > 0 && (
              <table className="w-full text-xs border-collapse mb-3">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-400 dark:border-slate-700 dark:text-slate-500">
                    <th className="pb-1.5 text-left font-medium">{tr('Loại điểm')}</th>
                    <th className="pb-1.5 text-right font-medium w-16">{tr('Trọng số')}</th>
                    <th className="pb-1.5 text-right font-medium w-14">{tr('Điểm')}</th>
                    <th className="pb-1.5 w-14"><span className="sr-only">{tr('Thao tác')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {mon.diems.map((d) => (
                    <tr key={d.id} className="group">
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
                          title={tr("Sửa điểm này")}
                          aria-label={tr("Sửa điểm {0} môn {1}", d.loaiDanhGia, mon.ten)}
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          disabled={saving}
                          type="button"
                          onClick={() => onDeleteGrade(mon, d)}
                          className="h-7 w-7 inline-flex items-center justify-center text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          title={tr("Xóa điểm này")}
                          aria-label={tr("Xóa điểm {0} môn {1}", d.loaiDanhGia, mon.ten)}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Footer: Thêm điểm hoặc Form nhập điểm */}
          <div className={mon.diems && mon.diems.length > 0 ? 'border-t border-slate-100 dark:border-slate-700/50 pt-3' : ''}>
        {isEditingGradeForThisSubject ? (
          <form
            onSubmit={(e) => onSubmitGrade(e, mon.id, isConvertedValid ? converted10 : NaN)}
            className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                {dangSuaDiemId ? (
                  <span>{tr("✏️ Sửa: ")}<strong className="text-ink-600 dark:text-ink-400 font-bold">{loaiDanhGia}</strong></span>
                ) : (
                  tr('+ Thêm cột điểm')
                )}
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                {[
                  { id: '10', label: 'Hệ 10' },
                  { id: '4', label: 'Hệ 4' },
                  { id: 'letter', label: 'Chữ' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleGradeScaleSwitch(opt.id)}
                    className={`rounded-md px-2 py-0.5 font-medium transition-colors ${gradeScale === opt.id ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'}`}
                  >
                    {tr(opt.label)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1">
              {GRADE_LABEL_CHIPS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onLoaiDanhGiaChange(label)}
                  className={`rounded-md border px-2 py-0.5 text-[11px] transition-colors ${loaiDanhGia === label ? 'border-indigo-500 bg-indigo-50 font-semibold text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
                >
                  {tr(label)}
                </button>
              ))}
            </div>

            <input
              disabled={saving}
              type="text"
              placeholder={tr("Loại điểm (VD: Giữa kỳ)")}
              aria-label={tr("Loại đánh giá")}
              value={loaiDanhGia}
              onChange={(e) => onLoaiDanhGiaChange(e.target.value)}
              className="w-full min-w-0 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
              required
            />
            <div className="flex gap-2">
              {gradeScale === 'letter' ? (
                <select
                  disabled={saving}
                  value={String(diemSo || '').toUpperCase()}
                  onChange={(e) => onDiemSoChange(e.target.value)}
                  aria-label={tr("Điểm chữ")}
                  className="w-full min-w-0 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
                  required
                >
                  <option value="">{tr("Chọn điểm chữ")}</option>
                  {LETTER_GRADE_OPTIONS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              ) : (
                <input
                  disabled={saving}
                  type="number"
                  step="0.01"
                  placeholder={gradeScale === '4' ? tr('Điểm (0–4)') : tr('Điểm (0–10)')}
                  aria-label={tr("Điểm số")}
                  value={diemSo}
                  onChange={(e) => onDiemSoChange(e.target.value)}
                  min="0"
                  max={gradeScale === '4' ? '4' : '10'}
                  className="w-full min-w-0 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
                  required
                />
              )}
              <input
                disabled={saving}
                type="number"
                placeholder={tr("Trọng số (%)")}
                aria-label={tr("Trọng số phần trăm")}
                value={trongSo}
                onChange={(e) => onTrongSoChange(e.target.value)}
                min="0.01"
                step="0.01"
                max={maxWeight}
                className="w-full min-w-0 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
                required
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {WEIGHT_CHIPS.filter((w) => w <= maxWeight + 1e-8).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onTrongSoChange(String(w))}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  {w}%
                </button>
              ))}
              {maxWeight > 0 && !WEIGHT_CHIPS.includes(maxWeight) && (
                <button
                  type="button"
                  onClick={() => onTrongSoChange(String(maxWeight))}
                  className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  {tr("Còn lại ({0}%)", maxWeight)}
                </button>
              )}
            </div>

            {gradeScale !== '10' && isConvertedValid && (
              <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                {tr("Quy đổi chuẩn lưu bảng điểm:")} {converted10} / 10
              </p>
            )}

            <p className="text-xs text-slate-500">{tr("Tối đa ")}{maxWeight}{tr("% cho cột điểm này.")}</p>
            <div className="flex gap-2 mt-1">
              <button
                disabled={saving}
                type="button"
                onClick={onCloseGradeForm}
                className="flex-1 py-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors font-medium text-xs"
              >{tr("Hủy")}</button>
              <button
                disabled={saving || !isConvertedValid}
                type="submit"
                aria-busy={saving}
                className="flex-1 text-white bg-ink-600 hover:bg-ink-700 dark:bg-ink-500 dark:hover:bg-ink-400 py-1.5 rounded-lg font-medium text-xs transition-colors disabled:opacity-50"
              >
                {dangSuaDiemId ? tr('Cập nhật điểm') : tr('Lưu điểm')}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              {maxWeight > 0 && (
                <button
                  disabled={saving}
                  onClick={() => { setGradeScale(defaultInputScale); onOpenAddGrade(mon.id); }}
                  aria-label={tr("Thêm điểm cho môn {0}", mon.ten)}
                  className="text-ink-600 dark:text-ink-300 text-xs font-medium hover:text-ink-800 dark:hover:text-ink-200 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />{tr("Thêm điểm")}
                </button>
              )}
              {resolved.sourceMode !== 'tong_ket' && totalWeight > 0 && totalWeight < 100 - 1e-8 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onOpenPredict?.(mon)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-300"
                >
                  <Calculator className="w-3.5 h-3.5" />{tr("Dự đoán")}
                </button>
              )}
              {!resolved.hasOfficialAny && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onEditSummary?.(mon)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-300"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />{tr("Nhập tổng kết")}
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <button
                disabled={saving}
                onClick={() => onEditSubject(mon)}
                className="min-h-9 min-w-9 inline-flex items-center justify-center text-slate-400 hover:text-ink-600 dark:hover:text-ink-300 transition-colors"
                title={tr("Sửa môn học")}
                aria-label={tr("Sửa môn học {0}", mon.ten)}
              >
                <Edit2 className="w-4 h-4" />
              </button>
              <button
                disabled={saving}
                onClick={() => onDeleteSubject(mon)}
                className="min-h-9 min-w-9 inline-flex items-center justify-center text-slate-400 hover:text-rose-500 transition-colors"
                title={tr("Xóa môn học")}
                aria-label={tr("Xóa môn học {0}", mon.ten)}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
          </div>
        </div>
      )}
    </div>
  );
}

export default SubjectCard;
