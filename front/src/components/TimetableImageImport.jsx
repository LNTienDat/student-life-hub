import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useEffect, useRef, useState } from 'react';
import { Camera, Cpu, Eye, ImagePlus, Plus, RefreshCw, Sparkles, X } from 'lucide-react';
import api from '../services/api';
import timetableService from '../services/timetableService';
import { fetchVisionOcrStatus, scanTimetableWithAI } from '../services/visionOcr';
import ModalDialog from './ModalDialog';
import TimetableImagePreview from './TimetableImagePreview';
import { useTimetableImport } from '../context/TimetableImportContext';
import { imageRowsUpload, validateImageRows } from '../pages/thoikhoabieu/imageImportUtils';

const inputStyle = 'min-h-10 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white';

export default function TimetableImageImport({ semester: initialSemester = '', onImported, pickerOpen = false, onPickerClose = () => {} }) {
  useLanguage();
  const draft = useTimetableImport();
  const { job, open, rows, text, image, file, busy, progress, message, lastErrorMode } = draft;
  const semester = draft.semester ?? initialSemester;
  const setOpen = (value) => job.set('open', value);
  const setSemester = (value) => job.set('semester', value);
  const setRows = (value) => job.set('rows', value);
  const setText = (value) => job.set('text', value);
  const setMessage = (value) => job.set('message', value);
  const [saving, setSaving] = useState(false);
  const [existing, setExisting] = useState([]);
  const [existingReady, setExistingReady] = useState(false);
  const [retry, setRetry] = useState(0);
  const [scanMode, setScanMode] = useState('gemini'); // 'gemini' | 'local'
  const [aiAvailable, setAiAvailable] = useState(false);
  const [editingRowId, setEditingRowId] = useState(null);
  const [showOriginalImage, setShowOriginalImage] = useState(false);
  const [draftEdited, setDraftEdited] = useState(false);
  const [confirmRereadMode, setConfirmRereadMode] = useState(null); // null | 'local' | 'gemini'
  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const lock = useRef(false);

  useEffect(() => {
    if (!pickerOpen && !open) return;
    let active = true;
    fetchVisionOcrStatus().then((status) => {
      if (!active) return;
      const ready = Boolean(status?.aiSanSang);
      setAiAvailable(ready);
      setScanMode(ready ? 'gemini' : 'local');
    }).catch(() => {
      if (!active) return;
      setAiAvailable(false);
      setScanMode('local');
    });
    return () => { active = false; };
  }, [pickerOpen, open]);

  useEffect(() => {
    if (!open && !pickerOpen) return;
    let active = true;
    timetableService.layThoiKhoaBieu().then(({ data }) => {
      if (active) { setExisting(data.thoiKhoaBieu || []); setExistingReady(true); }
    }).catch(() => {
      if (active) job.set('message', 'Chưa tải được lịch hiện có. Bấm kiểm tra lại để tiếp tục.');
    });
    return () => { active = false; };
  }, [open, pickerOpen, retry, job]);

  function cancel() { job.cancel(); }

  function closeDraft() {
    if (saving || busy) return;
    setEditingRowId(null);
    setDraftEdited(false);
    setConfirmRereadMode(null);
    setShowOriginalImage(false);
    job.dispose();
  }

  function read(event) {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen) return;
    setEditingRowId(null);
    setDraftEdited(false);
    setConfirmRereadMode(null);
    setOpen(true);
    onPickerClose();
    if (aiAvailable && scanMode === 'gemini') {
      job.startWithAI(chosen, semester, scanTimetableWithAI);
    } else {
      job.read(chosen, semester, existing.map((item) => item.tenMon));
    }
  }

  async function executeReread(mode) {
    if (!file || busy || saving) return;
    setConfirmRereadMode(null);
    const known = existing.map((item) => item.tenMon);
    const ok = mode === 'gemini' && aiAvailable
      ? await job.readWithAI(scanTimetableWithAI)
      : await job.read(file, semester, known, { preserveDraft: true });
    if (ok) setDraftEdited(false);
  }

  function requestReread(mode = scanMode) {
    if (!file || busy || saving) return;
    if (draftEdited && rows.length > 0) {
      setConfirmRereadMode(mode);
      return;
    }
    executeReread(mode);
  }

  function update(id, key, value) {
    setRows((previous) => previous.map((row) => (row.id === id ? { ...row, [key]: value } : row)));
    setDraftEdited(true);
    setMessage('');
  }

  function add() {
    const newId = crypto.randomUUID();
    setRows((previous) => [
      ...previous,
      { id: newId, selected: true, tenMon: '', thu: '', gioBatDau: '', gioKetThuc: '', phongHoc: '', giangVien: '', warning: '' },
    ]);
    setDraftEdited(true);
    setEditingRowId(newId);
  }

  const checks = validateImageRows(rows, semester, existing);
  const selected = rows.filter((row) => row.selected).length;
  const count = rows.filter((row, index) => row.selected && !checks[index].duplicate).length;
  const semesterError = !semester.trim() ? 'Nhập học kỳ trước khi lưu lịch.' : semester.trim().length > 100 ? 'Học kỳ tối đa 100 ký tự.' : '';
  const invalid = Boolean(semesterError) || checks.some((check) => check.errors.length);

  async function save() {
    if (lock.current || busy || invalid || !count || !existingReady) return;
    lock.current = true;
    setSaving(true);
    setMessage('');
    try {
      const { data } = await api.post('/imports/commit', imageRowsUpload(rows, semester));
      setRows([]);
      setText('');
      setEditingRowId(null);
      setMessage(`Đã lưu ${data.count} buổi; bỏ qua ${data.skipped} buổi đã có.`);
      onImported?.();
      try {
        const current = await timetableService.layThoiKhoaBieu();
        setExisting(current.data.thoiKhoaBieu || []);
      } catch {
        setExistingReady(false);
      }
    } catch (error) {
      setMessage(error.response?.data?.message || 'Chưa xác nhận được kết quả lưu. Kiểm tra lịch trước khi thử lại.');
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const useGemini = aiAvailable && scanMode === 'gemini';

  return (
    <>
      <ModalDialog open={pickerOpen} onClose={onPickerClose} title={tr('Nhập lịch từ ảnh')}>
        {aiAvailable ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/70" role="radiogroup" aria-label={tr('Phương thức nhận diện ảnh')}>
              <button
                type="button"
                role="radio"
                aria-checked={useGemini}
                disabled={busy}
                onClick={() => setScanMode('gemini')}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  useGemini
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Trực tuyến')}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={!useGemini}
                disabled={busy}
                onClick={() => setScanMode('local')}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  !useGemini
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Trên thiết bị')}</span>
              </button>
            </div>
            <p className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
              useGemini
                ? 'border-indigo-200 bg-indigo-50/70 text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/30 dark:text-indigo-200'
                : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300'
            }`}>
              {useGemini
                ? tr('Ảnh sẽ được gửi tới Google Gemini để nhận diện. Kiểm tra kết quả trước khi lưu.')
                : tr('Xử lý ảnh trực tiếp trên thiết bị, không gửi ảnh ra ngoài. Kiểm tra kết quả trước khi lưu.')}
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-300">
            {tr('Đọc ảnh trực tiếp trên thiết bị. Kiểm tra kết quả trước khi lưu.')}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy || saving}
            onClick={() => fileRef.current?.click()}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap ${
              useGemini ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-ink-600 hover:bg-ink-700'
            }`}
          >
            <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            {tr('Chọn ảnh')}
          </button>
          <button
            type="button"
            disabled={busy || saving}
            onClick={() => cameraRef.current?.click()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            {tr('Chụp ảnh')}
          </button>
        </div>
      </ModalDialog>

      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={read} aria-label={tr('Chọn ảnh thời khóa biểu')} className="sr-only" disabled={busy || saving} />
      <input ref={cameraRef} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onChange={read} aria-label={tr('Chụp ảnh thời khóa biểu')} className="sr-only" disabled={busy || saving} />

      {open && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-800">
          {/* Phần đầu gọn: tiêu đề + nhãn Chưa lưu + học kỳ đích + số buổi đã chọn + Xem ảnh gốc */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-700/60">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {tr('Kiểm tra lịch từ ảnh')}
              </h2>
              <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                {tr('Chưa lưu')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {image && (
                <button
                  type="button"
                  aria-expanded={showOriginalImage}
                  onClick={() => setShowOriginalImage((v) => !v)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('Xem ảnh gốc')}</span>
                </button>
              )}
              {!busy && file && (
                <button
                  type="button"
                  disabled={saving || busy}
                  onClick={() => requestReread(scanMode)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('Đọc lại ảnh')}</span>
                </button>
              )}
              {busy ? (
                <button type="button" onClick={cancel} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200">
                  <X className="h-4 w-4" aria-hidden="true" />
                  {tr('Dừng đọc')}
                </button>
              ) : (
                <button type="button" disabled={saving} onClick={closeDraft} className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100">
                  <X className="h-4 w-4" aria-hidden="true" />
                  {tr('Hủy nhập')}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="sr-only">{tr('Học kỳ đích')}</span>
                <input
                  value={semester}
                  onChange={(event) => { setSemester(event.target.value); setMessage(''); }}
                  disabled={saving}
                  placeholder={tr('Ví dụ: HK1 2026–2027')}
                  aria-label={tr('Học kỳ đích')}
                  maxLength={100}
                  className={`${inputStyle} w-44 sm:w-52 font-semibold`}
                />
              </label>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr('{0} buổi đã chọn', selected)}
              </span>
            </div>

            {!busy && file && (
              <details className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900/40">
                <summary className="cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                  {tr('Tùy chọn đọc ảnh')}
                </summary>
                <div className="mt-2 space-y-2 pb-1">
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={tr('Tùy chọn đọc ảnh')}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={scanMode === 'local'}
                      disabled={saving || busy}
                      onClick={() => setScanMode('local')}
                      className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                        scanMode === 'local'
                          ? 'border-ink-500 bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                          : 'border-slate-200 text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tr('Trên thiết bị')}</span>
                    </button>
                    {aiAvailable && (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={scanMode === 'gemini'}
                        disabled={saving || busy}
                        onClick={() => setScanMode('gemini')}
                        className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                          scanMode === 'gemini'
                            ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                            : 'border-slate-200 text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{tr('Trực tuyến')}</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {useGemini
                      ? tr('Ảnh sẽ được gửi tới Google Gemini khi bấm Đọc lại ảnh.')
                      : tr('Xử lý trực tiếp trên thiết bị, không gửi ảnh ra ngoài.')}
                  </p>
                </div>
              </details>
            )}
          </div>

          {confirmRereadMode && (
            <div role="alertdialog" aria-labelledby="confirm-reread-title" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100">
              <p id="confirm-reread-title" className="font-bold">
                {tr('Thay bản nháp bằng kết quả đọc lại?')}
              </p>
              <p className="mt-1">
                {confirmRereadMode === 'gemini'
                  ? tr('Bạn đã sửa kết quả bằng tay. Ảnh sẽ được gửi tới Google Gemini và chỉ thay bản nháp nếu lần đọc mới thành công.')
                  : tr('Bạn đã sửa kết quả bằng tay. Bản nháp hiện tại chỉ bị thay thế sau khi đọc lại trên thiết bị thành công.')}
              </p>
              <div className="mt-2.5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRereadMode(null)}
                  className="inline-flex min-h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                >
                  {tr('Giữ bản nháp')}
                </button>
                <button
                  type="button"
                  onClick={() => executeReread(confirmRereadMode)}
                  className="inline-flex min-h-8 items-center rounded-lg bg-amber-600 px-3 font-semibold text-white hover:bg-amber-700"
                >
                  {tr('Xác nhận đọc lại')}
                </button>
              </div>
            </div>
          )}

          {image && showOriginalImage && (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-900/40">
              <img src={image} alt={tr('Ảnh thời khóa biểu đã chọn')} className="max-h-96 max-w-full rounded-xl object-contain" />
            </div>
          )}

          {busy && (
            <div role="status" className="space-y-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/60">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {progress ? tr('Đang đọc ảnh · {0}%', progress) : tr('Đang chuẩn bị nhận diện… Lần đầu có thể mất một lúc.')}
              </p>
              <progress max="100" value={progress || undefined} className="w-full" />
            </div>
          )}

          {message && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs font-medium text-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <span>{tr(message)}</span>
              {!busy && file && lastErrorMode === 'local' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => requestReread('local')}
                    className="inline-flex min-h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {tr('Thử lại')}
                  </button>
                  {aiAvailable && (
                    <button
                      type="button"
                      onClick={() => { setScanMode('gemini'); requestReread('gemini'); }}
                      className="inline-flex min-h-8 items-center rounded-lg bg-indigo-600 px-2.5 font-semibold text-white hover:bg-indigo-700"
                    >
                      {tr('Chọn trực tuyến')}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {!existingReady && (
            <button type="button" disabled={saving} onClick={() => setRetry((value) => value + 1)} className="min-h-10 text-xs font-semibold text-ink-600 underline">
              {tr('Kiểm tra lại lịch hiện có')}
            </button>
          )}

          {!busy && (image || rows.length > 0) && (
            <>
              <TimetableImagePreview
                rows={rows}
                checks={checks}
                saving={saving}
                editingId={editingRowId}
                onEditingIdChange={setEditingRowId}
                onUpdate={update}
                onRemove={(id) => setRows((previous) => previous.filter((item) => item.id !== id))}
              />

              {semesterError && selected > 0 && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-300">{tr(semesterError)}</p>
              )}
              {!semesterError && selected > 0 && count === 0 && !invalid && (
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tr('Tất cả buổi đã chọn đều đã có trong lịch (0 buổi mới sẽ được thêm).')}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-700/60">
                <button
                  type="button"
                  disabled={saving || rows.length >= 100}
                  onClick={add}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {tr('Thêm buổi')}
                </button>

                <button
                  type="button"
                  disabled={busy || saving || invalid || !count || !existingReady}
                  onClick={save}
                  className="min-h-11 w-full sm:w-auto rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
                >
                  {saving ? tr('Đang lưu…') : tr('Lưu {0} buổi', count)}
                </button>
              </div>
            </>
          )}

          {text && (
            <details>
              <summary className="cursor-pointer py-1 text-xs text-slate-500">{tr('Xem chữ nhận diện')}</summary>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">{text}</pre>
            </details>
          )}
        </section>
      )}
    </>
  );
}
