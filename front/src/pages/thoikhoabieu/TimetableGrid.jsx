import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Clock, MapPin, User, Edit2, Trash2, AlertTriangle, Calendar } from 'lucide-react';
import { CAC_THU, mauChoMon } from './timetableUtils';
import { addDays, shortVietnamDate } from './weekUtils';

const SESSIONS = [
  { key: 'sang', label: 'Sáng', hint: '06:00 – 12:00', match: time => time < '12:00' },
  { key: 'chieu', label: 'Chiều', hint: '12:00 – 18:00', match: time => time >= '12:00' && time < '18:00' },
  { key: 'toi', label: 'Tối', hint: '18:00 – 23:59', match: time => time >= '18:00' },
];

function TimetableCard({ bh, showSemester = false, onSua, onXoa, onEditExam, readOnly, disabled }) {
  useLanguage();
  if (bh.isExam) {
    const timePart = bh.gioKetThuc ? `${bh.gioBatDau} – ${bh.gioKetThuc}` : bh.gioBatDau;
    const detailLine = [timePart, bh.phongHoc && `${tr('Phòng')} ${bh.phongHoc}`].filter(Boolean).join(' · ');
    return (
      <div className="group relative flex flex-col rounded-xl border border-rose-300 bg-rose-50/90 p-3 text-rose-900 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-100">
        {!readOnly && typeof onEditExam === 'function' ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onEditExam(bh)}
            className="text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-500 rounded-lg"
          >
            <div className="flex items-start gap-1.5">
              <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />
              <h4 className="font-bold text-sm leading-snug break-words [overflow-wrap:anywhere]">{bh.tenMon}</h4>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-200">{detailLine}</p>
          </button>
        ) : (
          <div>
            <div className="flex items-start gap-1.5">
              <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />
              <h4 className="font-bold text-sm leading-snug break-words [overflow-wrap:anywhere]">{bh.tenMon}</h4>
            </div>
            <p className="mt-1.5 text-xs font-semibold text-rose-700 dark:text-rose-200">{detailLine}</p>
          </div>
        )}
        {bh.unassignedSemester && (
          <p className="mt-1.5 inline-flex items-center rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
            {tr('Chưa phân kỳ')}
          </p>
        )}
        {bh.overlapWithClass && (
          <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{tr('Trùng giờ học')}</span>
          </p>
        )}
      </div>
    );
  }
  return (
    <div
      className={`group relative flex flex-col rounded-xl p-3 border transition-all hover:-translate-y-0.5 hover:shadow-md ${mauChoMon(
        bh.tenMon
      )}`}
    >
      <h4 className="font-bold text-sm leading-snug mb-2 break-words [overflow-wrap:anywhere]">{bh.tenMon}</h4>
      {showSemester && bh.hocKy && (
        <p className="mb-1.5 inline-flex w-fit items-center rounded-md bg-white/70 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-black/25 dark:text-slate-200">
          {bh.hocKy}
        </p>
      )}
      <div className="space-y-1.5 text-xs font-medium opacity-90">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>{bh.gioBatDau} – {bh.gioKetThuc}</span>
        </div>
        {bh.phongHoc && (
          <div className="flex min-w-0 items-start gap-1.5">
            <MapPin className="mt-0.5 w-3.5 h-3.5 shrink-0" />
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{bh.phongHoc}</span>
          </div>
        )}
        {bh.giangVien && (
          <div className="flex min-w-0 items-start gap-1.5">
            <User className="mt-0.5 w-3.5 h-3.5 shrink-0" />
            <span className="min-w-0 break-words [overflow-wrap:anywhere]">{bh.giangVien}</span>
          </div>
        )}
      </div>

      {bh.daDieuChinh && <p className="mt-2 text-[11px] font-semibold">{tr("Đã đổi riêng ngày ")}{bh.ngayHoc}</p>}
      {bh.overlapWithExam && (
        <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{tr('Trùng lịch thi')}</span>
        </p>
      )}

      {!readOnly && (
        <div className="mt-2.5 flex justify-end gap-1 border-t border-current/10 pt-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSua?.(bh)}
            title={tr("Chỉnh sửa buổi học")}
            aria-label={tr("Sửa buổi học {0}", bh.tenMon)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/60 hover:bg-white dark:bg-black/20 dark:hover:bg-black/40 shadow-sm text-slate-700 dark:text-slate-200 transition-colors"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onXoa?.(bh)}
            title={tr("Xóa")}
            aria-label={tr("Xóa buổi học {0}", bh.tenMon)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/60 hover:bg-white dark:bg-black/20 dark:hover:bg-black/40 shadow-sm text-rose-600 dark:text-rose-400 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function TimetableGrid({ buoiTheoThu = {}, weekStart = '', todayIso = '', showSemester = false, onSua, onXoa, onEditExam, readOnly = false, disabled = false }) {
  useLanguage();
  const activeSessions = SESSIONS.filter(session =>
    CAC_THU.some(day => (buoiTheoThu[day.gia] || []).some(item => session.match(item.gioBatDau || '07:00')))
  );
  const rows = activeSessions.length ? activeSessions : SESSIONS.slice(0, 2);
  const days = CAC_THU.map((day) => {
    const dayIso = weekStart ? addDays(weekStart, day.gia - 2) : '';
    return {
      ...day,
      dayIso,
      shortDate: shortVietnamDate(dayIso),
      isToday: Boolean(dayIso && todayIso && dayIso === todayIso),
    };
  });

  // Give active study days wider columns while keeping table & header dimensions consistent.
  const columnTemplate = `78px ${days.map((day) => ((buoiTheoThu[day.gia] || []).length > 0 ? 'minmax(0, 1.45fr)' : 'minmax(64px, 0.5fr)')).join(' ')}`;

  return (
    <div className="hidden md:block overflow-x-auto">
      <div className="min-w-[820px]">
        {/* Hàng tiêu đề các thứ */}
        <div
          className="grid border-b border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-900/50"
          style={{ gridTemplateColumns: columnTemplate }}
        >
          <div className="flex items-center justify-center py-3.5 px-2 border-r border-slate-200 dark:border-slate-700/60">
            <span className="font-display font-semibold text-slate-500 dark:text-slate-400 text-xs uppercase tracking-wider">{tr("Buổi")}</span>
          </div>
          {days.map((t) => {
            const hasClass = (buoiTheoThu[t.gia] || []).length > 0;
            return (
              <div
                key={t.gia}
                data-today-column={t.isToday ? 'true' : undefined}
                aria-current={t.isToday ? 'date' : undefined}
                aria-label={t.isToday ? `${tr(t.ten)}${t.shortDate ? ` · ${t.shortDate}` : ''} (${tr('Hôm nay')})` : undefined}
                className={`text-center py-3 px-1.5 border-r last:border-r-0 border-slate-200 dark:border-slate-700/60 flex flex-col items-center justify-center ${
                  t.isToday
                    ? 'bg-sky-50/45 dark:bg-sky-950/20 shadow-[inset_1px_0_0_rgba(56,189,248,0.65),inset_-1px_0_0_rgba(56,189,248,0.65),inset_0_1px_0_rgba(56,189,248,0.65)] dark:shadow-[inset_1px_0_0_rgba(56,189,248,0.45),inset_-1px_0_0_rgba(56,189,248,0.45),inset_0_1px_0_rgba(56,189,248,0.45)]'
                    : ''
                }`}
              >
                <span className={`font-display text-sm leading-tight ${
                  t.isToday
                    ? 'font-semibold text-sky-800 dark:text-sky-200'
                    : hasClass
                      ? 'font-semibold text-slate-800 dark:text-slate-100'
                      : 'font-semibold text-slate-500 dark:text-slate-400'
                }`}>
                  {tr(t.ten)}
                  {t.shortDate && (
                    <span className={`block text-[11px] font-medium ${t.isToday ? 'text-sky-700 dark:text-sky-300' : 'text-slate-400 dark:text-slate-500'}`}>
                      {t.shortDate}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Các hàng theo buổi Sáng / Chiều / Tối */}
        <div className="divide-y divide-slate-200 dark:divide-slate-700/60">
          {rows.map((session, rowIdx) => {
            const isLastRow = rowIdx === rows.length - 1;
            return (
            <div
              key={session.key}
              className="grid"
              style={{ gridTemplateColumns: columnTemplate }}
            >
              <div className="flex flex-col items-center justify-center p-2 border-r border-slate-200 dark:border-slate-700/60 bg-slate-50/70 dark:bg-slate-900/30 text-center">
                <span className="font-display text-xs font-bold text-slate-700 dark:text-slate-200">{tr(session.label)}</span>
                <span className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap">{session.hint}</span>
              </div>

              {days.map((t) => {
                const buois = (buoiTheoThu[t.gia] || []).filter(item => session.match(item.gioBatDau || '07:00'));
                const dayHasAny = (buoiTheoThu[t.gia] || []).length > 0;
                const todayRing = t.isToday
                  ? isLastRow
                    ? 'bg-sky-50/25 dark:bg-sky-950/10 shadow-[inset_1px_0_0_rgba(56,189,248,0.65),inset_-1px_0_0_rgba(56,189,248,0.65),inset_0_-1px_0_rgba(56,189,248,0.65)] dark:shadow-[inset_1px_0_0_rgba(56,189,248,0.45),inset_-1px_0_0_rgba(56,189,248,0.45),inset_0_-1px_0_rgba(56,189,248,0.45)]'
                    : 'bg-sky-50/25 dark:bg-sky-950/10 shadow-[inset_1px_0_0_rgba(56,189,248,0.65),inset_-1px_0_0_rgba(56,189,248,0.65)] dark:shadow-[inset_1px_0_0_rgba(56,189,248,0.45),inset_-1px_0_0_rgba(56,189,248,0.45)]'
                  : dayHasAny
                    ? 'bg-white dark:bg-slate-800'
                    : 'bg-slate-50/40 dark:bg-slate-900/20';
                return (
                  <div
                    key={t.gia}
                    data-today-cell={t.isToday ? 'true' : undefined}
                    className={`min-h-[140px] border-r last:border-r-0 border-slate-200 dark:border-slate-700/60 p-2 transition-colors ${todayRing}`}
                  >
                    {buois.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-slate-300 dark:text-slate-700 text-xs select-none">
                        —
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {buois.map((bh) => (
                          <TimetableCard
                            key={bh.occurrenceId || bh.id}
                            bh={bh}
                            showSemester={showSemester}
                            onSua={onSua}
                            onXoa={onXoa}
                            onEditExam={onEditExam}
                            readOnly={readOnly}
                            disabled={disabled}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default TimetableGrid;
