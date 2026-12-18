import { t as tr, getLocale, getLanguage } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { deadlineHasTime } from './deadlineDate';
import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Clock,
  Edit2,
  Trash2,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import {
  taoLich,
  badgeUuTien,
  textUuTien,
  calendarDateIso,
  deadlineVietnamIso,
  holidaysForIso,
  holidayName,
  buildCellPreview,
  formatHolidayDateVn,
} from './deadlineUtils';
import HolidayDetailModal from './HolidayDetailModal';

function DeadlineCalendarView({
  thangXemLich,
  ngayDuocChon,
  danhSach = [],
  holidays = [],
  showHolidays = true,
  onToggleHolidays,
  holidayStatus = null,
  holidayLoading = false,
  onRetryHolidays,
  onChonNgay,
  onDoiThang,
  onHoanThanh,
  onSua,
  onXoa,
  disabled = false,
  priorityLabel,
}) {
  useLanguage();
  const lang = getLanguage();
  const [selectedHoliday, setSelectedHoliday] = useState(null);
  const lichDuocMemo = useMemo(() => taoLich(thangXemLich), [thangXemLich]);
  const homNayIso = calendarDateIso(new Date());
  const selectedDayIso = ngayDuocChon ? calendarDateIso(ngayDuocChon) : '';

  const deadlinesByIso = useMemo(() => {
    const map = new Map();
    for (const d of danhSach || []) {
      const iso = deadlineVietnamIso(d.hanChot);
      if (!iso) continue;
      if (!map.has(iso)) map.set(iso, []);
      map.get(iso).push(d);
    }
    return map;
  }, [danhSach]);

  const deadlinesNgayDuocChon = selectedDayIso ? (deadlinesByIso.get(selectedDayIso) || []) : [];
  const holidaysNgayDuocChon = showHolidays && selectedDayIso ? holidaysForIso(holidays, selectedDayIso) : [];

  return (
    <>
      <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 overflow-hidden">
        {/* Thanh điều hướng tháng & bật/tắt ngày lễ */}
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 md:px-6 md:py-5 border-b border-slate-200 dark:border-slate-700/60">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDoiThang(-1)}
              aria-label={tr("Xem tháng trước")}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              <ChevronLeft className="w-5 h-5 text-slate-600 dark:text-slate-400" />
            </button>
            <h2 className="font-display text-lg font-bold text-slate-800 dark:text-slate-200">{tr("Tháng ")}{thangXemLich.getMonth() + 1} - {thangXemLich.getFullYear()}</h2>
            <button
              type="button"
              onClick={() => onDoiThang(1)}
              aria-label={tr("Xem tháng sau")}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              <ChevronRight className="w-5 h-5 text-slate-600 dark:text-slate-400" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {showHolidays && holidayLoading && (
              <span role="status" className="text-xs font-medium text-teal-700 dark:text-teal-300">
                {tr('Đang tải ngày lễ…')}
              </span>
            )}
            <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-teal-200 bg-teal-50/60 px-3 py-1.5 text-xs font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-200">
              <input
                type="checkbox"
                checked={Boolean(showHolidays)}
                onChange={(e) => onToggleHolidays?.(e.target.checked)}
                className="h-4 w-4 accent-teal-600 rounded"
              />
              <span>{tr('Ngày lễ Việt Nam')}</span>
            </label>
          </div>
        </div>

        {showHolidays && holidayStatus?.unverifiedYears?.length > 0 && (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-100"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>
              {tr('Chưa cập nhật đủ ngày lễ năm này')} ({holidayStatus.unverifiedYears.join(', ')}).
            </span>
          </div>
        )}

        {showHolidays && holidayStatus?.error && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/70 px-4 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <span>
              {holidayStatus.fromCache
                ? tr('Chưa cập nhật được ngày lễ mới nhất. Đang hiển thị bản lưu gần nhất; lịch deadline cá nhân vẫn hiển thị bình thường.')
                : tr('Chưa tải được dữ liệu ngày lễ. Lịch deadline cá nhân vẫn hiển thị bình thường.')}
            </span>
            {typeof onRetryHolidays === 'function' && (
              <button
                type="button"
                onClick={onRetryHolidays}
                className="inline-flex min-h-8 items-center rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-slate-800 dark:text-amber-200 dark:hover:bg-amber-900/40"
              >
                {tr('Thử lại')}
              </button>
            )}
          </div>
        )}

        {/* Tiêu đề các thứ trong tuần */}
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-900/50">
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((thu) => (
            <div key={thu} className="text-center py-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {thu}
            </div>
          ))}
        </div>

        {/* Ma trận 42 ô ngày */}
        <div className="grid grid-cols-7">
          {lichDuocMemo.map((ngay, i) => {
            const cellIso = calendarDateIso(ngay);
            const ds = deadlinesByIso.get(cellIso) || [];
            const dayHolidays = showHolidays ? holidaysForIso(holidays, cellIso) : [];
            const preview = buildCellPreview(dayHolidays, ds, 3);
            const laHomNay = cellIso === homNayIso;
            const dangDuocChon = selectedDayIso && cellIso === selectedDayIso;
            const khacThang = ngay.getMonth() !== thangXemLich.getMonth();

            return (
              <div
                key={i}
                role="button"
                tabIndex={0}
                data-calendar-date={cellIso}
                onClick={() => onChonNgay(ngay)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onChonNgay(ngay);
                  }
                }}
                className={`min-h-[104px] min-w-0 cursor-pointer overflow-hidden p-2 border-b border-r border-slate-100 dark:border-slate-700/30 text-left align-top hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-indigo-500 ${
                  dangDuocChon
                    ? 'bg-ink-50/50 dark:bg-ink-900/30 border-ink-200 dark:border-ink-700 ring-1 ring-inset ring-ink-400'
                    : ''
                } ${khacThang ? 'bg-slate-50/50 dark:bg-slate-900/20' : 'bg-white dark:bg-slate-800'}`}
              >
                <span
                  className={`text-xs inline-flex items-center justify-center w-6 h-6 rounded-full font-medium mb-1 ${
                    laHomNay
                      ? 'bg-ink-600 text-white shadow-sm'
                      : khacThang
                      ? 'text-slate-400 dark:text-slate-500'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {ngay.getDate()}
                </span>
                <div className="space-y-1 mt-1">
                  {preview.holidays.map((h) => {
                    const label = holidayName(h, lang);
                    return (
                      <button
                        key={h.code}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onChonNgay(ngay);
                          setSelectedHoliday(h);
                        }}
                        title={label}
                        className="block w-full truncate rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-left text-[10px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
                      >
                        {label}
                      </button>
                    );
                  })}
                  {preview.deadlines.map((d) => (
                    <div
                      key={d.id}
                      className={`text-[10px] truncate px-1.5 py-0.5 rounded font-medium ${
                        d.trangThai === 'hoan_thanh'
                          ? 'bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-500 line-through'
                          : badgeUuTien(d.doUuTien)
                      }`}
                      title={d.tieuDe}
                    >
                      {d.tieuDe}
                    </div>
                  ))}
                  {preview.overflowCount > 0 && (
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold px-1">
                      +{preview.overflowCount} {tr('sự kiện')}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chi tiết ngày lễ & deadline của ngày được chọn */}
      {ngayDuocChon && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 p-6 space-y-4">
          <h3 className="font-display font-semibold text-lg text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-ink-500" />{tr("Công việc ngày ")}{ngayDuocChon.toLocaleDateString(getLocale())}
          </h3>

          {holidaysNgayDuocChon.length > 0 && (
            <div className="space-y-2">
              {holidaysNgayDuocChon.map((h) => {
                const label = holidayName(h, lang);
                return (
                  <button
                    key={h.code}
                    type="button"
                    onClick={() => setSelectedHoliday(h)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-left transition-colors hover:bg-teal-100/70 dark:border-teal-800/70 dark:bg-teal-950/40 dark:hover:bg-teal-950/60"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Sparkles className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-teal-900 dark:text-teal-100">{label}</p>
                        <p className="text-xs text-teal-700 dark:text-teal-300">
                          {h.startDate === h.endDate ? formatHolidayDateVn(h.startDate) : `${formatHolidayDateVn(h.startDate)} – ${formatHolidayDateVn(h.endDate)}`} · {tr('Ngày lễ Việt Nam')}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-teal-700 dark:text-teal-300">{tr('Xem chi tiết')}</span>
                  </button>
                );
              })}
            </div>
          )}

          {deadlinesNgayDuocChon.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-slate-400">
              <CheckCircle2 className="w-12 h-12 mb-2 text-slate-200 dark:text-slate-700" />
              <p>{priorityLabel ? tr("Không có công việc mức {0} trong ngày này.", priorityLabel) : tr('Trống! Bạn có thể thư giãn vào ngày này.')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {deadlinesNgayDuocChon.map((d) => (
                <div
                  key={d.id}
                  className="flex gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 group hover:border-slate-300 transition-colors"
                >
                  <button disabled={disabled}
                    onClick={() => onHoanThanh(d.id, d.trangThai === 'hoan_thanh')}
                    className="mt-0.5 flex-shrink-0"
                    aria-label={d.trangThai === 'hoan_thanh' ? tr('Đánh dấu chưa hoàn thành') : tr('Đánh dấu hoàn thành')}
                  >
                    {d.trangThai === 'hoan_thanh' ? (
                      <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                    ) : (
                      <Circle className="w-6 h-6 text-slate-300 dark:text-slate-600 hover:text-ink-500 transition-colors" />
                    )}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h4
                        className={`font-semibold truncate ${
                          d.trangThai === 'hoan_thanh'
                            ? 'text-slate-400 line-through'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {d.tieuDe}
                      </h4>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${badgeUuTien(
                          d.doUuTien
                        )}`}
                      >
                        {tr(textUuTien(d.doUuTien))}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 mt-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {deadlineHasTime(d.hanChot) ? new Date(d.hanChot).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' }) : tr('Cả ngày')}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button disabled={disabled}
                      onClick={() => onSua(d)}
                      className="p-1.5 text-slate-400 hover:text-ink-600 dark:hover:text-ink-300 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-600"
                      title={tr("Sửa")} aria-label={tr("Sửa deadline: {0}", d.tieuDe)}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button disabled={disabled}
                      onClick={() => onXoa(d)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-600"
                      title={tr("Xóa")}
                      aria-label={tr("Xóa deadline: {0}", d.tieuDe)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <HolidayDetailModal
        holiday={selectedHoliday}
        open={Boolean(selectedHoliday)}
        onClose={() => setSelectedHoliday(null)}
      />
    </>
  );
}

export default DeadlineCalendarView;
