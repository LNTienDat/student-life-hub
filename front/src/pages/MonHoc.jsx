import { t as tr } from '../i18n/language';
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
import { BookOpen, Plus, Target, Download, Camera, CalendarSync, FileSpreadsheet, Settings, TrendingUp } from 'lucide-react';
import {
  loadGradePrefs,
  saveGradePrefs,
  calcOverallGpa,
  classifyGpa4,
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
  const [semester] = useSemester();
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
      taiDuLieu();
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
      message:
        'Bạn có chắc muốn xóa cột điểm này? Thao tác này sẽ tự động cập nhật lại điểm trung bình (GPA) của môn học.',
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

  const gpaDisplayText = !overview.hasGrades
    ? '--'
    : gradePrefs.displayMode === '4'
      ? (overview.gpa4 !== null ? `${overview.gpa4.toFixed(2)} / 4` : tr('Chưa có điểm hệ 4'))
      : (overview.gpa10 !== null ? `${overview.gpa10.toFixed(2)} / 10` : tr('Chưa có điểm hệ 10'));

  const activeScaleCredits = gradePrefs.displayMode === '4' ? overview.credits4 : overview.credits10;
  const gpaScopeLabel = overview.gpaEligibleCredits > 0 && activeScaleCredits < overview.gpaEligibleCredits
    ? tr('GPA hệ {0} trên {1}/{2} tín chỉ', gradePrefs.displayMode, activeScaleCredits, overview.gpaEligibleCredits)
    : '';

  return (
    <>
      <div className="w-full min-w-0 space-y-5 pb-12">
        <StudySectionTabs activeTab="grades" />

        {/* Header & Tiện ích */}
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white tracking-tight">{tr("Học tập")}</h1>
              <div className="md:hidden">
                <SplitActionButton
                  mode="split"
                  label={tr('Thêm môn')}
                  icon={Plus}
                  expanded={hienFormThem}
                  menuAriaLabel={tr('Tùy chọn thêm môn học')}
                  onPrimaryClick={moFormThem}
                  buttonClassName="bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 hover:from-blue-500 hover:to-indigo-500"
                  menuItems={[
                    {
                      key: 'transcript',
                      label: tr('Nhập bảng điểm từ ảnh'),
                      icon: Camera,
                      iconClassName: 'text-indigo-600',
                      onClick: () => setTranscriptOpen(true),
                    },
                    {
                      key: 'file',
                      label: tr('Nhập từ file'),
                      icon: FileSpreadsheet,
                      iconClassName: 'text-emerald-600',
                      onClick: () => setCsvOpen((prev) => !prev),
                    },
                  ]}
                />
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">

              <p className="text-sm text-slate-500 dark:text-slate-400">{tr("Quản lý tiến độ học tập, nhập bảng điểm từ ảnh và theo dõi GPA hệ 10 / hệ 4")}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setWhatIfOpen(true)}
              className="flex min-h-11 justify-center items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 whitespace-nowrap transition-colors"
            >
              <TrendingUp className="h-4 w-4 shrink-0" />{tr("Giả lập GPA")}
            </button>
            <button
              type="button"
              onClick={() => setSyncTimetableOpen(true)}
              className="flex min-h-11 justify-center items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap transition-colors"
            >
              <CalendarSync className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />{tr("Từ Lịch học")}
            </button>
            <button
              type="button"
              onClick={xuLyXuatBangDiem}
              disabled={dangXuatPDF || danhSach.length === 0}
              className="flex min-h-11 justify-center items-center gap-1.5 px-3.5 py-2 rounded-xl font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 text-sm whitespace-nowrap"
              title={tr("Xuất bảng điểm PDF")}
              aria-label={tr("Xuất bảng điểm ra file PDF")}
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{dangXuatPDF ? tr('Đang xuất...') : tr('Xuất PDF')}</span>
            </button>
            <div className="hidden md:block">
              <SplitActionButton
                mode="split"
                label={tr('Thêm môn')}
                icon={Plus}
                expanded={hienFormThem}
                menuAriaLabel={tr('Tùy chọn thêm môn học')}
                onPrimaryClick={moFormThem}
                buttonClassName="bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25 hover:from-blue-500 hover:to-indigo-500"
                menuItems={[
                  {
                    key: 'transcript',
                    label: tr('Nhập bảng điểm từ ảnh'),
                    icon: Camera,
                    iconClassName: 'text-indigo-600',
                    onClick: () => setTranscriptOpen(true),
                  },
                  {
                    key: 'file',
                    label: tr('Nhập từ file'),
                    icon: FileSpreadsheet,
                    iconClassName: 'text-emerald-600',
                    onClick: () => setCsvOpen((prev) => !prev),
                  },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Thanh tổng quan GPA + chọn thang điểm trường */}
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700/60 dark:bg-slate-800 lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                <Target className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">GPA {semester ? tr('học kỳ') : tr('tích lũy')}</p>
                <p className="mt-0.5 font-display text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white truncate">{gpaDisplayText}</p>
                {gpaScopeLabel && (
                  <p className="mt-0.5 text-xs font-medium text-amber-700 dark:text-amber-300">
                    {gpaScopeLabel}
                  </p>
                )}
                {((gradePrefs.displayMode === '4' && overview.gpa4 !== null) || (gradePrefs.displayMode !== '4' && overview.gpa4 !== null && overview.hasGrades)) && (
                  <p className="mt-0.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    {tr("Xếp loại:")} {tr(classifyGpa4(overview.gpa4))}
                  </p>
                )}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{tr("Tín chỉ đã có điểm")}</p>
              <p className="mt-0.5 font-display text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {overview.gradedCredits} / {overview.totalCredits} <span className="font-sans text-sm font-medium text-slate-500 dark:text-slate-400">TC</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {danhSach.length} {tr("môn học")}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{tr("Tình trạng môn")}</p>
              <p className="mt-0.5 font-display text-xl sm:text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {overview.passedCount} <span className="font-sans text-sm font-medium text-slate-500 dark:text-slate-400">{tr("đạt")}</span>
                {overview.riskCount > 0 && (
                  <span className="ml-1.5 text-sm font-semibold text-rose-600 dark:text-rose-400">
                    · {overview.riskCount} {tr("cần chú ý")}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-3 dark:border-slate-700 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
            <button
              type="button"
              onClick={() => setScaleModalOpen(true)}
              aria-label={tr("Quy đổi điểm")}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <span>{tr("Quy đổi điểm")}</span>
              <span className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                {tr(gradePrefs.scaleId === 'custom' ? 'Tùy chỉnh' : gradePrefs.scaleId === '9_level' ? '9 bậc' : gradePrefs.scaleId === '5_level' ? '5 bậc' : '8 bậc')}
              </span>
              <Settings className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            </button>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-600 dark:bg-slate-900">
              {[
                { id: '10', label: 'Thang 10' },
                { id: '4', label: 'Thang 4' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => updateGradePrefs({ displayMode: m.id })}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition-colors ${gradePrefs.displayMode === m.id ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'}`}
                >
                  {tr(m.label)}
                </button>
              ))}
            </div>
          </div>
        </div>

        {csvOpen && <ImportPanel kind="subjects" onImported={taiDuLieu} />}

        {/* Biểu đồ GPA theo kỳ */}
        {chartGpaTheoKy.length > 1 && (
          <Suspense fallback={null}>
            <SubjectGpaChart gpaTheoKy={chartGpaTheoKy} displayMode={gradePrefs.displayMode} />
          </Suspense>
        )}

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
        {loadError ? <DataLoadError message={loadError} onRetry={taiDuLieu} /> : dangTai && !hasLoaded ? (
          <PageSkeleton />
        ) : danhSach.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-center">
            <div className="w-16 h-16 bg-slate-50 dark:bg-slate-900/50 rounded-full flex items-center justify-center mb-4">
              <BookOpen className="w-8 h-8 text-slate-400" />
            </div>
            <h3 className="text-lg font-display font-semibold text-slate-800 dark:text-slate-200">{tr("Chưa có môn học nào")}</h3>
            <p className="text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              {tr("Bạn có thể chụp ảnh bảng điểm bằng AI, kéo môn từ Lịch học sang, hoặc tự thêm môn học đầu tiên.")}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setTranscriptOpen(true)}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 shadow-md shadow-indigo-500/20"
              >
                <Camera className="w-4 h-4" />{tr("Quét bảng điểm")}
              </button>
              <button
                type="button"
                onClick={() => setSyncTimetableOpen(true)}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <CalendarSync className="w-4 h-4 text-sky-600" />{tr("Lấy từ Lịch học")}
              </button>
              <button
                type="button"
                onClick={moFormThem}
                className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-md shadow-blue-500/25"
              >
                <Plus className="w-4 h-4" />{tr("Thêm môn học")}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-200">
                {tr('Danh sách môn học')} ({danhSach.length})
              </h2>
              <div
                role="group"
                aria-label={tr('Chế độ xem môn học')}
                className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs shadow-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {[
                  { id: 'compact', label: 'Gọn gàng' },
                  { id: 'detail', label: 'Chi tiết' },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={subjectViewMode === mode.id}
                    onClick={() => switchSubjectViewMode(mode.id)}
                    className={`min-h-9 rounded-lg px-3 py-1 font-semibold transition-colors ${
                      subjectViewMode === mode.id
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {tr(mode.label)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-start">
              {danhSach.map((mon) => {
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
              })}
            </div>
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
          onImported={() => { clearCache('dashboard_cache'); taiDuLieu(); }}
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
