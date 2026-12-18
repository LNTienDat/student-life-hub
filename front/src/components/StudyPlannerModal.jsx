import { useState } from 'react';
import { ArrowLeft, CalendarPlus, CheckCircle2, ShieldCheck, Sparkles, SlidersHorizontal, ChevronDown } from 'lucide-react';
import ModalDialog from './ModalDialog';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import plannerService from '../services/plannerService';
import { clearCache } from '../services/apiCache';
import { useToast } from '../context/ToastContext';

const PROMPT_SUGGESTIONS = [
  { label: 'Ưu tiên môn yếu', value: 'Ưu tiên ôn các môn điểm thấp và deadline gấp trước 22h' },
  { label: 'Ôn buổi tối', value: 'Xếp các buổi ôn vào buổi tối trong khung giờ rảnh' },
  { label: 'Lịch nhẹ', value: 'Lịch ôn nhẹ 4 buổi/tuần, mỗi buổi 60 phút tránh giờ lên lớp' },
];

const WEEKDAY_OPTIONS = [
  { id: 2, label: 'T2' },
  { id: 3, label: 'T3' },
  { id: 4, label: 'T4' },
  { id: 5, label: 'T5' },
  { id: 6, label: 'T6' },
  { id: 7, label: 'T7' },
  { id: 8, label: 'CN' },
];

