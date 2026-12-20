import { useState } from 'react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import ModalDialog from '../../components/ModalDialog';
import { ChevronDown } from 'lucide-react';
import { SUMMARY_LETTER_OPTIONS, validateSummaryInputs } from '../../utils/gradeScale';

function SubjectForm({
  hienFormThem,
  dangSuaId,
  tenMon,
  tinChi,
  hocKy,
  gradeInputMode = 'thanh_phan',
  tongKetDiem10 = '',
  tongKetDiem4 = '',
  tongKetDiemChu = '',
  tichLuy = '',
  tinhVaoGpa = true,
  nguonDiem = 'thanh_phan',
  hasComponents = false,
  scaleId = '8_level',
  customTiers = null,
  onTenMonChange,
  onTinChiChange,
  onHocKyChange,
  onGradeInputModeChange,
  onTongKetDiem10Change,
  onTongKetDiem4Change,
  onTongKetDiemChuChange,
  onTichLuyChange,
  onTinhVaoGpaChange,
  onNguonDiemChange,
  onSubmit,
  onCancel,
  saving = false,
}) {
  useLanguage();
  const [optionsOpen, setOptionsOpen] = useState(false);

  if (!hienFormThem) return null;

  const isSummaryMode = gradeInputMode === 'tong_ket';
  const hasAnySummary =
    String(tongKetDiem10 ?? '').trim() !== '' ||
    String(tongKetDiem4 ?? '').trim() !== '' ||
    String(tongKetDiemChu ?? '').trim() !== '';

  const summaryCheck = isSummaryMode
    ? validateSummaryInputs(
        { diem10: tongKetDiem10, diem4: tongKetDiem4, diemChu: tongKetDiemChu },
        scaleId,
        customTiers
      )
    : { valid: true };

  function handleFormSubmit(e) {
    e.preventDefault();
    if (isSummaryMode && !summaryCheck.valid) return;
    onSubmit(e);
  }

  return (
    <ModalDialog
      open={hienFormThem}
      onClose={onCancel}
      busy={saving}
      protectUnsaved
      title={dangSuaId ? tr('Cập nhật môn học') : tr('Thêm môn')}
    >
      <form onSubmit={handleFormSubmit} className="space-y-4">
        <div>
          <label htmlFor="subject-name" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
            {tr('Tên môn')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
          </label>
          <input
            id="subject-name"
            type="text"
            maxLength={100}
            value={tenMon}
            onChange={(e) => onTenMonChange(e.target.value)}
            placeholder={tr('VD: Toán cao cấp')}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 transition-shadow focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="subject-credits" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Tín chỉ')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
            </label>
            <input
              id="subject-credits"
              type="number"
              value={tinChi}
              onChange={(e) => onTinChiChange(e.target.value)}
              min="1"
              max="20"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 transition-shadow focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
              required
            />
          </div>
          <div>
            <label htmlFor="subject-semester" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Học kỳ')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
            </label>
            <input
              id="subject-semester"
              type="text"
              maxLength={100}
              value={hocKy}
              onChange={(e) => onHocKyChange(e.target.value)}
              placeholder="VD: HK1 2025-2026"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 transition-shadow focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
              required
            />
          </div>
        </div>

        {/* Nút mở/đóng phần nhập điểm tổng kết */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={isSummaryMode}
            onClick={() => onGradeInputModeChange?.(isSummaryMode ? 'thanh_phan' : 'tong_ket')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
          >
            <span>{isSummaryMode ? tr('Ẩn điểm tổng kết') : tr('Nhập điểm tổng kết')}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isSummaryMode ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>

          {!tinhVaoGpa && (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
              {tr('Không tính GPA')}
            </span>
          )}
        </div>

        {isSummaryMode && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-900/40">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr('Nhập các điểm trường đã công bố')}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="summary-score-10" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr('Hệ 10')}
                </label>
                <input
                  id="summary-score-10"
                  type="number"
                  step="0.01"
                  value={tongKetDiem10}
                  onChange={(e) => onTongKetDiem10Change?.(e.target.value)}
                  placeholder="VD: 8.0"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="summary-score-4" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr('Hệ 4')}
                </label>
                <input
                  id="summary-score-4"
                  type="number"
                  step="0.01"
                  value={tongKetDiem4}
                  onChange={(e) => onTongKetDiem4Change?.(e.target.value)}
                  placeholder="VD: 3.5"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="summary-score-letter" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr('Điểm chữ')}
                </label>
                <input
                  id="summary-score-letter"
                  list="summary-letter-options"
                  maxLength={4}
                  value={tongKetDiemChu}
                  onChange={(e) => onTongKetDiemChuChange?.(e.target.value.toUpperCase())}
                  placeholder="VD: B+"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <datalist id="summary-letter-options">
                  {SUMMARY_LETTER_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </div>
            </div>

            {dangSuaId && hasComponents && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/70 px-3 py-2 text-xs dark:border-indigo-800 dark:bg-indigo-950/30">
                <span className="font-medium text-indigo-900 dark:text-indigo-200">
                  {tr('Tính GPA từ:')}
                </span>
                <div className="inline-flex rounded-lg border border-indigo-200 bg-white p-0.5 dark:border-indigo-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => onNguonDiemChange?.('tong_ket')}
                    className={`rounded-md px-2 py-0.5 font-semibold ${nguonDiem === 'tong_ket' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                  >
                    {tr('Điểm tổng kết')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNguonDiemChange?.('thanh_phan')}
                    className={`rounded-md px-2 py-0.5 font-semibold ${nguonDiem !== 'tong_ket' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                  >
                    {tr('Điểm thành phần')}
                  </button>
                </div>
              </div>
            )}

            {!summaryCheck.valid && (hasAnySummary || !dangSuaId || nguonDiem === 'tong_ket') && (
              <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                {tr(summaryCheck.error)}
              </p>
            )}
          </div>
        )}

        {/* Tùy chọn (Tính vào GPA & Tích lũy) */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-900/30">
          <button
            type="button"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <span>{tr('Tùy chọn')}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${optionsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>

          {optionsOpen && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-3 text-xs dark:border-slate-700">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={Boolean(tinhVaoGpa)}
                  onChange={(e) => onTinhVaoGpaChange?.(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span>{tr('Tính vào GPA')}</span>
              </label>

              <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span>{tr('Tích lũy:')}</span>
                <select
                  aria-label={tr('Trạng thái tích lũy')}
                  value={tichLuy === true ? 'true' : tichLuy === false ? 'false' : ''}
                  onChange={(e) => onTichLuyChange?.(e.target.value === 'true' ? true : e.target.value === 'false' ? false : '')}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">{tr('Tự động theo kết quả')}</option>
                  <option value="true">{tr('Đã tích lũy')}</option>
                  <option value="false">{tr('Chưa tích lũy')}</option>
                </select>
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <p className="text-xs text-slate-400 dark:text-slate-500">
            <span aria-hidden="true" className="text-rose-500">*</span> {tr('Bắt buộc')}
          </p>
          <button
            type="submit"
            disabled={saving || (isSummaryMode && !summaryCheck.valid)}
            aria-busy={saving}
            className="min-h-11 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {dangSuaId ? tr('Cập nhật') : tr('Lưu môn học')}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

export default SubjectForm;
