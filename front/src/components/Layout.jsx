import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useSemester } from '../hooks/useSemester';
import Avatar from './Avatar';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import useDataRevision from '../hooks/useDataRevision';
import api from '../services/api';
import { startAiSyncBridge } from '../services/aiSyncService';
import { dinhDangNgay } from '../utils/formatters';
import Chatbot from './Chatbot';
import { useTimetableImport } from '../context/TimetableImportContext';
import GlowingNav from './GlowingNav';
import { Bell, Sun, Moon, X, Clock, BookOpen, Wallet, Home, CalendarDays, UserRound, LogOut } from 'lucide-react';

function readSeenNotificationIds(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === 'string').slice(-500) : [];
  } catch {
    return [];
  }
}

function Layout({ children }) {
  useLanguage();
  const [semester] = useSemester();
  const { user, dangXuat } = useAuth();
  const { theme, doiTheme } = useTheme();
  const revision = useDataRevision();
  const navigate = useNavigate();
  const location = useLocation();
  const imageDraft = useTimetableImport();
  const [thongBaos, setThongBaos] = useState([]);
  const [notificationError, setNotificationError] = useState(false);
  const [chuongMo, setChuongMo] = useState(false);
  const notificationKey = `slh:notifications:${user?.id}`;
  const [seenState, setSeenState] = useState(() => ({
    key: notificationKey,
    ids: readSeenNotificationIds(notificationKey),
  }));
  const daXemId = seenState.key === notificationKey ? seenState.ids : readSeenNotificationIds(notificationKey);
  const chuongRef = useRef(null);
  const bellRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }, [location.pathname]);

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
    }
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('mousedown', closeOutside); document.removeEventListener('keydown', closeOnEscape); };
  }, [chuongMo]);

  function remember(ids) {
    const next = [...new Set([...daXemId, ...ids])].slice(-500);
    setSeenState({ key: notificationKey, ids: next });
    try { localStorage.setItem(notificationKey, JSON.stringify(next)); } catch { /* Reading notifications still works without storage. */ }
  }
  const soChuaXem = thongBaos.filter((item) => !daXemId.includes(item.id)).length;
  const menu = [
    { path: '/dashboard', label: tr('Hôm nay') },
    { path: '/mon-hoc', label: tr('Học tập') },
    { path: '/lich-hoc', label: tr('Lịch học') },
    { path: '/deadline', label: tr('Deadline') },
    { path: '/tai-chinh', label: tr('Tài chính') },
    { path: '/ho-so', label: tr('Hồ sơ') },
  ];
  const iconFor = (type) => type === 'deadline' ? <Clock className="h-4 w-4 text-amber-600" />
    : type === 'hoc_tap' ? <BookOpen className="h-4 w-4 text-ink-600" />
      : type === 'ngan_sach' ? <Wallet className="h-4 w-4 text-rose-600" /> : <Bell className="h-4 w-4" />;

  return <div className="app-shell min-h-screen bg-slate-50 dark:bg-slate-900">
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-ink-600 focus:px-4 focus:py-3 focus:text-white">{tr("Chuyển đến nội dung chính")}</a>
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white dark:bg-slate-800">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/dashboard" aria-label={tr("LifeHub — trang Hôm nay")} className="flex shrink-0 items-center gap-2.5" onClick={() => { setChuongMo(false); }}>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-sky-400 text-white shadow-md shadow-indigo-500/25"><BookOpen aria-hidden="true" className="h-5 w-5" /></span>
          <span className="hidden text-lg font-bold tracking-tight text-slate-900 dark:text-white min-[360px]:inline bg-gradient-to-r from-indigo-600 via-indigo-700 to-slate-900 dark:from-indigo-400 dark:via-indigo-300 dark:to-white bg-clip-text text-transparent">LifeHub</span>
        </Link>
        <nav aria-label={tr("Điều hướng chính")} className="hidden min-w-0 lg:block"><GlowingNav menu={menu} /></nav>
        <div className="flex shrink-0 items-center gap-1">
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
                    : thongBaos.map(item => <button type="button" key={item.id} onClick={() => { remember([item.id]); setChuongMo(false); navigate(item.loai === 'deadline' ? '/deadline' : item.loai === 'hoc_tap' ? '/mon-hoc' : '/tai-chinh'); }} className={`flex w-full items-start gap-3 border-t border-slate-100 px-4 py-3 text-left dark:border-slate-700 ${!daXemId.includes(item.id) ? 'bg-ink-50 dark:bg-slate-700/50' : 'hover:bg-slate-50 dark:hover:bg-slate-700/40'}`}>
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
    <main id="main-content" tabIndex={-1} className="mx-auto w-full min-w-0 max-w-7xl p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">
      {location.pathname !== '/lich-hoc' && (imageDraft.busy || imageDraft.rows.length > 0) && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink-200 bg-ink-50 px-4 py-2 text-sm dark:border-slate-600 dark:bg-slate-800">
        <span>{imageDraft.busy ? tr("Đang đọc ảnh lịch học · {0}%", imageDraft.progress) : tr("Đã nhận {0} buổi học · chưa lưu", imageDraft.rows.length)}</span>
        <Link to="/lich-hoc" className="inline-flex min-h-11 items-center font-semibold text-ink-600 dark:text-ink-200">{imageDraft.busy ? tr('Xem tiến trình') : tr('Kiểm tra và lưu')}</Link>
      </div>}
      <div key={`${location.pathname}:${semester}`}>
        {children || <Outlet />}
      </div>
    </main>
    <nav aria-label={tr("Điều hướng dưới trên điện thoại")} className="fixed inset-x-2 bottom-2 z-40 grid grid-cols-6 gap-0.5 rounded-2xl border border-slate-200 bg-white/95 backdrop-blur-md p-1 shadow-xl dark:border-slate-700 dark:bg-slate-800/95 lg:hidden" style={{ paddingBottom: 'max(4px, env(safe-area-inset-bottom))' }}>
      {menu.map((item, index) => {
        const Icon = [Home, BookOpen, CalendarDays, Clock, Wallet, UserRound][index];
        const active = location.pathname === item.path;
        const mobileThemes = [
          'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300',
          'bg-blue-50 text-blue-600 dark:bg-blue-950/70 dark:text-blue-300',
          'bg-sky-50 text-sky-600 dark:bg-sky-950/70 dark:text-sky-300',
          'bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-300',
          'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-300',
          'bg-rose-50 text-rose-600 dark:bg-rose-950/70 dark:text-rose-300',
        ];
        const activeClass = mobileThemes[index] || 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-200';
        return <Link key={item.path} to={item.path} aria-label={item.label} aria-current={active ? 'page' : undefined} onClick={() => { setChuongMo(false); }} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition-all ${active ? `${activeClass} font-semibold scale-105` : 'text-slate-600 dark:text-slate-300'}`}><Icon aria-hidden="true" className="h-5 w-5"/><span>{item.label}</span></Link>;
      })}
    </nav>
    <Chatbot key={user?.id ?? 'guest'} userId={user?.id} />
  </div>;
}
export default Layout;
