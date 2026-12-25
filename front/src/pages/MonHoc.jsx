import { t as tr, getLocale } from '../i18n/language';
import { normalizeSemester } from '../utils/semester';
import useLanguage from '../hooks/useLanguage';
import useSessionDraft from '../hooks/useSessionDraft';
import DataLoadError from '../components/DataLoadError';
import useDataRevision from '../hooks/useDataRevision';
import ImportPanel from '../components/ImportPanel';
import TranscriptImportModal from '../components/TranscriptImportModal';
import SyncSubjectsFromTimetableModal from '../components/SyncSubjectsFromTimetableModal';
import CustomGradeScaleModal from '../components/CustomGradeScaleModal';
import StudySectionTabs from '../components/StudySectionTabs';
import SplitActionButton from '../components/SplitActionButton';
import { useAuth } from '../context/AuthContext';
import { useCurrentSemester } from '../context/SemesterContext';
import { useSemester } from '../hooks/useSemester';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import academicService from '../services/academicService';
import { clearCache } from '../services/apiCache';
import ConfirmModal from '../components/ConfirmModal';
import GradeScaleReference from '../components/GradeScaleReference';
import { useToast } from '../context/ToastContext';
import { BookOpen, Plus, Download, Camera, CalendarSync, FileSpreadsheet, Settings, ChevronDown } from 'lucide-react';
import {
  loadGradePrefs,
  saveGradePrefs,
  calcOverallGpa,
  summaryInputForScale,
  validateSummaryInputs,
  classifyGpa4,
  classifyGpa10,
  getScaleLabel,
} from '../utils/gradeScale';

import SubjectForm from './monhoc/SubjectForm';
import SubjectCard from './monhoc/SubjectCard';
import { PageSkeleton } from '../components/Skeleton';

const DEFAULT_GRADE_DRAFT = {
  inputScale: '10',
  value: '',
};

