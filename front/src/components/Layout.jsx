import { t as tr, getLanguage } from '../i18n/language';
import { formatVietnamClock } from '../utils/vietnamClock';
import useLanguage from '../hooks/useLanguage';
import { useSemester } from '../hooks/useSemester';
import Avatar from './Avatar';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation, useNavigationType, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import useDataRevision from '../hooks/useDataRevision';
import api from '../services/api';
import { startAiSyncBridge } from '../services/aiSyncService';
import { dinhDangNgay } from '../utils/formatters';
import Chatbot from './Chatbot';
import SemesterPicker from './SemesterPicker';
import { useTimetableImport } from '../context/TimetableImportContext';
import GlowingNav from './GlowingNav';
import { Bell, Sun, Moon, X, Clock, BookOpen, Wallet, Home, CalendarDays, UserRound, LogOut, Menu } from 'lucide-react';

function SidebarArrowIcon({ direction = 'left', compact = false }) {
  return compact ? (
    <svg
      viewBox="0 0 36 16"
      fill="none"
      aria-hidden="true"
      className={`h-4 w-7 ${direction === 'right' ? 'rotate-180' : ''}`}
    >
      <path
        d="M33 8H3M3 8L9 2.5M3 8L9 13.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  ) : (
    <svg
      viewBox="0 0 80 16"
      fill="none"
      aria-hidden="true"
      className={`h-4 w-20 ${direction === 'right' ? 'rotate-180' : ''}`}
    >
      <path
        d="M77 8H3M3 8L9.5 2.5M3 8L9.5 13.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function readSeenNotificationIds(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === 'string').slice(-500) : [];
  } catch {
    return [];
  }
}

