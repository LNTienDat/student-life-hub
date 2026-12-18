import { useEffect, useState } from 'react';
import { msUntilNextVietnamMidnight, vietnamDate } from '../pages/thoikhoabieu/weekUtils';

/**
 * Tracks the current calendar date in Asia/Ho_Chi_Minh without polling every second.
 * Updates cleanly at Vietnam midnight and when the browser tab becomes visible/focused.
 */
export default function useVietnamToday() {
  const [todayIso, setTodayIso] = useState(() => vietnamDate());

  useEffect(() => {
    let timerId;

    function sync() {
      const next = vietnamDate();
      setTodayIso((prev) => (prev === next ? prev : next));
    }

    function scheduleNextMidnight() {
      clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        sync();
        scheduleNextMidnight();
      }, msUntilNextVietnamMidnight());
    }

    function handleVisibilityOrFocus() {
      if (document.visibilityState === 'hidden') return;
      sync();
      scheduleNextMidnight();
    }

    scheduleNextMidnight();
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    return () => {
      clearTimeout(timerId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, []);

  return todayIso;
}
