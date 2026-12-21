import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Cpu, Sparkles } from 'lucide-react';
import CloseButton from '../../components/CloseButton';
import useLanguage from '../../hooks/useLanguage';
import { t as tr } from '../../i18n/language';
import TransactionForm from './TransactionForm';

export default function TransactionEditorModal({
  open,
  draft,
  editing = false,
  dirty = false,
  saving = false,
  aiScanning = false,
  receiptInfo = null,
  formError = '',
  categoryNotice = '',
  edgePrediction = null,
  edgeCategoryLabel = '',
  onApplyEdgePrediction,
  onRescanWithAI,
  onRescanLocal,
  onLoaiChange,
  onDanhMucChange,
  onSoTienChange,
  onMoTaChange,
  onNgayGiaoDichChange,
  onSubmit,
  onClose,
}) {
  useLanguage();
  const dialogRef = useRef(null);
  const stateRef = useRef({ onClose, busy: saving || aiScanning });
  const titleId = useId();
  const formId = useId();
  const busy = saving || aiScanning;

  useEffect(() => {
    stateRef.current = { onClose, busy };
  }, [onClose, busy]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const element = dialogRef.current;
    const focusTimer = requestAnimationFrame(() => {
      if (!element) return;
      const firstInput = element.querySelector('input:not([disabled]), select:not([disabled])');
      (firstInput || element).focus({ preventScroll: true });
    });

    function getFocusable() {
      if (!element) return [];
      return [...element.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], summary, [tabindex="0"]'
      )].filter((node) => node.getClientRects().length > 0);
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!stateRef.current.busy) stateRef.current.onClose?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const nodes = getFocusable();
      if (!nodes.length) {
        event.preventDefault();
        element?.focus();
        return;
      }
      if (event.shiftKey && (document.activeElement === nodes[0] || !element?.contains(document.activeElement))) {
        event.preventDefault();
        nodes[nodes.length - 1].focus();
      } else if (!event.shiftKey && (document.activeElement === nodes[nodes.length - 1] || !element?.contains(document.activeElement))) {
        event.preventDefault();
        nodes[0].focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open || !draft) return null;

  const isReceiptReview = Boolean(receiptInfo);
  const title = isReceiptReview
    ? tr('Kiểm tra giao dịch từ hóa đơn')
    : editing
      ? tr('Sửa giao dịch')
      : tr('Thêm giao dịch mới');
  const submitLabel = isReceiptReview
    ? tr('Lưu giao dịch')
    : editing
      ? tr('Lưu thay đổi')
      : tr('Lưu');
  const showUnsavedBadge = Boolean(isReceiptReview || dirty || !editing);

  const rawWarnings = Array.isArray(receiptInfo?.warnings) ? receiptInfo.warnings : [];
  const activeWarnings = rawWarnings.filter((msg) =>
    msg.includes('đối chiếu')
      ? !draft.ngayGiaoDich || !draft.soTien
      : msg.includes('ngày')
        ? !draft.ngayGiaoDich
        : !draft.soTien
  );
  const amountWarning = activeWarnings.find((msg) => /số tiền|đối chiếu|ngoại tệ/i.test(msg)) || '';
  const dateWarning = activeWarnings.find((msg) => /ngày/i.test(msg)) || '';
  const generalWarnings = activeWarnings.filter((msg) => msg !== amountWarning && msg !== dateWarning);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-900/45 sm:items-center sm:p-4 backdrop-blur-sm">
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex w-full flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800 h-[100dvh] sm:h-auto sm:max-h-[90dvh] rounded-none sm:rounded-2xl ${
          isReceiptReview ? 'sm:max-w-4xl' : 'sm:max-w-2xl'
        }`}
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6 dark:border-slate-700">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 id={titleId} className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            {showUnsavedBadge && (
              <span
                role="status"
                className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
              >
                {tr('Chưa lưu')}
              </span>
            )}
          </div>
          <CloseButton data-dialog-close onClick={() => !busy && onClose?.()} disabled={busy} label={tr('Đóng')} />
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {isReceiptReview ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <section aria-label={tr('Hóa đơn đang kiểm tra')} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {receiptInfo.manualFallback
                      ? tr('Nhập tay theo ảnh hóa đơn · Kiểm tra nội dung trước khi lưu giao dịch.')
                      : receiptInfo.aiUsed
                        ? tr('Đã đọc trực tuyến · Kiểm tra trước khi lưu giao dịch.')
                        : receiptInfo.fallbackFromOnline
                          ? tr('Không đọc được trực tuyến — đã đọc trên thiết bị.')
                          : tr('Đọc trên thiết bị · Kiểm tra nội dung trước khi lưu giao dịch.')}
                  </p>
                  {receiptInfo.fallbackFromOnline && receiptInfo.techError && (
                    <details className="text-[11px] text-slate-500 dark:text-slate-400">
                      <summary className="cursor-pointer font-medium hover:underline">{tr('Chi tiết lỗi')}</summary>
                      <p className="mt-1 break-words font-mono">{receiptInfo.techError}</p>
                    </details>
                  )}
                  {receiptInfo.imageURL && (
                    <>
                      <div className="hidden lg:block overflow-hidden rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
                        <img src={receiptInfo.imageURL} alt={tr('Hóa đơn đã chọn')} className="max-h-72 w-full rounded-lg object-contain" />
                      </div>
                      <details className="lg:hidden">
                        <summary className="min-h-10 cursor-pointer py-1.5 text-xs font-semibold text-ink-600 dark:text-ink-300">
                          {tr('Xem ảnh hóa đơn')}
                        </summary>
                        <img src={receiptInfo.imageURL} alt={tr('Hóa đơn đã chọn')} className="mt-1.5 max-h-64 w-full rounded-lg object-contain" />
                      </details>
                    </>
                  )}
                  {receiptInfo.file && receiptInfo.scanMode === 'local' && !receiptInfo.manualFallback && (
                    <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
                      <button
                        type="button"
                        disabled={aiScanning || saving}
                        onClick={onRescanLocal}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{aiScanning ? tr('Đang đọc hóa đơn…') : tr('Đọc lại trên thiết bị')}</span>
                      </button>
                    </div>
                  )}
                  {receiptInfo.file && receiptInfo.scanMode === 'gemini' && (!receiptInfo.aiUsed || receiptInfo.aiError) && (
                    <div className="space-y-1.5 border-t border-slate-200/80 pt-2.5 dark:border-slate-700">
                      <button
                        type="button"
                        disabled={aiScanning || saving}
                        onClick={onRescanWithAI}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200"
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{aiScanning ? tr('Đang đọc hóa đơn…') : tr('Thử lại trực tuyến')}</span>
                      </button>
                      <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {tr('Ảnh sẽ được gửi đến Google Gemini để đọc.')}
                      </p>
                    </div>
                  )}
                  {(receiptInfo.aiError || receiptInfo.localError) && (
                    <div role="alert" className="space-y-1 text-xs text-rose-600 dark:text-rose-300">
                      <p>{tr(receiptInfo.aiError || receiptInfo.localError)}</p>
                      {(receiptInfo.aiTechError || receiptInfo.localTechError) && (
                        <details className="text-[11px]">
                          <summary className="cursor-pointer font-medium hover:underline">{tr('Chi tiết lỗi')}</summary>
                          <p className="mt-1 break-words font-mono">{receiptInfo.aiTechError || receiptInfo.localTechError}</p>
                        </details>
                      )}
                    </div>
                  )}
                  {generalWarnings.map((msg) => (
                    <p key={msg} className="text-xs text-amber-700 dark:text-amber-300">{tr(msg)}</p>
                  ))}
                </section>
              </div>

              <div className="lg:col-span-7">
                <TransactionForm
                  hienFormGD
                  inModal
                  formId={formId}
                  {...draft}
                  editing={editing}
                  submitLabel={submitLabel}
                  error={formError}
                  categoryNotice={categoryNotice}
                  amountWarning={amountWarning}
                  dateWarning={dateWarning}
                  edgePrediction={edgePrediction}
                  edgeCategoryLabel={edgeCategoryLabel}
                  onApplyEdgePrediction={onApplyEdgePrediction}
                  onLoaiChange={onLoaiChange}
                  onDanhMucChange={onDanhMucChange}
                  onSoTienChange={onSoTienChange}
                  onMoTaChange={onMoTaChange}
                  onNgayGiaoDichChange={onNgayGiaoDichChange}
                  onSubmit={onSubmit}
                  onCancel={onClose}
                  dangLuu={saving}
                />
              </div>
            </div>
          ) : (
            <TransactionForm
              hienFormGD
              inModal
              formId={formId}
              {...draft}
              editing={editing}
              submitLabel={submitLabel}
              error={formError}
              categoryNotice={categoryNotice}
              edgePrediction={edgePrediction}
              edgeCategoryLabel={edgeCategoryLabel}
              onApplyEdgePrediction={onApplyEdgePrediction}
              onLoaiChange={onLoaiChange}
              onDanhMucChange={onDanhMucChange}
              onSoTienChange={onSoTienChange}
              onMoTaChange={onMoTaChange}
              onNgayGiaoDichChange={onNgayGiaoDichChange}
              onSubmit={onSubmit}
              onCancel={onClose}
              dangLuu={saving}
            />
          )}
        </div>

        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-6 dark:border-slate-700 dark:bg-slate-900/40">
          <p className="text-xs text-slate-400 dark:text-slate-500">
            <span aria-hidden="true" className="text-rose-500">*</span> {tr('Bắt buộc')}
          </p>
          <button
            type="submit"
            form={formId}
            disabled={busy}
            className="min-h-11 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors"
          >
            {saving ? tr('Đang lưu…') : submitLabel}
          </button>
        </footer>
      </section>
    </div>,
    document.body
  );
}
