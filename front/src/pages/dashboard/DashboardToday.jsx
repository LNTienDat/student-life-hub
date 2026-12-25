import { t as tr, getLocale } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { monday, addDays } from '../thoikhoabieu/weekUtils';
import { useEffect, useMemo, useState } from 'react';
import useDataRevision from '../../hooks/useDataRevision';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  Clock,
  RefreshCw,
  ArrowUpRight,
  ExternalLink,
  BrainCircuit,
} from 'lucide-react';
import { timetableService } from '../../services/timetableService';
import { deadlineService } from '../../services/deadlineService';
import { getDeckStats, subscribeStudyDeck } from '../../services/studyDeckService';
import { formatDeadlineDate } from '../deadline/deadlineDate';
import { decodeDeadlineMeta } from '../../utils/deadlineMeta';
import {
  getTodayClasses,
  getUrgentDeadlines,
  getDeadlineAlert,
  localDayKey,
  buildSevenDaySchedule,
} from './todayUtils';

function LoadingOrError({ result, loading, children }) {
  useLanguage();
  if (loading) return <p role="status" className="py-3 text-sm text-slate-500">{tr("Đang tải…")}</p>;
  if (result?.status === 'rejected') return <p role="alert" className="py-3 text-sm text-rose-600 dark:text-rose-400">{tr("Chưa tải được mục này. Nhấn làm mới để thử lại.")}</p>;
  return children;
}

