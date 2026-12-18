import { useEffect, useState } from 'react';
import { Settings2 } from 'lucide-react';
import { useFinanceCategories } from '../context/FinanceCategoryContext';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import { categoryDisplayName } from '../utils/categoryDisplayName';
import CategoryManagerModal from './CategoryManagerModal';

export default function CategorySelect({
  loai = 'chi',
  value,
  onChange,
  id,
  name,
  className = '',
  label = 'Danh mục',
  disabled = false,
}) {
  useLanguage();
  const { categories, loaded, error, retry } = useFinanceCategories();
  const [manageOpen, setManageOpen] = useState(false);

  const choices = categories.filter((item) => item.loai === loai && !item.daAn);

  useEffect(() => {
    if (!loaded || manageOpen) return;
    const visible = categories.filter((item) => item.loai === loai && !item.daAn);
    if (!visible.some((item) => item.ma === value)) {
      if (value !== '') onChange('');
    }
  }, [loaded, manageOpen, categories, loai, value, onChange]);

  return (
    <>
      <div className="flex min-w-0 items-center gap-1">
        <select
          required
          id={id}
          name={name}
          value={value}
          aria-label={tr(label)}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className={className + ' min-w-0 w-full flex-1'}
        >
          {(!choices.length || !choices.some((item) => item.ma === value)) && (
            <option value="" disabled>
              {loaded ? tr('Chọn hoặc thêm danh mục') : tr('Đang tải danh mục…')}
            </option>
          )}
          {choices.map((item) => (
            <option key={item.ma} value={item.ma}>
              {categoryDisplayName(item)}
            </option>
          ))}
        </select>
        <button
          type="button"
          title={tr('Quản lý danh mục')}
          aria-label={tr('Quản lý danh mục ') + (loai === 'chi' ? tr('chi tiêu') : tr('thu nhập'))}
          disabled={disabled}
          onClick={(e) => {
            e.preventDefault();
            setManageOpen(true);
          }}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-medium text-ink-600 hover:bg-ink-50 disabled:opacity-50 dark:text-ink-300 dark:hover:bg-slate-700"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          <span>{tr('Quản lý')}</span>
        </button>
      </div>
      {error && (
        <p className="mt-1 text-xs text-rose-600">
          {tr(error)}{' '}
          <button type="button" onClick={retry} className="underline">
            {tr('Thử lại')}
          </button>
        </p>
      )}

      <CategoryManagerModal
        key={loai}
        open={manageOpen}
        onClose={() => setManageOpen(false)}
        initialLoai={loai}
        onCreated={(created) => {
          if (created?.ma) onChange(created.ma);
        }}
        onDeleted={(deleted) => {
          if (deleted?.ma === value) onChange('khac');
        }}
      />
    </>
  );
}
