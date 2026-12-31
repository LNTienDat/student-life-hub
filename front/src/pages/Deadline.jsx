import { creationId } from '../utils/creationRequest';
import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import useSessionDraft from '../hooks/useSessionDraft';
import DataLoadError from '../components/DataLoadError';
import useDataRevision from '../hooks/useDataRevision';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import deadlineService from '../services/deadlineService';
import { clearCache } from '../services/apiCache';
import ConfirmModal from '../components/ConfirmModal';
import SplitActionButton from '../components/SplitActionButton';
import { decodeDeadlineMeta, encodeDeadlineMeta } from '../utils/deadlineMeta';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { predictDeadlinePriority, trainDeadlineSample, syncDeadlineHistory } from '../services/edgeAiService';
import { formatDeadlineDate, deadlineToISO, deadlineInputValue, defaultDeadlineDate } from './deadline/deadlineDate';
import { Calendar as CalendarIcon, List, Plus, Clock } from 'lucide-react';

import DeadlineForm from './deadline/DeadlineForm';
import { DEADLINE_PRIORITIES, selectDeadlines, taoLich, calendarDateIso } from './deadline/deadlineUtils';
import DeadlineCalendarView from './deadline/DeadlineCalendarView';
import DeadlineListView from './deadline/DeadlineListView';
import triggerConfetti from '../utils/confetti';
import { PageSkeleton } from '../components/Skeleton';

const DEFAULT_META_DRAFT = {
  briefUrl: '',
  submitUrl: '',
  remindMinutes: '',
  isExam: false,
  examRoom: '',
  examEndTime: '',
  examHocKy: '',
  note: '',
  checklist: [],
  snoozeUntil: null,
};

