import { Eye, Moon, Sun } from 'lucide-react';
import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useTheme } from '../context/ThemeContext';

const MODES = ['light', 'soft', 'dark'];

export default function ThemeToggle({ variant = 'standalone' }) {
  useLanguage();
  const { theme, eyeComfort, cycleTheme } = useTheme();
  const currentMode = eyeComfort ? 'soft' : theme;
  const nextMode = MODES[(MODES.indexOf(currentMode) + 1) % MODES.length];
  const Icon = currentMode === 'soft' ? Eye : currentMode === 'dark' ? Moon : Sun;
  const modeLabel = currentMode === 'soft' ? tr('Dịu mắt') : currentMode === 'dark' ? tr('Tối') : tr('Sáng');
  const nextLabel = nextMode === 'soft' ? tr('Dịu mắt') : nextMode === 'dark' ? tr('Tối') : tr('Sáng');
  const className = variant === 'header'
    ? 'shell-icon inline-flex shrink-0 items-center justify-center'
    : 'inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700';

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={tr('Giao diện hiện tại: {0}. Chuyển sang {1}', modeLabel, nextLabel)}
      title={tr('Giao diện: {0} · Bấm để chuyển sang {1}', modeLabel, nextLabel)}
      className={className}
    >
      <Icon aria-hidden="true" className="h-5 w-5" />
    </button>
  );
}
