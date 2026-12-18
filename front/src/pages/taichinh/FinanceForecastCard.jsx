import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle, TrendingUp } from 'lucide-react';
import { useFinanceCategories } from '../../context/FinanceCategoryContext';
import useLanguage from '../../hooks/useLanguage';
import { getLocale, t as tr } from '../../i18n/language';
import { localDateInput } from './financeUtils';

function formatMoney(amount, suffix = 'đ') {
  if (!Number.isFinite(Number(amount))) return '—';
  return `${Math.round(Number(amount)).toLocaleString(getLocale())} ${suffix}`;
}

export default function FinanceForecastCard({ duBao, thongKe, period = '', periodLabel = '', embedded = false }) {
  useLanguage();
  const { label: categoryLabel } = useFinanceCategories();
  const [tipOpen, setTipOpen] = useState(false);
  const [tipPos, setTipPos] = useState({ top: 0, left: 12, width: 280 });
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const openedByKeyboardRef = useRef(false);
  const tipId = useId();

  const updateTipPos = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(300, Math.max(220, vw - 24));
    const left = Math.max(12, Math.min(rect.left + rect.width / 2 - width / 2, vw - width - 12));
    const placeAbove = rect.bottom + 145 > vh && rect.top > 150;
    const top = placeAbove ? Math.max(12, rect.top - 8) : Math.min(vh - 12, rect.bottom + 8);
    setTipPos({ left, top, width, placeAbove });
  }, []);

  useEffect(() => {
    if (!tipOpen) return undefined;
    updateTipPos();
    function handleKey(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setTipOpen(false);
        if (openedByKeyboardRef.current || popoverRef.current?.contains(document.activeElement)) {
          triggerRef.current?.focus();
        }
      }
    }
    function handlePointer(e) {
      if (
        triggerRef.current?.contains(e.target)
        || popoverRef.current?.contains(e.target)
      ) {
        return;
      }
      setTipOpen(false);
    }
    window.addEventListener('resize', updateTipPos);
    window.addEventListener('scroll', updateTipPos, true);
    document.addEventListener('keydown', handleKey);
    document.addEventListener('pointerdown', handlePointer);
    return () => {
      window.removeEventListener('resize', updateTipPos);
      window.removeEventListener('scroll', updateTipPos, true);
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('pointerdown', handlePointer);
    };
  }, [tipOpen, updateTipPos]);

  if (!duBao?.burnRate) return null;

  const { burnRate } = duBao;
  const riskCategories = (burnRate.categoryForecasts || []).filter((c) => c.riskLevel !== 'safe');
  const hasStats = Number.isFinite(Number(thongKe?.tongThu)) || Number.isFinite(Number(thongKe?.tongChi));
  const remainingBalance = hasStats
    ? (Number(thongKe?.tongThu) || 0) - (Number(thongKe?.tongChi) || 0)
    : (Number(burnRate.remainingBudget) || 0);
  const daysLeft = Math.max(Number(burnRate.remainingDays) || 1, 1);
  const perDay = remainingBalance > 0 ? remainingBalance / daysLeft : 0;

  const currentMonth = localDateInput().slice(0, 7);
  const isClosedMonth = Boolean(period && period < currentMonth);

  return (
    <section
      aria-label={tr('Chia chi tiêu thông minh')}
      className={
        embedded
          ? 'border-t border-slate-200/80 pt-2.5 dark:border-slate-700/60 space-y-1.5 2xl:border-t-0 2xl:border-l 2xl:pl-4 2xl:pt-0'
          : 'rounded-2xl border border-slate-300 bg-white px-4 py-3 shadow-xs dark:border-slate-700/60 dark:bg-slate-800 space-y-1.5'
      }
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        <div className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
            <TrendingUp className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" aria-hidden="true" />
            <span>{tr('Còn lại')}</span>
          </span>
          <strong className={`text-sm font-bold tabular-nums ${remainingBalance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
            {formatMoney(remainingBalance)}
          </strong>
          {periodLabel && !embedded && (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              · {tr('Tháng {0}', periodLabel)}
            </span>
          )}
        </div>

        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>

        {isClosedMonth ? (
          <span className="text-slate-500 dark:text-slate-400">
            {tr('Tháng đã kết thúc · Tổng chi {0}', formatMoney(thongKe?.tongChi || 0))}
          </span>
        ) : remainingBalance < 0 ? (
          <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-medium text-rose-600 dark:text-rose-400">
              {tr('Đã chi vượt thu {0}', formatMoney(Math.abs(remainingBalance)))}
            </span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="text-slate-500 dark:text-slate-400">
              {tr('Còn {0} ngày', daysLeft)}
            </span>
          </div>
        ) : (
          <div className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span>
              {tr('Gợi ý')}{' '}
              <strong className="font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                {`${formatMoney(perDay)}/${tr('ngày')}`}
              </strong>
            </span>
            <button
              ref={triggerRef}
              type="button"
              aria-label={tr('Giải thích gợi ý chi tiêu')}
              aria-expanded={tipOpen}
              aria-controls={tipId}
              aria-describedby={tipOpen ? tipId : undefined}
              onClick={(e) => {
                openedByKeyboardRef.current = e.detail === 0;
                setTipOpen((v) => !v);
              }}
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:text-indigo-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-slate-400 dark:hover:text-indigo-300"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="text-slate-500 dark:text-slate-400">
              {tr('Còn {0} ngày', daysLeft)}
            </span>
            {tipOpen && typeof document !== 'undefined' && createPortal(
              <div
                ref={popoverRef}
                id={tipId}
                role="region"
                aria-label={tr('Giải thích gợi ý chi tiêu')}
                style={{
                  left: `${tipPos.left}px`,
                  top: `${tipPos.top}px`,
                  width: `${tipPos.width}px`,
                  transform: tipPos.placeAbove ? 'translateY(-100%)' : undefined,
                }}
                className="fixed z-[120] select-text rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 shadow-lg dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <p>{tr('Gợi ý mỗi ngày = số tiền còn lại trong tháng ÷ số ngày còn lại sau hôm nay của tháng (tính từ tổng thu trừ tổng chi).')}</p>
                <p className="mt-1.5 font-semibold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {`${formatMoney(remainingBalance)} ÷ ${daysLeft} ≈ ${formatMoney(perDay)}/${tr('ngày')}`}
                </p>
              </div>,
              document.body
            )}
          </div>
        )}
      </div>

      {riskCategories.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            {tr('Nguy cơ vượt:')}
          </span>
          {riskCategories.map((cat) => (
            <span
              key={cat.danhMuc}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${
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
