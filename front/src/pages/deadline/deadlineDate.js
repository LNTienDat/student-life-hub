import { dinhDangNgay } from '../../utils/formatters.js';

const VN_TZ = 'Asia/Ho_Chi_Minh';
const vnFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: VN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

function vnParts(date) {
  const map = Object.fromEntries(vnFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === '24' ? '00' : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

// A date-only deadline expires at the end of the chosen Vietnam day, not at midnight.
export function deadlineToISO(value) {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T([0-2]\d):([0-5]\d))?$/.exec(String(value || ''));
  if (!match) throw new Error('Vui lòng chọn ngày hạn chót hợp lệ.');
  const isoInput = match[2] ? `${match[1]}T${match[2]}:${match[3]}:00+07:00` : `${match[1]}T23:59:59.999+07:00`;
  const date = new Date(isoInput);
  if (!Number.isFinite(date.getTime())) throw new Error('Vui lòng chọn ngày hạn chót hợp lệ.');
  const p = vnParts(date);
  if (`${p.year}-${p.month}-${p.day}` !== match[1]) throw new Error('Vui lòng chọn ngày hạn chót hợp lệ.');
  return date.toISOString();
}

export function deadlineHasTime(value) {
  if (!value) return false;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return false;
  const p = vnParts(date);
  return !(p.hour === '23' && p.minute === '59' && p.second === '59' && date.getMilliseconds() === 999);
}

export function deadlineInputValue(value) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const p = vnParts(date);
  const dateStr = `${p.year}-${p.month}-${p.day}`;
  return deadlineHasTime(value) ? `${dateStr}T${p.hour}:${p.minute}` : dateStr;
}

export function formatDeadlineDate(value) {
  return dinhDangNgay(value, deadlineHasTime(value));
}

export function defaultDeadlineDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
  const part = name => parts.find(p=>p.type===name).value;
  return part('year')+'-'+part('month')+'-'+part('day');
}
export function deadlineCountdown(value, now = Date.now()) {
  const due = new Date(value).getTime(), current = new Date(now).getTime();
  if(!value||!Number.isFinite(due)||!Number.isFinite(current))return '';
  const day = time => Math.floor(Date.parse(defaultDeadlineDate(new Date(time))+'T00:00:00Z')/86400000);
  const difference=day(due)-day(current);
  if(due<current)return difference<0?'Quá '+Math.abs(difference)+' ngày':'Đã quá hạn';
  return difference===0?'Hôm nay':'Còn '+difference+' ngày';
}
