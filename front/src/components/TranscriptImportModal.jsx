import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Plus, Sparkles, Trash2 } from 'lucide-react';
import ModalDialog from './ModalDialog';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import { fetchVisionOcrStatus, scanTranscriptWithAI } from '../services/visionOcr';
import academicService from '../services/academicService';
import { SUMMARY_LETTER_OPTIONS, validateSummaryInputs } from '../utils/gradeScale';
import { useToast } from '../context/ToastContext';

import { normalizeSemester } from '../utils/semester';

const rowStatus = { created: 'Tạo mới', filled: 'Bổ sung điểm còn thiếu', replaced: 'Thay thế điểm', unchanged: 'Giữ nguyên điểm hiện có', duplicate: 'Trùng trong lô, chỉ xử lý dòng đầu' };

function normalizeKey(ten, hocKy) {
  return `${String(ten || '').trim().normalize('NFC').replace(/\s+/g, ' ').toLocaleLowerCase('vi')}::${normalizeSemester(hocKy).normalize('NFC').toLocaleLowerCase('vi')}`;
}

export default function TranscriptImportModal({
  open,
  onClose,
  defaultSemester = '',
  scaleId = '9_level',
  customTiers = null,
  existingSubjects = [],
  onImported,
}) {
  useLanguage();
  const { hienToast } = useToast();
  const fileRef = useRef(null);
  const cameraRef = useRef(null);
  const abortRef = useRef(null);
  const imageUrlRef = useRef('');

  const [allSubjects, setAllSubjects] = useState(null);
  useEffect(() => {
    if (!open) return;
    let active = true;
    academicService.layDanhSachMonHoc('').then(({ data }) => {
      if (active) setAllSubjects(data.monHocs || []);
    }).catch(() => { if (active) setAllSubjects(null); });
    return () => { active = false; };
  }, [open]);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [allowAI, setAllowAI] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [rows, setRows] = useState([]);
  const [saveResult, setSaveResult] = useState(null);
  const [customSemester, setCustomSemester] = useState(null);
  const fallbackSemester = customSemester ?? defaultSemester;

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetchVisionOcrStatus()
      .then((res) => { if (active) setAiAvailable(Boolean(res?.aiSanSang)); })
      .catch(() => { if (active) setAiAvailable(false); });
    return () => { active = false; };
  }, [open]);

  useEffect(() => () => {
    abortRef.current?.abort();
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
  }, []);

  function resetAndClose() {
    if (saving) return;
    abortRef.current?.abort();
    if (imageUrlRef.current) { URL.revokeObjectURL(imageUrlRef.current); imageUrlRef.current = ''; }
    setBusy(false);
    setError('');
    setAllowAI(false);
    setImagePreview('');
    setRows([]);
    setSaveResult(null);
    setCustomSemester(null);
    onClose?.();
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!allowAI) {
      setError('Vui lòng xác nhận đồng ý gửi ảnh đến Google Gemini trước khi quét.');
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    if (imageUrlRef.current) URL.revokeObjectURL(imageUrlRef.current);
    const nextUrl = URL.createObjectURL(file);
    imageUrlRef.current = nextUrl;
    setImagePreview(nextUrl);
    setBusy(true);
    setError('');
    try {
      const result = await scanTranscriptWithAI(file, { signal: controller.signal });
      const sem = (fallbackSemester || defaultSemester || '').trim();
      const prepared = (result.rows || []).map((r) => ({
        ...r,
        hocKy: r.hocKy || sem,
        diems: [],
        nguonDiem: 'tong_ket',
        replaceSummary: false,
      }));
      setSaveResult(null);
      setRows(prepared);
      if (!prepared.length) {
        setError('AI chưa thấy dòng môn học/điểm nào rõ ràng trong ảnh này. Bạn hãy thử ảnh sắc nét hơn.');
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err?.response?.data?.message || err?.message || 'Chưa đọc được ảnh bảng điểm.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  }

  function updateRow(id, patch) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function addManualSummaryRow() {
    const sem = (fallbackSemester || defaultSemester || '').trim();
    setSaveResult(null);
    setRows((prev) => [
      ...prev,
      {
        id: globalThis.crypto?.randomUUID ? crypto.randomUUID() : `tr-manual-${Date.now()}-${prev.length}`,
        selected: true,
        ten: '',
        tinChi: 3,
        tinChiMacDinh: false,
        hocKy: sem,
        mode: 'tong_ket',
        nguonDiem: 'tong_ket',
        replaceSummary: false,
        tongKetDiem10: '',
        tongKetDiem4: '',
        tongKetDiemChu: '',
        diems: [],
      },
    ]);
    setError('');
  }

  function removeRow(id) {
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  const existingSet = new Set((allSubjects ?? existingSubjects).map((m) => normalizeKey(m.ten, m.hocKy)));
  const selectedRows = rows.filter((r) => r.selected);

  function rowHasSummary(r) {
    return (
      String(r.tongKetDiem10 ?? '').trim() !== '' ||
      String(r.tongKetDiem4 ?? '').trim() !== '' ||
      String(r.tongKetDiemChu ?? '').trim() !== ''
    );
  }

  function validateTranscriptRow(row) {
    const courseName = row.ten?.trim() || tr('Môn chưa đặt tên');
    const errorForCourse = (message) => `${tr('Môn')} “${courseName}” — ${tr(message)}`;
    const name = row.ten?.trim() || '';
    const hocKy = (row.hocKy || fallbackSemester)?.trim() || '';
    const credits = Number(row.tinChi);
    if (!name || name.length > 100) return errorForCourse('Tên môn cần có từ 1–100 ký tự.');
    if (!hocKy || hocKy.length > 100) return errorForCourse('Học kỳ cần có từ 1–100 ký tự.');
    if (!Number.isInteger(credits) || credits < 1 || credits > 20) return errorForCourse('Tín chỉ phải là số nguyên từ 1–20.');
    if (!rowHasSummary(row)) return errorForCourse('Nhập ít nhất một điểm tổng kết hợp lệ.');
    const gradeCheck = validateSummaryInputs(
      { diem10: row.tongKetDiem10, diem4: row.tongKetDiem4, diemChu: row.tongKetDiemChu }
    );
    return gradeCheck.valid ? '' : errorForCourse(gradeCheck.error);
  }

  function formatRowPreview(r) {
    const sem = (r.hocKy || fallbackSemester || '').trim() || tr('Chưa rõ kỳ');
    const name = r.ten?.trim() || tr('Môn chưa đặt tên');
    const hasSum = rowHasSummary(r);
    const parts = [];
    if (hasSum) {
      if (String(r.tongKetDiem10 ?? '').trim() !== '') parts.push(tr('Tổng kết {0}', `${r.tongKetDiem10}/10`));
      else if (String(r.tongKetDiem4 ?? '').trim() !== '') parts.push(tr('Tổng kết {0}', `${r.tongKetDiem4}/4`));
      else if (String(r.tongKetDiemChu ?? '').trim() !== '') parts.push(tr('Tổng kết {0}', r.tongKetDiemChu));
    }
    const gradeDesc = parts.length ? parts.join(' · ') : tr('Thiếu điểm');
    return `${name} · ${sem} · ${gradeDesc}`;
  }

  const hasInvalidSelected = selectedRows.some((row) => Boolean(validateTranscriptRow(row)));

  function formatSaveMessage(data) {
    const parts = [];
    if (data.summarySubjects > 0) parts.push(tr('Đã lưu điểm tổng kết cho {0} môn', data.summarySubjects));
    if (data.createdGrades > 0) parts.push(tr('Đã thêm {0} cột điểm', data.createdGrades));
    if (data.skippedGrades > 0) parts.push(tr('{0} cột bỏ qua', data.skippedGrades));
    if (!parts.length && data.createdSubjects > 0) parts.push(tr('Đã thêm {0} môn học', data.createdSubjects));
    return parts.join(' · ') || tr('Không có thay đổi. Để thay điểm đã có, hãy quay lại và chọn thay thế.');
  }

  async function handleSave() {
    if (saving || busy || !selectedRows.length || hasInvalidSelected) return;
    setSaving(true);
    setError('');
    try {
      const payload = selectedRows.map((r) => {
        const hasSum = rowHasSummary(r);
        const check = hasSum
          ? validateSummaryInputs(
              { diem10: r.tongKetDiem10, diem4: r.tongKetDiem4, diemChu: r.tongKetDiemChu }
            )
          : { tongKetDiem10: null, tongKetDiem4: null, tongKetDiemChu: null };
        return {
          ten: r.ten.trim(),
          tinChi: Number(r.tinChi),
          hocKy: (r.hocKy || fallbackSemester).trim(),
          ...(hasSum ? {
            tongKetDiem10: check.tongKetDiem10,
            tongKetDiem4: check.tongKetDiem4,
            tongKetDiemChu: check.tongKetDiemChu,
          } : {}),
          nguonDiem: 'tong_ket',
          gradeScale: scaleId,
          ...(scaleId === 'custom' ? { customGradeTiers: customTiers } : {}),
          replaceSummary: Boolean(r.replaceSummary),
          diems: [],
        };
      });
      const { data } = await academicService.nhapHangLoat(payload);
      const semesters = data.semesters ?? [...new Set(payload.map(item => item.hocKy))];
      const summaryMsg = formatSaveMessage(data);
      const changed = Boolean(data.createdSubjects || data.updatedSubjects || data.createdGrades);
      hienToast(changed ? 'success' : 'info', summaryMsg);
      setSaveResult({
        changed,
        rowResults: (data.rowResults || []).map(item => ({ ...item, row: rows.indexOf(selectedRows[item.row - 1]) + 1 })),
        message: summaryMsg,
        skippedDetails: Array.isArray(data.skippedDetails) ? data.skippedDetails : [],
        semesters,
      });
      if (changed) onImported?.({ semesters });
    } catch (err) {
      setError(err?.response?.data?.message || 'Chưa lưu được bảng điểm. Hãy kiểm tra lại dữ liệu.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog open={open} onClose={resetAndClose} busy={saving} showCloseButton={!(rows.length > 0 && !saveResult)} wide title="Quét bảng điểm từ ảnh">
      <div className="space-y-4 text-sm">
        {aiAvailable ? (
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs font-medium text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/30 dark:text-indigo-200">
            <input
              type="checkbox"
              checked={allowAI}
              onChange={(e) => { setAllowAI(e.target.checked); setError(''); }}
              disabled={busy || saving}
              className="h-4 w-4 shrink-0 accent-indigo-600"
            />
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr("Tôi đồng ý gửi ảnh đến Google Gemini để đọc điểm")}</span>
          </label>
        ) : (
          <p role="alert" className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {tr("Quét ảnh bằng AI chưa được bật trên máy chủ. Bạn vẫn có thể thêm môn từ Lịch học, nhập tệp hoặc nhập nhiều dòng bên dưới.")}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
            {tr("Học kỳ mặc định")}
            <input
              type="text"
              value={fallbackSemester}
              onChange={(e) => setCustomSemester(e.target.value)}
              placeholder="VD: HK1 2025-2026"
              disabled={busy || saving}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
            />
          </label>
          <button
            type="button"
            disabled={busy || saving || !aiAvailable || !allowAI}
            onClick={() => fileRef.current?.click()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
          >
            <ImagePlus className="h-4 w-4 shrink-0" />{tr("Chọn ảnh")}
          </button>
          <button
            type="button"
            disabled={busy || saving || !aiAvailable || !allowAI}
            onClick={() => cameraRef.current?.click()}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-white whitespace-nowrap"
          >
            <Camera className="h-4 w-4 shrink-0" />{tr("Chụp ảnh")}
          </button>
          <button
            type="button"
            disabled={busy || saving}
            onClick={addManualSummaryRow}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 whitespace-nowrap"
          >
            <Plus className="h-4 w-4 shrink-0" />{tr("Nhập nhiều dòng")}
          </button>
        </div>

        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFileChange} className="sr-only" />
        <input ref={cameraRef} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" onChange={handleFileChange} className="sr-only" />

        {busy && (
          <div role="status" className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 text-center text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/20 dark:text-indigo-200">
            {tr("Đang phân tích bảng điểm bằng AI… Vui lòng đợi vài giây.")}
          </div>
        )}

        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{tr(error)}</p>}

        {imagePreview && (
          <details className="text-xs">
            <summary className="cursor-pointer py-1 font-medium text-indigo-600 dark:text-indigo-300">{tr("Xem ảnh bảng điểm đã chọn")}</summary>
            <img src={imagePreview} alt={tr("Ảnh bảng điểm")} className="mt-2 max-h-64 rounded-xl border object-contain" />
          </details>
        )}

        {saveResult && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-sm font-semibold">{saveResult.message}</strong>
              <button
                type="button"
                onClick={() => {
                  const targetSem = saveResult.semesters?.[0] || '';
                  onImported?.({ semesters: saveResult.semesters || [], switchToSemester: targetSem });
                  resetAndClose();
                }}
                className="inline-flex min-h-9 items-center rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                {tr(saveResult.changed ? 'Xem môn vừa lưu' : 'Xem danh sách môn')}
              </button>
            </div>
            <ul className="max-h-48 overflow-y-auto space-y-1">
              {saveResult.rowResults.map(r => <li key={r.row}>{r.row}. {r.ten} · {r.hocKy} — {tr(rowStatus[r.status])}</li>)}
            </ul>
            {!saveResult.changed && <button type="button" className="underline" onClick={() => setSaveResult(null)}>{tr('Quay lại kiểm tra')}</button>}
            {saveResult.skippedDetails?.length > 0 && (
              <details className="pt-1">
                <summary className="cursor-pointer font-medium text-amber-800 dark:text-amber-300">
                  {tr('Xem {0} cột điểm đã bỏ qua', saveResult.skippedDetails.length)}
                </summary>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-slate-700 dark:text-slate-300">
                  {saveResult.skippedDetails.map((item, idx) => (
                    <li key={idx}>
                      <strong>{item.tenMon}</strong> · {item.loaiDanhGia}: {tr(item.lyDo)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}

        {rows.length > 0 && !saveResult && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>{tr("Đã nhận diện")} <strong>{rows.length}</strong> {tr("môn · Đang chọn")} <strong>{selectedRows.length}</strong> {tr("môn")}</span>
              <span>{tr('Kiểm tra điểm tổng kết trước khi lưu.')}</span>
            </div>

            <div className="max-h-[45dvh] space-y-3 overflow-y-auto pr-1">
              {rows.map((row) => {
                const effSemester = row.hocKy || fallbackSemester;
                const isExisting = existingSet.has(normalizeKey(row.ten, effSemester));
                const rowGradeCheck = validateSummaryInputs(
                  { diem10: row.tongKetDiem10, diem4: row.tongKetDiem4, diemChu: row.tongKetDiemChu }
                );
                const rowError = row.selected ? validateTranscriptRow(row) : '';
                const hasSum = rowHasSummary(row);
                const missingScore = !hasSum;
                return (
                  <div key={row.id} className={`rounded-xl border p-3 space-y-2.5 ${row.selected ? 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900/40' : 'border-slate-200/60 bg-slate-50/50 opacity-60 dark:border-slate-800'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {formatRowPreview(row)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {missingScore && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            {tr('Thiếu điểm')}
                          </span>
                        )}
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${isExisting ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'}`}>
                          {isExisting ? tr('Cập nhật môn') : allSubjects ? tr('Môn mới') : tr('Chưa đối chiếu')}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                        aria-label={tr("Chọn môn ") + row.ten}
                        className="h-4 w-4 accent-indigo-600 rounded"
                      />
                      <input
                        type="text"
                        maxLength={100}
                        value={row.ten}
                        onChange={(e) => updateRow(row.id, { ten: e.target.value })}
                        placeholder={tr("Tên môn học")}
                        className="min-w-[160px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-medium dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={row.tinChi}
                        onChange={(e) => updateRow(row.id, { tinChi: e.target.value })}
                        title={row.tinChiMacDinh ? tr('Ảnh không ghi tín chỉ — tạm đặt 3, hãy chỉnh lại nếu khác') : tr('Số tín chỉ')}
                        className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <input
                        type="text"
                        maxLength={100}
                        value={row.hocKy}
                        onChange={(e) => updateRow(row.id, { hocKy: e.target.value })}
                        placeholder={fallbackSemester || 'HK1 2025-2026'}
                        className="w-32 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button type="button" onClick={() => removeRow(row.id)} aria-label={tr("Bỏ môn này")} className="p-1.5 text-slate-400 hover:text-rose-500">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 pl-6 text-xs sm:grid-cols-3">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Điểm hệ 10')}</span>
                        <input
                            type="text"
                            value={row.tongKetDiem10 ?? ''}
                            onChange={(e) => updateRow(row.id, { tongKetDiem10: e.target.value })}
                            placeholder="0–10"
                            aria-label={`${tr('Điểm hệ 10')} ${row.ten}`}
                            aria-invalid={rowGradeCheck.invalidFields?.includes('diem10') || undefined}
                            className={`w-full rounded-lg border px-2 py-1 dark:bg-slate-800 dark:text-white ${rowGradeCheck.invalidFields?.includes('diem10') ? 'border-rose-500 bg-rose-50 dark:border-rose-400' : 'border-slate-200 bg-slate-50 dark:border-slate-700'}`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Điểm hệ 4')}</span>
                          <input
                            type="text"
                            value={row.tongKetDiem4 ?? ''}
                            onChange={(e) => updateRow(row.id, { tongKetDiem4: e.target.value })}
                            placeholder="0–4"
                            aria-label={`${tr('Điểm hệ 4')} ${row.ten}`}
                            aria-invalid={rowGradeCheck.invalidFields?.includes('diem4') || undefined}
                            className={`w-full rounded-lg border px-2 py-1 dark:bg-slate-800 dark:text-white ${rowGradeCheck.invalidFields?.includes('diem4') ? 'border-rose-500 bg-rose-50 dark:border-rose-400' : 'border-slate-200 bg-slate-50 dark:border-slate-700'}`}
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">{tr('Điểm chữ')}</span>
                          <input
                            type="text"
                            list="import-summary-letters"
                            maxLength={4}
                            value={row.tongKetDiemChu ?? ''}
                            onChange={(e) => updateRow(row.id, { tongKetDiemChu: e.target.value.toUpperCase() })}
                            placeholder="A+, B+, C+..."
                            aria-label={`${tr('Điểm chữ')} ${row.ten}`}
                            aria-invalid={rowGradeCheck.invalidFields?.includes('diemChu') || undefined}
                            className={`w-full rounded-lg border px-2 py-1 uppercase dark:bg-slate-800 dark:text-white ${rowGradeCheck.invalidFields?.includes('diemChu') ? 'border-rose-500 bg-rose-50 dark:border-rose-400' : 'border-slate-200 bg-slate-50 dark:border-slate-700'}`}
                          />
                        </label>
                    </div>
                    {rowError && (
                      <p role="alert" className="ml-6 text-xs text-rose-600 dark:text-rose-300">{rowError}</p>
                    )}

                    {isExisting && (
                      <label className="ml-6 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                        <input
                          type="checkbox"
                          checked={Boolean(row.replaceSummary)}
                          onChange={(e) => updateRow(row.id, { replaceSummary: e.target.checked })}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
                        />
                        <span>{tr('Thay thế toàn bộ điểm tổng kết đã lưu của môn này')}</span>
                      </label>
                    )}


                  </div>
                );
              })}
            </div>

            <datalist id="import-summary-letters">
              {SUMMARY_LETTER_OPTIONS.map((opt) => <option key={opt} value={opt} />)}
            </datalist>

            <button
              type="button"
              onClick={addManualSummaryRow}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-300"
            >
              <Plus className="h-3.5 w-3.5" />{tr("Thêm dòng tổng kết mới")}
            </button>

            {hasInvalidSelected && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-300">
                {tr("Sửa các ô được báo lỗi hoặc bỏ chọn dòng đó trước khi lưu.")}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button type="button" disabled={saving} onClick={resetAndClose} className="min-h-11 rounded-xl px-4 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700">
                {tr("Hủy bỏ")}
              </button>
              <button
                type="button"
                disabled={saving || busy || !selectedRows.length || hasInvalidSelected}
                onClick={handleSave}
                className="min-h-11 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? tr('Đang lưu…') : tr("Lưu {0} môn học", selectedRows.length)}
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalDialog>
  );
}
