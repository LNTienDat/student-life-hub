import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import ThemeToggle from './ThemeToggle';
import { useLocation } from 'react-router-dom';
import { useSyncExternalStore } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import pwaClient from '../pwa/runtime';
import { useAuth } from '../context/AuthContext';

export default function PwaStatus() {
  useLanguage();
  const { online, updateReady } = useSyncExternalStore(pwaClient.subscribe, pwaClient.getSnapshot);
  const { user } = useAuth();
  const { pathname } = useLocation();
  const authPage = ['/login', '/register', '/quen-mat-khau', '/dat-lai-mat-khau'].includes(pathname);
  return <div className="text-sm">
    {!online && <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-amber-800"><div className="mx-auto flex max-w-7xl items-start gap-2"><WifiOff className="mt-0.5 h-4 w-4 shrink-0"/><p>{tr("Đang mất kết nối. Điểm, deadline và chi tiêu cần mạng để cập nhật; các thao tác chưa lưu sẽ không tự gửi lại.")}</p></div></div>}
    {updateReady && <div className="border-b border-ink-200 bg-ink-50 px-4 py-3 text-ink-700 dark:text-ink-200"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3"><p role="status">{tr("Có phiên bản LifeHub mới. Lưu việc đang nhập trước khi tải lại.")}</p><button type="button" onClick={() => pwaClient.applyUpdate()} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-ink-600 px-3 text-white"><RefreshCw className="h-4 w-4"/>{tr("Cập nhật và tải lại")}</button></div></div>}
    {!user && authPage && <div className="fixed right-4 top-4 z-40"><ThemeToggle /></div>}
  </div>;
}
