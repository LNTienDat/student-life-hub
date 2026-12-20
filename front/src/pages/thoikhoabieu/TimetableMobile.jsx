import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { Clock, MapPin, User, Edit2, Trash2, AlertTriangle, Calendar } from 'lucide-react';
import { CAC_THU, mauChoMon } from './timetableUtils';
import { addDays, shortVietnamDate } from './weekUtils';

function TimetableMobile({ buoiTheoThu = {}, weekStart = '', todayIso = '', showSemester = false, onSua, onXoa, onEditExam, readOnly = false, disabled = false }) {
  useLanguage();
  return (
    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-700/60">
      {CAC_THU.map((t) => {
        const buois = buoiTheoThu[t.gia] || [];
        const dayIso = weekStart ? addDays(weekStart, t.gia - 2) : '';
        const shortDate = shortVietnamDate(dayIso);
        const isToday = Boolean(dayIso && todayIso && dayIso === todayIso);
        if (buois.length === 0 && !isToday) return null;
        return (
          <div
            key={t.gia}
            data-today-day={isToday ? 'true' : undefined}
            aria-current={isToday ? 'date' : undefined}
            aria-label={isToday ? `${tr(t.ten)}${shortDate ? ` · ${shortDate}` : ''} (${tr('Hôm nay')})` : undefined}
            className={`p-4 ${
              isToday
                ? 'border-l-2 border-sky-400/80 bg-sky-50/30 dark:border-sky-500/60 dark:bg-sky-950/15'
                : ''
            }`}
          >
            <h3 className="font-display font-bold text-slate-800 dark:text-slate-200 mb-3 flex flex-wrap items-center gap-2">
              <span className={`w-8 h-8 rounded-full flex items-center justify-center text-sm ${
                isToday
                  ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200'
                  : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
              }`}>
                {tr(t.tat)}
              </span>
              <span>
                {tr(t.ten)}{shortDate ? ` · ${shortDate}` : ''}
              </span>
            </h3>
            {buois.length === 0 ? (
              <p className="rounded-xl border border-dashed border-sky-200 bg-white/80 px-3 py-2.5 text-sm text-slate-500 dark:border-sky-800/60 dark:bg-slate-800/60 dark:text-slate-400">
                {tr('Không có buổi học hôm nay.')}
              </p>
            ) : (
            <div className="space-y-3">
              {buois.map((bh) => bh.isExam ? (
                <div key={bh.occurrenceId || bh.id} className="rounded-xl border border-rose-300 bg-rose-50/90 p-3 text-rose-900 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-100">
                  <button
                    type="button"
                    disabled={disabled || readOnly}
                    onClick={() => onEditExam?.(bh)}
                    className="w-full text-left"
                  >
                    <div className="flex items-start gap-2">
                      <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" aria-hidden="true" />
                      <h4 className="min-w-0 flex-1 break-words font-bold text-base leading-tight">{bh.tenMon}</h4>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-rose-700 dark:text-rose-200">
                      {[bh.gioKetThuc ? `${bh.gioBatDau} – ${bh.gioKetThuc}` : bh.gioBatDau, bh.phongHoc && `${tr('Phòng')} ${bh.phongHoc}`].filter(Boolean).join(' · ')}
                    </p>
                  </button>
                  {bh.unassignedSemester && (
                    <p className="mt-1.5 inline-flex items-center rounded-md bg-slate-200/80 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {tr('Chưa phân kỳ')}
                    </p>
                  )}
                  {bh.overlapWithClass && (
                    <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tr('Trùng giờ học')}</span>
                    </p>
                  )}
                </div>
              ) : (
                <div key={bh.occurrenceId||bh.id} className={`relative rounded-xl p-3 border ${mauChoMon(bh.tenMon)}`}>
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
                    <h4 className="min-w-0 basis-full flex-1 break-words [overflow-wrap:anywhere] font-bold text-base leading-tight">{bh.tenMon}</h4>
                    {showSemester && bh.hocKy && (
                      <span className="inline-flex items-center rounded-md bg-white/70 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-black/25 dark:text-slate-200">
                        {bh.hocKy}
                      </span>
                    )}
                  </div>
                  {bh.daDieuChinh&&<p className="mt-2 text-xs font-semibold">{tr("Đã đổi riêng ngày ")}{bh.ngayHoc}</p>}
                  {bh.overlapWithExam && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-950/70 dark:text-amber-200">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tr('Trùng lịch thi')}</span>
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm font-medium opacity-90 mt-2">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-4 h-4 shrink-0" />
                      {bh.gioBatDau} - {bh.gioKetThuc}
                    </div>
                    {bh.phongHoc && (
                      <div className="flex min-w-0 items-start gap-1.5">
                        <MapPin className="mt-0.5 w-4 h-4 shrink-0" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{bh.phongHoc}</span>
                      </div>
                    )}
                    {bh.giangVien && (
                      <div className="flex min-w-0 items-start gap-1.5 sm:col-span-2">
                        <User className="mt-0.5 w-4 h-4 shrink-0" />
                        <span className="min-w-0 break-words [overflow-wrap:anywhere]">{bh.giangVien}</span>
                      </div>
                    )}
                  </div>
                    {!readOnly && <div className="flex shrink-0 items-center justify-end gap-1 border-t border-current/10 pt-2 mt-3">
                      <button type="button" disabled={disabled}
                        onClick={() => onSua?.(bh)}
                        aria-label={tr("Sửa buổi học {0}", bh.tenMon)}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center p-1.5 hover:bg-white/50 dark:hover:bg-black/20 rounded-lg"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" disabled={disabled}
                        onClick={() => onXoa?.(bh)}
                        aria-label={tr("Xóa buổi học {0}", bh.tenMon)}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center p-1.5 hover:bg-white/50 dark:hover:bg-black/20 rounded-lg text-rose-600 dark:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>}
                </div>
              ))}
            </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default TimetableMobile;
