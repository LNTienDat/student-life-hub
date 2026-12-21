import { useRef, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useFinanceCategories } from '../context/FinanceCategoryContext';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import { categoryDisplayName } from '../utils/categoryDisplayName';
import ModalDialog from './ModalDialog';

const inputStyle =
  'mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white';

/**
 * Shared category management modal (list, add, rename, delete with impact summary).
 * Supports optional Chi/Thu type switching when launched from outside a transaction form.
 */
export default function CategoryManagerModal({
  open,
  onClose,
  initialLoai = 'chi',
  allowSwitchType = false,
  onCreated = null,
  onDeleted = null,
}) {
  useLanguage();
  const {
    categories,
    addCategory,
    getDeleteImpact,
    removeCategory,
    renameCategory,
  } = useFinanceCategories();

  const [selectedLoai, setSelectedLoai] = useState(() => (initialLoai === 'thu' ? 'thu' : 'chi'));
  const [mode, setMode] = useState('manage'); // 'manage' | 'add' | 'rename' | 'delete'
  const [target, setTarget] = useState(null);
  const [impact, setImpact] = useState({ transactionsCount: 0, budgetsCount: 0, templatesCount: 0 });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lock = useRef(false);
  const activeLoai = allowSwitchType ? selectedLoai : (initialLoai === 'thu' ? 'thu' : 'chi');
  const options = categories.filter((item) => item.loai === activeLoai && !item.daAn);

  function resetToManage() {
    setMode('manage');
    setTarget(null);
    setMessage('');
  }

  function handleClose() {
    if (busy) return;
    resetToManage();
    onClose?.();
  }

  function openMode(next, item = null) {
    setMessage('');
    setTarget(item);
    setMode(next);
  }

  async function openDeleteConfirm(item) {
    if (lock.current || !item) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const info = await getDeleteImpact(item.ma, item.loai);
      setImpact(info);
      setTarget(item);
      setMode('delete');
    } catch (e) {
      setMessage(e.response?.data?.message || 'Chưa kiểm tra được tác động xóa danh mục.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function runAction(request, done) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await request();
      done?.(result);
    } catch (e) {
      setMessage(e.response?.data?.message || 'Chưa cập nhật được danh mục.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    event.stopPropagation();
    const ten = new FormData(event.currentTarget).get('ten');
    runAction(
      () => (mode === 'rename' ? renameCategory(target.ma, ten, target.loai) : addCategory(activeLoai, ten)),
      (result) => {
        if (mode === 'add') onCreated?.(result);
        resetToManage();
      }
    );
  }

  const title = mode === 'manage'
    ? 'Quản lý danh mục'
    : mode === 'rename'
      ? 'Đổi tên danh mục'
      : mode === 'delete'
        ? tr('Xóa danh mục {0}?', target?.ten || '')
        : activeLoai === 'chi'
          ? 'Thêm danh mục chi tiêu'
          : 'Thêm danh mục thu nhập';

  const typeLabel = activeLoai === 'thu' ? tr('Thu nhập') : tr('Chi tiêu');

  return (
    <ModalDialog open={open} title={title} busy={busy} onClose={handleClose}>
      {mode === 'manage' ? (
        <>
          {allowSwitchType && (
            <div
              role="group"
              aria-label={tr('Loại danh mục')}
              className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 text-sm dark:border-slate-700 dark:bg-slate-900/50"
            >
              {[
                ['chi', tr('Chi tiêu')],
                ['thu', tr('Thu nhập')],
              ].map(([code, text]) => {
                const active = activeLoai === code;
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={busy}
                    aria-pressed={active}
                    onClick={() => {
                      setSelectedLoai(code);
                      setMessage('');
                    }}
                    className={`min-h-10 rounded-lg px-3 font-medium transition-colors ${
                      active
                        ? 'bg-white text-ink-600 shadow-xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>
          )}
          <p className="mb-3 text-sm text-slate-500 dark:text-slate-300">
            {tr('Thêm, đổi tên hoặc xóa danh mục. Danh mục Khác luôn được giữ lại.')}
          </p>
          <ul className="divide-y divide-slate-100 dark:divide-slate-700">
            {options.map((item) => {
              const isDefault = Boolean(item.macDinh);
              return (
                <li key={`${item.loai}:${item.ma}`} className="flex min-w-0 items-center justify-between gap-2 py-2.5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="min-w-0 break-words text-sm font-medium text-slate-800 dark:text-white">
                      {categoryDisplayName(item)}
                    </span>
                  </div>
                  {!isDefault && item.coTheXoa && (
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={tr('Đổi tên danh mục ') + item.ten}
                        onClick={() => openMode('rename', item)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-50 dark:hover:bg-slate-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={tr('Xóa danh mục ') + item.ten}
                        onClick={() => openDeleteConfirm(item)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex justify-between gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => openMode('add')}
              className="min-h-11 text-sm font-semibold text-ink-600 dark:text-ink-300"
            >
              {tr('+ Thêm danh mục')}
            </button>
          </div>
        </>
      ) : mode === 'delete' ? (
        <>
          <div className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {impact.transactionsCount > 0 && (
              <p>
                {tr('{0} giao dịch sẽ được chuyển sang Khác trong nhóm {1}.', impact.transactionsCount, typeLabel)}
              </p>
            )}
            {impact.budgetsCount > 0 && (
              <p>
                {tr('{0} hạn mức ngân sách của danh mục này sẽ bị xóa (hạn mức của Khác không đổi).', impact.budgetsCount)}
              </p>
            )}
            {impact.templatesCount > 0 && (
              <p>
                {tr('{0} mẫu ghi nhanh đang dùng danh mục này sẽ được chuyển sang Khác.', impact.templatesCount)}
              </p>
            )}
            <p>
              {tr('Số tiền và tổng thu chi không thay đổi; thống kê phân loại ở các tháng trước sẽ cập nhật sang Khác.')}
            </p>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={resetToManage}
              className="min-h-11 rounded-xl border border-slate-200 px-4 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {tr('Giữ lại')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => removeCategory(target.ma, target.loai),
                  () => {
                    onDeleted?.(target);
                    resetToManage();
                  }
                )
              }
              className="min-h-11 rounded-xl bg-rose-600 px-4 font-semibold text-white hover:bg-rose-700"
            >
              {busy ? tr('Đang xóa…') : tr('Xóa danh mục')}
            </button>
          </div>
        </>
      ) : (
        <form key={`${mode}:${activeLoai}:${target?.ma || ''}`} onSubmit={submit} className="space-y-4">
          <label className="block text-sm text-slate-800 dark:text-white">
            {tr('Tên danh mục')}
            <span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
            <input
              name="ten"
              aria-label={tr('Tên danh mục')}
              required
              maxLength={50}
              pattern=".*\S.*"
              defaultValue={mode === 'rename' ? target?.ten : ''}
              className={inputStyle}
            />
          </label>
          <div className="flex justify-between gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={resetToManage}
              className="min-h-11 rounded-xl border border-slate-200 px-4 font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {tr('Quay lại')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-xl bg-ink-600 px-5 font-semibold text-white hover:bg-ink-700"
            >
              {busy ? tr('Đang lưu…') : mode === 'rename' ? tr('Lưu tên') : tr('Thêm danh mục')}
            </button>
          </div>
        </form>
      )}
      {message && (
        <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">
          {tr(message)}
        </p>
      )}
    </ModalDialog>
  );
}
