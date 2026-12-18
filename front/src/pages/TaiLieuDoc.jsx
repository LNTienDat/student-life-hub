import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BrainCircuit, MessageCircle, Type } from 'lucide-react';
import api from '../services/api';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import { parseDocumentBlocks } from '../utils/documentFormatter';

const FONT_SIZE_KEY = 'slh:reader-font-size';
const FONT_OPTIONS = [
  { value: 16, label: 'Nhỏ (16px)' },
  { value: 18, label: 'Tiêu chuẩn (18px)' },
  { value: 20, label: 'Lớn (20px)' },
  { value: 22, label: 'Rất lớn (22px)' },
];

function loadFontSize() {
  try {
    const n = Number(localStorage.getItem(FONT_SIZE_KEY));
    return FONT_OPTIONS.some((o) => o.value === n) ? n : 18;
  } catch {
    return 18;
  }
}

function FormattedBlocks({ text }) {
  const blocks = useMemo(() => parseDocumentBlocks(text), [text]);
  return (
    <div className="space-y-4">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h2
              key={idx}
              className="pt-4 font-display text-[1.22em] font-bold leading-snug text-slate-900 dark:text-white"
            >
              {block.content}
            </h2>
          );
        }
        if (block.type === 'question') {
          return (
            <p key={idx} className="font-semibold text-slate-900 dark:text-white">
              {block.content}
            </p>
          );
        }
        if (block.type === 'answer') {
          return (
            <div
              key={idx}
              className="rounded-xl border-l-4 border-emerald-500 bg-emerald-50/60 px-4 py-2.5 text-slate-800 dark:border-emerald-400 dark:bg-emerald-950/30 dark:text-slate-100"
            >
              {block.content}
            </div>
          );
        }
        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl bg-slate-900 px-4 py-3 font-mono text-[0.84em] leading-relaxed text-slate-100 dark:border dark:border-slate-700"
            >
              <code>{block.content}</code>
            </pre>
          );
        }
        return (
          <p key={idx} className="text-slate-700 dark:text-slate-200">
            {block.content}
          </p>
        );
      })}
    </div>
  );
}

