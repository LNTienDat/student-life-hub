import { useState } from 'react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { BarChart as BarChartIcon, ChevronDown } from 'lucide-react';

function SubjectGpaChart({ gpaTheoKy = [], displayMode = '10' }) {
  useLanguage();
  const [open, setOpen] = useState(false);

  if (!gpaTheoKy || gpaTheoKy.length <= 1) return null;

  const useScale4 = displayMode === '4';
  const chartData = gpaTheoKy.map((item) => ({
    ...item,
    gpaValue: useScale4 ? Number(item.gpaHe4 || 0) : Number(item.gpa || 0),
  }));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700/60 dark:bg-slate-800">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <span className="font-display text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <BarChartIcon className="w-4 h-4 text-ink-500 dark:text-ink-300" aria-hidden="true" />
          <span>{tr('GPA qua các học kỳ')}</span>
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            ({useScale4 ? tr('Hệ 4') : tr('Hệ 10')})
          </span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div className="border-t border-slate-100 p-4 pt-3 dark:border-slate-700/60">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
              <XAxis dataKey="hocKy" fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} />
              <YAxis domain={[0, useScale4 ? 4 : 10]} fontSize={12} tickLine={false} axisLine={false} tick={{ fill: '#64748b' }} />
              <Tooltip
                cursor={{ fill: 'transparent' }}
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                formatter={(value, name, item) => [
                  useScale4
                    ? `${item?.payload?.gpaHe4 ?? value} / 4`
                    : `${item?.payload?.gpa ?? value} / 10`,
                  'GPA',
                ]}
              />
              <Bar dataKey="gpaValue" fill="#3D3F72" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default SubjectGpaChart;
