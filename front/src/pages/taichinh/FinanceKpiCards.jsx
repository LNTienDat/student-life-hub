import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { dinhDangTien } from '../../utils/formatters';

function FinanceKpiCards({ thongKe, loading = false, error = '', onRetry = null, periodLabel = '', scopeDiffers = false }) {
  useLanguage();
  const hasData = Boolean(thongKe);
  const balancePositive = !hasData || Number(thongKe.soDu) >= 0;

  return (
    <div className="space-y-2" aria-busy={loading}>
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
          <span>{tr(error)}</span>
          {onRetry && (
            <button type="button" onClick={onRetry} className="font-semibold underline">
              {tr('Thử lại')}
            </button>
          )}
        </div>
      )}
      {scopeDiffers && periodLabel && (
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {tr('Tổng quan theo kỳ đang chọn: Tháng {0}', periodLabel)}
        </p>
      )}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 md:gap-5">
        <div className="order-2 md:order-1 bg-white dark:bg-slate-800 p-3.5 sm:p-5 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-emerald-500 dark:border-slate-700/60 dark:border-l-emerald-500 relative overflow-hidden group">
          <div className="hidden sm:block absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <TrendingUp className="w-20 h-20 text-emerald-500" />
          </div>
          <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1.5 sm:mb-2 relative z-10">{tr('Tổng thu')}</p>
          <p className={`font-display text-lg sm:text-[28px] md:text-[32px] leading-tight font-bold tabular-nums text-emerald-600 dark:text-emerald-400 relative z-10 transition-opacity break-words ${loading && hasData ? 'opacity-70' : ''}`}>
            {hasData ? dinhDangTien(thongKe.tongThu) : '—'}
          </p>
        </div>

        <div className="order-3 md:order-2 bg-white dark:bg-slate-800 p-3.5 sm:p-5 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-rose-500 dark:border-slate-700/60 dark:border-l-rose-500 relative overflow-hidden group">
          <div className="hidden sm:block absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <TrendingDown className="w-20 h-20 text-rose-500" />
          </div>
          <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 mb-1.5 sm:mb-2 relative z-10">{tr('Tổng chi')}</p>
          <p className={`font-display text-lg sm:text-[28px] md:text-[32px] leading-tight font-bold tabular-nums text-rose-600 dark:text-rose-400 relative z-10 transition-opacity break-words ${loading && hasData ? 'opacity-70' : ''}`}>
            {hasData ? dinhDangTien(thongKe.tongChi) : '—'}
          </p>
        </div>

        <div className={`col-span-2 order-1 md:col-span-1 md:order-3 bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 border-l-4 dark:border-slate-700/60 relative overflow-hidden group ${
          balancePositive ? 'border-l-indigo-500 dark:border-l-indigo-400' : 'border-l-rose-500 dark:border-l-rose-500'
        }`}>
          <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
            <Wallet className="w-20 h-20 text-ink-500 dark:text-ink-400" />
          </div>
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2 relative z-10">{tr('Số dư trong tháng')}</p>
          <p
            className={`font-display text-[28px] sm:text-[32px] leading-tight font-bold tabular-nums relative z-10 transition-opacity ${
              balancePositive ? 'text-ink-600 dark:text-ink-300' : 'text-rose-600 dark:text-rose-400'
            } ${loading && hasData ? 'opacity-70' : ''}`}
          >
            {hasData ? dinhDangTien(thongKe.soDu) : '—'}
          </p>
        </div>
      </div>
    </div>
  );
}

export default FinanceKpiCards;
