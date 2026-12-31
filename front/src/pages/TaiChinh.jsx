import { creationId } from '../utils/creationRequest';
import { t as tr, getLocale } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import useSessionDraft from '../hooks/useSessionDraft';
import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import { getCache, peekCache, setCache, clearCache, clearCachePrefix } from '../services/apiCache';
import useDataRevision from '../hooks/useDataRevision';
import financeService from '../services/financeService';
import ConfirmModal from '../components/ConfirmModal';
import ReceiptImport from '../components/ReceiptImport';
import SplitActionButton from '../components/SplitActionButton';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { useFinanceCategories } from '../context/FinanceCategoryContext';
import { Plus, Download, Camera, Wallet, Copy, Home, RotateCcw, List, BookmarkPlus, CalendarCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { scanReceiptWithAI } from '../services/visionOcr';
import { recognizeReceipt } from '../services/receiptImage';
import { predictFinanceCategory, trainFinanceSample } from '../services/edgeAiService';
import FinanceKpiCards from './taichinh/FinanceKpiCards';
import BudgetSection from './taichinh/BudgetSection';
const FinanceTrendChart = lazy(() => import('./taichinh/FinanceTrendChart'));
import FinancePeriodPicker, { LocalizedPickerField } from './taichinh/FinancePeriodPicker';
import FinanceForecastCard from './taichinh/FinanceForecastCard';
import TransactionEditorModal from './taichinh/TransactionEditorModal';
import TransactionTable from './taichinh/TransactionTable';
import TransactionTemplateModal from './taichinh/TransactionTemplateModal';
import TransactionTemplatesModal from './taichinh/TransactionTemplatesModal';
import {
  MAX_PINNED_TEMPLATES,
  buildOrderedTemplates,
  formatTemplateAmount,
  formatTemplateLabel,
  loadTemplatePrefs,
  loadTransactionTemplates,
  persistTemplatePrefs,
  persistTransactionTemplates,
  removeTransactionTemplate,
  togglePinTemplate,
  upsertTransactionTemplate,
} from './taichinh/transactionTemplates';
import { transactionQuery, localDateInput, readFinancePeriod, transactionDraft, transactionPayload, updateTransactionFilters, shiftDateString, weekBounds } from './taichinh/financeUtils';
import { createFinancePeriodLoader } from './taichinh/financePeriodLoader';

const financeLoader = createFinancePeriodLoader({
  fetchStats: financeService.layThongKe,
  fetchBudgets: financeService.layNganSach,
  fetchTrend: financeService.layXuHuong,
  fetchForecast: financeService.layDuBao,
  getCache,
  setCache,
});

export default function TaiChinh() {
  useLanguage();
  const { user } = useAuth();
  const [period, setPeriod] = useSessionDraft('finance-period', () => localDateInput().slice(0, 7));
  // Reset only when switching accounts so changing overview period never unmounts filters or modals.
  return <FinancePeriod key={user?.id || 'guest'} period={period} onPeriodChange={setPeriod} />;
}
function FinancePeriod({ period, onPeriodChange }) {
  useLanguage();
  const { thang, nam } = readFinancePeriod(period) || readFinancePeriod(localDateInput().slice(0, 7));
  const label = thang + '/' + nam;
  const { user } = useAuth();
  const accountId = user?.id || 'guest';
  const statsCacheKey = `finance_stats:${accountId}:${period}`;
  const budgetsCacheKey = `finance_budgets:${accountId}:${period}`;
  const trendCacheKey = `finance_trend:${accountId}:half-month:${period}`;
  const forecastCacheKey = `finance_forecast:${accountId}:${period}`;

  const [periodBlocks, setPeriodBlocks] = useState(() => ({
    period,
    stats: financeLoader.initialBlock(statsCacheKey),
    budgets: financeLoader.initialBlock(budgetsCacheKey),
    trend: financeLoader.initialBlock(trendCacheKey),
    forecast: financeLoader.initialBlock(forecastCacheKey),
  }));

  const statsBlock = periodBlocks.period === period ? periodBlocks.stats : financeLoader.initialBlock(statsCacheKey);
  const budgetsBlock = periodBlocks.period === period ? periodBlocks.budgets : financeLoader.initialBlock(budgetsCacheKey);
  const trendBlock = periodBlocks.period === period ? periodBlocks.trend : financeLoader.initialBlock(trendCacheKey);
  const forecastBlock = periodBlocks.period === period ? periodBlocks.forecast : financeLoader.initialBlock(forecastCacheKey);

  const thongKe = statsBlock.data;
  const nganSachs = useMemo(() => budgetsBlock.data || [], [budgetsBlock.data]);
  const xuHuong = trendBlock.data;
  const forecast = forecastBlock.data;
  const activePeriodRequestRef = useRef('');
  const [retry, setRetry] = useState(0);
  const revision = useDataRevision();
  const { label: categoryLabel, categories, loaded: categoriesLoaded } = useFinanceCategories();
  const [edgeRev, setEdgeRev] = useState(0);
  const [filters, setFilters] = useState({ timKiem: '', locLoai: '', locDanhMuc: '' });
  const [debouncedQ, setDebouncedQ] = useState('');
  const searchTimerRef = useRef(null);
  const [searchScope, setSearchScope] = useState('month');
  const [anchorDate, setAnchorDate] = useState(() => localDateInput());
  const [customPeriodState, setCustomPeriodState] = useState(null);
  const customPeriod = customPeriodState || period;
  const allTime = searchScope === 'all';
  const isDay = searchScope === 'day';
  const isWeek = searchScope === 'week';
  const weekRange = useMemo(() => (isWeek ? weekBounds(anchorDate) : null), [isWeek, anchorDate]);
  const searchPeriod = allTime ? null : readFinancePeriod(searchScope === 'month' ? period : customPeriod);
  const searchMonth = searchPeriod?.thang, searchYear = searchPeriod?.nam;
  const searchLabel = searchPeriod ? searchMonth + '/' + searchYear : '';
  const isDifferentFromOverview = allTime || isDay || isWeek || (searchScope === 'custom' && customPeriod !== period);
  const fmtVN = (iso) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const fmtShort = (iso) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };

  function jumpToToday() {
    const today = localDateInput();
    const currentMonth = today.slice(0, 7);
    if (isDay || isWeek) {
      setAnchorDate(today);
      return;
    }
    if (allTime) {
      setAnchorDate(today);
      setSearchScope('day');
      return;
    }
    if (period === currentMonth) {
      setCustomPeriodState(null);
      setSearchScope('month');
    } else {
      setCustomPeriodState(currentMonth);
      setSearchScope('custom');
    }
  }
  const [groupList, setGroupList] = useState({ items: [], loading: true, refreshing: false, error: '', key: '' });
  const [draft, setDraft] = useSessionDraft('finance-draft:'+period, null);
  const [original, setOriginal] = useSessionDraft('finance-original:'+period, null);
  const [receiptOpen,setReceiptOpen] = useState(false);
  const [receiptInfo,setReceiptInfo] = useState(null);
  const [aiScanning, setAiScanning] = useState(false);
  const receiptImageUrl = receiptInfo?.imageURL || '';
  useEffect(() => () => { if (receiptImageUrl) URL.revokeObjectURL(receiptImageUrl); }, [receiptImageUrl]);
  async function rescanReceiptWithAI() {
    if (!receiptInfo?.file || receiptInfo.scanMode === 'local' || aiScanning || busy) return;
    setAiScanning(true);
    setFormError('');
    try {
      const ai = await scanReceiptWithAI(receiptInfo.file, { hash: draft?.anhHoaDonHash || '' });
      setDraft((previous) => previous ? ({
        ...previous,
        loai: ai.loai || previous.loai,
        danhMuc: ai.danhMuc || previous.danhMuc,
        soTien: ai.soTien || previous.soTien,
        anhHoaDonHash: ai.anhHoaDonHash || previous.anhHoaDonHash,
        moTa: ai.moTa || previous.moTa,
        ngayGiaoDich: ai.ngayGiaoDich || previous.ngayGiaoDich,
      }) : previous);
      setReceiptInfo((previous) => previous ? ({
        ...previous,
        text: ai.text || previous.text,
        warnings: ai.warnings || [],
        aiUsed: true,
        fallbackFromOnline: false,
        techError: '',
        aiError: '',
        aiTechError: '',
        manualFallback: false,
      }) : previous);
      hienToast('success', 'Đã đọc lại thông tin hóa đơn!');
    } catch (error) {
      const status = error?.response?.status;
      const detailParts = [status ? `HTTP ${status}` : '', error?.response?.data?.message || error?.message || ''].filter(Boolean);
      setReceiptInfo((previous) => previous ? ({
        ...previous,
        aiError: 'Chưa đọc được bằng dịch vụ trực tuyến. Bạn có thể sửa trực tiếp hoặc thử lại.',
        aiTechError: detailParts.join(' · '),
      }) : previous);
    } finally {
      setAiScanning(false);
    }
  }
  async function rescanReceiptLocally() {
    if (!receiptInfo?.file || aiScanning || busy) return;
    setAiScanning(true);
    setFormError('');
    try {
      const localRes = await recognizeReceipt(receiptInfo.file);
      setDraft((previous) => previous ? ({
        ...previous,
        loai: localRes.loai || previous.loai,
        danhMuc: localRes.danhMuc || previous.danhMuc,
        soTien: localRes.soTien || previous.soTien,
        anhHoaDonHash: localRes.anhHoaDonHash || previous.anhHoaDonHash,
        moTa: localRes.moTa || previous.moTa,
        ngayGiaoDich: localRes.ngayGiaoDich || previous.ngayGiaoDich,
      }) : previous);
      setReceiptInfo((previous) => previous ? ({
        ...previous,
        text: localRes.text || previous.text,
        warnings: localRes.warnings || [],
        aiUsed: false,
        scanMode: 'local',
        fallbackFromOnline: false,
        aiError: '',
        aiTechError: '',
        localError: '',
        localTechError: '',
        manualFallback: false,
      }) : previous);
    } catch (error) {
      setReceiptInfo((previous) => previous ? ({
        ...previous,
        localError: 'Chưa đọc được hóa đơn trên thiết bị. Hãy kiểm tra và nhập theo ảnh.',
        localTechError: error?.message || '',
      }) : previous);
    } finally {
      setAiScanning(false);
    }
  }
  const [formError, setFormError] = useState('');
  const [categoryNotice, setCategoryNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const rentKey = `slh:rent-reminder:v1:${user?.id || 'guest'}`;
  const [rentPrefs, setRentPrefs] = useState(() => {
    try { return JSON.parse(localStorage.getItem(rentKey) || '{}') || {}; }
    catch { return {}; }
  });
  const [userTemplates, setUserTemplates] = useState(() => loadTransactionTemplates(user?.id));
  const [templatePrefs, setTemplatePrefs] = useState(() => loadTemplatePrefs(user?.id));
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [allTemplatesOpen, setAllTemplatesOpen] = useState(false);
  const [pinLimitError, setPinLimitError] = useState('');
  const [deletedTemplateUndo, setDeletedTemplateUndo] = useState(null);
  const [undoPaused, setUndoPaused] = useState(false);
  const undoTokenSeqRef = useRef(0);
  const undoActiveTokenRef = useRef(0);
  const undoRemainingRef = useRef(6000);
  const [templatePersistWarning, setTemplatePersistWarning] = useState(false);
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetDirty, setBudgetDirty] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [confirm, setConfirm] = useState({ isOpen: false, isLoading: false });
  const returnFocus = useRef(null);
  const saveLock = useRef(false), deleteLock = useRef(false), exportLock = useRef(false);
  const { hienToast } = useToast();
  const busy = saving || budgetSaving || confirm.isLoading;
  const effectiveCategory = useMemo(() => {
    if (!filters.locDanhMuc || !categoriesLoaded) return filters.locDanhMuc;
    return categories.some(
      (c) => !c.daAn && c.ma === filters.locDanhMuc && (!filters.locLoai || c.loai === filters.locLoai)
    )
      ? filters.locDanhMuc
      : '';
  }, [filters.locDanhMuc, filters.locLoai, categoriesLoaded, categories]);
  const effectiveFilters = useMemo(
    () => (effectiveCategory === filters.locDanhMuc ? filters : { ...filters, locDanhMuc: effectiveCategory }),
    [filters, effectiveCategory]
  );
  const effectiveQueryFilters = useMemo(
    () => ({ ...effectiveFilters, timKiem: debouncedQ }),
    [effectiveFilters, debouncedQ]
  );
  const queryBase = useMemo(
    () => (isDay
      ? { ...effectiveQueryFilters, tuNgay: anchorDate, denNgay: anchorDate }
      : isWeek
        ? { ...effectiveQueryFilters, tuNgay: weekRange.start, denNgay: weekRange.end }
        : { ...effectiveQueryFilters, chiThangNay: !allTime, thang: searchMonth, nam: searchYear }),
    [effectiveQueryFilters, isDay, anchorDate, isWeek, weekRange, allTime, searchMonth, searchYear]
  );
  const querySignature = JSON.stringify(queryBase);
  const listKey = `${querySignature}:${revision}:${retry}`;
  const groupCacheKey = `finance_groups:${accountId}:${querySignature}`;
  const listReady = groupList.key === listKey;
  const cachedEntry = peekCache(groupCacheKey);
  const cachedValue = cachedEntry?.value ?? null;
  const sameQueryRefresh = groupList.key.startsWith(`${querySignature}:`);
  const displayedGroups = useMemo(
    () => (listReady
      ? groupList.items
      : cachedValue
        ? cachedValue
        : sameQueryRefresh
          ? groupList.items
          : []),
    [listReady, groupList.items, cachedValue, sameQueryRefresh]
  );
  const groupsLoading = !listReady && !cachedEntry && !sameQueryRefresh;
  const groupsRefreshing = (!listReady && (Boolean(cachedEntry) || sameQueryRefresh)) || groupList.refreshing;
  const dirty = draft && JSON.stringify(draft) !== JSON.stringify(transactionDraft(original, period));

  const reload = useCallback(() => setRetry(value => value + 1), []);
  useEffect(() => {
    function handleCategoryDeleted(event) {
      const detail = event?.detail;
      if (!detail?.ma) return;
      setUserTemplates(Array.isArray(detail.templates) ? detail.templates : loadTransactionTemplates(user?.id));
      setFilters((current) => (current.locDanhMuc === detail.ma ? { ...current, locDanhMuc: '' } : current));
      setDraft((current) => {
        if (!current || current.danhMuc !== detail.ma) return current;
        if (detail.loai && current.loai !== detail.loai) return current;
        return { ...current, danhMuc: 'khac' };
      });
      clearCachePrefix(`finance_groups:${accountId}:`);
      clearCache(budgetsCacheKey);
      if (detail.loai === 'chi') {
        setPeriodBlocks((prev) => {
          if (prev.period !== period || !Array.isArray(prev.budgets?.data)) return prev;
          if (!prev.budgets.data.some((b) => b.danhMuc === detail.ma)) return prev;
          return {
            ...prev,
            budgets: {
              ...prev.budgets,
              data: prev.budgets.data.filter((b) => b.danhMuc !== detail.ma),
            },
          };
        });
      }
      setEdgeRev((v) => v + 1);
      reload();
    }
    window.addEventListener('slh:finance-category-deleted', handleCategoryDeleted);
    function handleReconciled(event) {
      if (Array.isArray(event?.detail?.templates)) {
        setUserTemplates(event.detail.templates);
      }
      setEdgeRev((v) => v + 1);
    }
    window.addEventListener('slh:finance-categories-reconciled', handleReconciled);
    return () => {
      window.removeEventListener('slh:finance-category-deleted', handleCategoryDeleted);
      window.removeEventListener('slh:finance-categories-reconciled', handleReconciled);
    };
  }, [user?.id, accountId, period, budgetsCacheKey, reload, setDraft]);
  useEffect(() => () => clearTimeout(searchTimerRef.current), []);

  const lastClearedRef = useRef({ revision, accountId });
  useEffect(() => {
    if (lastClearedRef.current.revision === revision && lastClearedRef.current.accountId === accountId) {
      return;
    }
    lastClearedRef.current = { revision, accountId };
    clearCachePrefix(`finance_groups:${accountId}:`);
    clearCachePrefix(`finance_stats:${accountId}:`);
    clearCachePrefix(`finance_budgets:${accountId}:`);
    clearCachePrefix(`finance_trend:${accountId}:`);
    clearCachePrefix(`finance_forecast:${accountId}:`);
  }, [revision, accountId]);

  useEffect(() => {
    const requestKey = `${accountId}:${period}:${revision}:${retry}`;
    activePeriodRequestRef.current = requestKey;

    const abort = financeLoader.loadPeriod({
      accountId,
      period,
      thang,
      nam,
      revision,
      retry,
      isActive: (key) => activePeriodRequestRef.current === key,
      onBlockUpdate: (blockName, patch, key) => {
        if (activePeriodRequestRef.current !== key) return;
        setPeriodBlocks((prev) => {
          const base = prev.period === period
            ? prev
            : {
                period,
                stats: financeLoader.initialBlock(statsCacheKey),
                budgets: financeLoader.initialBlock(budgetsCacheKey),
                trend: financeLoader.initialBlock(trendCacheKey),
                forecast: financeLoader.initialBlock(forecastCacheKey),
              };
          return {
            ...base,
            [blockName]: {
              ...base[blockName],
              ...patch,
            },
          };
        });
      },
    });

    return () => {
      if (activePeriodRequestRef.current === requestKey) {
        activePeriodRequestRef.current = '';
      }
      abort();
    };
  }, [accountId, period, thang, nam, revision, retry, statsCacheKey, budgetsCacheKey, trendCacheKey, forecastCacheKey]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const base = JSON.parse(querySignature);
    const params = transactionQuery(base, 1, 10);
    delete params.trang;
    delete params.soLuong;

    financeService
      .layNhomGiaoDich(params, { signal: controller.signal })
      .then((response) => {
        if (!active) return;
        const items = response.data.nhoms || [];
        setCache(groupCacheKey, items);
        setGroupList({ items, loading: false, refreshing: false, error: '', key: listKey });
      })
      .catch((error) => {
        if (!active || error?.name === 'CanceledError' || error?.code === 'ERR_CANCELED') return;
        setGroupList((prev) => {
          const isSameQuery = prev.key.startsWith(`${querySignature}:`);
          return {
            items: isSameQuery ? prev.items : [],
            loading: false,
            refreshing: false,
            key: listKey,
            error: error.response?.data?.message || 'Chưa tải được giao dịch. Hãy thử lại.',
          };
        });
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [querySignature, groupCacheKey, listKey]);
  const editingId = original?.id;
  useEffect(() => {
    // Kept so linter tracks draft switches cleanly without inline scroll.
  }, [Boolean(draft), editingId]); // eslint-disable-line react-hooks/exhaustive-deps

  function withDiscard(action, protectBudget = true) {
    if (busy) return;
    if (!dirty && !(protectBudget && budgetDirty)) { action(); return; }
    setConfirm({ isOpen: true, type: 'warning', title: 'Bỏ thay đổi?', message: 'Nội dung đang nhập chưa được lưu.', confirmText: 'Bỏ thay đổi', cancelText: 'Tiếp tục nhập', onConfirm: () => { setConfirm({ isOpen: false }); action(); } });
  }
  function choosePeriod(value) {
    if (!busy && readFinancePeriod(value) && value !== period) onPeriodChange(value);
  }
  function openForm(transaction = null, trigger = null, category = null) {
    const open = () => {
      returnFocus.current = trigger;
      setReceiptInfo(null);
      setOriginal(transaction);
      const baseDraft = transactionDraft(transaction, period);
      if (!transaction && !category && baseDraft.loai === 'chi') {
        const activeChi = categories.filter((c) => c.loai === 'chi' && !c.daAn);
        if (activeChi.length && !activeChi.some((c) => c.ma === baseDraft.danhMuc)) {
          baseDraft.danhMuc = activeChi[0].ma;
        }
      }
      setDraft({ ...baseDraft, ...(category ? { danhMuc: category } : {}) });
      setCategoryNotice('');
      setFormError('');
    };
    // A budget draft is independent of the transaction form and is not discarded here.
    if (dirty) withDiscard(open, false); else if (!busy) open();
  }

  useEffect(() => {
    if (!deletedTemplateUndo) return undefined;
    if (undoActiveTokenRef.current !== deletedTemplateUndo.token) {
      undoActiveTokenRef.current = deletedTemplateUndo.token;
      undoRemainingRef.current = 6000;
    }
    if (undoPaused) return undefined;
    const startedAt = Date.now();
    const timer = setTimeout(() => {
      setDeletedTemplateUndo(null);
      setUndoPaused(false);
    }, undoRemainingRef.current);
    return () => {
      clearTimeout(timer);
      undoRemainingRef.current = Math.max(0, undoRemainingRef.current - (Date.now() - startedAt));
    };
  }, [deletedTemplateUndo, undoPaused]);

  function commitTemplatesAndPrefs({ nextTemplates = userTemplates, nextPrefs = templatePrefs } = {}) {
    let allPersisted = true;
    if (nextTemplates !== userTemplates) {
      const res = persistTransactionTemplates(user?.id, nextTemplates);
      setUserTemplates(res.templates);
      if (!res.persisted) allPersisted = false;
    }
    if (nextPrefs !== templatePrefs) {
      const res = persistTemplatePrefs(user?.id, nextPrefs);
      setTemplatePrefs(res.prefs);
      if (!res.persisted) allPersisted = false;
    }
    setTemplatePersistWarning(!allPersisted);
    return allPersisted;
  }

  function applyQuickPreset(preset, trigger = null) {
    const apply = () => {
      if (trigger) returnFocus.current = trigger;
      const presetType = preset.loai || 'chi';
      const isActiveCategory = categories.some((c) => c.ma === preset.danhMuc && c.loai === presetType && !c.daAn);
      setReceiptInfo(null);
      setOriginal(null);
      setDraft({
        loai: presetType,
        danhMuc: isActiveCategory ? preset.danhMuc : 'khac',
        soTien: String(preset.soTien || ''),
        moTa: preset.moTa || '',
        ngayGiaoDich: localDateInput(),
      });
      setCategoryNotice('');
      setFormError('');
    };
    if (dirty) withDiscard(apply, false); else if (!busy) apply();
  }

  function duplicateTransaction(gd, trigger) {
    applyQuickPreset({
      loai: gd.loai,
      danhMuc: gd.danhMuc,
      soTien: gd.soTien,
      moTa: gd.moTa || categoryLabel(gd.danhMuc, gd.loai),
    }, trigger);
  }

  const {
    templates: quickPresets,
    pinnedTemplates,
    pinnedIds: effectivePinnedIds,
  } = useMemo(
    () => buildOrderedTemplates({ userTemplates, prefs: templatePrefs, locale: getLocale() }),
    [userTemplates, templatePrefs]
  );

  function saveUserTemplate(tpl) {
    const canAutoPin = !effectivePinnedIds.includes(tpl.id) && effectivePinnedIds.length < MAX_PINNED_TEMPLATES;
    const nextPinnedIds = canAutoPin ? [tpl.id, ...effectivePinnedIds] : effectivePinnedIds;
    const persisted = commitTemplatesAndPrefs({
      nextTemplates: upsertTransactionTemplate(userTemplates, tpl),
      nextPrefs: {
        ...templatePrefs,
        orderIds: [tpl.id, ...quickPresets.map((p) => p.id).filter((id) => id !== tpl.id)],
        pinnedIds: nextPinnedIds,
      },
    });
    setPinLimitError('');
    setDeletedTemplateUndo(null);
    setUndoPaused(false);
    setTemplateModalOpen(false);
    if (!persisted) {
      hienToast('error', `Trình duyệt không lưu được bộ nhớ cục bộ — mẫu "${formatTemplateLabel(tpl, getLocale())}" chỉ giữ tạm trong phiên này.`);
    } else if (canAutoPin || effectivePinnedIds.includes(tpl.id)) {
      hienToast('success', `Đã lưu mẫu "${formatTemplateLabel(tpl, getLocale())}".`);
    } else {
      hienToast('success', `Đã lưu "${formatTemplateLabel(tpl, getLocale())}" vào Tất cả mẫu (hàng ghi nhanh đã ghim đủ ${MAX_PINNED_TEMPLATES}/${MAX_PINNED_TEMPLATES}).`);
    }
  }

  function handleTogglePinTemplate(tpl) {
    if (!tpl?.id) return;
    const res = togglePinTemplate(effectivePinnedIds, tpl.id, MAX_PINNED_TEMPLATES);
    if (!res.ok) {
      const msg = tr('Bạn đã ghim {0} mẫu. Bỏ ghim một mẫu để thêm mẫu khác.', MAX_PINNED_TEMPLATES);
      setPinLimitError(msg);
      hienToast('info', msg);
      return;
    }
    setPinLimitError('');
    commitTemplatesAndPrefs({
      nextPrefs: {
        ...templatePrefs,
        pinnedIds: res.pinnedIds,
      },
    });
  }

  function handleDeleteTemplate(tpl) {
    if (!tpl?.id) return;
    const index = quickPresets.findIndex((item) => item.id === tpl.id);
    const pinIndex = effectivePinnedIds.indexOf(tpl.id);
    const nextTemplates = tpl.saved
      ? removeTransactionTemplate(userTemplates, tpl.id)
      : userTemplates;
    const nextDeletedBuiltins = tpl.builtin
      ? [...new Set([...(templatePrefs.deletedBuiltinIds || []), tpl.id])]
      : (templatePrefs.deletedBuiltinIds || []);
    const persisted = commitTemplatesAndPrefs({
      nextTemplates,
      nextPrefs: {
        ...templatePrefs,
        deletedBuiltinIds: nextDeletedBuiltins,
        hiddenBuiltinIds: nextDeletedBuiltins,
        pinnedIds: effectivePinnedIds.filter((id) => id !== tpl.id),
        orderIds: (templatePrefs.orderIds || []).filter((id) => id !== tpl.id),
      },
    });
    setPinLimitError('');
    setUndoPaused(false);
    setDeletedTemplateUndo({
      token: ++undoTokenSeqRef.current,
      template: tpl,
      index,
      wasPinned: pinIndex >= 0,
      pinIndex,
    });
    if (!persisted) {
      hienToast('error', 'Trình duyệt không lưu được thay đổi mẫu — có thể bị khôi phục sau khi tải lại trang.');
    }
  }

  function handleUndoDeleteTemplate() {
    if (!deletedTemplateUndo?.template) return;
    const { template, index, wasPinned, pinIndex } = deletedTemplateUndo;
    const currentIds = quickPresets.map((p) => p.id).filter((id) => id !== template.id);
    const safeIndex = Math.max(0, Math.min(index >= 0 ? index : 0, currentIds.length));
    const orderIds = [...currentIds.slice(0, safeIndex), template.id, ...currentIds.slice(safeIndex)];
    const nextTemplates = template.saved
      ? upsertTransactionTemplate(userTemplates, template)
      : userTemplates;
    const nextDeletedBuiltins = template.builtin
      ? (templatePrefs.deletedBuiltinIds || []).filter((id) => id !== template.id)
      : (templatePrefs.deletedBuiltinIds || []);

    let nextPinnedIds = effectivePinnedIds;
    if (wasPinned && !effectivePinnedIds.includes(template.id) && effectivePinnedIds.length < MAX_PINNED_TEMPLATES) {
      const safePinIdx = Math.max(0, Math.min(pinIndex >= 0 ? pinIndex : 0, effectivePinnedIds.length));
      nextPinnedIds = [
        ...effectivePinnedIds.slice(0, safePinIdx),
        template.id,
        ...effectivePinnedIds.slice(safePinIdx),
      ];
    }

    const persisted = commitTemplatesAndPrefs({
      nextTemplates,
      nextPrefs: {
        ...templatePrefs,
        deletedBuiltinIds: nextDeletedBuiltins,
        hiddenBuiltinIds: nextDeletedBuiltins,
        orderIds,
        pinnedIds: nextPinnedIds,
      },
    });
    setDeletedTemplateUndo(null);
    setUndoPaused(false);
    if (!persisted) {
      hienToast('error', 'Đã khôi phục trong phiên hiện tại nhưng không lưu được vào bộ nhớ cục bộ.');
    }
  }

  function handleReorderTemplates(nextOrder) {
    if (!Array.isArray(nextOrder) || !nextOrder.length) return;
    const rankMap = new Map(nextOrder.map((tid, idx) => [tid, idx]));
    const nextPinnedIds = [...effectivePinnedIds].sort(
      (a, b) => (rankMap.get(a) ?? 999) - (rankMap.get(b) ?? 999)
    );
    commitTemplatesAndPrefs({
      nextPrefs: {
        ...templatePrefs,
        orderIds: nextOrder,
        pinnedIds: nextPinnedIds,
      },
    });
  }

  const currentMonthStr = localDateInput().slice(0, 7);
  const canVerifyRentGroup = !allTime && !isDay && !isWeek && searchScope === 'month' && !filters.locLoai && !filters.locDanhMuc && !debouncedQ && listReady;
  const hasRentThisMonth = useMemo(
    () => (nganSachs || []).some((b) => b.danhMuc === 'tro' && Number(b.daChi) > 0)
      || (canVerifyRentGroup && displayedGroups.some((g) => g.loai === 'chi' && g.danhMuc === 'tro' && Number(g.soGiaoDich) > 0)),
    [nganSachs, canVerifyRentGroup, displayedGroups]
  );
  const showRentReminder = period === currentMonthStr && canVerifyRentGroup && !hasRentThisMonth && rentPrefs.dismissedMonth !== currentMonthStr;
  const suggestedRentAmount = Number(rentPrefs.amount) || 1500000;

  function dismissRentThisMonth() {
    const next = { ...rentPrefs, dismissedMonth: currentMonthStr };
    setRentPrefs(next);
    try { localStorage.setItem(rentKey, JSON.stringify(next)); } catch { /* ignore */ }
  }

  const edgePrediction = useMemo(() => {
    if (edgeRev < 0 || !draft || String(draft.moTa || '').trim().length < 2) return null;
    return predictFinanceCategory({
      userId: user?.id,
      text: draft.moTa,
      amount: draft.soTien,
      loai: draft.loai,
      categories,
    });
  }, [user?.id, draft, categories, edgeRev]);

  function closeForm() {
    const close = () => { setDraft(null); setOriginal(null); setReceiptInfo(null); setCategoryNotice(''); setFormError(''); returnFocus.current?.isConnected && returnFocus.current.focus({ preventScroll: true }); };
    if (dirty) withDiscard(close, false); else if (!busy) close();
  }
  function updateDraft(key, value) {
    setDraft(current => ({ ...current, [key]: value, ...(key === 'loai' ? { danhMuc: value === 'thu' ? 'khac' : 'an_uong' } : {}) }));
    if (key === 'danhMuc' || key === 'loai') setCategoryNotice('');
    setFormError('');
  }
  async function saveTransaction(event,allowDuplicate=false) {
    event.preventDefault();
    if (saveLock.current) return;
    let payload;
    try { payload = transactionPayload(draft, original); } catch (error) { setFormError(error.message); return; }
    saveLock.current = true; setSaving(true); setFormError('');
    try {
      if (original) await financeService.suaGiaoDich(original.id, payload);
      let replayed = false;
      if (!original) {
        const idYeuCauTao = draft.idYeuCauTao || creationId();
        setDraft(current => ({ ...current, idYeuCauTao }));
        const response = await financeService.themGiaoDich({ ...payload, idYeuCauTao, ...(allowDuplicate ? { choPhepTrungHoaDon: true } : {}) });
        replayed = response.data.replayed === true;
      }
      if (!replayed && user?.id && payload.moTa?.trim()) {
        trainFinanceSample({
          userId: user.id,
          loai: payload.loai,
          danhMuc: payload.danhMuc,
          moTa: payload.moTa,
          soTien: payload.soTien,
          wasPredictedLabel: edgePrediction?.label || null,
          weight: edgePrediction && edgePrediction.label !== payload.danhMuc ? 3 : 2,
        });
        setEdgeRev((v) => v + 1);
      }
      if (payload.loai === 'chi' && payload.danhMuc === 'tro' && Number(payload.soTien) > 0) {
        const nextRent = { ...rentPrefs, amount: Number(payload.soTien) };
        setRentPrefs(nextRent);
        try { localStorage.setItem(rentKey, JSON.stringify(nextRent)); } catch { /* ignore */ }
      }
      setDraft(null); setOriginal(null); setReceiptInfo(null); setCategoryNotice('');
      hienToast('success', original ? 'Đã cập nhật giao dịch.' : 'Đã thêm giao dịch.');
      if (!localDateInput(new Date(payload.ngayGiaoDich)).startsWith(period + '-')) hienToast('info', 'Giao dịch được lưu vào tháng ' + localDateInput(new Date(payload.ngayGiaoDich)).slice(0, 7) + '.');
      returnFocus.current?.isConnected && returnFocus.current.focus({ preventScroll: true });
      // Successful API mutations notify useDataRevision in this page and other tabs.
    } catch (error) { if(error.response?.data?.code==='RECEIPT_DUPLICATE')setConfirm({isOpen:true,type:'warning',title:'Hóa đơn đã được nhập',message:error.response.data.message,confirmText:'Vẫn lưu giao dịch mới',cancelText:'Quay lại kiểm tra',onConfirm:()=>{setConfirm({isOpen:false});saveTransaction({preventDefault(){}},true);}});else setFormError(error.response?.data?.message || 'Chưa lưu được giao dịch. Nội dung bạn nhập vẫn được giữ.'); }
    finally { saveLock.current = false; setSaving(false); }
  }
  function requestDelete(transaction) {
    if (busy) return;
    setConfirm({
      isOpen: true, type: 'danger', title: 'Xóa giao dịch?', confirmText: 'Xác nhận xóa', cancelText: 'Hủy bỏ',
      itemInfo: { label: transaction.moTa || categoryLabel(transaction.danhMuc,transaction.loai), value: transaction.soTien.toLocaleString(getLocale()) + ' đ' },
      message: 'Giao dịch sẽ được xóa. Thu/chi và ngân sách tháng sẽ cập nhật lại.',
      onConfirm: async () => {
        if (deleteLock.current) return;
        deleteLock.current = true; setConfirm(c => ({ ...c, isLoading: true }));
        try {
          await financeService.xoaGiaoDich(transaction.id);
          setConfirm({ isOpen: false });
          if (original?.id === transaction.id) { setDraft(null); setOriginal(null); setReceiptInfo(null); }
          hienToast('success', 'Đã xóa giao dịch.');
        } catch (error) {
          setConfirm({ isOpen: false });
          hienToast('error', error.response?.data?.message || 'Chưa xóa được giao dịch. Hãy thử lại.');
        } finally { deleteLock.current = false; }
      },
    });
  }
  async function saveBudget(data) {
    await financeService.datNganSach({ ...data, thang, nam });
    hienToast('success', 'Đã lưu ngân sách tháng ' + label + '.');
  }
  async function exportExcel() {
    if (exportLock.current) return;
    exportLock.current = true; setExporting(true);
    let url;
    try {
      const response = await financeService.xuatBaoCaoExcel(thang, nam);
      url = URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a'); link.href = url; link.download = 'bao-cao-tai-chinh-' + thang + '-' + nam + '.xlsx';
      document.body.appendChild(link); link.click(); link.remove();
      hienToast('success', 'Đã tải báo cáo tháng ' + label + '.');
    } catch (error) {
      let message = 'Chưa tải được báo cáo. Hãy thử lại.';
      const body = error.response?.data;
      if (body instanceof Blob) { try { message = JSON.parse(await body.text()).message || message; } catch { /* Non-JSON error. */ } }
      else if (body?.message) message = body.message;
      hienToast('error', message);
    } finally { if (url) URL.revokeObjectURL(url); exportLock.current = false; setExporting(false); }
  }
  function changeFilter(key, value) {
    setFilters(current => updateTransactionFilters(current, key, value, categories));
    if (key === 'timKiem') {
      clearTimeout(searchTimerRef.current);
      if (!value) {
        setDebouncedQ('');
      } else {
        searchTimerRef.current = setTimeout(() => setDebouncedQ(value), 220);
      }
    }
  }

  return <>
    <div className="w-full min-w-0 space-y-6 pb-12">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-300">
              <Wallet className="w-5 h-5" />
            </span>
            <span>{tr("Tài chính")}</span>
          </h1>
          <p className="mt-1 text-slate-500 dark:text-slate-400">{tr("Tháng ")}{label}{tr(" · Thu trừ chi trong tháng")}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <button type="button" onClick={exportExcel} disabled={exporting || statsBlock.loading || !!statsBlock.error || !thongKe || (!thongKe.tongThu && !thongKe.tongChi)} className="flex min-h-11 justify-center items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap transition-colors"><Download className="h-4 w-4 shrink-0" />{exporting ? tr('Đang xuất…') : tr('Xuất Excel')}</button>
          <button type="button" disabled={busy} onClick={() => withDiscard(() => { setDraft(null); setOriginal(null); setReceiptInfo(null); setReceiptOpen(true); }, false)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Camera className="h-4 w-4" aria-hidden="true" />{tr('Quét hóa đơn')}
            </button>
          <SplitActionButton
            mode="single"
            label={tr('Thêm giao dịch')}
            icon={Plus}
            disabled={busy}
            onPrimaryClick={() => openForm(null)}
            buttonClassName="bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-500/25 hover:from-emerald-500 hover:to-teal-500"
          />
        </div>
      </div>
      <ReceiptImport
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        onRecognized={(result, file) => {
          setOriginal(null);
          setDraft({
            loai: result.loai || 'chi',
            danhMuc: result.danhMuc || 'khac',
            soTien: result.soTien || '',
            anhHoaDonHash: result.anhHoaDonHash || '',
            moTa: result.moTa || '',
            ngayGiaoDich: result.ngayGiaoDich || '',
          });
          setFormError('');
          setReceiptInfo({
            imageURL: URL.createObjectURL(file),
            file,
            text: result.text || '',
            warnings: result.warnings || [],
            aiUsed: Boolean(result.aiUsed),
            scanMode: result.scanMode || (result.aiUsed ? 'gemini' : 'local'),
            fallbackFromOnline: Boolean(result.fallbackFromOnline),
            techError: result.onlineTechError || '',
            aiError: '',
            aiTechError: '',
            localError: '',
            localTechError: '',
          });
        }}
        onManualEntry={(file) => {
          setReceiptOpen(false);
          setOriginal(null);
          setDraft(transactionDraft(null, period));
          setFormError('');
          setReceiptInfo(file ? {
            imageURL: URL.createObjectURL(file),
            file,
            text: '',
            warnings: [],
            aiUsed: false,
            scanMode: 'local',
            manualFallback: true,
            aiError: '',
            aiTechError: '',
            localError: '',
            localTechError: '',
          } : null);
        }}
      />
      <FinancePeriodPicker value={period} onChange={choosePeriod} disabled={busy} />
      <FinanceKpiCards
        thongKe={thongKe}
        loading={statsBlock.loading}
        error={statsBlock.error}
        onRetry={reload}
        periodLabel={label}
        scopeDiffers={isDifferentFromOverview}
      />
      <div className="rounded-2xl border border-slate-200/80 bg-white p-3 sm:px-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-800 space-y-2 2xl:flex 2xl:flex-wrap 2xl:items-center 2xl:gap-x-5 2xl:gap-y-2 2xl:space-y-0">
        <section aria-label={tr('Ghi nhanh hay dùng')} className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex min-w-0 max-w-full flex-1 items-center gap-2 sm:flex-initial">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300">
                <Copy className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                {tr('Ghi nhanh')}
              </span>
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-initial sm:flex-wrap sm:overflow-visible sm:pb-0">
                {pinnedTemplates.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={busy}
                    title={preset.label}
                    onClick={(e) => applyQuickPreset(preset, e.currentTarget)}
                    className="inline-flex max-w-full shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-emerald-300"
                  >
                    <span className="max-w-[9.5rem] truncate">{preset.moTa}</span>
                    <span className="shrink-0 whitespace-nowrap font-semibold">· {formatTemplateAmount(preset, getLocale())}</span>
                  </button>
                ))}
                {pinnedTemplates.length === 0 && (
                  <p className="truncate text-sm text-slate-500 dark:text-slate-400">
                    {tr('Ghim mẫu trong Tất cả mẫu để ghi nhanh.')}
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => { setPinLimitError(''); setAllTemplatesOpen(true); }}
                aria-label={tr('Mẫu ghi nhanh')}
                title={tr('Mẫu ghi nhanh')}
                className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:text-indigo-300"
              >
                <List className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setTemplateModalOpen(true)}
                aria-label={tr('Thêm mẫu')}
                title={tr('Thêm mẫu')}
                className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              >
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          {templatePersistWarning && !allTemplatesOpen && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100"
            >
              {tr('Trình duyệt đang chặn hoặc đầy bộ nhớ cục bộ. Thay đổi mẫu chỉ giữ tạm trong phiên này và có thể mất khi tải lại.')}
            </div>
          )}
          {deletedTemplateUndo && !allTemplatesOpen && (
            <div
              role="status"
              onMouseEnter={() => setUndoPaused(true)}
              onMouseLeave={() => setUndoPaused(false)}
              onFocus={() => setUndoPaused(true)}
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setUndoPaused(false);
              }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
            >
              <span>
                {tr('Đã xóa mẫu “{0}”', deletedTemplateUndo.template.moTa)}
              </span>
              <button
                type="button"
                onClick={handleUndoDeleteTemplate}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-700"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>{tr('Hoàn tác')}</span>
              </button>
            </div>
          )}
        </section>
        {forecast && !forecastBlock.error && !forecastBlock.loading && !statsBlock.error && !statsBlock.loading && (
          <FinanceForecastCard duBao={forecast} thongKe={thongKe} period={period} periodLabel={label} embedded />
        )}
      </div>
      {showRentReminder && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm dark:border-amber-800/60 dark:bg-amber-950/30">
          <div className="flex items-center gap-2.5 min-w-0">
            <Home className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-100">
              <strong>{tr('Nhắc tiền trọ tháng {0}/{1}:', thang, nam)}</strong>{' '}
              {tr('Gợi ý {0} — kiểm tra lại số tiền thực tế trước khi lưu.', suggestedRentAmount.toLocaleString(getLocale()) + ' đ')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={(e) => applyQuickPreset({
                loai: 'chi',
                danhMuc: 'tro',
                soTien: suggestedRentAmount,
                moTa: `Tiền trọ tháng ${thang}/${nam}`,
              }, e.currentTarget)}
              className="min-h-9 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              {tr('Kiểm tra & ghi chi')}
            </button>
            <button
              type="button"
              onClick={dismissRentThisMonth}
              className="min-h-9 rounded-xl px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/40"
            >
              {tr('Bỏ qua')}
            </button>
          </div>
        </div>
      )}
      <TransactionEditorModal
        open={Boolean(draft)}
        draft={draft}
        editing={Boolean(original)}
        dirty={Boolean(dirty)}
        saving={saving}
        aiScanning={aiScanning}
        receiptInfo={receiptInfo}
        formError={formError}
        categoryNotice={categoryNotice}
        edgePrediction={edgePrediction}
        edgeCategoryLabel={edgePrediction ? categoryLabel(edgePrediction.label, draft?.loai) : ''}
        onApplyEdgePrediction={() => edgePrediction && updateDraft('danhMuc', edgePrediction.label)}
        onRescanWithAI={rescanReceiptWithAI}
        onRescanLocal={rescanReceiptLocally}
        onLoaiChange={(value) => updateDraft('loai', value)}
        onDanhMucChange={(value) => updateDraft('danhMuc', value)}
        onSoTienChange={(value) => updateDraft('soTien', value)}
        onMoTaChange={(value) => updateDraft('moTa', value)}
        onNgayGiaoDichChange={(value) => updateDraft('ngayGiaoDich', value)}
        onSubmit={saveTransaction}
        onClose={closeForm}
      />
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
        <div className="space-y-2.5 px-4 pt-4 md:px-6">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {allTime ? tr('Tất cả giao dịch')
                : isDay ? tr('Giao dịch ngày {0}', fmtVN(anchorDate))
                : isWeek ? tr('Giao dịch tuần {0} – {1}', fmtShort(weekRange.start), fmtShort(weekRange.end))
                : tr('Giao dịch tháng ') + searchLabel}
            </h2>
            {(groupsLoading || groupsRefreshing) && (
              <span role="status" className="text-xs font-medium text-slate-400 dark:text-slate-500">
                {tr('Đang cập nhật…')}
              </span>
            )}
          </div>
          <div
            id="transaction-period-controls"
            role="group"
            aria-label={tr('Bộ chọn thời gian giao dịch')}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-900/50"
          >
            <div role="group" aria-label={tr('Phạm vi thời gian')} className="grid w-full grid-cols-2 gap-1 sm:w-auto sm:grid-cols-4 rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs dark:border-slate-700 dark:bg-slate-900/60">
              {[
                ['day', tr('Ngày')],
                ['week', tr('Tuần')],
                ['month', tr('Tháng')],
                ['all', tr('Mọi thời gian')],
              ].map(([scope, text]) => {
                const activeTab = scope === 'month' ? (searchScope === 'month' || searchScope === 'custom') : searchScope === scope;
                return (
                  <button key={scope} type="button" aria-pressed={activeTab} disabled={busy}
                    onClick={() => setSearchScope(scope)}
                    className={'min-h-9 whitespace-nowrap rounded-lg px-2.5 font-medium transition-colors ' + (activeTab ? 'bg-white text-ink-600 shadow-xs dark:bg-slate-700 dark:text-white' : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-700/40')}>
                    {text}
                  </button>
                );
              })}
            </div>

            {(isDay || isWeek) && (
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={jumpToToday}
                  aria-label={tr('Hôm nay')}
                  title={tr('Hôm nay')}
                  className="inline-flex min-h-10 sm:min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/70"
                >
                  <CalendarCheck size={18} aria-hidden="true" />
                  <span>{tr('Hôm nay')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={isDay ? tr('Ngày trước') : tr('Tuần trước')}
                  onClick={() => setAnchorDate(d => shiftDateString(d, isDay ? -1 : -7))}
                  className="inline-flex min-h-10 sm:min-h-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/70"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <LocalizedPickerField
                  displayText={isDay ? fmtVN(anchorDate) : `${fmtShort(weekRange.start)} – ${fmtVN(weekRange.end)}`}
                  disabled={busy}
                  type="date"
                  value={anchorDate}
                  aria-label={isDay ? tr('Chọn ngày') : tr('Chọn ngày trong tuần')}
                  onChange={(e) => { if (e.target.value) setAnchorDate(e.target.value); }}
                  className="min-w-[10.5rem] flex-1 sm:flex-initial"
                />
                <button
                  type="button"
                  disabled={busy}
                  aria-label={isDay ? tr('Ngày sau') : tr('Tuần sau')}
                  onClick={() => setAnchorDate(d => shiftDateString(d, isDay ? 1 : 7))}
                  className="inline-flex min-h-10 sm:min-h-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/70"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            )}

            {!isDay && !isWeek && !allTime && (
              <FinancePeriodPicker
                compact
                alwaysShowToday
                todayFirst
                todayLabel="Hôm nay"
                onToday={jumpToToday}
                value={searchScope === 'month' ? period : customPeriod}
                fieldLabel="Tháng/năm tìm giao dịch"
                groupLabel="Chọn tháng giao dịch"
                disabled={busy}
                onChange={value => { if (readFinancePeriod(value)) { setCustomPeriodState(value); setSearchScope('custom'); } }}
              />
            )}

            {allTime && (
              <button
                type="button"
                disabled={busy}
                onClick={jumpToToday}
                aria-label={tr('Hôm nay')}
                title={tr('Hôm nay')}
                className="inline-flex min-h-10 sm:min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/70"
              >
                <CalendarCheck size={18} aria-hidden="true" />
                <span>{tr('Hôm nay')}</span>
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isDifferentFromOverview
              ? tr('Bộ lọc chỉ áp dụng cho danh sách giao dịch. Thẻ tổng thu/chi phía trên vẫn theo kỳ tổng quan (Tháng {0}).', label)
              : tr('Lọc theo tháng đang xem hoặc chọn phạm vi thời gian khác.')}
          </p>
        </div>
        <TransactionTable
          groups={displayedGroups}
          queryBase={queryBase}
          dangTaiGD={groupsLoading}
          refreshingGD={groupsRefreshing}
          refreshToken={revision + retry}
          {...effectiveFilters}
          error={listReady ? groupList.error : ''}
          onRetry={reload}
          onTimKiemChange={value => changeFilter('timKiem', value)}
          onLocLoaiChange={value => changeFilter('locLoai', value)}
          onLocDanhMucChange={value => changeFilter('locDanhMuc', value)}
          onResetFilters={()=>{clearTimeout(searchTimerRef.current);setFilters({timKiem:'',locLoai:'',locDanhMuc:''});setDebouncedQ('');}}
          allTime={allTime}
          onSearchAllTime={()=>setSearchScope('all')}
          onYeuCauXoa={requestDelete}
          onEdit={openForm}
          onDuplicate={duplicateTransaction}
          disabled={busy}
        />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="min-w-0 lg:col-span-5 xl:col-span-4">
          <BudgetSection
            nganSachs={nganSachs}
            thongKe={thongKe}
            loading={budgetsBlock.loading}
            error={budgetsBlock.error}
            onRetry={reload}
            periodLabel={label}
            onQuickTransaction={category => openForm(null, null, category)}
            onSaveBudget={saveBudget}
            onBusyChange={setBudgetSaving}
            onDirtyChange={setBudgetDirty}
            disabled={saving || confirm.isLoading}
          />
        </div>
        <div className="min-w-0 lg:col-span-7 xl:col-span-8">
          <Suspense fallback={<div className="h-[348px] rounded-2xl border border-slate-200 bg-white dark:border-slate-700/60 dark:bg-slate-800 animate-pulse" />}>
            <FinanceTrendChart
              xuHuong={xuHuong}
              loading={trendBlock.loading}
              error={trendBlock.error}
              onRetry={reload}
              periodLabel={label}
            />
          </Suspense>
        </div>
      </div>
    </div>
    <TransactionTemplatesModal
      key={allTemplatesOpen ? 'all-tpl-open' : 'all-tpl-closed'}
      open={allTemplatesOpen}
      templates={quickPresets}
      pinLimitError={pinLimitError}
      deletedUndo={deletedTemplateUndo}
      persistWarning={templatePersistWarning}
      onClose={() => { setPinLimitError(''); setAllTemplatesOpen(false); }}
      onUseTemplate={(tpl) => {
        setPinLimitError('');
        setAllTemplatesOpen(false);
        applyQuickPreset(tpl);
      }}
      onTogglePin={handleTogglePinTemplate}
      onDeleteTemplate={handleDeleteTemplate}
      onUndoDelete={handleUndoDeleteTemplate}
      onUndoPauseChange={setUndoPaused}
      onReorderTemplates={handleReorderTemplates}
    />
    <TransactionTemplateModal
      key={templateModalOpen ? 'tpl-open' : 'tpl-closed'}
      open={templateModalOpen}
      initialValue={draft}
      onClose={() => setTemplateModalOpen(false)}
      onSave={saveUserTemplate}
    />
    <ConfirmModal {...confirm} onClose={() => { if (!confirm.isLoading) setConfirm({ isOpen: false }); }} />
  </>;
}
