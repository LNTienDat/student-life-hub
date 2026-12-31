import { t as tr, getLocale } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useState, useRef, useEffect, useLayoutEffect, useId, memo } from 'react';
import { Link } from 'react-router-dom';
import DocumentSources from './DocumentSources';
import AgentActionCard from './AgentActionCard';
import { X, Send, RotateCcw, FileText, GripVertical, Mic, MicOff, ThumbsDown } from 'lucide-react';
import chatbotAvatar from '../assets/chatbot-avatar.jpg';
import api from '../services/api';
import { chatbotHistory, ragSessionContext } from '../services/chatbotHistory';
import { loadGradePrefs } from '../utils/gradeScale';
import { createVoiceSession, isSpeechRecognitionSupported, mergeVoiceTranscript } from '../utils/speechRecognition';

const POS_STORAGE_KEY = 'slh:chatbot-pos';

function loadSavedPosition() {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.left === 'number' && Number.isFinite(parsed.left) && typeof parsed?.top === 'number' && Number.isFinite(parsed.top)) {
      return { left: parsed.left, top: parsed.top };
    }
  } catch { /* Ignore invalid saved position */ }
  return null;
}

function clampPosition(pos, width, height, viewport) {
  if (!pos) return null;
  const margin = 8;
  const maxLeft = Math.max(margin, viewport.width - width - margin);
  const maxTop = Math.max(margin, viewport.height - height - margin);
  return {
    left: Math.min(Math.max(margin, pos.left), maxLeft),
    top: Math.min(Math.max(margin, pos.top), maxTop),
  };
}

const GOI_Y = [
  'Hôm nay học gì & deadline sắp tới?',
  'Giúp mình lập kế hoạch học tuần này',
  'Tháng này chi tiêu bao nhiêu?',
];
const LOI_CHAO = { vaiTro: 'bot', noiDung: 'Chào bạn! Mình giúp xem lịch học, deadline, thu chi và lên kế hoạch học tập.' };

// Text is escaped by React. Never render model output as HTML or execute links.
function renderMarkdown(text) {
  if (typeof text !== 'string' || !text) return null;
  return text.split('\n').map((line, i) => (
    <p key={i} className="my-1 whitespace-pre-wrap">
      {line.split(/(\*\*.*?\*\*)/g).map((part, j) => part.startsWith('**') && part.endsWith('**')
        ? <strong key={j}>{part.slice(2, -2)}</strong> : part)}
    </p>
  ));
}

