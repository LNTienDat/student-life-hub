import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import ModalDialog from '../../components/ModalDialog';
import { SUMMARY_LETTER_OPTIONS, summaryInputForScale, validateSummaryInputs } from '../../utils/gradeScale';

export default function SubjectForm({
  hienFormThem,
  dangSuaId,
  tenMon,
  tinChi,
  hocKy,
  gradeInputScale = '10',
  gradeInputValue = '',
  scaleId = '9_level',
  customTiers = null,
  onTenMonChange,
  onTinChiChange,
  onHocKyChange,
  onGradeInputScaleChange,
  onGradeInputValueChange,
  onSubmit,
  onCancel,
  saving = false,
}) {
  useLanguage();
  if (!hienFormThem) return null;

  const check = validateSummaryInputs(summaryInputForScale(gradeInputValue, gradeInputScale), scaleId, customTiers);

  return (
    <ModalDialog open={hienFormThem} onClose={onCancel} busy={saving} protectUnsaved title={dangSuaId ? tr('Sửa môn') : tr('Thêm môn')}>
      <form onSubmit={(event) => { event.preventDefault(); if (check.valid) onSubmit(event); }} className="space-y-4">
        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-name">
          {tr('Tên môn')} <span className="text-rose-500">*</span>
          <input id="subject-name" type="text" maxLength={100} required value={tenMon} onChange={(event) => onTenMonChange(event.target.value)} placeholder={tr('VD: Toán cao cấp')} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white" />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-credits">
            {tr('Tín chỉ')} <span className="text-rose-500">*</span>
            <input id="subject-credits" type="number" min="1" max="20" required value={tinChi} onChange={(event) => onTinChiChange(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white" />
          </label>
          <label className="block text-sm font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-semester">
            {tr('Học kỳ')} <span className="text-rose-500">*</span>
            <input id="subject-semester" type="text" maxLength={100} required value={hocKy} onChange={(event) => onHocKyChange(event.target.value)} placeholder="VD: HK1 2025-2026" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white" />
          </label>
        </div>

        <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/40">
          <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{tr('Điểm tổng kết')} <span className="text-rose-500">*</span></legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-summary-scale">
              {tr('Thang điểm')}
              <select id="subject-summary-scale" value={gradeInputScale} onChange={(event) => onGradeInputScaleChange(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                <option value="10">{tr('Hệ 10')}</option>
                <option value="4">{tr('Hệ 4')}</option>
                <option value="letter">{tr('Điểm chữ')}</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-summary-value">
              {tr('Điểm tổng kết')} ({gradeInputScale === '10' ? tr('Hệ 10') : gradeInputScale === '4' ? tr('Hệ 4') : tr('Điểm chữ')})
              {gradeInputScale === 'letter' ? (
                <select id="subject-summary-value" value={gradeInputValue} onChange={(event) => onGradeInputValueChange(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value="">{tr('Chọn điểm chữ')}</option>
                  {SUMMARY_LETTER_OPTIONS.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              ) : (
                <input id="subject-summary-value" type="number" min="0" max={gradeInputScale === '10' ? 10 : 4} step="any" value={gradeInputValue} onChange={(event) => onGradeInputValueChange(event.target.value)} placeholder={gradeInputScale === '10' ? '0–10' : '0–4'} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              )}
              {gradeInputScale === '10' && <span className="mt-1 block font-normal text-slate-500">{tr('Điểm chữ và hệ 4 được quy đổi theo bảng điểm LifeHub.')}</span>}
              {gradeInputScale === 'letter' && <span className="mt-1 block font-normal text-slate-500">{tr('Không suy đoán điểm hệ 10 từ điểm chữ.')}</span>}
              {gradeInputScale === '4' && <span className="mt-1 block font-normal text-slate-500">{tr('Không suy đoán điểm hệ 10; hệ 4 là điểm GPA được nhập.')}</span>}
            </label>
          </div>
          {!check.valid && <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">{tr(check.error)}</p>}
        </fieldset>

        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-400 dark:text-slate-500"><span className="text-rose-500">*</span> {tr('Bắt buộc')}</p>
          <button type="submit" disabled={saving || !check.valid} aria-busy={saving} className="min-h-11 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{dangSuaId ? tr('Cập nhật') : tr('Lưu môn')}</button>
        </div>
      </form>
    </ModalDialog>
  );
}
