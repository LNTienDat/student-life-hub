import { useEffect, useId, useRef, useState } from 'react';
import { Camera, ChevronDown, Cpu, ImagePlus, RotateCcw, Sparkles } from 'lucide-react';
import ModalDialog from './ModalDialog';
import { useAuth } from '../context/AuthContext';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import { recognizeReceipt } from '../services/receiptImage';
import { fetchVisionOcrStatus, scanReceiptWithAI } from '../services/visionOcr';

const PREF_KEY_PREFIX = 'slh:receipt-scan-mode:v1:';
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function readSavedScanMode(userId) {
  try {
    const value = localStorage.getItem(`${PREF_KEY_PREFIX}${userId || 'guest'}`);
    if (value === 'gemini' || value === 'local') return value;
  } catch { /* ignore */ }
  return null;
}

function saveScanMode(userId, mode) {
  try {
    localStorage.setItem(`${PREF_KEY_PREFIX}${userId || 'guest'}`, mode);
  } catch { /* ignore */ }
}

function extractTechnicalDetail(error) {
  if (!error) return '';
  const status = error?.response?.status;
  const serverMsg = error?.response?.data?.message;
  const code = error?.response?.data?.code || error?.code;
  const parts = [];
  if (status) parts.push(`HTTP ${status}`);
  if (code) parts.push(String(code));
  if (serverMsg) parts.push(String(serverMsg));
  else if (error?.message) parts.push(String(error.message));
  return parts.join(' · ');
}

