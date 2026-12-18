export const badgeUuTien = (doUu) => {
  switch (doUu) {
    case 'cao':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400 border border-rose-200 dark:border-rose-800';
    case 'thap':
      return 'bg-slate-50 text-emerald-700 dark:bg-slate-700/50 dark:text-emerald-300 border border-slate-200 dark:border-slate-600';
    default:
      return 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400 border border-amber-200 dark:border-amber-800';
  }
};

export const textUuTien = (doUu) => {
  switch (doUu) {
    case 'cao':
      return 'Khẩn cấp';
    case 'thap':
      return 'Thấp';
    default:
      return 'Bình thường';
  }
};

export const taoLich = (thang) => {
  const nam = thang.getFullYear();
  const th = thang.getMonth();
  const ngayDauThang = new Date(nam, th, 1);
  const thuNgayDau = ngayDauThang.getDay() === 0 ? 6 : ngayDauThang.getDay() - 1; // T2 là 0
  const lich = [];
  let ngayHienTai = new Date(nam, th, 1 - thuNgayDau);

  for (let i = 0; i < 42; i++) {
    lich.push(new Date(ngayHienTai));
    ngayHienTai.setDate(ngayHienTai.getDate() + 1);
  }
  return lich;
};

export const khoaNgay = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export function calendarDateIso(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const vnCalendarDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function deadlineVietnamIso(hanChot) {
  if (!hanChot) return '';
  const d = new Date(hanChot);
  if (!Number.isFinite(d.getTime())) return '';
  return vnCalendarDayFormatter.format(d);
}

export function holidayName(holiday, lang = 'vi') {
  if (!holiday) return '';
  if (typeof holiday.name === 'string') return holiday.name;
  return (lang === 'en' ? holiday.name?.en || holiday.name?.vi : holiday.name?.vi || holiday.name?.en) || '';
}

export function formatHolidayDateVn(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

export function holidaysForIso(holidays = [], dateIso) {
  if (!dateIso || !Array.isArray(holidays)) return [];
  return holidays.filter((h) => h && dateIso >= h.startDate && dateIso <= h.endDate);
}

/**
 * Pick up to 3 preview items for a day cell, keeping both holidays and personal deadlines
 * visible when both exist on the same date, and returning remaining overflow count.
 */
export function buildCellPreview(holidaysForDay = [], deadlinesForDay = [], maxItems = 3) {
  const holidays = Array.isArray(holidaysForDay) ? holidaysForDay : [];
  const deadlines = Array.isArray(deadlinesForDay) ? deadlinesForDay : [];
  const total = holidays.length + deadlines.length;
  if (total <= maxItems) {
    return { holidays, deadlines, overflowCount: 0 };
  }
  let holidaySlots = Math.min(holidays.length, deadlines.length > 0 ? Math.max(1, maxItems - 1) : maxItems);
  if (deadlines.length > 0 && holidaySlots >= maxItems) {
    holidaySlots = maxItems - 1;
  }
  const deadlineSlots = Math.min(deadlines.length, maxItems - holidaySlots);
  const shown = holidaySlots + deadlineSlots;
  return {
    holidays: holidays.slice(0, holidaySlots),
    deadlines: deadlines.slice(0, deadlineSlots),
    overflowCount: Math.max(0, total - shown),
  };
}

export const DEADLINE_PRIORITIES = [
  { value: 'cao', label: 'Khẩn cấp' },
  { value: 'binh_thuong', label: 'Bình thường' },
  { value: 'thap', label: 'Thấp' },
];

const priorityRank = new Map(DEADLINE_PRIORITIES.map((item, index) => [item.value, index]));
const priorityOf = item => priorityRank.has(item.doUuTien) ? item.doUuTien : 'binh_thuong';
const dueTime = item => {
  const value = new Date(item.hanChot).getTime();
  return item.hanChot && Number.isFinite(value) ? value : Infinity;
};

// Never reorder the response array: other views can still use the original data.
export function selectDeadlines(items, priority = 'all') {
  const selected = priorityRank.has(priority) ? items.filter(item => priorityOf(item) === priority) : [...items];
  return selected.sort((a, b) => {
    const completed = Number(a.trangThai === 'hoan_thanh') - Number(b.trangThai === 'hoan_thanh');
    if (completed) return completed;
    const importance = priorityRank.get(priorityOf(a)) - priorityRank.get(priorityOf(b));
    if (importance) return importance;
    const aTime = dueTime(a), bTime = dueTime(b);
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;
    return String(a.id ?? '').localeCompare(String(b.id ?? ''), 'en', { numeric: true });
  });
}
