import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { Activity } from 'lucide-react';
import { dinhDangTien } from '../../utils/formatters';
import { computeTrendAxis, formatTrendAxisTick, normalizeTrendRows } from './financeTrendAxis';

function FinanceTrendChart({ xuHuong = null, periodLabel, loading = false, error = '', onRetry = null }) {
  const { language } = useLanguage();
  const rows = normalizeTrendRows(xuHuong).map((row) => {
    const month = row.thang.split('/')[0];
    const startLabel = language === 'vi' ? `T${month}` : `1/${month}`;
    const tick = row.ngayBatDau === 15 ? `15/${month}` : startLabel;
    return { ...row, tick };
  });
  const { domainMax, ticks } = computeTrendAxis(rows);
  const hasMissingPoint = rows.some((item) => item.thu === null || item.chi === null);

  return (
    <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 flex flex-col h-full" aria-busy={loading}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-semibold text-lg text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Activity className="w-5 h-5 text-indigo-500" />{tr("Thu/chi 3 tháng")}{periodLabel ? tr(' đến ') + periodLabel : ''}
        </h2>
        {error && rows.length > 0 && onRetry && (
          <button type="button" onClick={onRetry} className="text-xs font-semibold text-rose-700 underline dark:text-rose-300">
            {tr('Chưa cập nhật · Thử lại')}
          </button>
        )}
      </div>

      <div className="w-full h-[280px] md:h-[360px] min-w-0 overflow-hidden">
        {rows.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
              <XAxis dataKey="tick" interval={0} fontSize={11} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} />
              <YAxis
                scale="linear"
                domain={[0, domainMax]}
                ticks={ticks}
                width={46}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#64748b' }}
                tickFormatter={formatTrendAxisTick}
              />
              <Legend verticalAlign="top" height={28} />
              <Tooltip
                labelFormatter={(label, points) => points?.[0]?.payload?.khoang ?? label}
                allowEscapeViewBox={{ x: false, y: false }}
                formatter={(value) => (value == null ? tr('Thiếu dữ liệu') : dinhDangTien(value))}
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Line
                type="monotone"
                isAnimationActive={false}
                connectNulls={false}
                dataKey="thu"
                stroke="#10b981"
                name={tr("Thu")}
                strokeWidth={3}
                dot={{ r: 4, strokeWidth: 2 }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                isAnimationActive={false}
                connectNulls={false}
                dataKey="chi"
                stroke="#ef4444"
                name={tr("Chi")}
                strokeWidth={3}
                dot={{ r: 4, strokeWidth: 2 }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : loading ? (
          <div className="h-full flex flex-col justify-center gap-3 px-2" aria-label={tr('Đang tải biểu đồ…')}>
            <div className="h-4 w-1/3 rounded bg-slate-200/70 animate-pulse dark:bg-slate-700/60" />
            <div className="h-44 w-full rounded-xl bg-slate-100 animate-pulse dark:bg-slate-900/50" />
          </div>
        ) : error ? (
          <div role="alert" className="h-full flex flex-col items-center justify-center gap-2 text-center text-sm text-rose-700 dark:text-rose-300">
            <span>{tr(error)}</span>
            {onRetry && (
              <button type="button" onClick={onRetry} className="font-semibold underline">
                {tr('Thử lại')}
              </button>
            )}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-slate-400">{tr("Chưa đủ dữ liệu")}</div>
        )}
      </div>
      {hasMissingPoint && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          {tr('Tháng chưa có dữ liệu được để trống để tránh nhầm với mức 0 đ.')}
        </p>
      )}
    </div>
  );
}

export default FinanceTrendChart;
