import { useState } from 'react';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { useFinanceCategories } from '../../context/FinanceCategoryContext';
import useLanguage from '../../hooks/useLanguage';
import { getLocale, t as tr } from '../../i18n/language';

function formatMoney(amount, suffix = 'đ') {
  if (!Number.isFinite(Number(amount))) return '—';
  return `${Math.round(Number(amount)).toLocaleString(getLocale())} ${suffix}`;
}

export default function FinanceForecastCard({ duBao, thongKe, periodLabel }) {
  useLanguage();
  const { label: categoryLabel } = useFinanceCategories();
  const [splitMode, setSplitMode] = useState('day');

  if (!duBao?.burnRate) return null;

  const { burnRate } = duBao;
  const riskCategories = (burnRate.categoryForecasts || []).filter((c) => c.riskLevel !== 'safe');
  const hasStats = Number.isFinite(Number(thongKe?.tongThu)) || Number.isFinite(Number(thongKe?.tongChi));
  const remainingBalance = hasStats
    ? (Number(thongKe?.tongThu) || 0) - (Number(thongKe?.tongChi) || 0)
    : (Number(burnRate.remainingBudget) || 0);
  const daysLeft = Math.max(Number(burnRate.remainingDays) || 1, 1);
  const weeksLeft = Math.max(Math.ceil(daysLeft / 7), 1);
  const perDay = remainingBalance > 0 ? remainingBalance / daysLeft : 0;
  const perWeek = remainingBalance > 0 ? remainingBalance / weeksLeft : 0;

  return (
    <section
      aria-label={tr('Chia chi tiêu thông minh')}
      className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-700/60 dark:bg-slate-800 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <h2 className="font-display font-semibold text-sm text-slate-900 dark:text-white">
            {tr('Chia chi tiêu thông minh')} · <span className="font-normal text-slate-500 dark:text-slate-400">{tr('Tháng {0}', periodLabel)}</span>
          </h2>
        </div>
        <div role="group" aria-label={tr('Kiểu chia ngân sách')} className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900/50">
          {[['day', tr('Theo ngày')], ['week', tr('Theo tuần')]].map(([mode, text]) => (
            <button
              key={mode}
              type="button"
              aria-pressed={splitMode === mode}
              onClick={() => setSplitMode(mode)}
              className={'rounded-md px-2.5 py-1 font-medium transition-colors ' + (splitMode === mode ? 'bg-white text-ink-600 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 dark:text-slate-400')}
            >
              {text}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 dark:border-slate-700/60 dark:bg-slate-900/40">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Số tiền còn lại (Thu - Chi)')}</p>
          <p className={`mt-0.5 text-base font-bold ${remainingBalance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {formatMoney(remainingBalance)}
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-3 py-2.5 dark:border-indigo-800/60 dark:bg-indigo-950/30">
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            {splitMode === 'day'
              ? tr('Gợi ý chi đều ({0} ngày còn lại)', daysLeft)
              : tr('Gợi ý chi đều ({0} tuần còn lại)', weeksLeft)}
          </p>
          <p className="mt-0.5 text-base font-bold text-indigo-700 dark:text-indigo-300">
            {splitMode === 'day'
              ? `${formatMoney(perDay)} / ${tr('ngày')}`
              : `${formatMoney(perWeek)} / ${tr('tuần')}`}
          </p>
        </div>
      </div>

      {riskCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {tr('Nguy cơ vượt:')}
          </span>
          {riskCategories.map((cat) => (
            <span
              key={cat.danhMuc}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-medium ${
                cat.riskLevel === 'exceeded' || cat.riskLevel === 'high_risk'
                  ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200'
                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200'
              }`}
            >
              <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{categoryLabel(cat.danhMuc, 'chi')}</span>
              <strong>{cat.projectedPct}%</strong>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