export default function TaiLieuDoc() {
  useLanguage();
  const { docId } = useParams();
  const [searchParams] = useSearchParams();
  const highlightDoan = Number(searchParams.get('doan')) || 0;
  const highlightTrang = Number(searchParams.get('trang')) || 0;

  const [docState, setDocState] = useState({ key: null, doc: null, error: '' });
  const [fontSize, setFontSize] = useState(loadFontSize);
  const [fontMenuOpen, setFontMenuOpen] = useState(false);

  const loading = Boolean(docId) && docState.key !== docId;
  const doc = docState.key === docId ? docState.doc : null;
  const error = docState.key === docId ? docState.error : '';

  const fontMenuRef = useRef(null);
  const targetRef = useRef(null);

  useEffect(() => {
    if (!docId) return undefined;
    const abort = new AbortController();
    api.get('/tai-lieu/' + encodeURIComponent(docId), { signal: abort.signal })
      .then((res) => {
        setDocState({ key: docId, doc: res.data.taiLieu, error: '' });
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setDocState({ key: docId, doc: null, error: e.response?.data?.message || 'Không mở được tài liệu.' });
        }
      });
    return () => abort.abort();
  }, [docId]);

  useEffect(() => {
    if (!fontMenuOpen) return undefined;
    function onDown(e) {
      if (!fontMenuRef.current?.contains(e.target)) setFontMenuOpen(false);
    }
    function onKey(e) {
      if (e.key === 'Escape') setFontMenuOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [fontMenuOpen]);

  const targetChunkThuTu = useMemo(() => {
    if (!doc?.cacDoan?.length) return 0;
    if (highlightDoan > 0 && doc.cacDoan.some((c) => Number(c.thuTu) === highlightDoan)) {
      return highlightDoan;
    }
    if (highlightTrang > 0) {
      const byPage = doc.cacDoan.find((c) => Number(c.trang) === highlightTrang);
      return byPage ? Number(byPage.thuTu) : 0;
    }
    return 0;
  }, [doc, highlightDoan, highlightTrang]);

  useEffect(() => {
    if (!doc || !targetChunkThuTu) return;
    const frame = requestAnimationFrame(() => {
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [doc, targetChunkThuTu]);

  function changeFontSize(next) {
    setFontSize(next);
    setFontMenuOpen(false);
    try { localStorage.setItem(FONT_SIZE_KEY, String(next)); } catch { /* ignore */ }
  }

  function askAboutCurrentDoc() {
    window.dispatchEvent(new CustomEvent('slh:open-chatbot', {
      detail: {
        docId: doc?.id ?? docId,
        docTitle: doc?.tieuDe || '',
        trang: highlightTrang || doc?.cacDoan?.[0]?.trang || 1,
        doan: targetChunkThuTu || doc?.cacDoan?.[0]?.thuTu || 0,
      },
    }));
  }

  return (
    <div className="w-full min-w-0 pb-16">
      {/* Thanh đọc cố định trên cùng */}
      <div className="sticky top-16 z-30 -mx-4 mb-6 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur dark:border-slate-700 dark:bg-slate-900/95 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 sm:gap-3">
          <Link
            to="/tai-lieu"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr('Tài liệu')}</span>
          </Link>

          <h1 className="min-w-0 flex-1 truncate text-center text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {doc?.tieuDe || tr('Đang mở tài liệu…')}
          </h1>

          <div className="flex shrink-0 items-center gap-1.5">
            <div ref={fontMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setFontMenuOpen((v) => !v)}
                aria-expanded={fontMenuOpen}
                aria-haspopup="menu"
                aria-label={tr('Cỡ chữ khi đọc')}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Type className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Aa</span>
              </button>
              {fontMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-full z-40 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-800"
                >
                  {FONT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      role="menuitemradio"
                      aria-checked={fontSize === opt.value}
                      type="button"
                      onClick={() => changeFontSize(opt.value)}
                      className={`flex min-h-9 w-full items-center justify-between rounded-lg px-3 py-1.5 text-xs font-medium ${
                        fontSize === opt.value
                          ? 'bg-blue-600 text-white font-semibold'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>{tr(opt.label)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={askAboutCurrentDoc}
              disabled={!doc}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{tr('Hỏi về tài liệu này')}</span>
              <span className="sm:hidden">{tr('Hỏi AI')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Cột đọc chính: 65–75 ký tự trên máy tính, rộng rãi trên điện thoại */}
      <article className="mx-auto w-full max-w-[70ch]">
        {loading && (
          <p role="status" className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {tr('Đang mở tài liệu…')}
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-2xl bg-rose-50 p-5 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            <p>{tr(error)}</p>
            <Link to="/tai-lieu" className="mt-3 inline-flex min-h-10 items-center font-semibold underline">
              {tr('Quay lại danh sách tài liệu')}
            </Link>
          </div>
        )}

        {doc && (
          <>
            {targetChunkThuTu > 0 && (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100">
                <span>
                  {tr('Đang hiển thị trích dẫn từ trợ lý')} · {doc.macDinh ? tr('Mục') : tr('Trang')} {highlightTrang || doc.cacDoan.find((c) => Number(c.thuTu) === targetChunkThuTu)?.trang} · {tr('Đoạn')} {targetChunkThuTu}
                </span>
                <Link to={`/tai-lieu/${encodeURIComponent(doc.id)}`} className="font-semibold underline">
                  {tr('Bỏ đánh dấu')}
                </Link>
              </div>
            )}

            <div
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.65 }}
              className="space-y-6 break-words [overflow-wrap:anywhere]"
            >
              {(doc.cacDoan || []).map((part, idx) => {
                const prev = idx > 0 ? doc.cacDoan[idx - 1] : null;
                const showPageMarker = idx === 0 || Number(part.trang) !== Number(prev?.trang);
                const isTarget = targetChunkThuTu > 0 && Number(part.thuTu) === targetChunkThuTu;

                return (
                  <section
                    key={part.thuTu}
                    id={`doan-${part.thuTu}`}
                    ref={isTarget ? targetRef : undefined}
                    className={
                      isTarget
                        ? 'rounded-2xl border-2 border-amber-400 bg-amber-50/60 p-4 sm:p-5 shadow-sm dark:border-amber-500/70 dark:bg-amber-950/30'
                        : undefined
                    }
                  >
                    {showPageMarker && (
                      <div className={`flex items-center gap-3 ${idx === 0 ? 'mb-3' : 'my-6'}`}>
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {doc.macDinh ? tr('Mục') : tr('Trang')} {part.trang}
                        </span>
                        <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700/70" aria-hidden="true" />
                      </div>
                    )}

                    {isTarget && (
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        {tr('Đoạn {0}', part.thuTu)} · {tr('Nguồn trích dẫn')}
                      </p>
                    )}

                    <FormattedBlocks text={part.noiDung} />
                  </section>
                );
              })}
            </div>

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-6 dark:border-slate-700">
              <Link
                to="/tai-lieu"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {tr('Về danh sách tài liệu')}
              </Link>
              <Link
                to={`/on-tap?doc=${encodeURIComponent(doc.id)}`}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200"
              >
                <BrainCircuit className="h-4 w-4" aria-hidden="true" />
                {tr('Tạo Quiz & Flashcard từ bài này')}
              </Link>
            </footer>
          </>
        )}
      </article>
    </div>
  );
}
