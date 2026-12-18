export function vietnamDate(value=new Date()) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(value);
}
export function addDays(value,count){const date=new Date(value+'T12:00:00+07:00');return vietnamDate(new Date(date.getTime()+count*86400000));}
export function monday(value=vietnamDate()){const day=new Date(value+'T12:00:00+07:00').getUTCDay();return addDays(value,-((day+6)%7));}
export function shortVietnamDate(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}
export function msUntilNextVietnamMidnight(now = new Date()) {
  const vn = new Date(now.getTime() + 7 * 3600000);
  const passedMs =
    ((vn.getUTCHours() * 60 + vn.getUTCMinutes()) * 60 + vn.getUTCSeconds()) * 1000 +
    vn.getUTCMilliseconds();
  return Math.max(1000, 86400000 - passedMs + 50);
}
