import { t as tr, getLocale } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  BrainCircuit,
  FileText,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import api from '../services/api';
import useDataRevision from '../hooks/useDataRevision';
import ModalDialog from '../components/ModalDialog';
import StudySectionTabs from '../components/StudySectionTabs';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { clearDocumentDeck, getDeckStats, subscribeStudyDeck } from '../services/studyDeckService';

const SCROLL_POS_KEY = 'slh:tailieu-scroll';
const SCROLL_RESTORE_KEY = 'slh:tailieu-restore';
const FIELD = 'mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100';
const PRIMARY_BTN = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors';

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Không đọc được tệp. Hãy chọn lại.'));
    reader.readAsDataURL(file);
  });
}

export default function TaiLieu() {
  useLanguage();
  const [params] = useSearchParams();
  const legacyDoc = params.get('doc');
  const legacyDoan = params.get('doan');
  const legacyTab = params.get('tab');

  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [inputMode, setInputMode] = useState('file');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menuDocId, setMenuDocId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [revision, setRevision] = useState(0);
  const [deckRev, setDeckRev] = useState(0);
  const autoTitleRef = useRef('');
  const lock = useRef(false);
  const fileInputRef = useRef(null);
  const mutation = useRef(null);
  const menuWrapRef = useRef(null);
  const { user } = useAuth();
  const { hienToast } = useToast();
  const externalRevision = useDataRevision({ externalOnly: true });

  useEffect(() => {
    return subscribeStudyDeck((changedUserId) => {
      if (!changedUserId || changedUserId === user?.id) setDeckRev((v) => v + 1);
    });
  }, [user?.id]);

  const globalDeckStats = useMemo(() => {
    if (deckRev < 0) return { total: 0, dueNow: 0, mastered: 0 };
    return getDeckStats(user?.id);
  }, [user?.id, deckRev]);

  useEffect(() => {
    const abort = new AbortController();
    api.get('/tai-lieu', { signal: abort.signal })
      .then((res) => { setData(res.data); setError(''); })
      .catch((e) => { if (!abort.signal.aborted) setError(e.response?.data?.message || 'Chưa tải được kho tài liệu.'); });
    return () => abort.abort();
  }, [revision, externalRevision]);

  useEffect(() => {
    if (!data) return;
    try {
      if (sessionStorage.getItem(SCROLL_RESTORE_KEY) === '1') {
        const y = Number(sessionStorage.getItem(SCROLL_POS_KEY) || 0);
        sessionStorage.removeItem(SCROLL_RESTORE_KEY);
        requestAnimationFrame(() => window.scrollTo({ top: Number.isFinite(y) ? y : 0, behavior: 'auto' }));
      }
    } catch { /* ignore */ }
  }, [data]);

  useEffect(() => {
    if (menuDocId === null) return undefined;
    function onDocDown(e) {
      if (!menuWrapRef.current?.contains(e.target)) setMenuDocId(null);
    }
    function onKey(e) {
      if (e.key === 'Escape') setMenuDocId(null);
    }
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuDocId]);

  useEffect(() => () => mutation.current?.abort(), []);

  if (legacyTab === 'on-tap') {
    return <Navigate to="/on-tap" replace />;
  }
  if (legacyDoc) {
    const qs = legacyDoan ? `?doan=${encodeURIComponent(legacyDoan)}` : '';
    return <Navigate to={`/tai-lieu/${encodeURIComponent(legacyDoc)}${qs}`} replace />;
  }

  function rememberScroll() {
    try {
      sessionStorage.setItem(SCROLL_POS_KEY, String(window.scrollY || 0));
      sessionStorage.setItem(SCROLL_RESTORE_KEY, '1');
    } catch { /* ignore */ }
  }

  function handleFilePicked(nextFile) {
    setFile(nextFile);
    if (!nextFile) return;
    const baseName = nextFile.name.replace(/\.[^.]+$/, '').slice(0, 160);
    if (!title.trim() || title === autoTitleRef.current) {
      setTitle(baseName);
      autoTitleRef.current = baseName;
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    if (inputMode === 'file') {
      if (!file) { setError('Hãy chọn tệp PDF, TXT hoặc MD.'); return; }
      if (file.size > 4 * 1024 * 1024 || !/\.(pdf|txt|md)$/i.test(file.name)) {
        setError('Chọn PDF, TXT hoặc MD, tối đa 4 MB.');
        return;
      }
    } else if (text.trim().length < 40) {
      setError('Nội dung cần ít nhất 40 ký tự.');
      return;
    }

    const abort = new AbortController();
    mutation.current = abort;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const body = { tieuDe: title.trim() };
      if (inputMode === 'file' && file) {
        body.tep = { ten: file.name, base64: await readBase64(file) };
      } else {
        body.noiDung = text;
      }
      if (abort.signal.aborted) return;
      const res = await api.post('/tai-lieu', body, { signal: abort.signal, timeout: 30000 });
      setTitle('');
      setText('');
      setFile(null);
      autoTitleRef.current = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowForm(false);
      setRevision((n) => n + 1);
      hienToast('success', 'Đã thêm tài liệu. Bạn có thể đọc hoặc hỏi trợ lý ngay.');
      navigate(`/tai-lieu/${encodeURIComponent(res.data.taiLieu.id)}`);
    } catch (e) {
      if (!abort.signal.aborted) {
        setError(e.response?.data?.message || e.message || 'Chưa thêm được tài liệu. Nội dung nhập vẫn được giữ.');
      }
    } finally {
      if (mutation.current === abort) {
        mutation.current = null;
        lock.current = false;
        setBusy(false);
      }
    }
  }

  async function remove() {
    if (!deleting || lock.current) return;
    lock.current = true;
    setBusy(true);
    const abort = new AbortController();
    mutation.current = abort;
    try {
      await api.delete('/tai-lieu/' + deleting.id, { signal: abort.signal });
      if (user?.id) clearDocumentDeck(user.id, deleting.id);
      setDeleting(null);
      setRevision((n) => n + 1);
      setError('');
      hienToast('success', 'Đã xóa tài liệu khỏi kho.');
    } catch (e) {
      if (!abort.signal.aborted) {
        setDeleting(null);
        setError(e.response?.data?.message || 'Chưa xóa được tài liệu. Hãy thử lại.');
      }
    } finally {
      if (mutation.current === abort) {
        mutation.current = null;
        lock.current = false;
        setBusy(false);
      }
    }
  }

  const documents = data ? [data.huongDan, ...(data.taiLieus || [])].filter(Boolean) : [];

  return (
    <div className="w-full min-w-0 space-y-5 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white tracking-tight">
            {tr('Tài liệu của tôi')}
          </h1>
          {globalDeckStats.dueNow > 0 && (
            <div className="mt-1">
              <Link
                to="/on-tap"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
              >
                <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
                {tr('Ôn {0} thẻ', globalDeckStats.dueNow)}
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => setShowForm((v) => !v)}
          aria-expanded={showForm}
          className={PRIMARY_BTN}
        >
          <Plus size={18} aria-hidden="true" />
          <span>{showForm ? tr('Đóng khung thêm') : tr('Thêm tài liệu')}</span>
        </button>
      </header>

      <StudySectionTabs activeTab="documents" dueCount={globalDeckStats.dueNow} />

      {showForm && (
        <form
          onSubmit={submit}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => { setInputMode('file'); setError(''); }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  inputMode === 'file' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {tr('Tải tệp')}
              </button>
              <button
                type="button"
                onClick={() => { setInputMode('text'); setFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; setError(''); }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  inputMode === 'text' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                {tr('Dán văn bản')}
              </button>
            </div>
            {data && (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {data.taiLieus?.length ?? 0}/{data.gioiHan?.soTaiLieu ?? 0} {tr('tài liệu riêng')} ·{' '}
                {(data.gioiHan?.kyTuDaDung ?? 0).toLocaleString(getLocale())}/{(data.gioiHan?.tongKyTu ?? 0).toLocaleString(getLocale())} {tr('ký tự')}
              </span>
            )}
          </div>

          <fieldset disabled={busy} className="space-y-4">
            {inputMode === 'file' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_auto] md:items-end">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <label htmlFor="tai-lieu-file-input" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {tr('Chọn tệp')}
                    </label>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr('PDF, TXT hoặc MD · tối đa 4 MB, 100 trang')}
                    </span>
                  </div>
                  <input
                    id="tai-lieu-file-input"
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.txt,.md"
                    onChange={(e) => handleFilePicked(e.target.files?.[0] || null)}
                    className={FIELD + ' file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-blue-700 dark:file:bg-blue-950/60 dark:file:text-blue-300'}
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {tr('Tên tài liệu')}
                    <input
                      required
                      maxLength={160}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={tr('Tự điền theo tên tệp hoặc tự đặt')}
                      className={FIELD}
                    />
                  </label>
                </div>
                <button type="submit" className={PRIMARY_BTN + ' w-full md:w-auto shrink-0'}>
                  {busy ? tr('Đang lưu…') : tr('Lưu')}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tr('Tên tài liệu')}
                  <input
                    autoFocus
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={tr('Ví dụ: Bài tập Python chương 1–6')}
                    className={FIELD}
                  />
                </label>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {tr('Nội dung văn bản')}
                  <textarea
                    required
                    minLength={40}
                    maxLength={200000}
                    rows={8}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className={FIELD}
                    placeholder={tr('Dán nội dung tài liệu, ít nhất 40 ký tự…')}
                  />
                </label>
                <div className="flex justify-end">
                  <button type="submit" className={PRIMARY_BTN + ' w-full sm:w-auto'}>
                    {busy ? tr('Đang lưu…') : tr('Lưu')}
                  </button>
                </div>
              </div>
            )}
          </fieldset>
        </form>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
          <p>{tr(error)}</p>
          <button type="button" className="mt-2 min-h-10 font-semibold underline" onClick={() => setRevision((n) => n + 1)}>
            {tr('Tải lại danh sách')}
          </button>
        </div>
      )}

      {!data && !error && (
        <p role="status" className="text-sm text-slate-500 dark:text-slate-400">
          {tr('Đang tải tài liệu…')}
        </p>
      )}

      {data && (
        <div
          ref={menuWrapRef}
          className="divide-y divide-slate-200/80 rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-slate-700/70 dark:border-slate-700 dark:bg-slate-800"
        >
          {documents.map((doc) => {
            const docStats = deckRev >= 0 ? getDeckStats(user?.id, doc.id) : { dueNow: 0 };
            const isOpen = String(menuDocId) === String(doc.id);
            const readerUrl = `/tai-lieu/${encodeURIComponent(doc.id)}`;
            return (
              <div
                key={doc.id}
                className="relative flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-700/30"
              >
                <Link
                  to={readerUrl}
                  onClick={rememberScroll}
                  className="group flex min-w-0 flex-1 items-center gap-3 py-0.5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                    <FileText size={18} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm sm:text-base font-semibold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-300">
                      {doc.tieuDe}
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                      {Number(doc.soTrang) > 0 && (
                        <span>
                          {doc.soTrang} {doc.macDinh ? tr('mục') : tr('trang')}
                        </span>
                      )}
                      {docStats.dueNow > 0 && (
                        <span className="font-semibold text-blue-600 dark:text-blue-400">
                          · {tr('{0} thẻ cần ôn', docStats.dueNow)}
                        </span>
                      )}
                    </p>
                  </div>
                </Link>

                <div className="relative shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={tr('Thao tác cho {0}', doc.tieuDe)}
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setMenuDocId((prev) => (String(prev) === String(doc.id) ? null : doc.id))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <MoreHorizontal size={18} aria-hidden="true" />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-800"
                    >
                      <Link
                        role="menuitem"
                        to={readerUrl}
                        onClick={() => { rememberScroll(); setMenuDocId(null); }}
                        className="flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <BookOpen size={15} aria-hidden="true" />
                        <span>{tr('Đọc tài liệu')}</span>
                      </Link>
                      <Link
                        role="menuitem"
                        to={`/on-tap?doc=${encodeURIComponent(doc.id)}`}
                        onClick={() => setMenuDocId(null)}
                        className="flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <BrainCircuit size={15} aria-hidden="true" />
                        <span>{tr('Tạo câu hỏi và thẻ ôn')}</span>
                      </Link>
                      <button
                        role="menuitem"
                        type="button"
                        onClick={() => {
                          setMenuDocId(null);
                          window.dispatchEvent(new CustomEvent('slh:open-chatbot', {
                            detail: { docId: doc.id, docTitle: doc.tieuDe },
                          }));
                        }}
                        className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        <MessageCircle size={15} aria-hidden="true" />
                        <span>{tr('Hỏi về tài liệu này')}</span>
                      </button>
                      {!doc.macDinh && (
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => { setMenuDocId(null); setDeleting(doc); }}
                          className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          <span>{tr('Xóa tài liệu')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ModalDialog open={Boolean(deleting)} onClose={() => setDeleting(null)} showCloseButton={false} title={tr('Xóa tài liệu?')} busy={busy}>
        <p className="mb-4 break-words text-sm">
          {tr('“')}{deleting?.tieuDe}{tr('” sẽ không còn được dùng cho câu hỏi mới. Các trích đoạn trong cuộc trò chuyện đang mở có thể vẫn còn; bắt đầu cuộc trò chuyện mới để xóa chúng.')}
        </p>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => setDeleting(null)}
            className="inline-flex min-h-10 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-600"
          >
            {tr('Giữ lại')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={remove}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {busy ? tr('Đang xóa…') : tr('Xóa tài liệu')}
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
