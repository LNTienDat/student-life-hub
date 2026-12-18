import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';

/**
 * Unified primary action button supporting three modes:
 * - 'split': clicking label runs onPrimaryClick immediately; separate right arrow opens menuItems.
 * - 'menu': clicking anywhere on the button opens menuItems (for multi-action hubs like Dashboard).
 * - 'single': single primary button with no dropdown menu.
 */
export default function SplitActionButton({
  label,
  icon: Icon = Plus,
  mode = 'split',
  menuItems = [],
  menuAriaLabel,
  onPrimaryClick,
  buttonClassName = 'bg-indigo-600 text-white hover:bg-indigo-700',
  expanded = false,
  disabled = false,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function handleOutside(event) {
      if (!containerRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const effectiveMenuOpen = menuOpen && !disabled;

  if (mode === 'single') {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-expanded={expanded}
        onClick={() => onPrimaryClick?.()}
        className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-all disabled:opacity-50 ${buttonClassName}`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0 items-stretch">
      {mode === 'menu' ? (
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-expanded={effectiveMenuOpen}
          aria-haspopup="menu"
          aria-label={menuAriaLabel || label}
          onClick={() => setMenuOpen((open) => !open)}
          className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-50 ${buttonClassName}`}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{label}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${effectiveMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      ) : (
        <div className={`inline-flex min-h-11 items-stretch rounded-xl transition-all ${disabled ? 'opacity-50' : ''} ${buttonClassName}`}>
          <button
            type="button"
            disabled={disabled}
            aria-expanded={expanded}
            onClick={() => {
              setMenuOpen(false);
              onPrimaryClick?.();
            }}
            className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-l-xl px-3.5 py-2.5 text-sm font-medium text-inherit transition-opacity hover:opacity-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
          <button
            ref={triggerRef}
            type="button"
            disabled={disabled}
            aria-label={menuAriaLabel}
            aria-expanded={effectiveMenuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex min-h-11 w-9 shrink-0 items-center justify-center rounded-r-xl border-l border-white/25 text-inherit transition-colors hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${effectiveMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </div>
      )}

      {effectiveMenuOpen && (
        <div
          role="menu"
          aria-label={menuAriaLabel || label}
          className="absolute right-0 top-full z-30 mt-1.5 w-56 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-800"
        >
          {menuItems.map((item) => {
            const ItemIcon = item.icon;
            return (
              <button
                key={item.key || item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  item.onClick?.();
                }}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-700/80 dark:hover:text-white"
              >
                {ItemIcon && <ItemIcon className={`h-4 w-4 shrink-0 ${item.iconClassName || 'text-slate-500'}`} aria-hidden="true" />}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
