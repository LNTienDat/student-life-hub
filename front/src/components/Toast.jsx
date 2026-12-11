import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';

export default function Toast({ toast, onClose }) {
  useLanguage();
  const isError = toast?.type === 'error';
  const shortLabel = isError
    ? (tr(toast.message) || tr('Lỗi'))
    : toast?.type === 'info'
      ? tr('Thông báo')
      : tr('Hoàn thành');
  return (
    <AnimatePresence>
      {toast && (
        <div role="status" aria-live="polite" aria-label={tr(toast.message)} className="fixed bottom-20 right-4 lg:bottom-2 sm:right-6 z-[120] pointer-events-none">
          <motion.button
            type="button"
            onClick={onClose}
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.94 }}
            transition={{ duration: 0.18 }}
            title={tr(toast.message)}
            className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 shadow-lg border backdrop-blur-md text-xs font-semibold ${
              isError ? 'rounded-2xl max-w-[min(22rem,calc(100vw-2rem))] text-left' : 'rounded-full'
            } ${
              toast.type === 'error'
                ? 'bg-rose-50/95 dark:bg-rose-950/90 border-rose-200 dark:border-rose-800/80 text-rose-800 dark:text-rose-200'
                : toast.type === 'info'
                ? 'bg-blue-50/95 dark:bg-blue-950/90 border-blue-200 dark:border-blue-800/80 text-blue-800 dark:text-blue-200'
                : 'bg-emerald-50/95 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
            ) : toast.type === 'info' ? (
              <Info className="w-4 h-4 text-blue-500 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            )}
            <span>{shortLabel}</span>
          </motion.button>
        </div>
      )}
    </AnimatePresence>
  );
}
