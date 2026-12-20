import { decodeDeadlineMeta } from '../../utils/deadlineMeta.js';
import { normalizeSemester } from '../../utils/semester.js';
import { addDays, vietnamDate } from './weekUtils.js';

export const CAC_THU = [
  { gia: 2, ten: 'Thứ 2', tat: 'T2' },
  { gia: 3, ten: 'Thứ 3', tat: 'T3' },
  { gia: 4, ten: 'Thứ 4', tat: 'T4' },
  { gia: 5, ten: 'Thứ 5', tat: 'T5' },
  { gia: 6, ten: 'Thứ 6', tat: 'T6' },
  { gia: 7, ten: 'Thứ 7', tat: 'T7' },
  { gia: 8, ten: 'Chủ nhật', tat: 'CN' },
];

export const MAU_MON = [
  'bg-ink-50/80 border-ink-200 text-ink-800 dark:bg-ink-900/30 dark:border-ink-800 dark:text-ink-300',
  'bg-emerald-50/80 border-emerald-200 text-emerald-800 dark:bg-emerald-900/30 dark:border-emerald-800 dark:text-emerald-300',
  'bg-violet-50/80 border-violet-200 text-violet-800 dark:bg-violet-900/30 dark:border-violet-800 dark:text-violet-300',
  'bg-amber-50/80 border-amber-200 text-amber-800 dark:bg-amber-900/30 dark:border-amber-800 dark:text-amber-300',
  'bg-rose-50/80 border-rose-200 text-rose-800 dark:bg-rose-900/30 dark:border-rose-800 dark:text-rose-300',
  'bg-cyan-50/80 border-cyan-200 text-cyan-800 dark:bg-cyan-900/30 dark:border-cyan-800 dark:text-cyan-300',
  'bg-fuchsia-50/80 border-fuchsia-200 text-fuchsia-800 dark:bg-fuchsia-900/30 dark:border-fuchsia-800 dark:text-fuchsia-300',
];

export function mauChoMon(tenMon = '') {
  const str = String(tenMon || '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return MAU_MON[Math.abs(hash) % MAU_MON.length];
}

export function gioSangPhut(gio) {
  if (!gio) return 0;
  const [g, p] = gio.split(':').map(Number);
  return g * 60 + p;
}

export function findScheduleOverlap(candidate, existing = [], excludeId = null) {
  const thu = Number(candidate?.thu);
  const start = candidate?.gioBatDau;
  const end = candidate?.gioKetThuc;
  if (!Number.isInteger(thu) || !start || !end || end <= start) return null;
  const sem = normalizeSemester(candidate?.hocKy);
  return existing.find((item) => {
    if (excludeId != null && item.id === excludeId) return false;
    if (Number(item.thu) !== thu) return false;
    const itemSem = normalizeSemester(item.hocKy);
    if (sem && itemSem && sem !== itemSem) return false;
    return start < item.gioKetThuc && end > item.gioBatDau;
  }) || null;
}

export function formatScheduleConflict(conflict) {
  if (!conflict) return '';
  const dayName = CAC_THU.find((d) => d.gia === Number(conflict.thu))?.ten || `Thứ ${conflict.thu || '?'}`;
  return `Trùng ${conflict.tenMon || 'buổi học'} · ${dayName}, ${conflict.gioBatDau || ''}–${conflict.gioKetThuc || ''}. Hãy chọn giờ khác.`;
}

const vnTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function stripExamTitle(title) {
  return String(title || '').replace(/^Thi\s*[·:-]\s*/i, '').trim() || 'Môn thi';
}

/**
 * Filter active exam deadlines into a specific Monday-Sunday week, scoped to the active semester.
 * Exams tied to a different semester are excluded; untagged legacy exams are marked unassignedSemester.
 */
export function buildWeekExams({ deadlines = [], weekStart, semester = '' } = {}) {
  const weekEnd = addDays(weekStart, 6);
  const activeSem = normalizeSemester(semester);
  const out = [];

  for (const d of deadlines || []) {
    if (!d || d.trangThai === 'hoan_thanh') continue;
    const meta = decodeDeadlineMeta(d.moTa);
    if (!meta.isExam) continue;

    const examSemester = normalizeSemester(d.monHoc?.hocKy || meta.hocKy || '');
    if (activeSem && examSemester && examSemester !== activeSem) continue;

    const due = new Date(d.hanChot);
    if (!Number.isFinite(due.getTime())) continue;
    const iso = vietnamDate(due);
    if (iso < weekStart || iso > weekEnd) continue;

    const timeStr = vnTimeFormatter.format(due).slice(0, 5);
    const dayObj = new Date(`${iso}T12:00:00+07:00`);
    const thuVal = dayObj.getUTCDay() === 0 ? 8 : dayObj.getUTCDay() + 1;
    const startMins = gioSangPhut(timeStr);
    const endMins = meta.examEndTime && gioSangPhut(meta.examEndTime) > startMins
      ? gioSangPhut(meta.examEndTime)
      : Math.min(23 * 60 + 59, startMins + 90);

    out.push({
      isExam: true,
      id: d.id,
      occurrenceId: `exam-${d.id}`,
      tieuDe: d.tieuDe,
      tenMon: `Thi · ${stripExamTitle(d.tieuDe)}`,
      thu: thuVal,
      ngayThi: iso,
      gioThi: timeStr,
      gioBatDau: timeStr,
      gioKetThuc: meta.examEndTime || '',
      examEndTime: meta.examEndTime || '',
      _overlapEndMins: endMins,
      phongHoc: meta.examRoom || '',
      idMonHoc: d.idMonHoc || null,
      hocKy: d.monHoc?.hocKy || meta.hocKy || '',
      unassignedSemester: Boolean(activeSem && !examSemester),
      meta,
    });
  }
  return out;
}
