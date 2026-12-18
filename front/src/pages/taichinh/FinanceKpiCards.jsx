import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { TrendingUp, TrendingDown, Wallet } from 'lucide-react';
import { dinhDangTien } from '../../utils/formatters';

function FinanceKpiCards({ thongKe }) {
  useLanguage();
  if (!thongKe) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
      <div className="bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-emerald-500 dark:border-slate-700/60 dark:border-l-emerald-500 relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
          <TrendingUp className="w-20 h-20 text-emerald-500" />
        </div>
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2 relative z-10">{tr("Tổng thu")}</p>
        <p className="font-display text-[28px] sm:text-[32px] leading-tight font-bold tabular-nums text-emerald-600 dark:text-emerald-400 relative z-10">
          {dinhDangTien(thongKe.tongThu)}
        </p>
      </div>

      <div className="bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 border-l-4 border-l-rose-500 dark:border-slate-700/60 dark:border-l-rose-500 relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
          <TrendingDown className="w-20 h-20 text-rose-500" />
        </div>
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2 relative z-10">{tr("Tổng chi")}</p>
        <p className="font-display text-[28px] sm:text-[32px] leading-tight font-bold tabular-nums text-rose-600 dark:text-rose-400 relative z-10">
          {dinhDangTien(thongKe.tongChi)}
        </p>
      </div>

      <div className={`bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 border-l-4 dark:border-slate-700/60 relative overflow-hidden group ${
        thongKe.soDu >= 0 ? 'border-l-indigo-500 dark:border-l-indigo-400' : 'border-l-rose-500 dark:border-l-rose-500'
      }`}>
        <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
          <Wallet className="w-20 h-20 text-ink-500 dark:text-ink-400" />
        </div>
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-2 relative z-10">{tr("Số dư trong tháng")}</p>
        <p
          className={`font-display text-[28px] sm:text-[32px] leading-tight font-bold tabular-nums relative z-10 ${
            thongKe.soDu >= 0 ? 'text-ink-600 dark:text-ink-300' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {dinhDangTien(thongKe.soDu)}
        </p>
      </div>
    </div>
  );
}

export default FinanceKpiCards;
