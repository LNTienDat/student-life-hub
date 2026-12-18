const META_PREFIX = '{"__slhMeta":1';

function sanitizeHttpUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href.slice(0, 1000);
    }
  } catch { /* Reject invalid or non-http(s) URLs */ }
  return '';
}

function decodeDeadlineMeta(moTa) {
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
        const end = typeof parsed.examEndTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(parsed.examEndTime.trim())
          ? parsed.examEndTime.trim()
          : '';
        return {
          note: typeof parsed.note === 'string' ? parsed.note : '',
          briefUrl: sanitizeHttpUrl(parsed.briefUrl),
          submitUrl: sanitizeHttpUrl(parsed.submitUrl),
          remindMinutes: Number.isFinite(remind) && remind > 0 ? remind : null,
          snoozeUntil: snooze,
          isExam: Boolean(parsed.isExam),
          examRoom: typeof parsed.examRoom === 'string' ? parsed.examRoom.trim().slice(0, 60) : '',
          examEndTime: end,
          hocKy: typeof parsed.hocKy === 'string' ? parsed.hocKy.trim().slice(0, 100) : '',
        };
      }
    } catch { /* Fall back to plain note */ }
  }
  return { ...empty, note: moTa };
}

module.exports = { decodeDeadlineMeta, sanitizeHttpUrl };