function VietnamHeaderClock() {
  useLanguage();
  const [clockNow, setClockNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const vnClock = formatVietnamClock(clockNow, getLanguage());

  return (
    <div
      aria-label={tr('Ngày và giờ Việt Nam')}
      data-testid="vietnam-clock"
      className="min-w-0 truncate rounded-xl bg-slate-100/80 px-2.5 py-1 text-[13px] sm:text-[15px] leading-tight text-slate-600 dark:bg-slate-700/50 dark:text-slate-300"
    >
      <span className="hidden sm:inline">
        <span className="font-medium">{vnClock.wideDate}</span>
        <span className="mx-1.5 text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
        <strong className="font-bold tabular-nums text-slate-950 dark:text-white">{vnClock.timeFull}</strong>
      </span>
      <span className="sm:hidden">
        <span className="font-medium">{vnClock.compactDate}</span>
        <span className="mx-1 text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
        <strong className="font-bold tabular-nums text-slate-950 dark:text-white">{vnClock.timeShort}</strong>
      </span>
    </div>
  );
}

function Layout({ children }) {
  useLanguage();
  useSemester();
  const { user, dangXuat } = useAuth();
  const { theme, doiTheme } = useTheme();
  const revision = useDataRevision();
  const navigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();
  const scrollByLocationRef = useRef(new Map());
  const prevLocationRef = useRef({ key: location.key, pathname: location.pathname });
  const imageDraft = useTimetableImport();
  const [thongBaos, setThongBaos] = useState([]);
  const [notificationError, setNotificationError] = useState(false);
  const [chuongMo, setChuongMo] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('slh:sidebar-collapsed') === '1'; }
    catch { return false; }
  });
  const notificationKey = `slh:notifications:${user?.id}`;
  const [seenState, setSeenState] = useState(() => ({
    key: notificationKey,
    ids: readSeenNotificationIds(notificationKey),
  }));
  const daXemId = seenState.key === notificationKey ? seenState.ids : readSeenNotificationIds(notificationKey);
  const chuongRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    const prev = prevLocationRef.current;
    if (prev.key !== location.key) {
      scrollByLocationRef.current.set(prev.key, window.scrollY || 0);
      prevLocationRef.current = { key: location.key, pathname: location.pathname };
    }
    if (location.pathname === '/tai-lieu') {
      try {
        if (sessionStorage.getItem('slh:tailieu-restore') === '1') return;
      } catch { /* ignore */ }
    }
    if (typeof window === 'undefined' || typeof window.scrollTo !== 'function') return;
    if (navigationType === 'POP') {
      const savedY = scrollByLocationRef.current.get(location.key);
      if (typeof savedY === 'number') {
        requestAnimationFrame(() => window.scrollTo(0, savedY));
      }
      return;
    }
    if (prev.pathname !== location.pathname) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.key, navigationType]);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const notifications = await api.get('/thong-bao');
        if (!active) return;
        setNotificationError(false);
        setThongBaos(notifications.data.thongBaos || []);
      } catch {
        if (active) setNotificationError(true);
      }
    }
    refresh();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 5 * 60 * 1000);
    return () => { active = false; clearInterval(timer); };
  }, [revision, user?.id]);

  useEffect(() => {
    if (!user?.id) return undefined;
    return startAiSyncBridge(user.id);
  }, [user?.id]);

  useEffect(() => {
    function closeOutside(event) {
      if (!chuongRef.current?.contains(event.target)) setChuongMo(false);
    }
    function closeOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (chuongMo) { setChuongMo(false); bellRef.current?.focus(); }
      if (mobileMenuOpen) { setMobileMenuOpen(false); }
    }
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('mousedown', closeOutside); document.removeEventListener('keydown', closeOnEscape); };
  }, [chuongMo, mobileMenuOpen]);

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try { localStorage.setItem('slh:sidebar-collapsed', next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  }

  function remember(ids) {
    const next = [...new Set([...daXemId, ...ids])].slice(-500);
    setSeenState({ key: notificationKey, ids: next });
    try { localStorage.setItem(notificationKey, JSON.stringify(next)); } catch { /* Reading notifications still works without storage. */ }
  }
  const soChuaXem = thongBaos.filter((item) => !daXemId.includes(item.id)).length;
  const isStudyPath = (p) => p === '/mon-hoc' || p === '/on-tap' || p === '/tai-lieu' || p.startsWith('/tai-lieu/');
  const navMenu = [
    { path: '/dashboard', label: tr('Hôm nay'), Icon: Home },
    { path: '/mon-hoc', label: tr('Học tập'), Icon: BookOpen, isMatch: isStudyPath },
    { path: '/lich-hoc', label: tr('Lịch học'), Icon: CalendarDays },
    { path: '/deadline', label: tr('Deadline'), Icon: Clock },
    { path: '/tai-chinh', label: tr('Tài chính'), Icon: Wallet },
    { path: '/ho-so', label: tr('Hồ sơ'), Icon: UserRound },
  ];
  const iconFor = (type) => type === 'deadline' ? <Clock className="h-4 w-4 text-amber-600" />
    : type === 'hoc_tap' ? <BookOpen className="h-4 w-4 text-ink-600" />
      : type === 'ngan_sach' ? <Wallet className="h-4 w-4 text-rose-600" /> : <Bell className="h-4 w-4" />;

  return <div className="app-shell min-h-screen bg-[#F1F5F9] dark:bg-slate-900 lg:flex">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-ink-600 focus:px-4 focus:py-3 focus:text-white">{tr("Chuyển đến nội dung chính")}</a>

    {/* Desktop collapsible left sidebar */}
    <aside
      aria-label={tr("Thanh điều hướng bên trái")}
      className={`hidden lg:flex lg:z-30 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:h-dvh border-r border-slate-200 bg-white dark:border-slate-700/70 dark:bg-slate-800 transition-[width] duration-200 ${
        sidebarCollapsed ? 'lg:w-16' : 'lg:w-[160px]'
      }`}
    >
      <div className={`flex h-16 shrink-0 items-center border-b border-slate-200 dark:border-slate-700/70 ${sidebarCollapsed ? 'justify-center px-2' : 'px-4'}`}>
        <Link to="/dashboard" aria-label={tr("LifeHub — trang Hôm nay")} className={`flex min-w-0 items-center gap-2.5 ${sidebarCollapsed ? 'justify-center' : ''}`} onClick={() => { setChuongMo(false); }}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-sky-400 text-white shadow-md shadow-indigo-500/25"><BookOpen aria-hidden="true" className="h-5 w-5" /></span>
          {!sidebarCollapsed && <span className="truncate text-lg font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 dark:from-indigo-400 dark:via-indigo-300 dark:to-white bg-clip-text text-transparent">LifeHub</span>}
        </Link>
      </div>
      <nav aria-label={tr("Điều hướng chính")} className="min-h-0 flex-1 overflow-y-auto p-2.5">
        <GlowingNav menu={navMenu} collapsed={sidebarCollapsed} />
      </nav>
      <div className="flex shrink-0 justify-center p-2.5">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={sidebarCollapsed ? tr('Mở rộng thanh bên') : tr('Thu gọn thanh bên')}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? tr('Mở rộng thanh bên') : tr('Thu gọn thanh bên')}
          className={`inline-flex h-11 ${sidebarCollapsed ? 'w-11' : 'w-28'} items-center justify-center rounded-xl border border-slate-200 bg-slate-50/90 text-slate-600 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:border-slate-600/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:bg-slate-700/80 dark:hover:text-white dark:focus-visible:ring-offset-slate-800`}
        >
          <SidebarArrowIcon direction={sidebarCollapsed ? 'right' : 'left'} compact={sidebarCollapsed} />
        </button>
      </div>
    </aside>

    {/* Mobile slide-over drawer */}
    {mobileMenuOpen && (
      <div className="fixed inset-0 z-50 lg:hidden">
        <div
          aria-hidden="true"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs"
        />
        <aside
          id="mobile-nav-drawer"
          aria-label={tr("Menu điều hướng")}
          className="fixed inset-y-0 left-0 z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-800"
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-700/70">
            <Link to="/dashboard" aria-label={tr("LifeHub — trang Hôm nay")} className="flex items-center gap-2.5" onClick={() => { setMobileMenuOpen(false); setChuongMo(false); }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-sky-400 text-white shadow-md shadow-indigo-500/25"><BookOpen aria-hidden="true" className="h-5 w-5" /></span>
              <span className="text-lg font-bold tracking-tight bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 dark:from-indigo-400 dark:via-indigo-300 dark:to-white bg-clip-text text-transparent">LifeHub</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label={tr("Đóng menu điều hướng")}
              className="shell-icon"
            >
              <X aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
          <nav aria-label={tr("Điều hướng trên điện thoại")} className="flex-1 overflow-y-auto p-3">
            <GlowingNav menu={navMenu} onItemClick={() => { setMobileMenuOpen(false); setChuongMo(false); }} />
          </nav>
        </aside>
      </div>
    )}

    <div className={`flex min-w-0 flex-1 flex-col transition-[margin-left] duration-200 ${sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-[160px]'}`}>
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-700/70 dark:bg-slate-800/95">
      <div className="flex h-16 items-center justify-between gap-2 px-3 sm:px-6 lg:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={tr("Mở menu điều hướng")}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-drawer"
            className="shell-icon lg:hidden"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
          <Link to="/dashboard" aria-label={tr("LifeHub — trang Hôm nay")} className="flex shrink-0 items-center gap-2 lg:hidden" onClick={() => { setChuongMo(false); }}>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-sky-400 text-white shadow-sm"><BookOpen aria-hidden="true" className="h-4 w-4" /></span>
          </Link>
          <VietnamHeaderClock />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <SemesterPicker variant="header" />
          <div ref={chuongRef} className="relative">
            <button ref={bellRef} type="button" onClick={() => setChuongMo(open => !open)} className="shell-icon relative" aria-label={tr("Thông báo{0}", soChuaXem ? ` (${soChuaXem} chưa đọc)` : '')} aria-expanded={chuongMo} aria-controls="notification-panel">
              <Bell aria-hidden="true" className="h-5 w-5" />
              {soChuaXem > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-[1.1rem] min-w-[1.1rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white">
                  {soChuaXem > 9 ? '9+' : soChuaXem}
                </span>
              )}
            </button>
            {chuongMo && <section id="notification-panel" aria-label={tr("Thông báo")} className="absolute right-0 top-full z-10 mt-3 w-80 max-w-[calc(100vw-6rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-800">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700"><h2 className="text-sm font-semibold text-slate-900 dark:text-white">{tr("Thông báo (")}{soChuaXem})</h2><button type="button" className="shell-icon" onClick={() => setChuongMo(false)} aria-label={tr("Đóng thông báo")}><X className="h-4 w-4" /></button></div>
              {thongBaos.length > 0 && <button type="button" onClick={() => remember(thongBaos.map(item => item.id))} className="min-h-11 px-4 text-xs font-semibold text-ink-600 dark:text-ink-300">{tr("Đánh dấu tất cả đã đọc")}</button>}
              <div className="max-h-[60dvh] overflow-y-auto">
                {notificationError ? <p role="alert" className="p-5 text-sm text-rose-600 dark:text-rose-400">{tr("Chưa tải được thông báo. Kiểm tra kết nối rồi mở lại trang.")}</p>
                  : thongBaos.length === 0 ? <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">{tr("Bạn chưa có thông báo mới.")}</p>
                    : thongBaos.map(item => <button type="button" key={item.id} onClick={() => { remember([item.id]); setChuongMo(false); navigate(item.loai === 'deadline' ? (item.deadlineId ? `/deadline?open=${item.deadlineId}` : '/deadline') : item.loai === 'hoc_tap' ? '/mon-hoc' : '/tai-chinh'); }} className={`flex w-full items-start gap-3 border-t border-slate-100 px-4 py-3 text-left dark:border-slate-700 ${!daXemId.includes(item.id) ? 'bg-ink-50 dark:bg-slate-700/50' : 'hover:bg-slate-50 dark:hover:bg-slate-700/40'}`}>
                      <span className="mt-0.5 shrink-0">{iconFor(item.loai)}</span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{(() => { const rawTitle = String(item.tieuDe || ''); const title = item.loai === 'deadline' ? rawTitle.replace(/^Deadline sắp hết hạn:\s*/u, 'Deadline: ') : rawTitle; return title.length > 44 ? title.slice(0, 44).trimEnd() + '…' : title; })()}</span><span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{item.loai === 'deadline' ? dinhDangNgay(item.thoiGian) || tr('Chưa xác định ngày') : item.moTa}</span></span>
                    </button>)}
              </div>
            </section>}
          </div>
          <button type="button" onClick={doiTheme} className="shell-icon" aria-label={theme === 'dark' ? tr('Chuyển sang giao diện sáng') : tr('Chuyển sang giao diện tối')} title={theme === 'dark' ? tr('Giao diện sáng') : tr('Giao diện tối')}>{theme === 'dark' ? <Sun aria-hidden="true" className="h-5 w-5" /> : <Moon aria-hidden="true" className="h-5 w-5" />}</button>
          <Link to="/ho-so" title={user?.ten} aria-label={tr("Hồ sơ của {0}", user?.ten || 'bạn')} className="ml-2 hidden min-w-0 items-center gap-2 border-l border-slate-200 pl-3 dark:border-slate-700 lg:flex">
            <Avatar value={user?.avatar} name={user?.ten} size="h-8 w-8" />
            <span className="hidden max-w-24 truncate text-sm font-medium text-slate-700 dark:text-slate-200 xl:block">{user?.ten}</span>
          </Link>
          <button
            type="button"
            onClick={() => { dangXuat(); navigate('/login', { replace: true }); }}
            className="shell-icon text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            aria-label={tr('Đăng xuất')}
            title={tr('Đăng xuất')}
          >
            <LogOut aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="w-full min-w-0 flex-1 p-4 pb-12 sm:p-6 lg:px-8 lg:py-6">
      {location.pathname !== '/lich-hoc' && (imageDraft.busy || imageDraft.rows.length > 0) && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2 text-sm dark:border-slate-600 dark:bg-slate-800">
        <span>{imageDraft.busy ? tr("Đang đọc ảnh lịch học · {0}%", imageDraft.progress) : tr("Đã nhận {0} buổi học · chưa lưu", imageDraft.rows.length)}</span>
        <Link to="/lich-hoc" className="inline-flex min-h-11 items-center font-semibold text-ink-600 dark:text-ink-200">{imageDraft.busy ? tr('Xem tiến trình') : tr('Kiểm tra và lưu')}</Link>
      </div>}
      <div>
        {children || <Outlet />}
      </div>
    </main>
    </div>
    <Chatbot key={user?.id ?? 'guest'} userId={user?.id} />
  </div>;
}
export default Layout;