function Deadline() {
  useLanguage();
  const [danhSach, setDanhSach] = useState([]);
  const [tuDongXoa, setTuDongXoa] = useState(false);
  const [mucQuanTrongLoc, setMucQuanTrongLoc] = useState('all');
  const [dangTai, setDangTai] = useState(true);
  const externalRevision = useDataRevision({ externalOnly: true });
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [hienFormThem, setHienFormThem] = useSessionDraft('Deadline.jsx:hienFormThem', false);
  const [dangSuaId, setDangSuaId] = useSessionDraft('Deadline.jsx:dangSuaId', null);
  const [idYeuCauTao, setIdYeuCauTao] = useSessionDraft('Deadline.jsx:idYeuCauTao', null);
  const [cheDoXem, setCheDoXem] = useState('list'); // 'list' | 'calendar'

  // Calendar state
  const [thangXemLich, setThangXemLich] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [ngayDuocChon, setNgayDuocChon] = useState(null);

  // Form state
  const [tieuDe, setTieuDe] = useSessionDraft('Deadline.jsx:tieuDe', '');
  const [hanChot, setHanChot] = useSessionDraft('Deadline.jsx:hanChot', '');
  const [doUuTien, setDoUuTien] = useSessionDraft('Deadline.jsx:doUuTien', 'binh_thuong');
  const [metaDraft, setMetaDraft] = useSessionDraft('Deadline.jsx:metaDraft', DEFAULT_META_DRAFT);
  const {
    briefUrl,
    submitUrl,
    remindMinutes,
    isExam,
    examRoom,
    examEndTime,
    examHocKy,
    note,
    checklist,
    snoozeUntil,
  } = { ...DEFAULT_META_DRAFT, ...(metaDraft || {}) };
  const setBriefUrl = useCallback((v) => setMetaDraft((p) => ({ ...DEFAULT_META_DRAFT, ...(p || {}), briefUrl: v })), [setMetaDraft]);
  const setSubmitUrl = useCallback((v) => setMetaDraft((p) => ({ ...DEFAULT_META_DRAFT, ...(p || {}), submitUrl: v })), [setMetaDraft]);
  const setNote = useCallback((v) => setMetaDraft((p) => ({ ...DEFAULT_META_DRAFT, ...(p || {}), note: v })), [setMetaDraft]);
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightParamId = searchParams.get('highlight');
  const highlightToken = searchParams.get('highlightAt') || '';
  const highlightRequestKey = highlightParamId ? `${highlightParamId}:${highlightToken}` : '';
  const processedHighlightRef = useRef('');
  const highlightTimerRef = useRef({ requestKey: '', timer: null, fired: false });
  const currentView = highlightParamId ? 'list' : cheDoXem;
  const currentPriorityFilter = highlightParamId ? 'all' : mucQuanTrongLoc;

  // State modal xác nhận
  const [modalXacNhan, setModalXacNhan] = useState({
    isOpen: false,
    title: '',
    subTitle: '',
    itemInfo: null,
    message: '',
    confirmText: 'Xóa',
    cancelText: 'Hủy bỏ',
    type: 'danger',
    isLoading: false,
    onConfirm: () => {},
  });

  const { hienToast } = useToast();
  const { user } = useAuth();
  const [edgeRev, setEdgeRev] = useState(0);

  const holidayPrefKey = `slh:vn-holidays:v1:${user?.id || 'guest'}`;
  const [holidayPrefByAccount, setHolidayPrefByAccount] = useState({});
  const showHolidays = useMemo(() => {
    if (Object.prototype.hasOwnProperty.call(holidayPrefByAccount, holidayPrefKey)) {
      return holidayPrefByAccount[holidayPrefKey];
    }
    try {
      const saved = localStorage.getItem(holidayPrefKey);
      if (saved === '0' || saved === 'false') return false;
    } catch {
      // ignore storage errors
    }
    return true;
  }, [holidayPrefByAccount, holidayPrefKey]);

  const toggleHolidays = useCallback(() => {
    const next = !showHolidays;
    setHolidayPrefByAccount((prev) => ({ ...prev, [holidayPrefKey]: next }));
    try {
      localStorage.setItem(holidayPrefKey, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [holidayPrefKey, showHolidays]);

  const [holidays, setHolidays] = useState([]);
  const [holidayStatus, setHolidayStatus] = useState(null);
  const [holidayRetry, setHolidayRetry] = useState(0);
  const [holidayLoadedKey, setHolidayLoadedKey] = useState('');
  const holidayRange = useMemo(() => {
    const cells = taoLich(thangXemLich);
    return {
      from: calendarDateIso(cells[0]),
      to: calendarDateIso(cells[cells.length - 1]),
    };
  }, [thangXemLich]);
  const holidayRequestKey = `${holidayRange.from}:${holidayRange.to}:${holidayRetry}`;
  const holidayLoading = currentView === 'calendar' && showHolidays && holidayLoadedKey !== holidayRequestKey;

  useEffect(() => {
    if (currentView !== 'calendar' || !showHolidays) return undefined;
    let cancelled = false;
    const cacheKey = `slh:vn-holidays-cache:v1:${holidayRange.from}:${holidayRange.to}`;
    deadlineService.layNgayLe(holidayRange.from, holidayRange.to)
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || {};
        const events = Array.isArray(data.holidays) ? data.holidays : Array.isArray(data.events) ? data.events : [];
        const unverifiedYears = Array.isArray(data.unverifiedYears) ? data.unverifiedYears : [];
        setHolidays(events);
        setHolidayStatus({
          unverifiedYears,
          fallbackUsed: Boolean(data.fallbackUsed),
          source: data.source || '',
          error: false,
          fromCache: false,
          cachedAt: null,
        });
        setHolidayLoadedKey(holidayRequestKey);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({
            fetchedAt: new Date().toISOString(),
            datasetVersion: data.datasetVersion || '',
            source: data.source || '',
            holidays: events,
            unverifiedYears,
          }));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {
        if (cancelled) return;
        let cached;
        try {
          cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        } catch {
          cached = null;
        }
        if (cached && Array.isArray(cached.holidays)) {
          setHolidays(cached.holidays);
          setHolidayStatus({
            unverifiedYears: Array.isArray(cached.unverifiedYears) ? cached.unverifiedYears : [],
            fallbackUsed: true,
            source: cached.source || '',
            error: true,
            fromCache: true,
            cachedAt: cached.fetchedAt || null,
          });
        } else {
          setHolidays([]);
          setHolidayStatus({
            unverifiedYears: [],
            fallbackUsed: true,
            error: true,
            fromCache: false,
            cachedAt: null,
          });
        }
        setHolidayLoadedKey(holidayRequestKey);
      });
    return () => {
      cancelled = true;
    };
  }, [currentView, showHolidays, holidayRange.from, holidayRange.to, holidayRequestKey]);

  const loadVersion = useRef(0);
  const taiDuLieu = useCallback(() => {
    const version = ++loadVersion.current;
    return deadlineService.layDanhSachDeadline().then((resDeadline) => {
      if (version !== loadVersion.current) return;
      setLoadError('');
      setDanhSach(resDeadline.data.deadlines || []);
      setTuDongXoa(Boolean(resDeadline.data.tuDongXoaDeadline));
    }).catch((error) => {
      if (version === loadVersion.current) setLoadError(error.response?.data?.message || 'Chưa tải được dữ liệu. Kiểm tra kết nối và thử lại.');
    }).finally(() => {
      if (version === loadVersion.current) setDangTai(false);
    });
  }, []);

  useEffect(() => {
    const counter = loadVersion;
    taiDuLieu();
    return () => { counter.current++; };
  }, [taiDuLieu, externalRevision]);

  useEffect(() => {
    if (!user?.id || !danhSach.length) return;
    syncDeadlineHistory(user.id, danhSach);
  }, [user?.id, danhSach]);

  const edgePrediction = useMemo(() => {
    if (edgeRev < 0 || !hienFormThem || tieuDe.trim().length < 2) return null;
    return predictDeadlinePriority({
      userId: user?.id,
      title: tieuDe,
      hanChot,
    });
  }, [user?.id, hienFormThem, tieuDe, hanChot, edgeRev]);

  useEffect(() => {
    if (!tuDongXoa) return undefined;
    const refresh = () => { if (document.visibilityState === 'visible' && !saveLock.current) taiDuLieu(); };
    const timer = setInterval(refresh, 30000);
    return () => { clearInterval(timer); };
  }, [tuDongXoa, taiDuLieu]);

  async function luuTuyChon() {
    if (saveLock.current) return;
    saveLock.current = true; setSaving(true);
    const previous = tuDongXoa;
    setTuDongXoa(!previous);
    try { await deadlineService.luuCaiDat(!previous); await taiDuLieu(); }
    catch (error) { setTuDongXoa(previous); hienToast('error', error.response?.data?.message || 'Chưa lưu được tùy chọn.'); }
    finally { saveLock.current = false; setSaving(false); }
  }

  function dongForm() {
    if (saveLock.current) return;
    setHienFormThem(false);
    setDangSuaId(null);
    setIdYeuCauTao(null);
    setMetaDraft(DEFAULT_META_DRAFT);
  }

  function moFormThem() {
    if (saveLock.current) return;
    setIdYeuCauTao(null);
    setTieuDe('');
    setHanChot(defaultDeadlineDate());
    setDoUuTien(mucQuanTrongLoc === 'all' ? 'binh_thuong' : mucQuanTrongLoc);
    setMetaDraft(DEFAULT_META_DRAFT);
    setDangSuaId(null);
    setHienFormThem(true);
  }

  function moFormSua(d) {
    if (saveLock.current) return;
    const meta = decodeDeadlineMeta(d.moTa);
    setTieuDe(d.tieuDe);
    setHanChot(deadlineInputValue(d.hanChot));
    setDoUuTien(d.doUuTien);
    setMetaDraft({
      briefUrl: meta.briefUrl,
      submitUrl: meta.submitUrl,
      remindMinutes: meta.remindMinutes ? String(meta.remindMinutes) : '',
      isExam: meta.isExam,
      examRoom: meta.examRoom || '',
      examEndTime: meta.examEndTime || '',
      examHocKy: meta.hocKy || '',
      note: meta.note,
      checklist: Array.isArray(d.checklist) ? d.checklist : [],
      snoozeUntil: meta.snoozeUntil,
    });
    setDangSuaId(d.id);
    setHienFormThem(true);
  }

  async function xuLySubmit(e) {
    e.preventDefault();
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      if (isExam && (!hanChot.includes('T') || (examEndTime && hanChot.slice(11, 16) >= examEndTime))) {
        throw new Error('Hãy chọn giờ bắt đầu trước giờ kết thúc thi. Bạn có thể sửa cả hai giờ tại Lịch học.');
      }
      const encodedMeta = encodeDeadlineMeta({
        note,
        briefUrl,
        submitUrl,
        remindMinutes: remindMinutes ? Number(remindMinutes) : null,
        snoozeUntil,
        isExam,
        examRoom,
        examEndTime,
        hocKy: isExam ? examHocKy : '',
      });
      const data = {
        tieuDe,
        hanChot: deadlineToISO(hanChot),
        doUuTien,
        checklist,
        ...(encodedMeta !== null ? { moTa: encodedMeta } : { moTa: '' }),
      };
      let replayed = false;
      if (dangSuaId) {
        await deadlineService.suaDeadline(dangSuaId, data);
        hienToast('success', `Đã cập nhật deadline "${tieuDe}"!`);
      } else {
        const requestId = idYeuCauTao ?? creationId();
        setIdYeuCauTao(requestId);
        const response = await deadlineService.themDeadline({ ...data, idYeuCauTao: requestId });
        replayed = response.data.replayed === true;
        hienToast('success', replayed ? response.data.message : `Đã tạo deadline "${tieuDe}"!`);
      }
      if (!replayed && user?.id && data.tieuDe?.trim()) {
        trainDeadlineSample({
          userId: user.id,
          tieuDe: data.tieuDe,
          hanChot: data.hanChot,
          doUuTien: data.doUuTien,
          wasPredictedLabel: edgePrediction?.label || null,
          weight: edgePrediction && edgePrediction.label !== data.doUuTien ? 3 : 2,
        });
        setEdgeRev((v) => v + 1);
      }
      clearCache('dashboard_cache');
      setHienFormThem(false);
      setDangSuaId(null);
      setIdYeuCauTao(null);
      setMetaDraft(DEFAULT_META_DRAFT);
      taiDuLieu();
    } catch (error) {
      if (error.response?.data?.code === 'CREATE_CONFLICT') {
        taiDuLieu();
        setModalXacNhan({
          isOpen: true, type: 'warning', title: 'Nội dung đã thay đổi',
          message: 'Việc trước đã được lưu. Chọn tạo mới để giữ nháp này thành việc riêng, hoặc quay lại và chọn Sửa trên việc đã lưu.',
          confirmText: 'Tạo việc riêng', cancelText: 'Giữ bản nháp',
          onConfirm: () => { setIdYeuCauTao(null); setModalXacNhan({ isOpen: false }); },
        });
      } else hienToast('error', error.response?.data?.message || error.message || 'Có lỗi xảy ra, vui lòng thử lại sau.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  function yeuCauXoa(d) {
    setModalXacNhan({
      isOpen: true,
      title: 'Xác nhận xóa deadline',
      subTitle: '',
      itemInfo: {
        label: d.tieuDe,
        value: formatDeadlineDate(d.hanChot),
        extra: d.doUuTien === 'cao' ? 'Khẩn cấp' : d.doUuTien === 'thap' ? 'Ưu tiên thấp' : 'Bình thường',
      },
      message: 'Bạn có chắc muốn xóa deadline này khỏi danh sách?',
      confirmText: 'Xác nhận xóa',
      cancelText: 'Hủy bỏ',
      type: 'danger',
      onConfirm: () => thucHienXoa(d.id),
    });
  }

  async function thucHienXoa(id) {
    if (saveLock.current) return;
    saveLock.current = true; setSaving(true);
    try {
      setModalXacNhan((prev) => ({ ...prev, isLoading: true }));
      await deadlineService.xoaDeadline(id);
      setModalXacNhan((prev) => ({ ...prev, isOpen: false, isLoading: false }));
      hienToast('success', 'Đã xóa deadline.');
      clearCache('dashboard_cache');
      taiDuLieu();
    } catch (error) {
      console.error(error);
      setModalXacNhan((prev) => ({ ...prev, isLoading: false }));
      hienToast('error', error.response?.data?.message || 'Không thể xóa deadline!');
    } finally { saveLock.current = false; setSaving(false); }
  }

  async function xuLyHoanThanh(id, dangHoanThanh) {
    if (saveLock.current) return;
    saveLock.current = true; setSaving(true);
    try {
      await deadlineService.suaDeadline(id, { trangThai: dangHoanThanh ? 'cho_xu_ly' : 'hoan_thanh' });
      if (!dangHoanThanh) {
        triggerConfetti();
      }
      hienToast(
        'success',
        dangHoanThanh ? 'Đã hoàn tác trạng thái deadline' : 'Chúc mừng bạn đã hoàn thành deadline! 🎉'
      );
      clearCache('dashboard_cache');
      taiDuLieu();
    } catch (error) {
      console.error(error);
      hienToast('error', error.response?.data?.message || 'Không thể cập nhật trạng thái deadline');
    } finally { saveLock.current = false; setSaving(false); }
  }

  function doiThang(denta) {
    setThangXemLich(new Date(thangXemLich.getFullYear(), thangXemLich.getMonth() + denta, 1));
  }

  const danhSachLoc = useMemo(() => selectDeadlines(danhSach, currentPriorityFilter), [danhSach, currentPriorityFilter]);
  useEffect(() => {
    if (!highlightParamId || highlightToken === 'done') {
      if (!highlightParamId) {
        processedHighlightRef.current = '';
        if (highlightTimerRef.current.timer) window.clearTimeout(highlightTimerRef.current.timer);
        highlightTimerRef.current = { requestKey: '', timer: null, fired: false };
      }
      return undefined;
    }
    if (highlightTimerRef.current.requestKey !== highlightRequestKey) {
      if (highlightTimerRef.current.timer) window.clearTimeout(highlightTimerRef.current.timer);
      highlightTimerRef.current = { requestKey: highlightRequestKey, timer: null, fired: false };
    }
    if (dangTai || loadError) return undefined;
    const item = danhSach.find((deadline) => String(deadline.id) === String(highlightParamId));
    if (!item) {
      const missingKey = `missing:${highlightRequestKey}`;
      if (processedHighlightRef.current !== missingKey) {
        processedHighlightRef.current = missingKey;
        hienToast('error', 'Deadline này không còn tồn tại hoặc bạn không có quyền xem.');
      }
      setSearchParams((previous) => {
        const next = new URLSearchParams(previous);
        if (next.get('highlight') === String(highlightParamId) && (next.get('highlightAt') || '') === highlightToken) {
          next.delete('highlight');
          next.delete('highlightAt');
        }
        return next;
      }, { replace: true });
      return undefined;
    }
    const row = document.getElementById(`deadline-${highlightParamId}`);
    if (!row) return undefined;
    if (processedHighlightRef.current !== highlightRequestKey) {
      processedHighlightRef.current = highlightRequestKey;
      const completedGroup = row.closest('details');
      if (completedGroup) completedGroup.open = true;
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      row.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    }
    if (!highlightTimerRef.current.fired && !highlightTimerRef.current.timer) {
      highlightTimerRef.current.timer = window.setTimeout(() => {
        highlightTimerRef.current = { requestKey: highlightRequestKey, timer: null, fired: true };
        setSearchParams((previous) => {
          const next = new URLSearchParams(previous);
          if (next.get('highlight') === String(highlightParamId) && (next.get('highlightAt') || '') === highlightToken) {
            next.set('highlightAt', 'done');
          }
          return next;
        }, { replace: true });
      }, 2000);
    }
    return undefined;
  }, [highlightParamId, highlightToken, highlightRequestKey, dangTai, loadError, danhSach, setSearchParams, hienToast]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current.timer) window.clearTimeout(highlightTimerRef.current.timer);
      highlightTimerRef.current = { requestKey: '', timer: null, fired: false };
    };
  }, []);

  function openDetail(item) {
    if (!item?.id) return;
    setCheDoXem('list');
    setMucQuanTrongLoc('all');
    setSearchParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set('highlight', String(item.id));
      next.set('highlightAt', String(Date.now()));
      return next;
    });
  }
  const tongChuaHoanThanh = danhSach.filter(d => d.trangThai !== 'hoan_thanh').length;
  const dangDienHanh = danhSachLoc.filter(d => d.trangThai !== 'hoan_thanh');
  const daHoanThanh = danhSachLoc.filter(d => d.trangThai === 'hoan_thanh');
  const tenMucLoc = DEADLINE_PRIORITIES.find(level => level.value === currentPriorityFilter)?.label;

  return (
    <>
      <div className="w-full min-w-0 space-y-3.5 pb-12">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-violet-600 dark:bg-violet-950/80 dark:text-violet-300">
                <Clock className="w-5 h-5" />
              </span>
              <span>Deadline</span>
            </h1>
            <p className="text-slate-500 dark:text-slate-400 mt-1">{tr("Bạn có ")}{tongChuaHoanThanh}{tr(" công việc cần hoàn thành")}</p>
          </div>

          <SplitActionButton
            mode="single"
            label={tr('Tạo deadline')}
            icon={Plus}
            expanded={hienFormThem}
            onPrimaryClick={moFormThem}
            buttonClassName="bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-500/25 hover:from-violet-500 hover:to-indigo-500"
          />
        </div>

        {/* Popup thêm / cập nhật deadline */}
        <DeadlineForm key={`${dangSuaId ?? "new"}:${hienFormThem}`}
          hienFormThem={hienFormThem}
          dangSuaId={dangSuaId}
          tieuDe={tieuDe}
          hanChot={hanChot}
          doUuTien={doUuTien}
          briefUrl={briefUrl}
          submitUrl={submitUrl}
          note={note}
          onTieuDeChange={setTieuDe}
          onHanChotChange={setHanChot}
          onDoUuTienChange={setDoUuTien}
          onBriefUrlChange={setBriefUrl}
          onSubmitUrlChange={setSubmitUrl}
          onNoteChange={setNote}
          onSubmit={xuLySubmit}
          saving={saving}
          onCancel={dongForm}
          edgePrediction={edgePrediction}
          onApplyEdgePrediction={() => edgePrediction && setDoUuTien(edgePrediction.label)}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label={tr("Mức quan trọng")} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {[{value:'all',label:'Tất cả'},...DEADLINE_PRIORITIES].map(level=>{
              const active=currentPriorityFilter===level.value;
              const selected={all:'border-violet-600 bg-violet-600 text-white shadow-sm font-semibold',cao:'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200 font-semibold',binh_thuong:'border-amber-400 bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200 font-semibold',thap:'border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200 font-semibold'};
              return <button key={level.value} type="button" aria-pressed={active} onClick={()=>{setSearchParams({}, { replace: true });setMucQuanTrongLoc(level.value);}} className={'min-h-11 rounded-xl border px-4 text-sm font-medium transition-all '+(active?(selected[level.value]||selected.all):'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300')}>{tr(level.label)}</button>;
            })}
          </div>
          <div className="grid w-full grid-cols-2 items-center gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-auto">
            <button
              type="button"
              onClick={() => { setSearchParams({}, { replace: true }); setCheDoXem('list'); }}
              aria-label={tr("Xem dạng danh sách")}
              aria-pressed={currentView === 'list'}
              className={`flex min-h-10 justify-center items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                currentView === 'list'
                  ? 'bg-white dark:bg-slate-700 text-violet-600 dark:text-violet-300 shadow-sm font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <List className="w-4 h-4 shrink-0" />{tr("Danh sách")}</button>
            <button
              type="button"
              onClick={() => { setSearchParams({}, { replace: true }); setCheDoXem('calendar'); }}
              aria-label={tr("Xem dạng lịch")}
              aria-pressed={currentView === 'calendar'}
              className={`flex min-h-10 justify-center items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                currentView === 'calendar'
                  ? 'bg-white dark:bg-slate-700 text-violet-600 dark:text-violet-300 shadow-sm font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              }`}
            >
              <CalendarIcon className="w-4 h-4 shrink-0" />{tr("Lịch")}</button>
          </div>
        </div>

        {!dangTai && !loadError && <div className="text-sm">
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2.5 text-slate-700 dark:text-slate-200">
            <input type="checkbox" checked={tuDongXoa} onChange={luuTuyChon} disabled={saving} className="h-5 w-5 accent-violet-600 rounded" />{tr("Tự xóa việc đã hoàn thành sau 24 giờ")}</label>
        </div>}

        {!dangTai&&!loadError&&currentView==='calendar'&&currentPriorityFilter!=='all'&&danhSachLoc.length===0&&<div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800">
          <span>{tr("Không có deadline ở mức ")}{tr(tenMucLoc)}.</span>
          <button type="button" onClick={()=>setMucQuanTrongLoc('all')} className="min-h-11 font-medium text-ink-600 dark:text-ink-300">{tr("Xem tất cả mức")}</button>
        </div>}

        {loadError ? <DataLoadError message={loadError} onRetry={taiDuLieu} /> : dangTai ? (
          <PageSkeleton />
        ) : currentView === 'calendar' ? (
          <DeadlineCalendarView
            disabled={saving}
            thangXemLich={thangXemLich}
            ngayDuocChon={ngayDuocChon}
            priorityLabel={tr(tenMucLoc)}
            danhSach={danhSachLoc}
            holidays={showHolidays ? holidays : []}
            showHolidays={showHolidays}
            onToggleHolidays={toggleHolidays}
            holidayStatus={showHolidays ? holidayStatus : null}
            holidayLoading={holidayLoading}
            onRetryHolidays={() => setHolidayRetry((n) => n + 1)}
            onChonNgay={setNgayDuocChon}
            onDoiThang={doiThang}
            onHoanThanh={xuLyHoanThanh}
            onSua={moFormSua}
            onXoa={yeuCauXoa}
          />
        ) : (
          <DeadlineListView
            autoDelete={tuDongXoa}
            highlightedId={highlightToken !== 'done' ? highlightParamId : null}
            highlightRequestKey={highlightRequestKey}
            disabled={saving}
            emptyMessage={currentPriorityFilter === 'all' ? undefined : tr('Không có công việc chưa hoàn thành ở mức {0}.', tr(tenMucLoc))}
            dangDienHanh={dangDienHanh}
            daHoanThanh={daHoanThanh}
            onHoanThanh={xuLyHoanThanh}
            onOpenDetail={openDetail}
            onSua={moFormSua}
            onXoa={yeuCauXoa}
          />
        )}
      </div>

      {/* Modal xác nhận xóa hiện đại */}
      <ConfirmModal
        isOpen={modalXacNhan.isOpen}
        onClose={() => setModalXacNhan((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={modalXacNhan.onConfirm}
        title={modalXacNhan.title}
        subTitle={modalXacNhan.subTitle}
        itemInfo={modalXacNhan.itemInfo}
        message={modalXacNhan.message}
        confirmText={modalXacNhan.confirmText}
        cancelText={modalXacNhan.cancelText}
        type={modalXacNhan.type}
        isLoading={modalXacNhan.isLoading}
      />
    </>
  );
}

export default Deadline;
