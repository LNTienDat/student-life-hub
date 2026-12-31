import { decodeDeadlineMeta } from '../../utils/deadlineMeta.js';
import { addDays, vietnamDate } from '../thoikhoabieu/weekUtils.js';

const vietnamDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });

export function localDayKey(date) {
  const parts = Object.fromEntries(vietnamDay.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${Number(parts.month)}-${Number(parts.day)}`;
}

export function getTodayClasses(classes, now) {
  const date = vietnamDate(now);
  const weekday = (new Date(date + 'T12:00:00+07:00').getUTCDay() || 7) + 1;
  const minutes = Math.floor((now.getTime() - Date.parse(date + 'T00:00:00+07:00')) / 60000);
  const toMinutes = (time) => {
    if (!time || typeof time !== 'string' || !time.includes(':')) return 0;
    const [hour, minute] = time.split(':').map(Number);
    return (Number.isFinite(hour) ? hour : 0) * 60 + (Number.isFinite(minute) ? minute : 0);
  };
  return (classes || []).filter(item => item.ngayHoc ? item.ngayHoc === date : Number(item.thu) === weekday)
    .sort((a, b) => String(a.gioBatDau || '').localeCompare(String(b.gioBatDau || '')))
    .map((item) => ({
      ...item,
      status: minutes >= toMinutes(item.gioKetThuc) ? 'done'
        : minutes >= toMinutes(item.gioBatDau) ? 'ongoing' : 'upcoming',
    }));
}

export function getUrgentDeadlines(deadlines, now) {
  const nextWeek = new Date(now);
  nextWeek.setDate(nextWeek.getDate() + 7);
  const pending = deadlines.filter((item) => item.trangThai !== 'hoan_thanh'
    && Number.isFinite(new Date(item.hanChot).getTime()));
  const overdue = pending.filter((item) => new Date(item.hanChot) < now);
  const dueToday = pending.filter((item) => new Date(item.hanChot) >= now
    && localDayKey(new Date(item.hanChot)) === localDayKey(now));
  const upcoming = pending.filter((item) => new Date(item.hanChot) >= now
    && new Date(item.hanChot) <= nextWeek);
  return {
    overdue, dueToday,
    items: [...overdue, ...upcoming].sort((a, b) => new Date(a.hanChot) - new Date(b.hanChot)),
  };
}

export function getDailyBudget(budgets, now) {
  if (!budgets.length) return null;
  const parts = Object.fromEntries(vietnamDay.formatToParts(now).map((part) => [part.type, part.value]));
  const daysInMonth = new Date(Date.UTC(Number(parts.year), Number(parts.month), 0)).getUTCDate();
  const daysLeft = Math.max(1, daysInMonth - Number(parts.day) + 1);
  // An overspent category must not silently reduce another category's allowance.
  const remaining = budgets.reduce((sum, item) => sum + Math.max(0, item.soTienToiDa - item.daChi), 0);
  return { remaining, daysLeft, perDay: Math.floor(remaining / daysLeft),
    exceeded: budgets.filter((item) => item.daChi > item.soTienToiDa).length };
}

function dayNumber(date) {
  const parts = Object.fromEntries(vietnamDay.formatToParts(date).map(part => [part.type, part.value]));
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86400000;
}

// Include all of the third calendar day, including date-only deadlines at 23:59.
export function getDeadlineAlert(deadline, now = new Date()) {
  if (!deadline || deadline.trangThai === 'hoan_thanh') return null;
  const due = new Date(deadline.hanChot), current = new Date(now);
  if (!Number.isFinite(due.getTime()) || !Number.isFinite(current.getTime())) return null;

  const meta = decodeDeadlineMeta(deadline.moTa);
  if (meta.snoozeUntil && new Date(meta.snoozeUntil) > current) return null;

  if (due < current) return { kind: 'overdue', label: 'Quá hạn' };

  if (meta.remindMinutes) {
    const diffMinutes = (due.getTime() - current.getTime()) / 60000;
    if (diffMinutes > meta.remindMinutes) return null;
  }

  const days = dayNumber(due) - dayNumber(current);
  if (!meta.remindMinutes && days > 3) return null;
  return { kind: 'soon', label: days === 0 ? 'Đến hạn hôm nay' : days === 1 ? 'Đến hạn ngày mai' : 'Còn ' + days + ' ngày' };
}

/**
 * Build a unified 7-day rolling schedule combining classes, exams, deadlines, and due flashcards.
 */
export function buildSevenDaySchedule({
  classesThisWeek = [],
  classesNextWeek = [],
  deadlines = [],
  dueCardsCount = 0,
  now = new Date(),
} = {}) {
  const todayIso = vietnamDate(now);
  const combinedClasses = [...(classesThisWeek || []), ...(classesNextWeek || [])];
  const pendingDeadlines = (deadlines || []).filter(
    (d) => d && d.trangThai !== 'hoan_thanh' && Number.isFinite(new Date(d.hanChot).getTime())
  );

  const days = [];
  for (let offset = 0; offset < 7; offset++) {
    const isoDate = addDays(todayIso, offset);
    const dateObj = new Date(`${isoDate}T12:00:00+07:00`);
    const weekday = dateObj.getUTCDay() === 0 ? 8 : dateObj.getUTCDay() + 1;
    const dayKeyStr = localDayKey(dateObj);

    const dayClasses = combinedClasses
      .filter((c) => (c.ngayHoc ? c.ngayHoc === isoDate : Number(c.thu) === weekday && offset < 7))
      .sort((a, b) => String(a.gioBatDau || '').localeCompare(String(b.gioBatDau || '')));

    // Deduplicate if both weeks were passed without ngayHoc
    const seenClassKeys = new Set();
    const uniqueClasses = [];
    for (const c of dayClasses) {
      const k = c.occurrenceId || `${c.id}:${c.gioBatDau}:${isoDate}`;
      if (seenClassKeys.has(k)) continue;
      seenClassKeys.add(k);
      uniqueClasses.push(c);
    }

    const dayTasks = pendingDeadlines
      .filter((d) => localDayKey(new Date(d.hanChot)) === dayKeyStr)
      .sort((a, b) => new Date(a.hanChot) - new Date(b.hanChot));

    const exams = [];
    const tasks = [];
    for (const d of dayTasks) {
      const meta = decodeDeadlineMeta(d.moTa);
      const enriched = { ...d, meta };
      if (meta.isExam) exams.push(enriched);
      else tasks.push(enriched);
    }

    const reviewCount = offset === 0 && dueCardsCount > 0 ? dueCardsCount : 0;
    const totalItems = uniqueClasses.length + exams.length + tasks.length + (reviewCount > 0 ? 1 : 0);

    days.push({
      offset,
      isoDate,
      weekday,
      isToday: offset === 0,
      isTomorrow: offset === 1,
      classes: uniqueClasses,
      exams,
      deadlines: tasks,
      reviewCount,
      totalItems,
    });
  }

  return days;
}
