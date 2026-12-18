const META_PREFIX = '{"__slhMeta":1';

export const REMIND_OPTIONS = [
  { value: '', label: 'Mặc định (3 ngày)' },
  { value: '4320', label: 'Trước 3 ngày' },
  { value: '2880', label: 'Trước 2 ngày' },
  { value: '1440', label: 'Trước 1 ngày' },
  { value: '60', label: 'Trước 1 giờ' },
];

export function sanitizeHttpUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href.slice(0, 1000);
    }
  } catch { /* Invalid or unsafe URL protocol */ }
  return '';
}

function sanitizeClock(raw) {
  const val = String(raw || '').trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(val) ? val : '';
}

export function decodeDeadlineMeta(moTa) {
  const empty = {
    note: '',
    briefUrl: '',
    submitUrl: '',
    remindMinutes: null,
    snoozeUntil: null,
    isExam: false,
    examRoom: '',
    examEndTime: '',
    hocKy: '',
  };
  if (typeof moTa !== 'string' || !moTa.trim()) return empty;
  const trimmed = moTa.trim();
  if (trimmed.startsWith(META_PREFIX)) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && parsed.__slhMeta === 1) {
        const remind = Number(parsed.remindMinutes);
        const snooze = parsed.snoozeUntil && Number.isFinite(new Date(parsed.snoozeUntil).getTime())
          ? String(parsed.snoozeUntil)
          : null;
        return {
          note: typeof parsed.note === 'string' ? parsed.note : '',
          briefUrl: sanitizeHttpUrl(parsed.briefUrl),
          submitUrl: sanitizeHttpUrl(parsed.submitUrl),
          remindMinutes: Number.isFinite(remind) && remind > 0 ? remind : null,
          snoozeUntil: snooze,
          isExam: Boolean(parsed.isExam),
          examRoom: typeof parsed.examRoom === 'string' ? parsed.examRoom.trim().slice(0, 60) : '',
          examEndTime: sanitizeClock(parsed.examEndTime),
          hocKy: typeof parsed.hocKy === 'string' ? parsed.hocKy.trim().slice(0, 100) : '',
        };
      }
    } catch { /* Fallback to plain note */ }
  }
  return { ...empty, note: moTa };
}

export function encodeDeadlineMeta({
  note = '',
  briefUrl = '',
  submitUrl = '',
  remindMinutes = null,
  snoozeUntil = null,
  isExam = false,
  examRoom = '',
  examEndTime = '',
  hocKy = '',
} = {}) {
  const cleanNote = String(note || '').trim().slice(0, 2000);
  const cleanBrief = sanitizeHttpUrl(briefUrl);
  const cleanSubmit = sanitizeHttpUrl(submitUrl);
  const remindNum = Number(remindMinutes);
  const cleanRemind = Number.isFinite(remindNum) && remindNum > 0 ? Math.round(remindNum) : null;
  const cleanSnooze = snoozeUntil && Number.isFinite(new Date(snoozeUntil).getTime())
    ? new Date(snoozeUntil).toISOString()
    : null;
  const examFlag = Boolean(isExam);
  const cleanRoom = examFlag ? String(examRoom || '').trim().slice(0, 60) : '';
  const cleanEndTime = examFlag ? sanitizeClock(examEndTime) : '';
  const cleanHocKy = examFlag ? String(hocKy || '').trim().slice(0, 100) : '';

  if (!cleanBrief && !cleanSubmit && !cleanRemind && !cleanSnooze && !examFlag) {
    return cleanNote || null;
  }

  return JSON.stringify({
    __slhMeta: 1,
    ...(cleanNote ? { note: cleanNote } : {}),
    ...(cleanBrief ? { briefUrl: cleanBrief } : {}),
    ...(cleanSubmit ? { submitUrl: cleanSubmit } : {}),
    ...(cleanRemind ? { remindMinutes: cleanRemind } : {}),
    ...(cleanSnooze ? { snoozeUntil: cleanSnooze } : {}),
    ...(examFlag ? { isExam: true } : {}),
    ...(cleanRoom ? { examRoom: cleanRoom } : {}),
    ...(cleanEndTime ? { examEndTime: cleanEndTime } : {}),
    ...(cleanHocKy ? { hocKy: cleanHocKy } : {}),
  });
}

/**
 * Compute 20:00 tonight (or tomorrow 20:00 if already past 20:00) in Asia/Ho_Chi_Minh.
 */
export function tonightSnoozeIso(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now).map((p) => [p.type, p.value])
  );
  const hour = Number(parts.hour);
  const baseDay = `${parts.year}-${parts.month}-${parts.day}`;
  const target = new Date(`${baseDay}T20:00:00+07:00`);
  if (hour >= 20) target.setUTCDate(target.getUTCDate() + 1);
  return target.toISOString();
}