function Chatbot({ userId }) {
  const { language } = useLanguage();
  const [moChat, setMoChat] = useState(false);
  const [tinNhans, setTinNhans] = useState([LOI_CHAO]);
  const [noiDungNhap, setNoiDungNhap] = useState('');
  const [dangGui, setDangGui] = useState(false);
  const [coTinMoi, setCoTinMoi] = useState(false);
  const [loi, setLoi] = useState(null);
  const [trangThai, setTrangThai] = useState(null);
  const [dangGhiAm, setDangGhiAm] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [docContext, setDocContext] = useState(null);
  const [feedbackFor, setFeedbackFor] = useState(null);
  const [feedbackReason, setFeedbackReason] = useState('Sai tài liệu');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [feedbackConsent, setFeedbackConsent] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [pos, setPos] = useState(loadSavedPosition);
  const [panelPos, setPanelPos] = useState(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const consentKey = userId == null ? null : `slh:chatbot-ai-consent:${userId}`;
  const normalizeConsent = (raw) => (raw === 'yes' || raw === 'with-data' ? raw : null);
  const consentRank = (val) => (val === 'with-data' ? 2 : val === 'yes' ? 1 : 0);
  const readStoredConsent = () => {
    try {
      return consentKey === null ? null : normalizeConsent(localStorage.getItem(consentKey));
    } catch {
      return null;
    }
  };
  const [quyenAI, setQuyenAI] = useState(readStoredConsent);
  const dungDuLieu = quyenAI === 'with-data';
  const dongY = quyenAI === 'yes' || dungDuLieu;
  const danhSachRef = useRef(null);
  const inputRef = useRef(null);
  const launcherRef = useRef(null);
  const wrapperRef = useRef(null);
  const daMo = useRef(false);
  const moChatRef = useRef(moChat);
  const requestRef = useRef(null);
  const voiceSessionRef = useRef(null);
  const dragRef = useRef(null);
  const dragCleanupRef = useRef(null);
  const movedRef = useRef(false);
  const quyenAIRef = useRef(quyenAI);
  const privacyEpochRef = useRef(0);
  const minHistoryEpochRef = useRef(0);
  const storageWritableRef = useRef(true);
  const prevConsentKeyRef = useRef(consentKey);
  const dialogId = useId();
  const titleId = useId();
  const inputId = useId();
  const speechSupported = isSpeechRecognitionSupported();

  useEffect(() => { moChatRef.current = moChat; }, [moChat]);

  useLayoutEffect(() => {
    function onResize() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      setViewport(current => current.width === width && current.height === height ? current : { width, height });
    }
    window.addEventListener('resize', onResize);
    // The window may have changed between the first render and listener registration.
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, [moChat]);

  function applyConsentValue(raw) {
    const next = normalizeConsent(raw);
    const prev = quyenAIRef.current;
    if (consentRank(next) < consentRank(prev)) {
      privacyEpochRef.current += 1;
      minHistoryEpochRef.current = privacyEpochRef.current;
    }
    quyenAIRef.current = next;
    setQuyenAI(next);
    return next;
  }

  function syncConsentFromStorage() {
    if (consentKey === null || !storageWritableRef.current) return quyenAIRef.current;
    try {
      return applyConsentValue(localStorage.getItem(consentKey));
    } catch {
      return quyenAIRef.current;
    }
  }

  function doiDongY(value) {
    const next = applyConsentValue(value);
    if (consentKey === null) return;
    try {
      localStorage.setItem(consentKey, next || 'off');
      storageWritableRef.current = true;
    } catch {
      storageWritableRef.current = false;
      /* The choice still applies to the current session. */
    }
  }

  useEffect(() => {
    if (prevConsentKeyRef.current !== consentKey) {
      prevConsentKeyRef.current = consentKey;
      privacyEpochRef.current += 1;
      minHistoryEpochRef.current = privacyEpochRef.current;
      storageWritableRef.current = true;
      const stored = readStoredConsent();
      quyenAIRef.current = stored;
      setQuyenAI(stored);
    }
    if (consentKey === null) return undefined;
    function dongBoDongY(event) {
      if (event.storageArea !== localStorage || (event.key !== consentKey && event.key !== null)) return;
      applyConsentValue(event.newValue);
    }
    window.addEventListener('storage', dongBoDongY);
    return () => window.removeEventListener('storage', dongBoDongY);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consentKey]);

  useEffect(() => {
    if (moChat && danhSachRef.current) danhSachRef.current.scrollTop = danhSachRef.current.scrollHeight;
  }, [tinNhans, moChat, dangGui, loi]);

  useEffect(() => {
    if (!moChat) return undefined;
    const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    const statusRequest = new AbortController();
    api.get('/chatbot/trang-thai', { signal: statusRequest.signal })
      .then(res => setTrangThai(res.data)).catch(error => { if (error.code !== 'ERR_CANCELED') setTrangThai({ loi: true }); });
    function keydown(event) {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        voiceSessionRef.current?.abort();
        voiceSessionRef.current = null;
        setDangGhiAm(false);
        setMoChat(false);
      }
    }
    window.addEventListener('keydown', keydown);
    return () => {
      cancelAnimationFrame(frame); statusRequest.abort();
      window.removeEventListener('keydown', keydown);
    };
  }, [moChat]);
  useEffect(() => {
    function onOpenChatbot(event) {
      const detail = event?.detail || {};
      if (detail.docTitle) {
        setDocContext({
          id: detail.docId ?? null,
          tieuDe: String(detail.docTitle),
          trang: Number(detail.trang) || 0,
          doan: Number(detail.doan) || 0,
          phamVi: 'tai_lieu',
        });
      }
      setMoChat(true);
      setCoTinMoi(false);
      if (typeof detail.prompt === 'string' && detail.prompt.trim()) {
        setNoiDungNhap(detail.prompt);
      }
      requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    }
    window.addEventListener('slh:open-chatbot', onOpenChatbot);
    return () => window.removeEventListener('slh:open-chatbot', onOpenChatbot);
  }, []);

  useEffect(() => () => {
    requestRef.current?.abort();
    dragCleanupRef.current?.();
    voiceSessionRef.current?.abort();
  }, []);
  useEffect(() => {
    if (moChat) daMo.current = true;
    else if (daMo.current) {
      launcherRef.current?.focus({ preventScroll: true });
      daMo.current = false;
    }
  }, [moChat]);

  function openChat() {
    setMoChat(true);
    setCoTinMoi(false);
  }

  function startDrag(event) {
    if (event.button !== undefined && event.button !== 0) return;
    if (event.target.closest('button, a, input') && event.currentTarget !== launcherRef.current) return;
    dragCleanupRef.current?.();
    const element = wrapperRef.current;
    const rect = element?.getBoundingClientRect();
    if (!rect) return;
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    const startX = event.clientX, startY = event.clientY;
    const movingPanel = moChat;
    const bounds = { width: window.innerWidth, height: window.innerHeight };
    let latestPos = null, frame = null;
    movedRef.current = false;
    dragRef.current = { pointerId };
    handle.setPointerCapture?.(pointerId);
    element.style.willChange = 'transform';

    function paint() {
      frame = null;
      if (latestPos) element.style.transform = `translate3d(${latestPos.left}px, ${latestPos.top}px, 0)`;
    }
    function onMove(ev) {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - startX, dy = ev.clientY - startY;
      if (!movedRef.current && Math.hypot(dx, dy) <= 5) return;
      movedRef.current = true;
      latestPos = clampPosition({ left: rect.left + dx, top: rect.top + dy }, rect.width, rect.height, bounds);
      if (frame === null) frame = requestAnimationFrame(paint);
    }
    function cleanup() {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      handle.removeEventListener('lostpointercapture', onEnd);
      if (handle.hasPointerCapture?.(pointerId)) handle.releasePointerCapture(pointerId);
      element.style.willChange = '';
      dragRef.current = null;
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    }
    function onEnd(ev) {
      if (ev.pointerId !== pointerId) return;
      if (ev.type === 'pointerup') onMove(ev);
      if (frame !== null) cancelAnimationFrame(frame);
      paint();
      cleanup();
      if (latestPos) {
        if (movingPanel) setPanelPos(latestPos);
        else {
          setPos(latestPos);
          try { localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(latestPos)); } catch { /* Optional */ }
        }
      }
    }
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    handle.addEventListener('lostpointercapture', onEnd);
  }

  function abortVoice() {
    voiceSessionRef.current?.abort();
    voiceSessionRef.current = null;
    setDangGhiAm(false);
  }

  function closeChat() {
    abortVoice();
    setMoChat(false);
  }

  function batDauMoi() {
    abortVoice();
    setVoiceError('');
    requestRef.current?.abort(); requestRef.current = null;
    setDangGui(false); setCoTinMoi(false); setLoi(null); setNoiDungNhap(''); setTinNhans([LOI_CHAO]);
  }

  function toggleVoice() {
    if (dangGhiAm || voiceSessionRef.current) {
      voiceSessionRef.current?.stop();
      return;
    }
    if (!speechSupported || dangGui) return;
    setVoiceError('');
    setDangGhiAm(true);
    const baseDraft = noiDungNhap;
    const session = createVoiceSession({
      lang: language === 'en' ? 'en-US' : 'vi-VN',
      prefix: baseDraft,
      onInterim: (transcript) => setNoiDungNhap(mergeVoiceTranscript(baseDraft, transcript)),
      onFinal: (transcript) => {
        setNoiDungNhap(mergeVoiceTranscript(baseDraft, transcript));
        requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      },
      onError: (msg) => setVoiceError(msg),
      onEnd: () => {
        setDangGhiAm(false);
        voiceSessionRef.current = null;
        requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
      },
    });
    voiceSessionRef.current = session;
    session.start();
  }

  async function guiTinNhan(text, options = {}) {
    abortVoice();
    setVoiceError('');
    const content = String(text || '').trim();
    if (!content || content.length > 2000 || requestRef.current) return;
    const currentConsent = syncConsentFromStorage();
    const dongYNow = currentConsent === 'yes' || currentConsent === 'with-data';
    const dungDuLieuNow = currentConsent === 'with-data';
    const sentEpoch = privacyEpochRef.current;
    const minEpoch = minHistoryEpochRef.current;
    const cheDo = options.forceMode || 'auto';
    const nextScope = options.phamVi && docContext ? { ...docContext, phamVi: options.phamVi } : docContext;
    if (options.phamVi && docContext) setDocContext(nextScope);
    const nguCanhTaiLieu = nextScope?.id
      ? { idTaiLieu: nextScope.id, trang: nextScope.trang || 0, doan: nextScope.doan || 0, phamVi: nextScope.phamVi || 'tai_lieu' }
      : undefined;
    const { lichSuTaiLieu, nguonTruoc } = cheDo === 'ai'
      ? { lichSuTaiLieu: [], nguonTruoc: [] }
      : ragSessionContext(tinNhans, nextScope, { allowPersonalData: dungDuLieuNow, minEpoch });

    const controller = new AbortController();
    requestRef.current = controller;
    const lichSu = chatbotHistory(tinNhans, { allowPersonalData: dungDuLieuNow, minEpoch });
    setTinNhans((prev) => [...prev, {
      vaiTro: 'user',
      noiDung: content,
      cheDo,
      docId: nextScope?.id ?? null,
      dungDuLieuCaNhan: dungDuLieuNow,
      privacyEpoch: sentEpoch,
    }]);
    setNoiDungNhap(''); setDangGui(true); setLoi(null);
    try {
      const gradePrefs = loadGradePrefs(userId);
      const thangDiem = {
        scale: gradePrefs.scaleId,
        ...(gradePrefs.scaleId === 'custom' ? { customTiers: gradePrefs.customTiers } : {}),
      };
      const res = await api.post('/chatbot/hoi-dap', {
        tinNhan: content,
        chuDeTruoc: tinNhans.at(-1)?.chuDe,
        lichSu,
        cheDo,
        dongYGuiAI: dongYNow,
        dungDuLieuCaNhan: dungDuLieuNow,
        dungAI: dongYNow,
        thangDiem,
        ...(nguCanhTaiLieu ? { nguCanhTaiLieu } : {}),
        ...(lichSuTaiLieu.length ? { lichSuTaiLieu } : {}),
        ...(nguonTruoc.length ? { nguonTruoc } : {}),
      }, { signal: controller.signal, timeout: 25000 });
      if (!controller.signal.aborted) {
        setTinNhans(prev => [...prev, {
          vaiTro: 'bot',
          noiDung: res.data.traLoi,
          sourceQuestion: content,
          ...res.data,
          coDuLieuCaNhan: Boolean(res.data.coDuLieuCaNhan || (res.data.nguon === 'ai' && dungDuLieuNow)),
          privacyEpoch: sentEpoch,
        }]);
        if (!moChatRef.current) setCoTinMoi(true);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setTinNhans((prev) => prev.slice(0, -1));
        setLoi({ text: content, message: error.response?.data?.message || 'Chưa nhận được câu trả lời. Hãy kiểm tra kết nối và thử lại.' });
        if (!moChatRef.current) setCoTinMoi(true);
      }
    } finally {
      if (requestRef.current === controller) { requestRef.current = null; setDangGui(false); }
    }
  }

  async function guiPhanHoiChuaDung(msgIndex, tin) {
    if (!feedbackConsent || feedbackBusy) return;
    setFeedbackBusy(true);
    try {
      await api.post('/feedback', {
        loai: 'chatbot',
        tieuDe: `Chatbot: ${feedbackReason}`.slice(0, 120),
        noiDung: [
          `Lý do: ${feedbackReason}`,
          tin.sourceQuestion ? `Câu hỏi: ${tin.sourceQuestion}` : '',
          docContext?.tieuDe ? `Tài liệu: ${docContext.tieuDe}` : '',
          feedbackNote.trim() ? `Ghi chú: ${feedbackNote.trim()}` : '',
        ].filter(Boolean).join('\n').slice(0, 2000),
        trang: typeof window !== 'undefined' ? window.location.pathname : '/dashboard',
      });
      setTinNhans((prev) => prev.map((item, idx) => (idx === msgIndex ? { ...item, feedbackSent: true } : item)));
      setFeedbackFor(null);
      setFeedbackNote('');
      setFeedbackConsent(false);
    } catch {
      /* Preserve inline form so user can retry without losing their note. */
    } finally {
      setFeedbackBusy(false);
    }
  }

  const panelW = viewport.width >= 640 ? 420 : Math.max(0, viewport.width - 24);
  const panelH = Math.min(640, Math.max(0, viewport.height - 32));
  const launcherPos = clampPosition(pos || {
    left: viewport.width - 76,
    top: viewport.height - (viewport.width >= 1024 ? 76 : 144),
  }, 56, 56, viewport);
  const safePos = moChat ? clampPosition(panelPos || {
    left: launcherPos.left + 56 - panelW,
    top: launcherPos.top + 56 - panelH,
  }, panelW, panelH, viewport) : launcherPos;

  return (
    <div
      ref={wrapperRef}
      style={{ transform: `translate3d(${safePos.left}px, ${safePos.top}px, 0)` }}
      className="fixed left-0 top-0 z-40"
    >
      {moChat && (
        <section id={dialogId} role="dialog" aria-labelledby={titleId} className="flex flex-col w-[calc(100vw-1.5rem)] sm:w-[420px] h-[640px] max-h-[calc(100dvh-2rem)] rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 shadow-2xl overflow-hidden">
          <header
            onPointerDown={startDrag}
            title={tr("Kéo để di chuyển khung trò chuyện")}
            className="flex shrink-0 cursor-move touch-none select-none items-center gap-1.5 px-3 py-2 border-b dark:border-gray-700"
          >
            <GripVertical size={16} aria-hidden="true" className="shrink-0 text-gray-400" />
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white p-0.5 shadow-xs dark:border-slate-600">
              <img draggable={false} src={chatbotAvatar} alt="" className="h-full w-full rounded-full object-contain" />
            </span>
            <h2 id={titleId} className="font-semibold flex-1 truncate text-sm sm:text-base">{tr("Trợ lý LifeHub")}</h2>
            <Link
              to="/tai-lieu"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={closeChat}
              className="px-2 py-1.5 rounded-lg text-ink-600 hover:text-ink-700 dark:text-ink-300 hover:bg-gray-100 dark:hover:bg-gray-700 inline-flex items-center gap-1 text-xs font-medium transition-colors"
              title={tr("Mở kho tài liệu")}
            >
              <FileText size={15} />
              <span className="hidden sm:inline">{tr("Tài liệu")}</span>
            </Link>
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => batDauMoi()} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700" aria-label={tr("Cuộc trò chuyện mới")} title={tr("Cuộc trò chuyện mới")}><RotateCcw size={16} /></button>
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={closeChat} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700" aria-label={tr("Đóng trợ lý")}><X size={18} /></button>
          </header>
          <details className="shrink-0 border-b border-gray-200 px-4 text-xs dark:border-gray-700">
            <summary className="min-h-11 cursor-pointer py-3 text-gray-500 dark:text-gray-300">{tr("Tùy chọn trợ lý")}</summary>
            <Link to="/tai-lieu" onClick={closeChat} className="inline-flex min-h-11 items-center font-semibold text-ink-600 underline dark:text-ink-200">{tr("Quản lý tài liệu")}</Link>
            {trangThai?.aiSanSang ? <>
              <label className="mb-2 flex min-h-11 items-start gap-2"><input type="checkbox" checked={dongY} onChange={e => doiDongY(e.target.checked ? 'yes' : null)} className="mt-1 h-4 w-4 shrink-0"/><span>{tr("Cho phép AI hỗ trợ khi cần. Câu hỏi, hội thoại AI và đoạn tài liệu liên quan sẽ gửi đến Google; gói miễn phí có thể dùng nội dung để cải thiện sản phẩm.")}</span></label>
              <label className="mb-2 flex min-h-11 items-start gap-2"><input type="checkbox" disabled={!dongY} checked={dungDuLieu} onChange={e => doiDongY(e.target.checked ? 'with-data' : 'yes')} className="mt-1 h-4 w-4 shrink-0"/>{tr("Cho phép gửi tóm tắt lịch học, deadline, GPA và thu/chi đến Google để AI tư vấn khi cần.")}</label>
            </> : <p className="pb-3 text-gray-500 dark:text-gray-300">{tr("Tư vấn AI chưa bật. Tra cứu dữ liệu và tài liệu vẫn dùng được.")}</p>}
          </details>
          <div ref={danhSachRef} role="log" aria-label={tr("Cuộc trò chuyện với trợ lý")} aria-live="polite" className="min-h-12 flex-1 overflow-y-auto overscroll-contain px-3 py-3 space-y-3">
            {tinNhans.map((tin, i) => (
              <div key={i} className={'flex ' + (tin.vaiTro === 'user' ? 'justify-end' : 'justify-start')}>
                <div className={'max-w-[92%] break-words [overflow-wrap:anywhere] rounded-xl px-3 py-2 text-sm ' + (tin.vaiTro === 'user' ? 'bg-ink-600 text-white' : 'bg-gray-100 dark:bg-gray-700')}>
                  {tin.nguon && <div className="text-[11px] mb-1 text-gray-500 dark:text-gray-300">{tin.nguon === 'rag' ? tr('AI dựa trên tài liệu') : tin.nguon === 'tai_lieu' ? tr('Tra cứu tài liệu') : tin.nguon === 'ai' ? (tin.kienThucChung ? tr('Gợi ý từ AI · Kiến thức chung (không từ tài liệu)') : tr('Gợi ý từ AI')) : tin.nguon === 'agent' ? tr('Đề xuất thao tác') : tin.nguon === 'goi_y' ? tr('Gợi ý làm rõ') : tr('Dữ liệu LifeHub')}{tin.capNhatLuc && Number.isFinite(new Date(tin.capNhatLuc).getTime()) && ' · ' + new Date(tin.capNhatLuc).toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' })}</div>}
                  {tin.vaiTro === 'bot' ? renderMarkdown(tin === LOI_CHAO ? tr(tin.noiDung) : tin.noiDung) : tin.noiDung}
                  {(tin.canXacNhanKienThucChung || tin.coTheMoRongThuVien) && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {Array.isArray(tin.thamKhao) && tin.thamKhao.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTinNhans((prev) => prev.map((item, idx) => (idx === i ? { ...item, showSources: true } : item)))}
                          className="rounded-lg border border-slate-300 dark:border-slate-500 bg-white dark:bg-gray-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                        >
                          {tr('Xem đoạn gốc')}
                        </button>
                      )}
                      {tin.coTheMoRongThuVien && tin.sourceQuestion && (
                        <button
                          type="button"
                          disabled={dangGui}
                          onClick={() => guiTinNhan(tin.sourceQuestion, { phamVi: 'tat_ca' })}
                          className="rounded-lg border border-blue-200 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:text-blue-200 hover:bg-blue-100 disabled:opacity-50"
                        >
                          {tr('Tìm trong cả thư viện')}
                        </button>
                      )}
                      {tin.canXacNhanKienThucChung && tin.sourceQuestion && dongY && trangThai?.aiSanSang && (
                        <button
                          type="button"
                          disabled={dangGui}
                          onClick={() => guiTinNhan(tin.sourceQuestion, { forceMode: 'ai' })}
                          className="rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-gray-800 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 disabled:opacity-50"
                        >
                          {tr('Giải thích bằng kiến thức chung')}
                        </button>
                      )}
                    </div>
                  )}
                  {Array.isArray(tin.goiY) && tin.goiY.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {tin.goiY.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          disabled={dangGui}
                          onClick={() => guiTinNhan(item.prompt, item.forceMode ? { forceMode: item.forceMode } : undefined)}
                          className="rounded-lg border border-ink-200 dark:border-ink-700 bg-white dark:bg-gray-800 px-2.5 py-1.5 text-left text-xs font-medium text-ink-700 dark:text-ink-300 hover:border-ink-400 hover:bg-ink-50 dark:hover:bg-ink-900/40 disabled:opacity-50 transition-colors"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                  {tin.hanhDong && (
                    <AgentActionCard
                      action={tin.hanhDong}
                      userId={userId}
                      onNavigate={closeChat}
                      initialState={tin.actionState}
                      onStateChange={(nextState) => setTinNhans((prev) => prev.map((item, idx) => (idx === i ? { ...item, actionState: nextState } : item)))}
                    />
                  )}
                  <DocumentSources sources={tin.thamKhao} onOpen={closeChat} forceExpanded={Boolean(tin.showSources)} />
                  {tin.biRutGon && <p className="mt-2 text-xs">{tr("Câu trả lời đã rút gọn. Bạn có thể hỏi tiếp từng ý.")}</p>}
                  {tin.vaiTro === 'bot' && ['rag', 'tai_lieu', 'ai'].includes(tin.nguon) && (
                    <div className="mt-2 border-t border-slate-200/70 pt-1.5 dark:border-slate-600/60">
                      {tin.feedbackSent ? (
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400">{tr('Đã ghi nhận phản hồi')}</span>
                      ) : feedbackFor === i ? (
                        <div className="mt-1 space-y-2 rounded-lg bg-white/90 p-2 text-xs dark:bg-gray-800">
                          <div className="flex flex-wrap gap-1">
                            {['Sai tài liệu', 'Sai trang hoặc đoạn', 'Hiểu nhầm câu hỏi', 'Trả lời thiếu'].map((reason) => (
                              <button
                                key={reason}
                                type="button"
                                onClick={() => setFeedbackReason(reason)}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-medium border ${
                                  feedbackReason === reason
                                    ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-200'
                                    : 'border-slate-200 text-slate-600 dark:border-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {tr(reason)}
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            maxLength={300}
                            value={feedbackNote}
                            onChange={(e) => setFeedbackNote(e.target.value)}
                            placeholder={tr('Đáp án hoặc ghi chú thêm (tùy chọn)…')}
                            className="w-full rounded-lg border border-slate-200 bg-transparent px-2 py-1 text-xs dark:border-slate-600"
                          />
                          <label className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={feedbackConsent}
                              onChange={(e) => setFeedbackConsent(e.target.checked)}
                              className="mt-0.5 h-3.5 w-3.5"
                            />
                            <span>{tr('Đồng ý chia sẻ câu hỏi này (đã ẩn thông tin cá nhân) để cải thiện bộ đánh giá')}</span>
                          </label>
                          <div className="flex justify-end gap-1.5">
                            <button type="button" aria-label={tr('Hủy góp ý')} onClick={() => setFeedbackFor(null)} className="px-2 py-1 text-[11px] text-slate-500">{tr('Hủy')}</button>
                            <button
                              type="button"
                              disabled={!feedbackConsent || feedbackBusy}
                              onClick={() => guiPhanHoiChuaDung(i, tin)}
                              className="rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                            >
                              {feedbackBusy ? tr('Đang gửi…') : tr('Gửi góp ý')}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setFeedbackFor(i); setFeedbackReason('Sai tài liệu'); setFeedbackNote(''); setFeedbackConsent(false); }}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white"
                        >
                          <ThumbsDown size={11} aria-hidden="true" />
                          <span>{tr('Chưa đúng')}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {tinNhans.length === 1 && <div className="flex flex-wrap gap-2">
              {GOI_Y.map(text => <button key={text} type="button" disabled={dangGui} onClick={() => guiTinNhan(text)} className="min-h-11 rounded-xl border border-ink-200 dark:border-gray-600 px-3 text-xs text-ink-700 dark:text-ink-200 hover:bg-ink-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50">{tr(text)}</button>)}
            </div>}
            {dangGui && <div role="status" className="text-sm text-gray-500 dark:text-gray-300">{tr("Đang tìm câu trả lời…")}<button type="button" className="underline block min-h-11" onClick={() => { requestRef.current?.abort(); requestRef.current = null; setDangGui(false); setTinNhans(t => t.slice(0, -1)); }}>{tr("Dừng chờ")}</button>
            </div>}
            {loi && <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200 p-3 text-sm">
              <p>{tr(loi.message)}</p><button type="button" onClick={() => guiTinNhan(loi.text)} className="underline min-h-11">{tr("Thử lại câu hỏi")}</button>
            </div>}
          </div>
          {voiceError && (
            <div role="status" className="shrink-0 mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
              <span>{tr(voiceError)}</span>
              <button type="button" onClick={() => setVoiceError('')} className="p-0.5 text-amber-700 hover:text-amber-900 dark:text-amber-300" aria-label={tr("Đóng thông báo giọng nói")}>
                <X size={14} />
              </button>
            </div>
          )}
          {docContext?.tieuDe && (
            <div className="shrink-0 mx-3 mb-2 flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs text-blue-800 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-200">
              <span className="min-w-0 flex-1 truncate">
                {tr('Đang hỏi về:')} <strong>{docContext.tieuDe}</strong>
                {docContext.trang > 0 ? ` · ${tr('Trang')} ${docContext.trang}` : ''}
              </span>
              {docContext.id && (
                <button
                  type="button"
                  onClick={() => setDocContext((prev) => prev ? { ...prev, phamVi: prev.phamVi === 'tat_ca' ? 'tai_lieu' : 'tat_ca' } : prev)}
                  className="shrink-0 rounded-md border border-blue-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-700 dark:bg-gray-800 dark:text-blue-200"
                  title={tr('Đổi phạm vi tìm kiếm tài liệu')}
                >
                  {docContext.phamVi === 'tat_ca' ? tr('Cả thư viện') : tr('Trong bài này')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDocContext(null)}
                className="shrink-0 p-0.5 text-blue-700 hover:text-blue-900 dark:text-blue-300"
                aria-label={tr('Bỏ ngữ cảnh tài liệu')}
              >
                <X size={14} />
              </button>
            </div>
          )}
          <form onSubmit={e => { e.preventDefault(); guiTinNhan(noiDungNhap); }} className="shrink-0 border-t dark:border-gray-700 p-3 flex gap-2">
            <label htmlFor={inputId} className="sr-only">{tr("Câu hỏi cho trợ lý")}</label>
            <input
              id={inputId}
              ref={inputRef}
              type="text"
              value={noiDungNhap}
              onChange={e => setNoiDungNhap(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); }}
              maxLength={2000}
              disabled={dangGui}
              autoComplete="off"
              placeholder={dangGhiAm ? tr("Đang nghe… Hãy nói lệnh hoặc câu hỏi") : tr("Hỏi trợ lý LifeHub…")}
              className="min-w-0 flex-1 min-h-11 rounded-xl border dark:border-gray-600 bg-transparent px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ink-400"
            />
            <button
              type="button"
              onClick={toggleVoice}
              disabled={!speechSupported || dangGui}
              aria-pressed={dangGhiAm}
              aria-label={dangGhiAm ? tr("Dừng ghi âm giọng nói") : tr("Ra lệnh bằng giọng nói")}
              title={!speechSupported ? tr("Trình duyệt chưa hỗ trợ nhập liệu giọng nói") : dangGhiAm ? tr("Dừng ghi âm") : tr("Nói để nhập nội dung")}
              className={`w-11 h-11 shrink-0 rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 ${
                dangGhiAm
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
            >
              {dangGhiAm ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
            <button type="submit" disabled={dangGui || !noiDungNhap.trim()} aria-label={tr("Gửi tin nhắn")} className="w-11 h-11 shrink-0 rounded-xl bg-ink-600 text-white flex items-center justify-center disabled:opacity-40"><Send size={19} /></button>
          </form>
        </section>
      )}
      {!moChat && (
        <button
          ref={launcherRef}
          type="button"
          onPointerDown={startDrag}
          onClick={() => {
            if (movedRef.current) {
              movedRef.current = false;
              return;
            }
            openChat();
          }}
          title={dangGui ? tr("Trợ lý đang trả lời… Kéo để di chuyển") : tr("Mở trợ lý LifeHub (kéo để di chuyển)")}
          className="relative w-14 h-14 cursor-grab active:cursor-grabbing touch-none rounded-full border border-slate-200 bg-white p-1.5 shadow-xl ring-1 ring-slate-900/5 dark:border-slate-600"
          aria-label={tr("Mở trợ lý LifeHub")}
          aria-haspopup="dialog"
          aria-expanded={moChat}
          aria-controls={dialogId}
        >
          <img draggable={false} src={chatbotAvatar} alt="" className="h-full w-full rounded-full object-contain select-none pointer-events-none" />
          {dangGui && (
            <span className="absolute -top-0.5 -right-0.5 flex h-3.5 w-3.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-300 opacity-80" />
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white bg-amber-400" />
            </span>
          )}
          {!dangGui && coTinMoi && (
            <span className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
          )}
        </button>
      )}
    </div>
  );
}
export default memo(Chatbot);
