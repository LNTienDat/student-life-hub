import useLanguage from '../../hooks/useLanguage';
import { t as tr } from '../../i18n/language';

export default function ProfilePreferences() {
  const { language, setLanguage } = useLanguage();

  return (
    <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
      <div className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{tr('Ngôn ngữ')}</span>
        <div role="group" aria-label={tr('Ngôn ngữ giao diện')} className="inline-flex max-w-full self-start items-center rounded-xl border border-slate-200 p-0.5 dark:border-slate-600">
          {[['vi', 'Tiếng Việt'], ['en', 'English']].map(([value, name]) => (
            <button type="button" key={value} lang={value} aria-pressed={language === value} onClick={() => setLanguage(value)} className={`min-h-9 rounded-lg px-3 text-xs sm:text-sm font-semibold ${language === value ? 'bg-ink-600 text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700'}`}>{name}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
