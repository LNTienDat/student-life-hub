import { useState } from 'react';
import { ChevronDown, Cpu } from 'lucide-react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import ModalDialog from '../../components/ModalDialog';
import DeadlineDueInput from '../../components/DeadlineDueInput';

const inputStyle = 'min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-ink-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white';
const PRIORITY_LABELS = {
  cao: 'Khẩn cấp',
  binh_thuong: 'Bình thường',
  thap: 'Thấp',
};

function isValidOptionalHttpUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function DeadlineForm({
  hienFormThem,
  dangSuaId,
  tieuDe,
  hanChot,
  doUuTien,
  briefUrl = '',
  submitUrl = '',
  note = '',
  onTieuDeChange,
  onHanChotChange,
  onDoUuTienChange,
  onBriefUrlChange,
  onSubmitUrlChange,
  onNoteChange,
  onSubmit,
  saving = false,
  onCancel,
  edgePrediction = null,
  onApplyEdgePrediction = null,
}) {
  useLanguage();
  const [detailsOpen, setDetailsOpen] = useState(() => Boolean(
    dangSuaId && (
      String(hanChot || '').includes('T')
      || String(briefUrl || '').trim()
      || String(submitUrl || '').trim()
      || String(note || '').trim()
    )
  ));
  const [urlErrors, setUrlErrors] = useState({ briefUrl: '', submitUrl: '' });

  if (!hienFormThem) return null;

  const edgePriorityLabel = edgePrediction ? tr(PRIORITY_LABELS[edgePrediction.label] || edgePrediction.label) : '';
  const showEdge = Boolean(edgePrediction && edgePrediction.confidence >= 0.42);
  const dueParts = String(hanChot || '').split('T');
  const dueDate = dueParts[0] || '';
  const dueTime = dueParts[1] || '';

  function handleFormSubmit(event) {
    const briefOk = isValidOptionalHttpUrl(briefUrl);
    const submitOk = isValidOptionalHttpUrl(submitUrl);
    if (!briefOk || !submitOk) {
      event.preventDefault();
      setDetailsOpen(true);
      setUrlErrors({
        briefUrl: briefOk ? '' : 'Vui lòng nhập đường dẫn hợp lệ (bắt đầu bằng http:// hoặc https://).',
        submitUrl: submitOk ? '' : 'Vui lòng nhập đường dẫn hợp lệ (bắt đầu bằng http:// hoặc https://).',
      });
      const focusId = !briefOk ? 'deadline-brief-url' : 'deadline-submit-url';
      requestAnimationFrame(() => document.getElementById(focusId)?.focus());
      return;
    }
    setUrlErrors({ briefUrl: '', submitUrl: '' });
    onSubmit(event);
  }

  return (
    <ModalDialog
      open={hienFormThem}
      onClose={onCancel}
      busy={saving}
      protectUnsaved
      scrollBody={false}
      title={dangSuaId ? 'Cập nhật deadline' : 'Tạo deadline mới'}
      wide
    >
      <form
        onSubmit={handleFormSubmit}
        aria-label={dangSuaId ? tr('Sửa deadline') : tr('Tạo deadline')}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          <fieldset disabled={saving} className="space-y-3.5">
          <div>
            <label htmlFor="deadline-title" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Tên công việc')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
            </label>
            <input
              id="deadline-title"
              value={tieuDe}
              onChange={(event) => onTieuDeChange(event.target.value)}
              maxLength={200}
              placeholder={tr('Ví dụ: Bài Cơ sở dữ liệu')}
              required
              className={inputStyle}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <DeadlineDueInput hideTimeToggle value={hanChot} onValueChange={onHanChotChange} />
            <div>
              <label htmlFor="deadline-priority" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
                {tr('Độ ưu tiên')}
              </label>
              <select
                id="deadline-priority"
                value={doUuTien}
                onChange={(event) => onDoUuTienChange(event.target.value)}
                className={inputStyle}
              >
                <option value="thap">{tr('Thấp')}</option>
                <option value="binh_thuong">{tr('Bình thường')}</option>
                <option value="cao">{tr('Khẩn cấp')}</option>
              </select>
            </div>
          </div>

          <div>
            <button
              type="button"
              aria-expanded={detailsOpen}
              aria-controls="deadline-details-panel"
              onClick={() => setDetailsOpen((prev) => !prev)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
              <span>{tr('Chi tiết')}</span>
            </button>
          </div>

          <div
            id="deadline-details-panel"
            className={detailsOpen ? 'space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/40' : 'hidden'}
          >
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div>
                <label htmlFor="deadline-brief-url" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr('Link đề bài')}
                </label>
                <input
                  id="deadline-brief-url"
                  type="text"
                  inputMode="url"
                  value={briefUrl}
                  onChange={(e) => {
                    onBriefUrlChange?.(e.target.value);
                    if (urlErrors.briefUrl) setUrlErrors((prev) => ({ ...prev, briefUrl: '' }));
                  }}
                  placeholder="https://..."
                  maxLength={1000}
                  aria-invalid={Boolean(urlErrors.briefUrl)}
                  className={inputStyle}
                />
                {urlErrors.briefUrl && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {tr(urlErrors.briefUrl)}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="deadline-submit-url" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr('Link nộp bài LMS')}
                </label>
                <input
                  id="deadline-submit-url"
                  type="text"
                  inputMode="url"
                  value={submitUrl}
                  onChange={(e) => {
                    onSubmitUrlChange?.(e.target.value);
                    if (urlErrors.submitUrl) setUrlErrors((prev) => ({ ...prev, submitUrl: '' }));
                  }}
                  placeholder="https://..."
                  maxLength={1000}
                  aria-invalid={Boolean(urlErrors.submitUrl)}
                  className={inputStyle}
                />
                {urlErrors.submitUrl && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {tr(urlErrors.submitUrl)}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start">
              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="deadline-due-time" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tr('Giờ hạn chót')}
                  </label>
                  {dueTime && (
                    <button
                      type="button"
                      onClick={() => onHanChotChange(dueDate)}
                      className="whitespace-nowrap text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-300"
                    >
                      {tr('Xóa giờ')}
                    </button>
                  )}
                </div>
                <input
                  id="deadline-due-time"
                  type="time"
                  value={dueTime}
                  onChange={(e) => {
                    const val = e.target.value;
                    onHanChotChange(val ? `${dueDate}T${val}` : dueDate);
                  }}
                  className={inputStyle}
                />
              </div>

              {typeof onNoteChange === 'function' && (
                <div>
                  <label htmlFor="deadline-note" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tr('Ghi chú')}
                  </label>
                  <textarea
                    id="deadline-note"
                    rows={2}
                    maxLength={2000}
                    value={note}
                    onChange={(e) => onNoteChange(e.target.value)}
                    placeholder={tr('Ví dụ: Nộp file PDF kèm slide báo cáo...')}
                    className="w-full min-h-[4.25rem] resize-y rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>

            {showEdge && (
              edgePrediction.label !== doUuTien ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200/80 bg-violet-50/70 px-3 py-2 text-xs text-violet-900 dark:border-violet-800/70 dark:bg-violet-950/40 dark:text-violet-200">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <Cpu className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-300" aria-hidden="true" />
                    <span>{tr('Gợi ý:')}</span>
                    <strong className="font-semibold">{edgePriorityLabel}</strong>
                    {edgePrediction.topFeatures?.length > 0 && (
                      <span className="text-violet-700/90 dark:text-violet-300/90">
                        · {edgePrediction.topFeatures.join(', ')}
                      </span>
                    )}
                  </div>
                  {onApplyEdgePrediction && (
                    <button
                      type="button"
                      onClick={onApplyEdgePrediction}
                      className="rounded-lg bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-violet-700 transition-colors"
                    >
                      {tr('Áp dụng')}
                    </button>
                  )}
                </div>
              ) : (
                <p className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('Đúng như gợi ý: “{0}”', edgePriorityLabel)}</span>
                </p>
              )
            )}
          </div>
        </fieldset>
        </div>

        <div className="mt-3 flex shrink-0 items-center justify-between gap-3 border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
          <p className="text-xs text-slate-400 dark:text-slate-500">
            <span aria-hidden="true" className="text-rose-500">*</span> {tr('Bắt buộc')}
          </p>
          <button
            type="submit"
            disabled={saving}
            aria-busy={saving}
            className="min-h-11 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {saving ? tr('Đang lưu…') : dangSuaId ? tr('Cập nhật') : tr('Lưu công việc')}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
