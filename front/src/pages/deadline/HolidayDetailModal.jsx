import { Calendar, Globe, Info } from 'lucide-react';
import ModalDialog from '../../components/ModalDialog';
import useLanguage from '../../hooks/useLanguage';
import { getLanguage, t as tr } from '../../i18n/language';
import { formatHolidayDateVn, holidayName } from './deadlineUtils';

function localizedField(field, lang) {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return (lang === 'en' ? field.en || field.vi : field.vi || field.en) || '';
}

export default function HolidayDetailModal({ holiday, open, onClose }) {
  useLanguage();
  if (!open || !holiday) return null;

  const lang = getLanguage();
  const title = holidayName(holiday, lang);
  const description = localizedField(holiday.description, lang);
  const scope = localizedField(holiday.scope, lang);
  const sameDay = !holiday.endDate || holiday.endDate === holiday.startDate;
  const dateDisplay = sameDay
    ? formatHolidayDateVn(holiday.startDate)
    : `${formatHolidayDateVn(holiday.startDate)} – ${formatHolidayDateVn(holiday.endDate)}`;
  const typeLabel = holiday.eventType === 'nghi_bu'
    ? tr('Đợt nghỉ / nghỉ bù')
    : tr('Ngày lễ chính thức');

  return (
    <ModalDialog open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{dateDisplay}</span>
          </span>
          <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            {typeLabel}
          </span>
        </div>

        {description && (
          <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {description}
          </p>
        )}

        <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-700 dark:bg-slate-900/40">
          {scope && (
            <div className="flex items-start justify-between gap-3">
              <dt className="flex items-center gap-1.5 font-medium text-slate-500 dark:text-slate-400">
                <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Phạm vi áp dụng')}</span>
              </dt>
              <dd className="text-right font-semibold text-slate-800 dark:text-slate-100">{scope}</dd>
            </div>
          )}
          {holiday.source && (
            <div className="flex items-start justify-between gap-3">
              <dt className="flex items-center gap-1.5 font-medium text-slate-500 dark:text-slate-400">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Nguồn dữ liệu')}</span>
              </dt>
              <dd className="text-right text-slate-700 dark:text-slate-200">{holiday.source}</dd>
            </div>
          )}
          {holiday.updatedAt && (
            <div className="flex items-start justify-between gap-3">
              <dt className="font-medium text-slate-500 dark:text-slate-400">{tr('Cập nhật lúc')}</dt>
              <dd className="text-right tabular-nums text-slate-700 dark:text-slate-200">{formatHolidayDateVn(holiday.updatedAt)}</dd>
            </div>
          )}
        </dl>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
          >
            {tr('Đóng')}
          </button>
        </div>
      </div>
    </ModalDialog>
  );
}