function MonHoc() {
  useLanguage();
  const { user } = useAuth();
  const [semester, setSemester] = useSemester();
  const { currentSemester } = useCurrentSemester();
  const [gradePrefs, setGradePrefs] = useState(() => loadGradePrefs(user?.id));
  const [danhSach, setDanhSach] = useState([]);
  const [dangTai, setDangTai] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const externalRevision = useDataRevision({ externalOnly: true });
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const gradeOriginalRef = useRef(null);
  const [gradeDirty, setGradeDirty] = useState(false);

  const [hienFormThem, setHienFormThem] = useSessionDraft('MonHoc.jsx:hienFormThem', false);
  const [dangSuaId, setDangSuaId] = useSessionDraft('MonHoc.jsx:dangSuaId', null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [syncTimetableOpen, setSyncTimetableOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [scaleModalOpen, setScaleModalOpen] = useState(false);

  const [tenMon, setTenMon] = useSessionDraft('MonHoc.jsx:tenMon', '');
  const [tinChi, setTinChi] = useSessionDraft('MonHoc.jsx:tinChi', '');
  const [hocKy, setHocKy] = useSessionDraft('MonHoc.jsx:hocKy', '');
  const [gradeDraft, setGradeDraft] = useSessionDraft('MonHoc.jsx:gradeDraft', DEFAULT_GRADE_DRAFT);
  const savedGradeDraft = gradeDraft || DEFAULT_GRADE_DRAFT;
  const gradeInputScale = ['10', '4', 'letter'].includes(savedGradeDraft.inputScale)
    ? savedGradeDraft.inputScale
    : savedGradeDraft.tongKetDiemChu ? 'letter' : savedGradeDraft.tongKetDiem4 != null && savedGradeDraft.tongKetDiem4 !== '' ? '4' : '10';
  const gradeInputValue = savedGradeDraft.value !== undefined
    ? savedGradeDraft.value
    : (gradeInputScale === 'letter' ? savedGradeDraft.tongKetDiemChu : gradeInputScale === '4' ? savedGradeDraft.tongKetDiem4 : savedGradeDraft.tongKetDiem10) ?? '';
  const setGradeInputScale = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), inputScale: v, value: '' })), [setGradeDraft]);
  const setGradeInputValue = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), value: v })), [setGradeDraft]);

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
  const [dangXuatPDF, setDangXuatPDF] = useState(false);
  const [expandedSubjectIds, setExpandedSubjectIds] = useState(() => new Set());
  const [gpaDetailsOpen, setGpaDetailsOpen] = useState(false);

  function toggleSubjectExpand(id) {
    setExpandedSubjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function updateGradePrefs(patch) {
    setGradePrefs((prev) => {
      const next = { ...prev, ...patch };
      saveGradePrefs(next, user?.id);
      return next;
    });
  }

  const loadVersion = useRef(0);
  const taiDuLieu = useCallback(() => {
    const version = ++loadVersion.current;
    return academicService.layDanhSachMonHoc(semester).then((resMonHoc) => {
      if (version !== loadVersion.current) return;
      setLoadError('');
      setDanhSach(resMonHoc.data.monHocs || []);
    }).catch((error) => {
      if (version === loadVersion.current) {
        setLoadError(error.response?.data?.message || 'Chưa tải được dữ liệu. Kiểm tra kết nối và thử lại.');
      }
    }).finally(() => {
      if (version === loadVersion.current) {
        setDangTai(false);
        setHasLoaded(true);
      }
    });
  }, [semester]);

  useEffect(() => {
    const counter = loadVersion;
    taiDuLieu();
    return () => { counter.current++; };
  }, [taiDuLieu, externalRevision]);

  const overview = useMemo(
    () => calcOverallGpa(danhSach, gradePrefs.scaleId, gradePrefs.customTiers),
    [danhSach, gradePrefs.scaleId, gradePrefs.customTiers]
  );

  function dongForm() {
    if (saveLock.current) return;
    setHienFormThem(false);
    setDangSuaId(null);
    setGradeDraft(DEFAULT_GRADE_DRAFT);
    gradeOriginalRef.current = null;
    setGradeDirty(false);
  }

  function moFormSua(mon) {
    if (saveLock.current) return;
    setTenMon(mon.ten);
    setTinChi(mon.tinChi);
    setHocKy(mon.hocKy);
    gradeOriginalRef.current = {
      id: mon.id,
      tongKetDiem10: mon.tongKetDiem10 ?? null,
      tongKetDiem4: mon.tongKetDiem4 ?? null,
      tongKetDiemChu: mon.tongKetDiemChu ?? null,
    };
    setGradeDirty(false);
    setGradeDraft({
      inputScale: mon.tongKetDiem10 != null ? '10' : mon.tongKetDiem4 != null ? '4' : 'letter',
      value: mon.tongKetDiem10 != null ? String(mon.tongKetDiem10) : mon.tongKetDiem4 != null ? String(mon.tongKetDiem4) : mon.tongKetDiemChu || '',
    });
    setDangSuaId(mon.id);
    setHienFormThem(true);
  }

  function moFormThem() {
    if (saveLock.current) return;
    setTenMon('');
    setTinChi('');
    setHocKy(semester || currentSemester);
    gradeOriginalRef.current = null;
    setGradeDirty(false);
    setGradeDraft({ inputScale: gradePrefs.inputScale || '10', value: '' });
    setDangSuaId(null);
    setHienFormThem(true);
  }

  async function xuLySubmit(e) {
    e.preventDefault();
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      const basePayload = {
        ten: tenMon,
        tinChi: Number(tinChi),
        hocKy,
      };
      const editingOriginal = dangSuaId && String(gradeOriginalRef.current?.id) === String(dangSuaId);
      const gradeCheck = editingOriginal && !gradeDirty
        ? { valid: true, ...gradeOriginalRef.current }
        : validateSummaryInputs(summaryInputForScale(gradeInputValue, gradeInputScale), gradePrefs.scaleId, gradePrefs.customTiers);
      if (!gradeCheck.valid) throw new Error(gradeCheck.error);
      const gradeFields = editingOriginal
        ? {
            tongKetDiem10: gradeDirty && gradeInputScale === '10' ? gradeCheck.tongKetDiem10 : gradeOriginalRef.current.tongKetDiem10,
            tongKetDiem4: gradeDirty && gradeInputScale === '4' ? gradeCheck.tongKetDiem4 : gradeOriginalRef.current.tongKetDiem4,
            tongKetDiemChu: gradeDirty && gradeInputScale === 'letter' ? gradeCheck.tongKetDiemChu : gradeOriginalRef.current.tongKetDiemChu,
          }
        : {
            tongKetDiem10: gradeCheck.tongKetDiem10,
            tongKetDiem4: gradeCheck.tongKetDiem4,
            tongKetDiemChu: gradeCheck.tongKetDiemChu,
          };
      const payload = {
        ...basePayload,
        ...(editingOriginal && !gradeDirty ? {} : { ...gradeFields, nguonDiem: 'tong_ket' }),
      };

      if (dangSuaId) {
        await academicService.suaMonHoc(dangSuaId, payload);
        hienToast('success', `Đã cập nhật môn "${tenMon}" thành công!`);
      } else {
        await academicService.themMonHoc(payload);
        hienToast('success', `Đã thêm môn "${tenMon}" thành công!`);
      }
      clearCache('dashboard_cache');
      setHienFormThem(false);
      setDangSuaId(null);
      setGradeDraft(DEFAULT_GRADE_DRAFT);
      gradeOriginalRef.current = null;
      setGradeDirty(false);
      if (semester && normalizeSemester(hocKy) !== semester) setSemester(hocKy.trim());
      else taiDuLieu();
    } catch (error) {
      console.error(error);
      hienToast('error', error.response?.data?.message || 'Có lỗi xảy ra, vui lòng thử lại sau.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  function yeuCauXoaMon(mon) {
    setModalXacNhan({
      isOpen: true,
      title: tr('Xóa môn {0}?', mon.ten),
      subTitle: `${mon.tinChi} ${tr('tín chỉ')}`,
      itemInfo: {
        label: mon.ten,
        value: `${mon.tinChi} ${tr('tín chỉ')}`,
        extra: mon.hocKy || tr('Chưa xếp kỳ'),
      },
      message: tr('Bạn có chắc muốn xóa môn “{0}”? Toàn bộ khoản điểm của môn này sẽ bị xóa vĩnh viễn.', mon.ten),
      confirmText: tr('Xóa môn'),
      cancelText: tr('Hủy'),
      type: 'danger',
      onConfirm: () => thucHienXoaMon(mon.id, mon.ten),
    });
  }

  async function thucHienXoaMon(id, tenMonXoa) {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      setModalXacNhan((prev) => ({ ...prev, isLoading: true }));
      await academicService.xoaMonHoc(id);
      setModalXacNhan((prev) => ({ ...prev, isOpen: false, isLoading: false }));
      hienToast('success', `Đã xóa môn "${tenMonXoa}" thành công!`);
      clearCache('dashboard_cache');
      taiDuLieu();
    } catch (error) {
      console.error(error);
      setModalXacNhan((prev) => ({ ...prev, isLoading: false }));
      hienToast('error', error.response?.data?.message || 'Không thể xóa môn học! Hãy thử lại.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function xuLyLuuTongKet(mon, summaryPayload) {
    if (saveLock.current || !mon?.id) return false;
    saveLock.current = true;
    setSaving(true);
    try {
      await academicService.suaMonHoc(mon.id, summaryPayload);
      clearCache('dashboard_cache');
      setExpandedSubjectIds((prev) => new Set(prev).add(mon.id));
      hienToast('success', `Đã lưu điểm tổng kết môn "${mon.ten}".`);
      await taiDuLieu();
      return true;
    } catch (error) {
      console.error(error);
      hienToast('error', error.response?.data?.message || 'Không thể lưu điểm tổng kết! Hãy kiểm tra lại dữ liệu.');
      return false;
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function xuLyXuatBangDiem() {
    try {
      setDangXuatPDF(true);
      const res = await academicService.xuatBangDiemPDF(semester, gradePrefs.scaleId, gradePrefs.scaleId === 'custom' ? gradePrefs.customTiers : undefined);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'bang-diem.pdf');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      hienToast('success', 'Đã tải bảng điểm PDF thành công!');
    } catch (error) {
      console.error(error);
      hienToast('error', 'Không thể tải bảng điểm. Hãy thử lại!');
    } finally {
      setDangXuatPDF(false);
    }
  }

  const locale = getLocale();
  const formatGpa = (val) => val.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const gpaDisplayText = !overview.hasGrades
    ? '--'
    : gradePrefs.displayMode !== '10'
      ? (overview.gpa4 !== null ? `${formatGpa(overview.gpa4)} / 4` : tr('Chưa có điểm hệ 4'))
      : (overview.gpa10 !== null ? `${formatGpa(overview.gpa10)} / 10` : tr('Chưa có điểm hệ 10'));

  const gpaDisplayMode = gradePrefs.displayMode === 'letter' ? '4' : gradePrefs.displayMode;
  const activeScaleCredits = gpaDisplayMode === '4' ? overview.credits4 : overview.credits10;
  const gpaScopeLabel = overview.gpaEligibleCredits > 0 && activeScaleCredits < overview.gpaEligibleCredits
    ? tr('GPA hệ {0} tính trên {1}/{2} tín chỉ đủ điều kiện', gpaDisplayMode, activeScaleCredits, overview.gpaEligibleCredits)
    : '';

  const addSubjectMenuItems = [
    {
      key: 'transcript',
      label: tr('Quét bảng điểm'),
      icon: Camera,
      iconClassName: 'text-indigo-600',
      onClick: () => setTranscriptOpen(true),
    },
    {
      key: 'file',
      label: tr('Nhập từ tệp'),
      icon: FileSpreadsheet,
      iconClassName: 'text-emerald-600',
      onClick: () => setCsvOpen((prev) => !prev),
    },
    {
      key: 'timetable',
      label: tr('Lấy từ lịch học'),
      icon: CalendarSync,
      iconClassName: 'text-sky-600',
      onClick: () => setSyncTimetableOpen(true),
    },
  ];

  const groupedSubjects = useMemo(() => {
    if (semester) return [{ key: semester, label: '', items: danhSach }];
    const map = new Map();
    for (const mon of danhSach) {
      const key = mon.hocKy || tr('Chưa xếp kỳ');
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(mon);
    }
    return [...map.entries()].map(([key, items]) => ({ key, label: key, items }));
  }, [danhSach, semester]);

  const renderSubjectRow = (mon) => {
    const isExpanded = expandedSubjectIds.has(mon.id);
    return (
      <SubjectCard
        key={mon.id}
        mon={mon}
        expanded={isExpanded}
        onToggleExpand={() => toggleSubjectExpand(mon.id)}
        scaleId={gradePrefs.scaleId}
        customTiers={gradePrefs.customTiers}
        hideSemester={Boolean(semester)}
        displayMode={gradePrefs.displayMode}
        onSubmitSummary={xuLyLuuTongKet}
        saving={saving}
        onEditSubject={moFormSua}
        onDeleteSubject={yeuCauXoaMon}
      />
    );
  };

  return (
    <>
      <div className="w-full min-w-0 space-y-5 pb-12">
        <header className="space-y-3">
          <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white tracking-tight">
            {tr('Học tập')}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <StudySectionTabs activeTab="grades" />
            <GradeScaleReference />
          </div>
        </header>

        {/* Lỗi cập nhật khi đã có dữ liệu trước đó */}
        {loadError && hasLoaded && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
            <span>{tr('Chưa tải được môn học')}: {loadError}</span>
            <button
              type="button"
              onClick={taiDuLieu}
              className="font-semibold underline hover:no-underline"
            >
              {tr('Thử lại')}
            </button>
          </div>
        )}

        {/* Dải tóm tắt GPA & cài đặt thang điểm */}
        {danhSach.length > 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-700/60 dark:bg-slate-800">
            <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-center">
              {overview.hasGrades ? (
                <div className="min-w-0 text-sm">
                  <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1.5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-slate-500 dark:text-slate-400">
                        {semester ? tr('GPA học kỳ') : tr('GPA tích lũy')}
                      </span>
                      <span className="font-display text-lg sm:text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {gpaDisplayText}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-slate-500 dark:text-slate-400">{tr('Đã có điểm')}</span>
                      <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                        {overview.gradedCredits} / {overview.totalCredits} {tr('tín chỉ')}
                      </span>
                    </div>
                  </div>
                  {gpaScopeLabel && (
                    <p className="mt-1 max-w-full break-words text-xs font-medium text-amber-700 dark:text-amber-300">
                      {gpaScopeLabel}
                    </p>
                  )}
                </div>
              ) : (
                <div className="min-w-0 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {semester ? tr('GPA học kỳ') : tr('GPA tích lũy')}:{' '}
                    <span className="text-slate-400 dark:text-slate-500">{tr('Chưa có điểm')}</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    0 / {overview.totalCredits} {tr('tín chỉ')}
                  </span>
                </div>
              )}

              <div className="flex min-w-0 flex-wrap items-center gap-2 xl:justify-end">
                <div
                  role="group"
                  aria-label={tr('Chọn hệ điểm hiển thị')}
                  className="inline-flex min-h-9 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-600 dark:bg-slate-900"
                >
                  {[
                    ['10', tr('Hệ 10')],
                    ['4', tr('Hệ 4')],
                    ['letter', tr('Điểm chữ')],
                  ].map(([mode, label]) => {
                    const active = gradePrefs.displayMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateGradePrefs({ displayMode: mode })}
                        className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-ink-600 text-white shadow-xs'
                            : 'text-slate-600 hover:bg-white/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  aria-expanded={gpaDetailsOpen}
                  onClick={() => setGpaDetailsOpen((v) => !v)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
                >
                  <span>{tr('Chi tiết')}</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${gpaDetailsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={dangXuatPDF}
                  title={tr('Xuất bảng điểm PDF')}
                  onClick={() => { if (!dangXuatPDF) xuLyXuatBangDiem(); }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>{dangXuatPDF ? tr('Đang xuất...') : tr('Xuất PDF')}</span>
                </button>
                <SplitActionButton
                  mode="split"
                  label={tr('Thêm môn')}
                  icon={Plus}
                  expanded={hienFormThem}
                  menuAriaLabel={tr('Tùy chọn thêm môn học')}
                  onPrimaryClick={moFormThem}
                  buttonClassName="bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 hover:from-blue-500 hover:to-indigo-500"
                  menuItems={addSubjectMenuItems}
                />
              </div>
            </div>

            {gpaDetailsOpen && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-slate-700/60 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                  {overview.hasGrades ? (
                    <>
                      {(gradePrefs.displayMode === '10' ? overview.gpa10 !== null : overview.gpa4 !== null) && (
                        <span>
                          {tr('Xếp loại:')}{' '}
                          <strong className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {tr(gradePrefs.displayMode === '10' && overview.gpa10 !== null ? classifyGpa10(overview.gpa10) : classifyGpa4(overview.gpa4))}
                          </strong>
                        </span>
                      )}
                      <span>
                        <strong className="font-semibold text-slate-800 dark:text-slate-100">{overview.passedCount}</strong>{' '}
                        {tr('môn đạt')}
                      </span>
                      {overview.riskCount > 0 && (
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {overview.riskCount} {tr('cần chú ý')}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      {tr('Thang quy đổi:')} <strong className="font-semibold text-slate-700 dark:text-slate-200">{tr(getScaleLabel(gradePrefs.scaleId))}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setScaleModalOpen(true)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                    <span>{tr('Quy đổi điểm')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {csvOpen && <ImportPanel kind="subjects" onImported={taiDuLieu} />}

        {/* Popup thêm/sửa môn học */}
        <SubjectForm
          hienFormThem={hienFormThem}
          dangSuaId={dangSuaId}
          tenMon={tenMon}
          tinChi={tinChi}
          hocKy={hocKy}
          gradeInputScale={gradeInputScale}
          gradeInputValue={gradeInputValue}
          scaleId={gradePrefs.scaleId}
          customTiers={gradePrefs.customTiers}
          onTenMonChange={setTenMon}
          onTinChiChange={setTinChi}
          onHocKyChange={setHocKy}
          onGradeInputScaleChange={(value) => { setGradeInputScale(value); setGradeInputValue(''); setGradeDirty(true); }}
          onGradeInputValueChange={(value) => { setGradeInputValue(value); setGradeDirty(true); }}
          onSubmit={xuLySubmit}
          onCancel={dongForm}
          saving={saving}
        />

        {/* Danh sách môn học */}
        {loadError && !hasLoaded ? (
          <DataLoadError message={tr('Chưa tải được môn học')} onRetry={taiDuLieu} />
        ) : dangTai && !hasLoaded ? (
          <PageSkeleton />
        ) : danhSach.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-6 sm:p-8 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-center">
            <div className="w-12 h-12 bg-slate-50 dark:bg-slate-900/50 rounded-full flex items-center justify-center mb-3">
              <BookOpen className="w-6 h-6 text-slate-400" aria-hidden="true" />
            </div>
            <h2 className="text-base sm:text-lg font-display font-semibold text-slate-800 dark:text-slate-200">
              {semester ? tr('Học kỳ này chưa có môn') : tr('Bạn chưa có môn học')}
            </h2>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <SplitActionButton
                mode="split"
                label={tr('Thêm môn')}
                icon={Plus}
                expanded={hienFormThem}
                menuAriaLabel={tr('Tùy chọn thêm môn học')}
                onPrimaryClick={moFormThem}
                buttonClassName="bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 hover:from-blue-500 hover:to-indigo-500"
                menuItems={addSubjectMenuItems}
              />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-800 dark:text-slate-100">
                {tr('Môn học')} ({danhSach.length})
              </h2>
            </div>

            {groupedSubjects.map((group) => (
              <section key={group.key} className="space-y-2">
                {group.label && (
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
                    {group.label}
                  </h3>
                )}
                <div className="space-y-2">
                  {group.items.map(renderSubjectRow)}
                </div>
              </section>
            ))}

          </div>
        )}
      </div>

      {transcriptOpen && (
        <TranscriptImportModal
          open={transcriptOpen}
          onClose={() => setTranscriptOpen(false)}
          defaultSemester={semester || currentSemester}
          scaleId={gradePrefs.scaleId}
          customTiers={gradePrefs.customTiers}
          existingSubjects={danhSach}
          onImported={(info) => {
            clearCache('dashboard_cache');
            const imported = info?.semesters || [];
            const target = info?.switchToSemester ?? (imported.includes(semester) ? semester : imported[0]);
            if (semester && target && normalizeSemester(target) !== semester) {
              setSemester(target);
            } else {
              taiDuLieu();
            }
          }}
        />
      )}

      {syncTimetableOpen && (
        <SyncSubjectsFromTimetableModal
          open={syncTimetableOpen}
          onClose={() => setSyncTimetableOpen(false)}
          semester={semester}
          currentSemester={currentSemester}
          existingSubjects={danhSach}
          onImported={() => { clearCache('dashboard_cache'); taiDuLieu(); }}
        />
      )}

      {scaleModalOpen && (
        <CustomGradeScaleModal
          open={scaleModalOpen}
          onClose={() => setScaleModalOpen(false)}
          initialScaleId={gradePrefs.scaleId}
          initialTiers={gradePrefs.customTiers}
          onSave={({ scaleId, customTiers }) => updateGradePrefs({ scaleId, customTiers })}
        />
      )}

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

export default MonHoc;