export default function DashboardToday({ userId, semester, onLoadedSummary }) {
  useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const openDeadlineLink = (event, id) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const params = new URLSearchParams(location.search);
    params.set('highlight', String(id));
    params.set('highlightAt', String(event.timeStamp));
    navigate(`/deadline?${params.toString()}`);
  };
  const externalRevision = useDataRevision();
  const [now, setNow] = useState(() => new Date());
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState(null);
  const [viewMode, setViewMode] = useState('today'); // 'today' | 'week'
  const [deckRev, setDeckRev] = useState(0);

  const dayKey = localDayKey(now);
  const queryKey = `${dayKey}:${semester}:${externalRevision}:${revision}`;
  const loading = data?.key !== queryKey;
  const isLoading = (key) => loading || !data?.[key];

  useEffect(() => {
    const unsub = subscribeStudyDeck((changedUserId) => {
      if (!changedUserId || changedUserId === userId) setDeckRev((v) => v + 1);
    });
    return unsub;
  }, [userId]);

  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setNow(new Date()); };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const thisMonday = monday();
    const nextMonday = addDays(thisMonday, 7);
    const sources = [
      ['classes', () => timetableService.layThoiKhoaBieu(semester, thisMonday)],
      ['nextClasses', () => timetableService.layThoiKhoaBieu(semester, nextMonday)],
      ['deadlines', () => deadlineService.layDanhSachDeadline()],
    ];
    sources.forEach(async ([key, request]) => {
      let result;
      try { result = { status: 'fulfilled', value: await request() }; }
      catch { result = { status: 'rejected' }; }
      if (active) setData((previous) => ({ ...(previous?.key === queryKey ? previous : {}), key: queryKey, [key]: result }));
    });
    return () => { active = false; };
  }, [queryKey, semester]);

  useEffect(() => {
    if (!data || data.key !== queryKey || typeof onLoadedSummary !== 'function') return;
    const classList = data.classes?.status === 'fulfilled' ? data.classes.value?.data?.thoiKhoaBieu : null;
    const dlList = data.deadlines?.status === 'fulfilled' ? data.deadlines.value?.data?.deadlines : null;
    if (Array.isArray(classList) || Array.isArray(dlList)) {
      onLoadedSummary({
        classCount: Array.isArray(classList) ? classList.length : undefined,
        deadlineCount: Array.isArray(dlList) ? dlList.length : undefined,
      });
    }
  }, [data, queryKey, onLoadedSummary]);

  const dueCardsCount = useMemo(
    () => (deckRev >= 0 ? getDeckStats(userId).dueNow : 0),
    [userId, deckRev]
  );

  const classes = getTodayClasses(data?.classes?.value?.data?.thoiKhoaBieu || [], now);
  const deadlines = getUrgentDeadlines(data?.deadlines?.value?.data?.deadlines || [], now);

  const sevenDayBuckets = useMemo(
    () => buildSevenDaySchedule({
      classesThisWeek: data?.classes?.value?.data?.thoiKhoaBieu || [],
      classesNextWeek: data?.nextClasses?.value?.data?.thoiKhoaBieu || [],
      deadlines: data?.deadlines?.value?.data?.deadlines || [],
      dueCardsCount,
      now,
    }),
    [data, dueCardsCount, now]
  );

  function formatDayHeading(bucket) {
    const d = new Date(`${bucket.isoDate}T12:00:00+07:00`);
    const datePart = d.toLocaleDateString(getLocale(), {
      timeZone: 'Asia/Ho_Chi_Minh',
      weekday: 'long',
      day: '2-digit',
      month: '2-digit',
    });
    if (bucket.isToday) return `${tr('Hôm nay')} · ${datePart}`;
    if (bucket.isTomorrow) return `${tr('Ngày mai')} · ${datePart}`;
    return datePart;
  }

  return (
    <section aria-labelledby="today-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="today-heading" className="font-display text-lg font-semibold text-slate-900 dark:text-white">{tr("Trong ngày")}</h2>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              aria-pressed={viewMode === 'today'}
              onClick={() => setViewMode('today')}
              className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 font-semibold transition-colors ${
                viewMode === 'today' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Hôm nay')}</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'week'}
              onClick={() => setViewMode('week')}
              className={`inline-flex min-h-8 items-center gap-1 rounded-lg px-2.5 font-semibold transition-colors ${
                viewMode === 'week' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('7 ngày tới')}</span>
            </button>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => { setNow(new Date()); setRevision((value) => value + 1); }}
            aria-label={tr("Làm mới lịch và công việc")}
            title={tr("Làm mới")}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {viewMode === 'today' ? (
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
          <article className="flex min-w-0 flex-col rounded-2xl border border-slate-200 border-l-4 border-l-amber-500 bg-white p-4 sm:p-5 shadow-sm dark:border-slate-700/80 dark:border-l-amber-500 dark:bg-slate-800/95">
            <div className="mb-2 flex items-center justify-between gap-2 text-slate-800 dark:text-slate-100">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400">
                  <Clock aria-hidden="true" className="h-4 w-4" />
                </span>
                <h3 className="font-semibold text-slate-800 dark:text-slate-100">{tr("Deadline cần chú ý")}</h3>
              </div>
              <Link to="/deadline" aria-label={tr("Mở mục Deadline")} title={tr("Mở mục Deadline")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-violet-600 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-slate-700 transition-colors">
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            <LoadingOrError result={data?.deadlines} loading={isLoading('deadlines')}>
              {deadlines.items.length ? <>
                <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">{deadlines.overdue.length}{tr(" quá hạn · ")}{deadlines.dueToday.length}{tr(" đến hạn hôm nay")}</p>
                <ul className="space-y-3">{deadlines.items.slice(0, 4).map((item) => {
                  const late = new Date(item.hanChot) < now;
                  const today = localDayKey(new Date(item.hanChot)) === dayKey;
                  const alert = getDeadlineAlert(item, now);
                  const meta = decodeDeadlineMeta(item.moTa);
                  return <li key={item.id} className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {meta.isExam && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
                            {tr('Lịch thi')}
                          </span>
                        )}
                        {meta.isExam && meta.examRoom && (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
                            {tr('Phòng')} {meta.examRoom}
                          </span>
                        )}
                        <Link to={`/deadline?highlight=${item.id}`} onClick={(event) => openDeadlineLink(event, item.id)} className="block break-words text-sm font-semibold text-slate-800 dark:text-slate-200 hover:text-violet-600 dark:hover:text-violet-300">{item.tieuDe}</Link>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className={`text-xs ${late ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}`}>{late ? tr('Quá hạn · ') : today ? tr('Hôm nay · ') : ''}{formatDeadlineDate(item.hanChot)}</p>
                        {meta.submitUrl && (
                          <a
                            href={meta.submitUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <span>{tr('Mở trang nộp bài')}</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                    {alert && <span role="img" aria-label={tr("Cảnh báo: {0}", alert.label)} title={alert.label} className="deadline-alert mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[13px] font-bold leading-none"><span aria-hidden="true">!</span></span>}
                  </li>;
                })}</ul>
                {deadlines.items.length > 4 && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{tr("Còn ")}{deadlines.items.length - 4}{tr(" việc khác trong danh sách.")}</p>}
              </> : <div className="flex items-center gap-2 py-2 text-sm text-slate-500 dark:text-slate-400"><CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0 text-emerald-500" />{tr("Không có việc gấp.")}</div>}
            </LoadingOrError>
          </article>

          <article className="flex min-w-0 flex-col rounded-2xl border border-slate-200 border-l-4 border-l-sky-500 bg-white p-4 sm:p-5 shadow-sm dark:border-slate-700/80 dark:border-l-sky-500 dark:bg-slate-800/95">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-950/80 dark:text-sky-400">
                  <CalendarDays aria-hidden="true" className="h-4 w-4" />
                </span>
                <h3 className="font-semibold text-slate-800 dark:text-slate-100">{tr("Lịch học hôm nay")}</h3>
              </div>
              <Link to="/lich-hoc" aria-label={tr("Mở Lịch học")} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sky-600 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-slate-700 transition-colors">
                <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            <LoadingOrError result={data?.classes} loading={isLoading('classes')}>
              {classes.length ? <ul className="space-y-3">{classes.map((item) => (
                <li key={item.occurrenceId||item.id} className={`rounded-xl p-3 ${item.status === 'ongoing' ? 'bg-sky-50 ring-1 ring-sky-200 dark:bg-sky-950/40 dark:ring-sky-800' : 'bg-slate-50 dark:bg-slate-900/60'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-semibold text-slate-600 dark:text-slate-300">{item.gioBatDau}{tr("–")}{item.gioKetThuc}</span><span className="text-sky-600 dark:text-sky-400 font-medium">{item.status === 'ongoing' ? tr('Đang học') : item.status === 'done' ? tr('Đã kết thúc') : tr('Sắp học')}</span></div>
                  <p className="mt-1 break-words text-sm font-semibold text-slate-800 dark:text-slate-100">{item.tenMon}</p>
                  {(item.phongHoc || item.giangVien) && <p className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">{[item.phongHoc && `Phòng ${item.phongHoc}`, item.giangVien].filter(Boolean).join(' · ')}</p>}
                </li>
              ))}</ul> : <p className="py-2 text-sm text-slate-500 dark:text-slate-400">{tr("Hôm nay chưa có lịch.")}</p>}
            </LoadingOrError>
            <Link to="/lich-hoc" className="mt-auto inline-flex min-h-11 items-center gap-1 pt-4 text-sm font-semibold text-sky-600 dark:text-sky-400 hover:underline">{tr("Xem lịch tuần ")}<ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></Link>
          </article>
        </div>
      ) : (
        <div aria-label={tr('Lịch tổng hợp 7 ngày tới')} className="space-y-3">
          {sevenDayBuckets.map((bucket) => (
            <section
              key={bucket.isoDate}
              className={`rounded-2xl border bg-white p-4 shadow-sm dark:bg-slate-800/95 ${
                bucket.isToday
                  ? 'border-indigo-300 dark:border-indigo-700/70'
                  : 'border-slate-200 dark:border-slate-700/80'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white capitalize">
                  {formatDayHeading(bucket)}
                </h3>
                {bucket.totalItems === 0 && (
                  <span className="text-xs text-slate-400">{tr('Trống lịch')}</span>
                )}
              </div>

              {bucket.totalItems > 0 && (
                <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {bucket.classes.map((cls) => (
                    <Link
                      key={cls.occurrenceId || `${cls.id}:${bucket.isoDate}`}
                      to="/lich-hoc"
                      className="flex flex-col rounded-xl border border-sky-200/80 bg-sky-50/50 p-2.5 text-xs hover:bg-sky-50 dark:border-sky-800/60 dark:bg-sky-950/30"
                    >
                      <span className="font-semibold text-sky-700 dark:text-sky-300">
                        {cls.gioBatDau}–{cls.gioKetThuc}{cls.daDieuChinh ? ` · ${tr('Đổi lịch')}` : ''}
                      </span>
                      <span className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">{cls.tenMon}</span>
                      {cls.phongHoc && <span className="text-slate-500 dark:text-slate-400">{tr('Phòng')} {cls.phongHoc}</span>}
                    </Link>
                  ))}

                  {bucket.exams.map((ex) => (
                    <Link
                      key={ex.id}
                      to={`/deadline?highlight=${ex.id}`}
                      onClick={(event) => openDeadlineLink(event, ex.id)}
                      className="flex flex-col rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-xs hover:bg-rose-50 dark:border-rose-800/60 dark:bg-rose-950/30"
                    >
                      <span className="font-semibold text-rose-700 dark:text-rose-300">
                        {tr('Lịch thi')} · {formatDeadlineDate(ex.hanChot)}
                      </span>
                      <span className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">{ex.tieuDe}</span>
                      {ex.meta?.examRoom && (
                        <span className="text-rose-700/90 dark:text-rose-200">{tr('Phòng')} {ex.meta.examRoom}</span>
                      )}
                    </Link>
                  ))}

                  {bucket.deadlines.map((dl) => (
                    <Link
                      key={dl.id}
                      to={`/deadline?highlight=${dl.id}`}
                      onClick={(event) => openDeadlineLink(event, dl.id)}
                      className="flex flex-col rounded-xl border border-amber-200/80 bg-amber-50/60 p-2.5 text-xs hover:bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/30"
                    >
                      <span className="font-semibold text-amber-800 dark:text-amber-300">
                        {tr('Deadline')} · {formatDeadlineDate(dl.hanChot)}
                      </span>
                      <span className="mt-0.5 font-semibold text-slate-900 dark:text-white truncate">{dl.tieuDe}</span>
                    </Link>
                  ))}

                  {bucket.reviewCount > 0 && (
                    <Link
                      to="/on-tap"
                      className="flex flex-col rounded-xl border border-indigo-200/80 bg-indigo-50/60 p-2.5 text-xs hover:bg-indigo-50 dark:border-indigo-800/60 dark:bg-indigo-950/30"
                    >
                      <span className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300">
                        <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr('Buổi ôn tập')}
                      </span>
                      <span className="mt-0.5 font-semibold text-slate-900 dark:text-white">
                        {tr('Ôn {0} thẻ ghi nhớ', bucket.reviewCount)}
                      </span>
                    </Link>
                  )}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
