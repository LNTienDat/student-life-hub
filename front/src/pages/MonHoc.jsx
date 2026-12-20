import { t as tr, getLocale } from '../i18n/language';
import { normalizeSemester } from '../utils/semester';
import useLanguage from '../hooks/useLanguage';
import useSessionDraft from '../hooks/useSessionDraft';
import DataLoadError from '../components/DataLoadError';
import useDataRevision from '../hooks/useDataRevision';
import ImportPanel from '../components/ImportPanel';
import TranscriptImportModal from '../components/TranscriptImportModal';
import SyncSubjectsFromTimetableModal from '../components/SyncSubjectsFromTimetableModal';
import GradePredictorModal from '../components/GradePredictorModal';
import WhatIfGpaModal from '../components/WhatIfGpaModal';
import CustomGradeScaleModal from '../components/CustomGradeScaleModal';
import StudySectionTabs from '../components/StudySectionTabs';
import SplitActionButton from '../components/SplitActionButton';
import { useAuth } from '../context/AuthContext';
import { useCurrentSemester } from '../context/SemesterContext';
import { useSemester } from '../hooks/useSemester';
import { useState, useEffect, useRef, useCallback, useMemo, lazy, Suspense } from 'react';
import academicService from '../services/academicService';
import { clearCache } from '../services/apiCache';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../context/ToastContext';
import { BookOpen, Plus, Download, Camera, CalendarSync, FileSpreadsheet, Settings, TrendingUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import {
  loadGradePrefs,
  saveGradePrefs,
  calcOverallGpa,
  classifyGpa4,
  classifyGpa10,
} from '../utils/gradeScale';

const SubjectGpaChart = lazy(() => import('./monhoc/SubjectGpaChart'));
import SubjectForm from './monhoc/SubjectForm';
import SubjectCard from './monhoc/SubjectCard';
import { PageSkeleton } from '../components/Skeleton';

const DEFAULT_GRADE_DRAFT = {
  gradeInputMode: 'thanh_phan',
  tongKetDiem10: '',
  tongKetDiem4: '',
  tongKetDiemChu: '',
  tichLuy: '',
  tinhVaoGpa: true,
  nguonDiem: 'thanh_phan',
  editingHasComponents: false,
};

function MonHoc() {
  useLanguage();
  const { user } = useAuth();
  const [semester, setSemester] = useSemester();
  const { currentSemester } = useCurrentSemester();
  const [gradePrefs, setGradePrefs] = useState(() => loadGradePrefs(user?.id));
  const [danhSach, setDanhSach] = useState([]);
  const [gpaTheoKy, setGpaTheoKy] = useState([]);
  const [dangTai, setDangTai] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const externalRevision = useDataRevision({ externalOnly: true });
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);

  const [hienFormThem, setHienFormThem] = useSessionDraft('MonHoc.jsx:hienFormThem', false);
  const [dangSuaId, setDangSuaId] = useSessionDraft('MonHoc.jsx:dangSuaId', null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [syncTimetableOpen, setSyncTimetableOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [predictSubject, setPredictSubject] = useState(null);
  const [whatIfOpen, setWhatIfOpen] = useState(false);
  const [scaleModalOpen, setScaleModalOpen] = useState(false);

  const [monThemDiemId, setMonThemDiemId] = useSessionDraft('MonHoc.jsx:monThemDiemId', null);
  const [dangSuaDiemId, setDangSuaDiemId] = useSessionDraft('MonHoc.jsx:dangSuaDiemId', null);
  const [loaiDanhGia, setLoaiDanhGia] = useSessionDraft('MonHoc.jsx:loaiDanhGia', '');
  const [diemSo, setDiemSo] = useSessionDraft('MonHoc.jsx:diemSo', '');
  const [trongSo, setTrongSo] = useSessionDraft('MonHoc.jsx:trongSo', '');

  const [tenMon, setTenMon] = useSessionDraft('MonHoc.jsx:tenMon', '');
  const [tinChi, setTinChi] = useSessionDraft('MonHoc.jsx:tinChi', '');
  const [hocKy, setHocKy] = useSessionDraft('MonHoc.jsx:hocKy', '');
  const [gradeDraft, setGradeDraft] = useSessionDraft('MonHoc.jsx:gradeDraft', DEFAULT_GRADE_DRAFT);
  const {
    gradeInputMode,
    tongKetDiem10,
    tongKetDiem4,
    tongKetDiemChu,
    tichLuy,
    tinhVaoGpa,
    nguonDiem,
    editingHasComponents,
  } = { ...DEFAULT_GRADE_DRAFT, ...(gradeDraft || {}) };
  const setGradeInputMode = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), gradeInputMode: v })), [setGradeDraft]);
  const setTongKetDiem10 = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), tongKetDiem10: v })), [setGradeDraft]);
  const setTongKetDiem4 = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), tongKetDiem4: v })), [setGradeDraft]);
  const setTongKetDiemChu = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), tongKetDiemChu: v })), [setGradeDraft]);
  const setTichLuy = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), tichLuy: v })), [setGradeDraft]);
  const setTinhVaoGpa = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), tinhVaoGpa: v })), [setGradeDraft]);
  const setNguonDiem = useCallback((v) => setGradeDraft((p) => ({ ...DEFAULT_GRADE_DRAFT, ...(p || {}), nguonDiem: v })), [setGradeDraft]);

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
  const [subjectViewMode, setSubjectViewMode] = useState('compact');
  const [toggledSubjectIds, setToggledSubjectIds] = useState(() => new Set());
  const [gpaDetailsOpen, setGpaDetailsOpen] = useState(false);

  function switchSubjectViewMode(nextMode) {
    setSubjectViewMode(nextMode);
    setToggledSubjectIds(new Set());
  }

  function toggleSubjectExpand(id) {
    setToggledSubjectIds((prev) => {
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
    const apiScale = gradePrefs.scaleId === 'custom' ? '8_level' : gradePrefs.scaleId;
    return Promise.all([
      academicService.layDanhSachMonHoc(semester),
      academicService.gpaTheoKy(apiScale),
    ]).then(([resMonHoc, resGpaKy]) => {
      if (version !== loadVersion.current) return;
      setLoadError('');
      setDanhSach(resMonHoc.data.monHocs || []);
      setGpaTheoKy(resGpaKy.data.theoKy || []);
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
  }, [semester, gradePrefs.scaleId]);

  useEffect(() => {
    const counter = loadVersion;
    taiDuLieu();
    return () => { counter.current++; };
  }, [taiDuLieu, externalRevision]);

  const overview = useMemo(
    () => calcOverallGpa(danhSach, gradePrefs.scaleId, gradePrefs.customTiers),
    [danhSach, gradePrefs.scaleId, gradePrefs.customTiers]
  );

  const chartGpaTheoKy = useMemo(() => {
    if (gradePrefs.scaleId !== 'custom' || semester) return gpaTheoKy;
    const bySem = new Map();
    for (const mon of danhSach) {
      const k = mon.hocKy || 'Khác';
      if (!bySem.has(k)) bySem.set(k, []);
      bySem.get(k).push(mon);
    }
    return [...bySem.entries()].map(([hocKy, items]) => {
      const sum = calcOverallGpa(items, 'custom', gradePrefs.customTiers);
      return { hocKy, gpa: sum.gpa10 ?? 0, gpaHe4: sum.gpa4 ?? 0 };
    });
  }, [gpaTheoKy, danhSach, gradePrefs.scaleId, gradePrefs.customTiers, semester]);

  function dongForm() {
    if (saveLock.current) return;
    setHienFormThem(false);
    setDangSuaId(null);
    setGradeDraft(DEFAULT_GRADE_DRAFT);
  }

  function moFormSua(mon, forceSummary = false) {
    if (saveLock.current) return;
    const hasOff = mon.tongKetDiem10 != null || mon.tongKetDiem4 != null || Boolean(mon.tongKetDiemChu);
    const hasComp = Array.isArray(mon.diems) && mon.diems.length > 0;
    setTenMon(mon.ten);
    setTinChi(mon.tinChi);
    setHocKy(mon.hocKy);
    setGradeDraft({
      tongKetDiem10: mon.tongKetDiem10 != null ? String(mon.tongKetDiem10) : '',
      tongKetDiem4: mon.tongKetDiem4 != null ? String(mon.tongKetDiem4) : '',
      tongKetDiemChu: mon.tongKetDiemChu || '',
      tichLuy: mon.tichLuy === true ? true : mon.tichLuy === false ? false : '',
      tinhVaoGpa: mon.tinhVaoGpa !== false,
      nguonDiem: forceSummary ? 'tong_ket' : (mon.nguonDiem || 'thanh_phan'),
      editingHasComponents: hasComp,
      gradeInputMode: forceSummary || mon.nguonDiem === 'tong_ket' || (hasOff && !hasComp) ? 'tong_ket' : 'thanh_phan',
    });
    setDangSuaId(mon.id);
    setHienFormThem(true);
  }

  function moFormThem() {
    if (saveLock.current) return;
    setTenMon('');
    setTinChi('');
    setHocKy(semester || currentSemester);
    setGradeDraft(DEFAULT_GRADE_DRAFT);
    setDangSuaId(null);
    setHienFormThem(true);
  }

  async function xuLySubmit(e) {
    e.preventDefault();
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      const basePayload = { ten: tenMon, tinChi: Number(tinChi), hocKy, tinhVaoGpa: Boolean(tinhVaoGpa) };
      let payload = basePayload;
      if (gradeInputMode === 'tong_ket') {
        const s10 = String(tongKetDiem10 ?? '').trim();
        const s4 = String(tongKetDiem4 ?? '').trim();
        const sChu = String(tongKetDiemChu ?? '').trim().toUpperCase();
        payload = {
          ...basePayload,
          tongKetDiem10: s10 === '' ? null : Number(s10.replace(',', '.')),
          tongKetDiem4: s4 === '' ? null : Number(s4.replace(',', '.')),
          tongKetDiemChu: sChu === '' ? null : sChu,
          tichLuy: tichLuy === '' ? null : Boolean(tichLuy),
          nguonDiem: editingHasComponents ? nguonDiem : 'tong_ket',
        };
      } else if (dangSuaId) {
        payload = { ...basePayload, nguonDiem: 'thanh_phan' };
      }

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

  async function doiNguonDiem(mon, nextSource) {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      await academicService.suaMonHoc(mon.id, { nguonDiem: nextSource });
      clearCache('dashboard_cache');
      hienToast('success', nextSource === 'tong_ket' ? 'Đã chọn điểm tổng kết trường công bố làm nguồn GPA.' : 'Đã chuyển sang điểm thành phần.');
      await taiDuLieu();
    } catch (error) {
      hienToast('error', error.response?.data?.message || 'Chưa đổi được nguồn điểm.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  function yeuCauXoaMon(mon) {
    setModalXacNhan({
      isOpen: true,
      title: 'Xác nhận xóa môn học',
      subTitle: mon.ten,
      itemInfo: {
        label: mon.ten,
        value: `${mon.tinChi} tín chỉ`,
        extra: mon.hocKy || 'Chưa xếp kỳ',
      },
      message: 'Bạn có chắc muốn xóa môn học này không? Toàn bộ dữ liệu điểm số của môn sẽ bị mất vĩnh viễn.',
      confirmText: 'Xác nhận xóa môn',
      cancelText: 'Hủy bỏ',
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

  function moFormThemDiem(monId) {
    if (saveLock.current) return;
    if (monThemDiemId === monId && !dangSuaDiemId) {
      setMonThemDiemId(null);
    } else {
      setMonThemDiemId(monId);
    }
    setDangSuaDiemId(null);
    setLoaiDanhGia('');
    setDiemSo('');
    setTrongSo('');
  }

  function moFormSuaDiem(monId, diem) {
    if (saveLock.current) return;
    setMonThemDiemId(monId);
    setDangSuaDiemId(diem.id);
    setLoaiDanhGia(diem.loaiDanhGia);
    setDiemSo(diem.diem);
    setTrongSo(diem.trongSo);
  }

  async function xuLyLuuDiem(e, monId, convertedScore10) {
    e.preventDefault();
    if (saveLock.current) return;
    const scoreValue = Number.isFinite(convertedScore10) ? convertedScore10 : parseFloat(diemSo);
    if (!Number.isFinite(scoreValue) || scoreValue < 0 || scoreValue > 10) {
      hienToast('error', 'Giá trị điểm không hợp lệ.');
      return;
    }
    saveLock.current = true;
    setSaving(true);
    try {
      if (dangSuaDiemId) {
        await academicService.suaDiem(dangSuaDiemId, {
          loaiDanhGia,
          diem: scoreValue,
          trongSo: parseFloat(trongSo),
        });
        hienToast('success', `Đã cập nhật điểm "${loaiDanhGia}" thành công!`);
      } else {
        await academicService.themDiem(monId, {
          loaiDanhGia,
          diem: scoreValue,
          trongSo: parseFloat(trongSo),
        });
        hienToast('success', `Đã thêm cột điểm "${loaiDanhGia}" thành công!`);
      }
      clearCache('dashboard_cache');
      setMonThemDiemId(null);
      setDangSuaDiemId(null);
      taiDuLieu();
    } catch (error) {
      console.error(error);
      hienToast('error', error.response?.data?.message || 'Không thể lưu điểm! Hãy kiểm tra lại dữ liệu.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  function yeuCauXoaDiem(mon, diem) {
    setModalXacNhan({
      isOpen: true,
      title: 'Xác nhận xóa cột điểm',
      subTitle: `Môn: ${mon.ten}`,
      itemInfo: {
        label: diem.loaiDanhGia,
        value: `${diem.diem} điểm`,
        extra: `Trọng số ${diem.trongSo}%`,
      },
      message: `Bạn có chắc muốn xóa khoản điểm "${diem.loaiDanhGia}"? Thao tác này sẽ tự động cập nhật lại điểm của môn học.`,
      confirmText: 'Xác nhận xóa điểm',
      cancelText: 'Hủy bỏ',
      type: 'danger',
      onConfirm: () => thucHienXoaDiem(diem.id, diem.loaiDanhGia),
    });
  }

  async function thucHienXoaDiem(diemId, loaiDanhGiaXoa) {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    try {
      setModalXacNhan((prev) => ({ ...prev, isLoading: true }));
      await academicService.xoaDiem(diemId);
      setModalXacNhan((prev) => ({ ...prev, isOpen: false, isLoading: false }));
      hienToast('success', `Đã xóa cột điểm "${loaiDanhGiaXoa}" thành công!`);
      clearCache('dashboard_cache');
      taiDuLieu();
    } catch (error) {
      console.error(error);
      setModalXacNhan((prev) => ({ ...prev, isLoading: false }));
      hienToast('error', error.response?.data?.message || 'Không thể xóa điểm! Hãy thử lại.');
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  async function xuLyXuatBangDiem() {
    try {
      setDangXuatPDF(true);
      const apiScale = gradePrefs.scaleId === 'custom' ? '8_level' : gradePrefs.scaleId;
      const res = await academicService.xuatBangDiemPDF(semester, apiScale);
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
    : gradePrefs.displayMode === '4'
      ? (overview.gpa4 !== null ? `${formatGpa(overview.gpa4)} / 4` : tr('Chưa có điểm hệ 4'))
      : (overview.gpa10 !== null ? `${formatGpa(overview.gpa10)} / 10` : tr('Chưa có điểm hệ 10'));

  const activeScaleCredits = gradePrefs.displayMode === '4' ? overview.credits4 : overview.credits10;
  const gpaScopeLabel = overview.gpaEligibleCredits > 0 && activeScaleCredits < overview.gpaEligibleCredits
    ? tr('GPA hệ {0} tính trên {1}/{2} tín chỉ đủ điều kiện', gradePrefs.displayMode, activeScaleCredits, overview.gpaEligibleCredits)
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
    const isExpanded =
      monThemDiemId === mon.id ||
      (subjectViewMode === 'compact'
        ? toggledSubjectIds.has(mon.id)
        : !toggledSubjectIds.has(mon.id));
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
        defaultInputScale={gradePrefs.displayMode === '4' ? '4' : '10'}
        monThemDiemId={monThemDiemId}
        dangSuaDiemId={dangSuaDiemId}
        loaiDanhGia={loaiDanhGia}
        diemSo={diemSo}
        trongSo={trongSo}
        onOpenAddGrade={moFormThemDiem}
        onOpenEditGrade={moFormSuaDiem}
        onCloseGradeForm={() => {
          setMonThemDiemId(null);
          setDangSuaDiemId(null);
        }}
        onLoaiDanhGiaChange={setLoaiDanhGia}
        onDiemSoChange={setDiemSo}
        onTrongSoChange={setTrongSo}
        onSubmitGrade={xuLyLuuDiem}
        onOpenPredict={setPredictSubject}
        onEditSummary={(m) => moFormSua(m, true)}
        onSwitchGradeSource={doiNguonDiem}
        saving={saving}
        onDeleteGrade={yeuCauXoaDiem}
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
          <StudySectionTabs activeTab="grades" />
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
            <div className="flex flex-wrap items-center justify-between gap-3">
              {overview.hasGrades ? (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm">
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
                  {gpaScopeLabel && (
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-300">
                      {gpaScopeLabel}
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {semester ? tr('GPA học kỳ') : tr('GPA tích lũy')}:{' '}
                    <span className="text-slate-400 dark:text-slate-500">{tr('Chưa có điểm')}</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    0 / {overview.totalCredits} {tr('tín chỉ')}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label={tr('Chọn hệ điểm hiển thị')}
                  className="inline-flex min-h-9 items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-600 dark:bg-slate-900"
                >
                  {[
                    ['10', tr('Hệ 10')],
                    ['4', tr('Hệ 4')],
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
                  onClick={() => setScaleModalOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <span>{tr('Quy đổi điểm')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWhatIfOpen(true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
                >
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Thử tính GPA')}</span>
                </button>
                {overview.hasGrades && (
                  <button
                    type="button"
                    aria-expanded={gpaDetailsOpen}
                    onClick={() => setGpaDetailsOpen((v) => !v)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300"
                  >
                    <span>{tr('Chi tiết')}</span>
                    <ChevronDown className={`h-3.5 w-3.5 transition-transform ${gpaDetailsOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {overview.hasGrades && gpaDetailsOpen && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-slate-700/60 dark:text-slate-300">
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
                <span>
                  {tr('Thang quy đổi:')}{' '}
                  <button
                    type="button"
                    onClick={() => setScaleModalOpen(true)}
                    className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {tr(gradePrefs.scaleId === 'custom' ? 'Tùy chỉnh' : gradePrefs.scaleId === '9_level' ? '9 bậc' : gradePrefs.scaleId === '5_level' ? '5 bậc' : '8 bậc')}
                  </button>
                </span>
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
          gradeInputMode={gradeInputMode}
          tongKetDiem10={tongKetDiem10}
          tongKetDiem4={tongKetDiem4}
          tongKetDiemChu={tongKetDiemChu}
          tichLuy={tichLuy}
          tinhVaoGpa={tinhVaoGpa}
          nguonDiem={nguonDiem}
          hasComponents={editingHasComponents}
          scaleId={gradePrefs.scaleId}
          customTiers={gradePrefs.customTiers}
          onTenMonChange={setTenMon}
          onTinChiChange={setTinChi}
          onHocKyChange={setHocKy}
          onGradeInputModeChange={setGradeInputMode}
          onTongKetDiem10Change={setTongKetDiem10}
          onTongKetDiem4Change={setTongKetDiem4}
          onTongKetDiemChuChange={setTongKetDiemChu}
          onTichLuyChange={setTichLuy}
          onTinhVaoGpaChange={setTinhVaoGpa}
          onNguonDiemChange={setNguonDiem}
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
            <div className="mt-4">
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
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-slate-800 dark:text-slate-100">
                  {tr('Môn học')} ({danhSach.length})
                </h2>
                {danhSach.length > 1 && (
                  <button
                    type="button"
                    onClick={() => switchSubjectViewMode(subjectViewMode === 'compact' ? 'detail' : 'compact')}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{subjectViewMode === 'compact' ? tr('Mở rộng tất cả') : tr('Thu gọn tất cả')}</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={dangXuatPDF}
                  aria-label={dangXuatPDF ? tr('Đang xuất...') : tr('Xuất bảng điểm ra file PDF')}
                  onClick={() => { if (!dangXuatPDF) xuLyXuatBangDiem(); }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Download className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>{dangXuatPDF ? tr('Đang xuất...') : tr('Xuất bảng điểm PDF')}</span>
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

            {/* Biểu đồ GPA qua các học kỳ (dưới danh sách) */}
            {chartGpaTheoKy.length > 1 && (
              <Suspense fallback={null}>
                <SubjectGpaChart gpaTheoKy={chartGpaTheoKy} displayMode={gradePrefs.displayMode} />
              </Suspense>
            )}
          </div>
        )}
      </div>

      {transcriptOpen && (
        <TranscriptImportModal
          open={transcriptOpen}
          onClose={() => setTranscriptOpen(false)}
          defaultSemester={semester || currentSemester}
          scaleId={gradePrefs.scaleId}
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

      {predictSubject && (
        <GradePredictorModal
          mon={predictSubject}
          open={Boolean(predictSubject)}
          onClose={() => setPredictSubject(null)}
          scaleId={gradePrefs.scaleId}
        />
      )}

      {whatIfOpen && (
        <WhatIfGpaModal
          key={`whatif:${whatIfOpen}:${gradePrefs.scaleId}`}
          open={whatIfOpen}
          onClose={() => setWhatIfOpen(false)}
          subjects={danhSach}
          scaleId={gradePrefs.scaleId}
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
