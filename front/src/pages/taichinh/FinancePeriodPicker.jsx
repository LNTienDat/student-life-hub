import { t as tr, getLanguage } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Calendar, CalendarCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useId } from 'react';
import { localDateInput, readFinancePeriod, shiftFinancePeriod } from './financeUtils';

function formatMonthDisplay(value, lang) {
  const parsed = readFinancePeriod(value);
  if (!parsed) return value;
  if (lang === 'vi') return `Tháng ${parsed.thang}/${parsed.nam}`;
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(parsed.nam, parsed.thang - 1, 15)));
}

/**
 * Hiển thị ô chọn ngày/tháng với nhãn tiếng Việt/Anh tùy biến và input gốc phủ trong suốt.
 */
export function LocalizedPickerField({
  id,
  displayText,
  disabled = false,
  className = '',
  ...inputProps
}) {
  return (
    <div
      className={`relative flex min-h-10 sm:min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs focus-within:ring-2 focus-within:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 ${
        disabled ? 'opacity-40 ' : ''
      }${className}`}
    >
      <span aria-hidden="true" className="pointer-events-none whitespace-nowrap">
        {displayText}
      </span>
      <Calendar size={16} aria-hidden="true" className="pointer-events-none shrink-0 text-slate-500 dark:text-slate-400" />
      <input
        id={id}
        disabled={disabled}
        onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* fallback to native click */ } }}
        className="picker-input-overlay absolute inset-0 h-full w-full cursor-pointer rounded-xl border-0 opacity-0 focus:outline-none disabled:cursor-not-allowed"
        {...inputProps}
      />
    </div>
  );
}

export default function FinancePeriodPicker({
  value,
  onChange,
  disabled = false,
  compact = false,
  alwaysShowToday = false,
  todayFirst = false,
  todayLabel = 'Tháng hiện tại',
  onToday = null,
  fieldLabel = 'Tháng/năm tài chính',
  groupLabel = 'Chọn kỳ tài chính',
}) {
  useLanguage();
  const lang = getLanguage();
  const inputId = useId();
  const current = localDateInput().slice(0, 7);
  const previous = shiftFinancePeriod(value, -1);
  const next = shiftFinancePeriod(value, 1);
  const displayLabel = formatMonthDisplay(value, lang);
  const showReset = alwaysShowToday || value !== current;
  const buttonStyle = 'inline-flex min-h-10 sm:min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/70';
  const todayButton = showReset && (
    <button
      type="button"
      aria-label={tr(todayLabel)}
      title={tr(todayLabel)}
      className={buttonStyle}
      disabled={disabled}
      onClick={() => (onToday ? onToday() : onChange(current))}
    >
      <CalendarCheck size={18} aria-hidden="true" />
      {alwaysShowToday && <span>{tr(todayLabel)}</span>}
    </button>
  );

  return (
    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5" role="group" aria-label={tr(groupLabel)}>
      {todayFirst && todayButton}
      <button type="button" className={buttonStyle} aria-label={tr('Tháng trước')} disabled={disabled || !previous} onClick={() => onChange(previous)}>
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      <label className="sr-only" htmlFor={inputId}>{tr(fieldLabel)}</label>
      <LocalizedPickerField
        id={inputId}
        displayText={displayLabel}
        disabled={disabled}
        type="month"
        min="1000-01"
        max="9999-12"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={compact ? 'min-w-[10.5rem] flex-1 sm:flex-initial' : 'min-w-[11rem]'}
      />
      <button type="button" className={buttonStyle} aria-label={tr('Tháng sau')} disabled={disabled || !next} onClick={() => onChange(next)}>
        <ChevronRight size={18} aria-hidden="true" />
      </button>
      {!todayFirst && todayButton}
    </div>
  );
}
