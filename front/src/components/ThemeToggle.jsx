import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { Eye, Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle({ variant = 'standalone' }) {
  useLanguage();
  const { theme, eyeComfort, toggleTheme, toggleEyeComfort } = useTheme();
  const isHeader = variant === 'header';

  const baseButton = isHeader
    ? 'shell-icon'
    : 'inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700';

  const eyeActiveClass = isHeader
    ? 'bg-amber-100 text-amber-800 ring-1 ring-amber-400/70 hover:bg-amber-200/80 dark:bg-amber-500/20 dark:text-amber-200 dark:ring-amber-400/40 dark:hover:bg-amber-500/30'
    : 'border-amber-400 bg-amber-50 text-amber-800 ring-1 ring-amber-400/50 hover:bg-amber-100 dark:border-amber-500/60 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30';

  const themeLabel = theme === 'dark' ? tr('Chuyển sang giao diện sáng') : tr('Chuyển sang giao diện tối');
  const themeTitle = theme === 'dark' ? tr('Giao diện tối (bấm để chuyển sang sáng)') : tr('Giao diện sáng (bấm để chuyển sang tối)');
  const eyeLabel = eyeComfort ? tr('Tắt chế độ dịu mắt') : tr('Bật chế độ dịu mắt');
  const eyeTitle = eyeComfort ? tr('Dịu mắt đang bật — bấm để tắt') : tr('Dịu mắt đang tắt — bấm để bật');

  return (
    <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={themeLabel}
        title={themeTitle}
        className={baseButton}
      >
        {theme === 'dark' ? <Sun aria-hidden="true" className="h-5 w-5" /> : <Moon aria-hidden="true" className="h-5 w-5" />}
      </button>
      <button
        type="button"
        onClick={toggleEyeComfort}
        aria-pressed={eyeComfort}
        aria-label={eyeLabel}
        title={eyeTitle}
        className={`relative ${baseButton} ${eyeComfort ? eyeActiveClass : ''}`}
      >
        <Eye aria-hidden="true" className="h-5 w-5" />
        {eyeComfort && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:bg-amber-300 dark:ring-slate-800"
          />
        )}
      </button>
    </div>
  );
}
