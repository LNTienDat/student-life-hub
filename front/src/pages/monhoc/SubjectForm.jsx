import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import ModalDialog from '../../components/ModalDialog';
import { SUMMARY_LETTER_OPTIONS, validateSummaryInputs } from '../../utils/gradeScale';

export default function SubjectForm({
  hienFormThem,
  dangSuaId,
  tenMon,
  tinChi,
  hocKy,
  tongKetDiem10 = '',
  tongKetDiem4 = '',
  tongKetDiemChu = '',
  tichLuy = '',
  tinhVaoGpa = true,
  scaleId = '8_level',
  customTiers = null,
  onTenMonChange,
  onTinChiChange,
  onHocKyChange,
  onTongKetDiem10Change,
  onTongKetDiem4Change,
  onTongKetDiemChuChange,
  onTichLuyChange,
  onTinhVaoGpaChange,
  onSubmit,
  onCancel,
  saving = false,
}) {
  useLanguage();
  const [optionsOpen, setOptionsOpen] = useState(false);
  if (!hienFormThem) return null;

  const hasAnyScore = [tongKetDiem10, tongKetDiem4, tongKetDiemChu].some((value) => String(value ?? '').trim() !== '');
  const check = hasAnyScore
    ? validateSummaryInputs({ diem10: tongKetDiem10, diem4: tongKetDiem4, diemChu: tongKetDiemChu }, scaleId, customTiers)
    : { valid: true };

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
          <legend className="px-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{tr('Điểm tổng kết')} <span className="text-xs font-normal text-slate-500">({tr('Tùy chọn')})</span></legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-summary-10">
              {tr('Hệ 10')}
              <input id="subject-summary-10" type="number" min="0" max="10" step="0.01" value={tongKetDiem10} onChange={(event) => onTongKetDiem10Change(event.target.value)} placeholder="0–10" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-summary-4">
              {tr('Hệ 4')}
              <input id="subject-summary-4" type="number" min="0" max="4" step="0.01" value={tongKetDiem4} onChange={(event) => onTongKetDiem4Change(event.target.value)} placeholder="0–4" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            </label>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300" htmlFor="subject-summary-letter">
              {tr('Điểm chữ')}
              <input id="subject-summary-letter" list="subject-summary-letters" maxLength={4} value={tongKetDiemChu} onChange={(event) => onTongKetDiemChuChange(event.target.value.toUpperCase())} placeholder="VD: B+" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm uppercase text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              <datalist id="subject-summary-letters">{SUMMARY_LETTER_OPTIONS.map((value) => <option key={value} value={value} />)}</datalist>
            </label>
          </div>
          {!check.valid && <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">{tr(check.error)}</p>}
          {!hasAnyScore && <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Bạn có thể lưu môn trước rồi nhập điểm tổng kết sau.')}</p>}
        </fieldset>

        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900/30">
          <button type="button" aria-expanded={optionsOpen} onClick={() => setOptionsOpen((value) => !value)} className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span>{tr('Tùy chọn')}</span><ChevronDown className={`h-3.5 w-3.5 transition-transform ${optionsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {optionsOpen && <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 text-xs dark:border-slate-700">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-200"><input type="checkbox" checked={Boolean(tinhVaoGpa)} onChange={(event) => onTinhVaoGpaChange(event.target.checked)} className="h-4 w-4 rounded accent-blue-600" /><span>{tr('Tính vào GPA')}</span></label>
            <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300"><span>{tr('Tích lũy:')}</span><select aria-label={tr('Trạng thái tích lũy')} value={tichLuy === true ? 'true' : tichLuy === false ? 'false' : ''} onChange={(event) => onTichLuyChange(event.target.value === 'true' ? true : event.target.value === 'false' ? false : '')} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"><option value="">{tr('Tự động theo kết quả')}</option><option value="true">{tr('Đã tích lũy')}</option><option value="false">{tr('Chưa tích lũy')}</option></select></label>
          </div>}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-400 dark:text-slate-500"><span className="text-rose-500">*</span> {tr('Bắt buộc')}</p>
          <button type="submit" disabled={saving || !check.valid} aria-busy={saving} className="min-h-11 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{dangSuaId ? tr('Cập nhật') : tr('Lưu môn')}</button>
        </div>
      </form>
    </ModalDialog>
  );
}
