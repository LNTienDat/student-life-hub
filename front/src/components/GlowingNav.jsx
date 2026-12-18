import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation } from 'react-router-dom';
import { prefetchRoute } from '../utils/routePrefetch';

const ACTIVE_THEMES = {
  '/dashboard': 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-500/25 font-semibold',
  '/mon-hoc': 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-500/25 font-semibold',
  '/lich-hoc': 'bg-gradient-to-r from-sky-600 to-cyan-500 text-white shadow-md shadow-sky-500/25 font-semibold',
  '/deadline': 'bg-gradient-to-r from-violet-600 to-purple-500 text-white shadow-md shadow-violet-500/25 font-semibold',
  '/tai-chinh': 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-500/25 font-semibold',
  '/ho-so': 'bg-gradient-to-r from-rose-600 to-pink-500 text-white shadow-md shadow-rose-500/25 font-semibold',
};

export default function GlowingNav({ menu, collapsed = false, onItemClick }) {
  const { pathname } = useLocation();
  const [tooltip, setTooltip] = useState(null);
  const activeTooltip = collapsed && tooltip && tooltip.pathname === pathname ? tooltip : null;

  useEffect(() => {
    if (!activeTooltip) return undefined;
    const hide = () => setTooltip(null);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') hide();
    };
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeTooltip]);

  function showTooltip(event, item) {
    if (!collapsed || typeof document === 'undefined') return;
    if (document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]')) {
      setTooltip(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const preferRight = rect.right + 170 <= vw;
    const top = Math.min(Math.max(16, rect.top + rect.height / 2), vh - 16);
    setTooltip({
      pathname,
      path: item.path,
      label: item.label,
      top,
      left: preferRight ? rect.right + 16 : Math.max(8, rect.left - 16),
      alignRight: !preferRight,
    });
  }

  return (
    <div className="flex flex-col gap-1">
      {menu.map((item) => {
        const activeClass = ACTIVE_THEMES[item.path] || 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold';
        const extraMatch = typeof item.isMatch === 'function' ? item.isMatch(pathname) : false;
        const Icon = item.Icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/dashboard'}
            onClick={(event) => {
              setTooltip(null);
              onItemClick?.(event);
            }}
            onMouseEnter={(event) => { prefetchRoute(item.path); showTooltip(event, item); }}
            onMouseLeave={() => setTooltip((prev) => (prev?.path === item.path ? null : prev))}
            onFocus={(event) => { prefetchRoute(item.path); showTooltip(event, item); }}
            onBlur={() => setTooltip((prev) => (prev?.path === item.path ? null : prev))}
            className={({ isActive }) =>
              `group relative flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all ${
                collapsed ? 'justify-center px-2' : ''
              } ${
                isActive || extraMatch
                  ? activeClass
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
              }`
            }
          >
            {Icon && <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />}
            <span className={collapsed ? 'sr-only' : 'whitespace-nowrap truncate'}>{item.label}</span>
          </NavLink>
        );
      })}
      {activeTooltip && typeof document !== 'undefined' && createPortal(
        <div
          role="tooltip"
          style={{
            top: `${activeTooltip.top}px`,
            left: `${activeTooltip.left}px`,
            transform: activeTooltip.alignRight ? 'translate(-100%, -50%)' : 'translateY(-50%)',
          }}
          className="pointer-events-none fixed z-[70] whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-slate-700/40 dark:bg-slate-700"
        >
          {activeTooltip.label}
        </div>,
        document.body
      )}
    </div>
  );
}
