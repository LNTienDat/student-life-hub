import { useState } from 'react';
import ModalDialog from '../../components/ModalDialog';
import MoneyInput from '../../components/MoneyInput';
import CategorySelect from '../../components/CategorySelect';
import useLanguage from '../../hooks/useLanguage';
import { t as tr } from '../../i18n/language';
import { createTransactionTemplate } from './transactionTemplates';

export default function TransactionTemplateModal({
  open,
  initialValue = null,
  onClose,
  onSave,
}) {
  useLanguage();
  const [loai, setLoai] = useState(initialValue?.loai === 'thu' ? 'thu' : 'chi');
  const [danhMuc, setDanhMuc] = useState(initialValue?.danhMuc || 'an_uong');
  const [soTien, setSoTien] = useState(initialValue?.soTien ? String(initialValue.soTien) : '');
  const [moTa, setMoTa] = useState(initialValue?.moTa || '');
  const [error, setError] = useState('');

  if (!open) return null;

  function handleLoaiChange(nextLoai) {
    setLoai(nextLoai);
    setDanhMuc(nextLoai === 'thu' ? 'khac' : 'an_uong');
    setError('');
  }

  function handleSubmit(event) {
    event.preventDefault();
    try {
      const created = createTransactionTemplate({ moTa, soTien, loai, danhMuc });
      onSave?.(created);
    } catch (err) {
      setError(err?.message || 'Chưa lưu được mẫu giao dịch.');
    }
  }

  return (
    <ModalDialog open={open} onClose={onClose} protectUnsaved title="Lưu mẫu ghi nhanh">
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {tr('Mẫu ghi nhớ loại, danh mục, số tiền và tên để bạn chọn lại chỉ bằng một chạm.')}
        </p>

        <div>
          <label htmlFor="tpl-name" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
            {tr('Tên mẫu')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
          </label>
          <input
            id="tpl-name"
            type="text"
            value={moTa}
            maxLength={100}
            required
            placeholder={tr('Ví dụ: Ăn, Đổ xăng, Cà phê')}
            onChange={(e) => { setMoTa(e.target.value); setError(''); }}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="tpl-type" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Loại')}
            </label>
            <select
              id="tpl-type"
              value={loai}
              onChange={(e) => handleLoaiChange(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="chi">{tr('Chi tiêu')}</option>
              <option value="thu">{tr('Thu nhập')}</option>
            </select>
          </div>

          <div>
            <label htmlFor="tpl-category" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Danh mục')}
            </label>
            <CategorySelect
              id="tpl-category"
              loai={loai}
              value={danhMuc}
              onChange={(v) => { setDanhMuc(v); setError(''); }}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label htmlFor="tpl-amount" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
            {tr('Số tiền')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
          </label>
          <MoneyInput
            id="tpl-amount"
            value={soTien}
            required
            suffix={tr('đ')}
            placeholder={tr('Ví dụ: 30 000')}
            onValueChange={(v) => { setSoTien(v); setError(''); }}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{tr(error)}</p>}

        <div className="flex flex-wrap justify-end pt-2">
          <button
            type="submit"
            className="min-h-10 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {tr('Lưu mẫu')}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