export default function ReceiptImport({ open, onClose, onRecognized, onManualEntry }) {
  useLanguage();
  const { user } = useAuth();
  const input = useRef(null);
  const camera = useRef(null);
  const controller = useRef(null);
  const version = useRef(0);
  const pickerMode = useRef(null);
  const methodPanelId = useId();

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [techError, setTechError] = useState('');
  const [lastFile, setLastFile] = useState(null);
  const [methodOpen, setMethodOpen] = useState(false);
  const [preferredMode, setPreferredMode] = useState(() => readSavedScanMode(user?.id) || 'gemini');
  const [aiAvailable, setAiAvailable] = useState(false);
  const [prevSessionKey, setPrevSessionKey] = useState(() => `${open}:${user?.id || 'guest'}`);

  const sessionKey = `${open}:${user?.id || 'guest'}`;
  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey);
    if (open) {
      setPreferredMode(readSavedScanMode(user?.id) || 'gemini');
      setAiAvailable(false);
      setMessage('');
      setTechError('');
      setLastFile(null);
      setMethodOpen(false);
    }
  }

  useEffect(() => () => { version.current++; controller.current?.abort(); }, []);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    fetchVisionOcrStatus()
      .then((status) => {
        if (active) setAiAvailable(Boolean(status?.aiSanSang));
      })
      .catch(() => {
        if (active) setAiAvailable(false);
      });
    return () => { active = false; };
  }, [open, user?.id]);

  function close() {
    pickerMode.current = null;
    version.current++;
    controller.current?.abort();
    setBusy(false);
    setMessage('');
    setTechError('');
    setLastFile(null);
    onClose();
  }

  function selectScanMode(mode) {
    if (busy) return;
    setPreferredMode(mode);
    saveScanMode(user?.id, mode);
    setMessage('');
    setTechError('');
  }

  async function runScan(file, scanMode) {
    if (!file) return;
    setLastFile(file);
    if (!ALLOWED_IMAGE_TYPES.has(file.type) || file.size > MAX_IMAGE_BYTES) {
      setMessage('Ảnh không hợp lệ. Chọn ảnh JPG, PNG hoặc WebP dưới 10 MB, hoặc nhập tay.');
      setTechError('');
      return;
    }

    controller.current?.abort();
    const run = ++version.current;
    const abort = new AbortController();
    controller.current = abort;

    setBusy(true);
    setMessage('');
    setTechError('');
    const timer = setTimeout(() => abort.abort(), 120000);

    try {
      const useAI = scanMode === 'gemini';
      let result = null;
      let onlineTechError = '';
      let fallbackFromOnline = false;

      if (useAI) {
        try {
          const ai = await scanReceiptWithAI(file, { signal: abort.signal });
          if (run !== version.current) return;
          result = { ...ai, aiUsed: true, scanMode: 'gemini' };
        } catch (aiErr) {
          if (abort.signal.aborted || run !== version.current) throw aiErr;
          onlineTechError = extractTechnicalDetail(aiErr);
          fallbackFromOnline = true;
        }
      }

      if (!result) {
        try {
          const localRes = await recognizeReceipt(file, { signal: abort.signal });
          if (run !== version.current) return;
          result = {
            ...localRes,
            aiUsed: false,
            scanMode: useAI ? 'gemini' : 'local',
            fallbackFromOnline,
            onlineTechError,
          };
        } catch (localErr) {
          if (abort.signal.aborted || run !== version.current) throw localErr;
          const localDetail = extractTechnicalDetail(localErr);
          const combinedDetail = [
            onlineTechError ? `Trực tuyến: ${onlineTechError}` : '',
            localDetail ? `Trên thiết bị: ${localDetail}` : '',
          ].filter(Boolean).join(' | ');
          setTechError(combinedDetail);
          setMessage('Chưa đọc được hóa đơn. Bạn có thể thử lại hoặc nhập tay.');
          return;
        }
      }

      if (run !== version.current) return;
      onRecognized(result, file);
      onClose();
    } catch (error) {
      if (run === version.current) {
        setTechError(extractTechnicalDetail(error));
        setMessage(abort.signal.aborted ? 'Đã dừng đọc hóa đơn.' : 'Chưa đọc được hóa đơn. Bạn có thể thử lại hoặc nhập tay.');
      }
    } finally {
      clearTimeout(timer);
      if (run === version.current) {
        setBusy(false);
      }
    }
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    const scanMode = pickerMode.current || 'local';
    pickerMode.current = null;
    event.target.value = '';
    if (!file) return;
    runScan(file, scanMode);
  }

  function handleManualEntry() {
    if (busy) return;
    const fileForReview = lastFile && ALLOWED_IMAGE_TYPES.has(lastFile.type) && lastFile.size <= MAX_IMAGE_BYTES
      ? lastFile
      : null;
    version.current++;
    controller.current?.abort();
    setMessage('');
    setTechError('');
    setLastFile(null);
    if (typeof onManualEntry === 'function') {
      onManualEntry(fileForReview);
    } else {
      onClose();
    }
  }

  const effectiveMode = aiAvailable && preferredMode === 'gemini' ? 'gemini' : 'local';
  const useGemini = effectiveMode === 'gemini';

  return (
    <ModalDialog open={open} onClose={close} title={tr('Quét hóa đơn')} closeLabel={busy ? tr('Dừng quét và đóng') : tr('Đóng')}>
      {useGemini && (
        <p className="mb-3 text-xs leading-relaxed text-indigo-900 dark:text-indigo-200">
          {tr('Ảnh sẽ được gửi đến Google Gemini để đọc.')}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold text-white disabled:opacity-50 whitespace-nowrap ${
            useGemini ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-ink-600 hover:bg-ink-700'
          }`}
        >
          <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tr('Chọn ảnh')}</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => camera.current?.click()}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700 whitespace-nowrap"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tr('Chụp ảnh')}</span>
        </button>
      </div>

      <input ref={input} type="file" aria-label={tr('Chọn ảnh hóa đơn')} accept="image/png,image/jpeg,image/webp" className="sr-only" onClick={() => { pickerMode.current = effectiveMode; }} onChange={handleFileChange} disabled={busy} />
      <input ref={camera} type="file" aria-label={tr('Chụp hóa đơn')} accept="image/png,image/jpeg,image/webp" capture="environment" className="sr-only" onClick={() => { pickerMode.current = effectiveMode; }} onChange={handleFileChange} disabled={busy} />

      {busy && (
        <p role="status" className="mt-4 text-sm font-medium text-slate-600 dark:text-slate-300">
          {tr('Đang đọc hóa đơn…')}
        </p>
      )}

      {message && !busy && (
        <div role="alert" className="mt-4 space-y-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/30 dark:text-rose-200">
          <p className="font-medium">{tr(message)}</p>
          <div className="flex flex-wrap gap-2">
            {lastFile && (
              <button
                type="button"
                onClick={() => runScan(lastFile, effectiveMode)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Thử lại')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleManualEntry}
              className="inline-flex min-h-9 items-center rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-50 dark:border-rose-700 dark:bg-slate-800 dark:text-rose-200 dark:hover:bg-slate-700"
            >
              {tr('Nhập tay')}
            </button>
          </div>
          {techError && (
            <details className="pt-1 text-xs">
              <summary className="cursor-pointer font-medium text-rose-700/90 hover:underline dark:text-rose-300">
                {tr('Chi tiết lỗi')}
              </summary>
              <p className="mt-1 break-words font-mono text-[11px] text-rose-900/90 dark:text-rose-200/90">
                {techError}
              </p>
            </details>
          )}
        </div>
      )}

      <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-700/60">
        <button
          type="button"
          disabled={busy}
          aria-expanded={methodOpen}
          aria-controls={methodPanelId}
          onClick={() => setMethodOpen((v) => !v)}
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50 dark:text-slate-300 dark:hover:text-white"
        >
          <span>{tr('Cách đọc')}</span>
          <span className="text-slate-400 dark:text-slate-500">· {useGemini ? tr('Trực tuyến') : tr('Trên thiết bị')}</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${methodOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>

        {methodOpen && (
          <div id={methodPanelId} className="mt-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/60" role="radiogroup" aria-label={tr('Cách đọc')}>
              <button
                type="button"
                role="radio"
                aria-checked={useGemini}
                disabled={busy || !aiAvailable}
                onClick={() => selectScanMode('gemini')}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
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
                onClick={() => selectScanMode('local')}
                className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  !useGemini
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Cpu className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Trên thiết bị')}</span>
              </button>
            </div>
            {!aiAvailable && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr('Dịch vụ trực tuyến chưa khả dụng — đang dùng cách đọc trên thiết bị.')}
              </p>
            )}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