export default function StudyPlannerModal({
  open,
  onClose,
  weekStart = '',
  semester = '',
  onApplied,
}) {
  useLanguage();
  const { hienToast } = useToast();

  const [prompt, setPrompt] = useState(PROMPT_SUGGESTIONS[0].value);
  const [customOpen, setCustomOpen] = useState(false);
  const [earliestHour, setEarliestHour] = useState(7);
  const [latestHour, setLatestHour] = useState(22);
  const [sessionMinutes, setSessionMinutes] = useState(90);
  const [totalSessionsTarget, setTotalSessionsTarget] = useState(6);
  const [maxSessionsPerDay, setMaxSessionsPerDay] = useState(2);
  const [avoidWeekdays, setAvoidWeekdays] = useState([]);
  const [useAI, setUseAI] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());

  function toggleAvoidDay(dayId) {
    setAvoidWeekdays((prev) => (prev.includes(dayId) ? prev.filter((d) => d !== dayId) : [...prev, dayId]));
  }

  function toggleSession(id) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleGenerate(e) {
    if (e) e.preventDefault();
    if (loading || saving) return;
    const startH = Number(earliestHour);
    const endH = Number(latestHour);
    const sessionMin = Number(sessionMinutes) || 90;
    if (!Number.isFinite(startH) || !Number.isFinite(endH) || startH < 5 || startH > 22 || endH < 8 || endH > 24) {
      setError('Khung giờ hợp lệ từ 05:00 đến 24:00.');
      return;
    }
    if (endH <= startH || (endH - startH) * 60 < sessionMin) {
      setError(`Giờ kết thúc (${endH}h) phải lớn hơn giờ bắt đầu (${startH}h) và đủ cho ít nhất ${sessionMin} phút mỗi phiên.`);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await plannerService.generateStudyPlan({
        prompt,
        weekStart,
        semester,
        useAI,
        dongYGuiAI: useAI,
        constraints: {
          earliestHour: startH,
          latestHour: endH,
          sessionMinutes: sessionMin,
          totalSessionsTarget: Number(totalSessionsTarget),
          maxSessionsPerDay: Number(maxSessionsPerDay),
          avoidWeekdays,
        },
      });
      setPlan(data);
      setSelectedIds(new Set((data.sessions || []).map((s) => s.id)));
    } catch (err) {
      setError(err?.response?.data?.message || 'Chưa tạo được lịch ôn tập. Hãy thử lại.');
    } finally {
      setLoading(false);
    }
  }

  const chosenSessions = (plan?.sessions || []).filter((s) => selectedIds.has(s.id));

  async function handleApplyDeadlines() {
    if (saving || loading || !chosenSessions.length) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await plannerService.applyPlanToDeadlines(chosenSessions);
      clearCache('dashboard_cache');
      hienToast('success', data.message || `Đã lưu ${chosenSessions.length} phiên ôn tập vào Deadline!`);
      onApplied?.();
      onClose?.();
    } catch (err) {
      setError(err?.response?.data?.message || 'Chưa lưu được kế hoạch vào Deadline.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      busy={saving || loading}
      scrollBody={false}
      wide={!plan}
      extraWide={Boolean(plan)}
      title={plan ? 'Lịch ôn tập gợi ý' : 'Xếp lịch ôn'}
    >
      {!plan ? (
        <form onSubmit={handleGenerate} className="flex min-h-0 flex-1 flex-col text-sm">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <div>
              <label htmlFor="planner-prompt" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {tr('Mục tiêu ôn tập')}
              </label>
              <textarea
                id="planner-prompt"
                rows={2}
                maxLength={600}
                disabled={loading || saving}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={tr('VD: Ưu tiên Python, deadline gần trước 22h...')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PROMPT_SUGGESTIONS.map((item) => {
                const active = prompt === item.value;
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={loading || saving}
                    onClick={() => setPrompt(item.value)}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      active
                        ? 'border-indigo-400 bg-indigo-50 font-semibold text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {tr(item.label)}
                  </button>
                );
              })}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={customOpen}
                aria-controls="planner-custom-panel"
                onClick={() => setCustomOpen((v) => !v)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Tùy chỉnh')}</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${customOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            </div>

            {customOpen && (
              <div id="planner-custom-panel" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-900/40">
                <div>
                  <span className="mb-1 block font-medium text-slate-600 dark:text-slate-300">{tr('Khung giờ')}</span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="text-slate-600 dark:text-slate-300">
                      <span className="sr-only">{tr('Giờ bắt đầu')}</span>
                      <input
                        type="number"
                        min="5"
                        max="20"
                        aria-label={tr('Giờ bắt đầu sớm nhất')}
                        value={earliestHour}
                        onChange={(e) => setEarliestHour(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                      />
                    </label>
                    <label className="text-slate-600 dark:text-slate-300">
                      <span className="sr-only">{tr('Giờ kết thúc')}</span>
                      <input
                        type="number"
                        min="8"
                        max="24"
                        aria-label={tr('Giờ kết thúc muộn nhất')}
                        value={latestHour}
                        onChange={(e) => setLatestHour(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-slate-600 dark:text-slate-300">
                    <span className="block mb-1 font-medium">{tr('Mỗi buổi')}</span>
                    <select value={sessionMinutes} onChange={(e) => setSessionMinutes(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-600 dark:bg-slate-800 dark:text-white">
                      <option value={60}>60 {tr('phút')}</option>
                      <option value={90}>90 {tr('phút')}</option>
                      <option value={120}>120 {tr('phút')}</option>
                    </select>
                  </label>
                  <label className="text-slate-600 dark:text-slate-300">
                    <span className="block mb-1 font-medium">{tr('Buổi/tuần')}</span>
                    <input type="number" min="1" max="18" value={totalSessionsTarget} onChange={(e) => setTotalSessionsTarget(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                  </label>
                </div>

                <div>
                  <span className="mb-1.5 block font-medium text-slate-600 dark:text-slate-300">{tr('Ngày nghỉ')}</span>
                  <div className="flex flex-wrap sm:flex-nowrap gap-1">
                    {WEEKDAY_OPTIONS.map((d) => {
                      const active = avoidWeekdays.includes(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleAvoidDay(d.id)}
                          className={`flex-1 min-w-[2.1rem] rounded-lg border px-2 py-1 text-center font-medium transition-colors ${
                            active
                              ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950/60 dark:text-rose-200'
                              : 'border-slate-200 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <details className="pt-0.5">
                  <summary className="cursor-pointer font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
                    {tr('Giới hạn nâng cao')}
                  </summary>
                  <div className="mt-2">
                    <label className="block text-slate-600 dark:text-slate-300">
                      <span className="block mb-1">{tr('Tối đa mỗi ngày')}</span>
                      <input type="number" min="1" max="4" value={maxSessionsPerDay} onChange={(e) => setMaxSessionsPerDay(e.target.value)} className="w-32 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-600 dark:bg-slate-800 dark:text-white" />
                    </label>
                  </div>
                </details>
              </div>
            )}

            <label className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2 text-xs text-slate-600 dark:border-slate-700/80 dark:bg-slate-900/30 dark:text-slate-300">
              <input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-indigo-600 rounded" />
              <span>{tr('Gửi yêu cầu và tên môn học đến Google Gemini để lập kế hoạch')}</span>
            </label>

            {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{tr(error)}</p>}
          </div>

          <div className="mt-3 flex shrink-0 justify-end border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 text-sm font-semibold text-white shadow-md shadow-indigo-500/20 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loading ? tr('Đang xếp lịch…') : tr('Tạo lịch ôn')}</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col text-sm">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  {tr('Đã tạo lịch ôn')}
                </span>
                {plan.verification?.zeroClassOverlap && <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-medium dark:bg-slate-800"><CheckCircle2 className="h-3 w-3 text-emerald-600" />{tr('0 trùng lịch học')}</span>}
                {plan.verification?.zeroSelfOverlap && <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-medium dark:bg-slate-800"><CheckCircle2 className="h-3 w-3 text-emerald-600" />{tr('0 tự chồng giờ')}</span>}
                {plan.verification?.withinStudyWindow && plan.verification?.respectsAvoidedDays && <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-medium dark:bg-slate-800"><CheckCircle2 className="h-3 w-3 text-emerald-600" />{tr('Đúng khung giờ & ngày nghỉ')}</span>}
              </div>
              <button
                type="button"
                disabled={saving || loading}
                onClick={() => { setPlan(null); setError(''); }}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-800 dark:text-emerald-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {tr('Chỉnh lại yêu cầu')}
              </button>
            </div>

            {plan.neural?.summary && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>{tr('Chiến lược:')}</strong> {plan.neural.summary}
              </p>
            )}

            {plan.sessions?.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                    <tr>
                      <th className="w-10 px-3 py-2.5 font-semibold">{tr('Chọn')}</th>
                      <th className="whitespace-nowrap px-3 py-2.5 font-semibold">{tr('Thời gian')}</th>
                      <th className="px-3 py-2.5 font-semibold">{tr('Nội dung ôn tập')}</th>
                      <th className="whitespace-nowrap px-3 py-2.5 font-semibold text-right">{tr('Mức ưu tiên')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                    {plan.sessions.map((s) => {
                      const checked = selectedIds.has(s.id);
                      return (
                        <tr
                          key={s.id}
                          onClick={() => toggleSession(s.id)}
                          className={`cursor-pointer transition-colors ${checked ? 'bg-white hover:bg-indigo-50/40 dark:bg-slate-800 dark:hover:bg-slate-700/40' : 'bg-slate-50/60 opacity-55 dark:bg-slate-900/40'}`}
                        >
                          <td className="px-3 py-3 align-top">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSession(s.id)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={s.tieuDe}
                              className="mt-0.5 h-4 w-4 accent-indigo-600 rounded"
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 align-top">
                            <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
                              {s.thu === 8 ? 'CN' : `T${s.thu}`} · {s.ngayHoc.split('-').reverse().slice(0, 2).join('/')}
                            </span>
                            <div className="mt-1 font-semibold text-slate-700 dark:text-slate-200">
                              {s.gioBatDau}–{s.gioKetThuc}
                            </div>
                          </td>
                          <td className="px-3 py-3 align-top">
                            <p className="font-semibold text-sm text-slate-900 dark:text-white break-words">{s.tieuDe}</p>
                            {s.reasons?.length > 0 && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {s.reasons.slice(0, 3).join(' · ')}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 align-top text-right">
                            <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${s.priorityLevel === 'cao' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200' : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                              {tr('Ưu tiên')} {s.priorityScore}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                {tr('Không tìm thấy khung giờ trống phù hợp trong tuần này. Bạn hãy thử mở rộng khung giờ học hoặc bỏ bớt ngày nghỉ.')}
              </p>
            )}

            {plan.unscheduled?.length > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                {tr('Có {0} phiên chưa đủ chỗ trống trong tuần (bạn có thể tăng tối đa phiên/ngày hoặc nới giờ học).', plan.unscheduled.length)}
              </p>
            )}

            {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{tr(error)}</p>}
          </div>

          <div className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {tr('Tổng:')} <strong>{chosenSessions.length}</strong> {tr('phiên')} · <strong>{plan.stats?.totalHours || 0}h</strong>
            </span>
            <div className="flex gap-2">
              <button type="button" disabled={saving} onClick={onClose} className="min-h-11 rounded-xl px-4 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
                {tr('Đóng')}
              </button>
              <button
                type="button"
                disabled={saving || loading || !chosenSessions.length}
                onClick={handleApplyDeadlines}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CalendarPlus className="h-4 w-4 shrink-0" />
                {saving ? tr('Đang lưu…') : tr('Lưu {0} phiên thành Deadline', chosenSessions.length)}
              </button>
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
