import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, AlertTriangle, Info, X } from 'lucide-react';

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Xác nhận xóa',
  subTitle = '',
  itemInfo = null, // Có thể là string hoặc { label, value, extra }
  message = 'Bạn có chắc chắn muốn thực hiện thao tác này?',
  confirmText = 'Xóa',
  cancelText = 'Hủy bỏ',
  type = 'danger', // 'danger' | 'warning' | 'info'
  isLoading = false
}) {
  useLanguage();
  const cancelBtnRef = useRef(null);
  const dialogRef = useRef(null);
  const stateRef = useRef({ isLoading, onClose });
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    stateRef.current = { isLoading, onClose };
    if (isOpen && isLoading && dialogRef.current?.contains(document.activeElement)) {
      dialogRef.current.focus();
    }
  }, [isLoading, onClose, isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusFrame = requestAnimationFrame(() => {
      (cancelBtnRef.current?.disabled ? dialogRef.current : cancelBtnRef.current)?.focus();
    });

    function focusableElements() {
      return [...(dialogRef.current?.querySelectorAll(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      ) || [])].filter((element) => element.getClientRects().length > 0);
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (!stateRef.current.isLoading) stateRef.current.onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const elements = focusableElements();
      const first = elements[0];
      const last = elements[elements.length - 1];
      const active = document.activeElement;
      if (!first) {
        event.preventDefault();
        dialogRef.current?.focus();
      } else if (event.shiftKey && (active === first || !elements.includes(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !elements.includes(active))) {
        event.preventDefault();
        first.focus();
      }
    }

    function keepFocusInside(event) {
      if (!dialogRef.current?.contains(event.target)) {
        (focusableElements()[0] || dialogRef.current)?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', keepFocusInside);
    return () => {
      cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', keepFocusInside);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [isOpen]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          {/* Backdrop mờ nền */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={!isLoading ? onClose : undefined}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
          />

          {/* Khung Modal */}
          <motion.div
            ref={dialogRef}
            role="alertdialog"
            tabIndex={-1}
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            aria-busy={isLoading}
            initial={{ opacity: 0, scale: 0.92, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 15 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative w-full min-w-0 max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-slate-200/80 dark:border-slate-700 p-5 sm:p-6 z-10 focus:outline-none"
          >
            {/* Chỉ hiện nút × khi không có nút Hủy ở chân hộp */}
            {!cancelText && (
              <button
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors disabled:opacity-50"
                title={tr("Đóng")}
                aria-label={tr("Đóng")}
              >
                <X className="w-4 h-4" />
              </button>
            )}

            {/* Phần tiêu đề & Icon trực quan */}
            <div className="flex items-start gap-4">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 shadow-inner ${
                  type === 'danger'
                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/60'
                    : type === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/60'
                    : 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60'
                }`}
              >
                {type === 'danger' ? (
                  <Trash2 className="w-6 h-6" />
                ) : type === 'warning' ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : (
                  <Info className="w-6 h-6" />
                )}
              </div>

              <div className="min-w-0 flex-1 pr-6 break-words">
                <h3 id={titleId} className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  {tr(title)}
                </h3>
                {subTitle && (
                  <p className="text-xs font-semibold text-ink-600 dark:text-ink-400 mt-0.5">
                    {tr(subTitle)}
                  </p>
                )}
              </div>
            </div>

            {/* Hộp xem trước đối tượng sắp xóa (Trực quan, dễ hình dung) */}
            {itemInfo && (
              <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200/70 dark:border-slate-700/70 text-sm">
                {typeof itemInfo === 'string' ? (
                  <p className="break-words font-medium text-slate-700 dark:text-slate-300">{itemInfo}</p>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {itemInfo.label}
                      </span>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-2 break-words text-xs font-medium">
                      {itemInfo.value && (
                        <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700">
                          {itemInfo.value}
                        </span>
                      )}
                      {itemInfo.extra && (
                        <span className="text-slate-500 dark:text-slate-400">
                          ({itemInfo.extra})
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Nội dung thông báo giải thích */}
            <p id={descriptionId} className="mt-3 break-words text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {tr(message)}
            </p>

            {/* Các nút hành động */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                ref={cancelBtnRef}
                type="button"
                onClick={onClose}
                disabled={isLoading}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/60 font-medium text-sm transition-colors disabled:opacity-50"
              >
                {tr(cancelText)}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isLoading}
                className={`px-5 py-2.5 rounded-xl font-medium text-sm text-white shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60 ${
                  type === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-rose-600/25'
                    : type === 'warning'
                    ? 'bg-amber-600 hover:bg-amber-700 active:bg-amber-800 shadow-amber-600/25'
                    : 'bg-ink-600 hover:bg-ink-700 active:bg-ink-800 shadow-ink-600/25'
                }`}
              >
                {type === 'danger' && <Trash2 className="w-4 h-4" />}
                {tr(confirmText)}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
