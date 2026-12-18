const TIMEZONE = 'Asia/Ho_Chi_Minh';

const VI_WEEKDAYS = {
  Mon: { long: 'Thứ Hai', short: 'T2' },
  Tue: { long: 'Thứ Ba', short: 'T3' },
  Wed: { long: 'Thứ Tư', short: 'T4' },
  Thu: { long: 'Thứ Năm', short: 'T5' },
  Fri: { long: 'Thứ Sáu', short: 'T6' },
  Sat: { long: 'Thứ Bảy', short: 'T7' },
  Sun: { long: 'Chủ Nhật', short: 'CN' },
};

const EN_WEEKDAYS = {
  Mon: { long: 'Monday', short: 'Mon' },
  Tue: { long: 'Tuesday', short: 'Tue' },
  Wed: { long: 'Wednesday', short: 'Wed' },
  Thu: { long: 'Thursday', short: 'Thu' },
  Fri: { long: 'Friday', short: 'Fri' },
  Sat: { long: 'Saturday', short: 'Sat' },
  Sun: { long: 'Sunday', short: 'Sun' },
};

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIMEZONE,
  weekday: 'short',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatVietnamClock(date = new Date(), language = 'vi') {
  const safeDate = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const map = Object.fromEntries(partsFormatter.formatToParts(safeDate).map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  const day = Number(map.day);
  const month = Number(map.month);
  const year = Number(map.year);
  const dayPad = String(day).padStart(2, '0');
  const monthPad = String(month).padStart(2, '0');
  const timeFull = `${hour}:${map.minute}:${map.second}`;
  const timeShort = `${hour}:${map.minute}`;
  const isoDate = `${year}-${monthPad}-${dayPad}`;

  if (language === 'en') {
    const wd = EN_WEEKDAYS[map.weekday] || { long: map.weekday, short: map.weekday };
    const mName = EN_MONTHS[month - 1] || monthPad;
    const wideDate = `${wd.long}, ${mName} ${day}`;
    const compactDate = `${wd.short}, ${dayPad}/${monthPad}`;
    return {
      isoDate,
      wideDate,
      timeFull,
      compactDate,
      timeShort,
      wide: `${wideDate} · ${timeFull}`,
      compact: `${compactDate} · ${timeShort}`,
    };
  }

  const wd = VI_WEEKDAYS[map.weekday] || { long: map.weekday, short: map.weekday };
  const wideDate = `${wd.long}, ${day} tháng ${month}`;
  const compactDate = `${wd.short}, ${dayPad}/${monthPad}`;
  return {
    isoDate,
    wideDate,
    timeFull,
    compactDate,
    timeShort,
    wide: `${wideDate} · ${timeFull}`,
    compact: `${compactDate} · ${timeShort}`,
  };
}
