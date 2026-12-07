export function localDayKey(date) {
  const parts = Object.fromEntries(vietnamDay.formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${Number(parts.month)}-${Number(parts.day)}`;
}

export function getTodayClasses(classes, now) {
  const weekday = now.getDay() === 0 ? 8 : now.getDay() + 1;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const toMinutes = (time) => {
    if (!time || typeof time !== 'string' || !time.includes(':')) return 0;
    const [hour, minute] = time.split(':').map(Number);
    return (Number.isFinite(hour) ? hour : 0) * 60 + (Number.isFinite(minute) ? minute : 0);
  };
  return (classes || []).filter((item) => Number(item.thu) === weekday)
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

const vietnamDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });
function dayNumber(date) {
  const parts = Object.fromEntries(vietnamDay.formatToParts(date).map(part => [part.type, part.value]));
  return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) / 86400000;
}

// Include all of the third calendar day, including date-only deadlines at 23:59.
export function getDeadlineAlert(deadline, now = new Date()) {
  if (!deadline || deadline.trangThai === 'hoan_thanh') return null;
  const due = new Date(deadline.hanChot), current = new Date(now);
  if (!Number.isFinite(due.getTime()) || !Number.isFinite(current.getTime())) return null;
  if (due < current) return { kind: 'overdue', label: 'Quá hạn' };
  const days = dayNumber(due) - dayNumber(current);
  if (days > 3) return null;
  return { kind: 'soon', label: days === 0 ? 'Đến hạn hôm nay' : days === 1 ? 'Đến hạn ngày mai' : 'Còn ' + days + ' ngày' };
}
