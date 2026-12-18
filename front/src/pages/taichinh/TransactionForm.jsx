import { Cpu, AlertTriangle } from 'lucide-react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import MoneyInput from '../../components/MoneyInput';
import CategorySelect from '../../components/CategorySelect';

function TransactionForm({
  hienFormGD,
  loai,
  danhMuc,
  soTien,
  moTa,
  ngayGiaoDich,
  onLoaiChange,
  onDanhMucChange,
  onSoTienChange,
  onMoTaChange,
  onNgayGiaoDichChange,
  onSubmit,
  dangLuu = false,
  editing = false,
  inModal = false,
  submitLabel = '',
  formId = undefined,
  error = '',
  categoryNotice = '',
  amountWarning = '',
  dateWarning = '',
  edgePrediction = null,
  edgeCategoryLabel = '',
  onApplyEdgePrediction = null,
  quickPresets = [],
  onApplyQuickPreset = null,
}) {
  useLanguage();
  if (!hienFormGD) return null;

  const showEdge = Boolean(
    edgePrediction
    && edgeCategoryLabel
    && edgePrediction.confidence >= 0.42
    && edgePrediction.label !== danhMuc
  );
  const effectiveSubmitLabel = submitLabel || (editing ? tr('Lưu thay đổi') : tr('Lưu'));

  const innerContent = (
    <>
      {!inModal && (
        <h3 className="font-display font-semibold text-slate-800 dark:text-slate-200 mb-3">
          {editing ? tr('Sửa giao dịch') : tr('Thêm giao dịch mới')}
        </h3>
      )}
      {!editing && !inModal && quickPresets.length > 0 && typeof onApplyQuickPreset === 'function' && (
        <div className="mb-4 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{tr('Điền nhanh:')}</span>
          {quickPresets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              disabled={dangLuu}
              onClick={() => onApplyQuickPreset(preset)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {preset.label}
            </button>
          ))}
        </div>
      )}
      <form id={formId} onSubmit={onSubmit} className="space-y-4">
        <fieldset disabled={dangLuu} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-3">
              <label htmlFor="finance-type" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Loại")}</label>
              <select
                id="finance-type"
                value={loai}
                onChange={(e) => onLoaiChange(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
              >
                <option value="chi">{tr("Chi tiêu")}</option>
                <option value="thu">{tr("Thu nhập")}</option>
              </select>
            </div>
            <div className="lg:col-span-5">
              <label htmlFor="finance-category" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Danh mục")}</label>
              <CategorySelect id="finance-category" loai={loai} value={danhMuc} onChange={onDanhMucChange} className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"/>
              {categoryNotice && (
                <p role="status" className="mt-1 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr(categoryNotice)}</span>
                </p>
              )}
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label htmlFor="finance-amount" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Số tiền")}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" /></label>
              <MoneyInput
                id="finance-amount"
                value={soTien}
                onValueChange={onSoTienChange}
                suffix={tr("đ")}
                placeholder={tr("Ví dụ: 50 000")}
                className={`w-full bg-white dark:bg-slate-800 border text-slate-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30 ${
                  amountWarning ? 'border-amber-400 dark:border-amber-600' : 'border-slate-200 dark:border-slate-700'
                }`}
                required
              />
              {amountWarning && (
                <p className="mt-1 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr(amountWarning)}</span>
                </p>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-7">
              <label htmlFor="finance-desc" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Mô tả")}</label>
              <input
                id="finance-desc"
                type="text"
                value={moTa}
                onChange={(e) => onMoTaChange(e.target.value)}
                placeholder={tr("Mua sách, tiền điện...")}
                maxLength={1000}
                className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30"
              />
              {showEdge && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/80 bg-indigo-50/70 px-3 py-1.5 text-xs text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:text-indigo-200">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
                    <span>{tr("Gợi ý danh mục:")}</span>
                    <strong className="font-semibold">{edgeCategoryLabel}</strong>
                  </div>
                  {onApplyEdgePrediction && (
                    <button
                      type="button"
                      onClick={onApplyEdgePrediction}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                    >
                      {tr("Áp dụng")}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="md:col-span-5">
              <label htmlFor="finance-date" className="block text-sm font-medium text-slate-600 dark:text-slate-400 mb-1.5">{tr("Ngày giao dịch")}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" /></label>
              <input
                id="finance-date"
                type="date"
                value={ngayGiaoDich}
                onChange={(e) => onNgayGiaoDichChange(e.target.value)}
                min="1000-01-01"
                max="9999-12-31"
                required
                className={`w-full bg-white dark:bg-slate-800 border text-slate-900 dark:text-white rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ink-500/30 transition-shadow ${
                  dateWarning ? 'border-amber-400 dark:border-amber-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              />
              {dateWarning && (
                <p className="mt-1 flex items-start gap-1 text-xs text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr(dateWarning)}</span>
                </p>
              )}
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{tr(error)}</p>}
          {!inModal && (
            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="bg-emerald-600 text-white px-6 py-2.5 rounded-xl font-medium hover:bg-emerald-700 transition-colors"
              >
                {dangLuu ? tr('Đang lưu…') : effectiveSubmitLabel}
              </button>
            </div>
          )}
        </fieldset>
      </form>
    </>
  );

  if (inModal) return innerContent;

  return (
    <div className="p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800">
      {innerContent}
    </div>
  );
}

export default TransactionForm;
