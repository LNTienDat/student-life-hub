import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useEffect, useRef, useState } from 'react';
import api from '../services/api';
import { useCurrentSemester } from '../context/SemesterContext';
import { useSemester } from '../hooks/useSemester';

const headers = { subjects: ['ten', 'tinChi', 'hocKy'], timetable: ['tenMon', 'thu', 'gioBatDau', 'gioKetThuc', 'phongHoc', 'giangVien', 'hocKy'] };
export default function ImportPanel({ kind, onImported }) {
  useLanguage();
  const { currentSemester } = useCurrentSemester();
  const [semester] = useSemester();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [upload, setUpload] = useState(null);
  const [busy, setBusy] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [message, setMessage] = useState('');
  const fileRef = useRef(null);
  const version = useRef(0), controller = useRef(null), commitLock = useRef(false);
  useEffect(() => () => { version.current++; controller.current?.abort(); }, []);
  function toggle() {
    if (commitLock.current) return;
    version.current++; controller.current?.abort(); setBusy(false); setOpen(!open);
  }
  async function read(event) {
    const file = event.target.files[0]; event.target.value = '';
    const current = ++version.current;
    controller.current?.abort();
    const request = new AbortController(); controller.current = request;
    setPreview(null); setUpload(null); setMessage('');
    if (!file) return;
    if (file.size > 1024 * 1024 || !/\.(xlsx|csv)$/i.test(file.name)) { setMessage('Chọn tệp .xlsx hoặc .csv không quá 1 MB.'); return; }
    setBusy(true);
    try {
      const content = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); });
      const payload = { kind, filename: file.name, content };
      if (current !== version.current) return;
      const result = await api.post('/imports/preview', payload, { signal: request.signal });
      if (current !== version.current) return;
      setUpload(payload); setPreview(result.data);
    } catch (error) { if (current === version.current) setMessage(error.response?.data?.message || 'Không đọc được tệp. Kiểm tra định dạng và thử lại.'); }
    finally { if (current === version.current) setBusy(false); }
  }
  function template(withSummary = false) {
    const sem = semester || currentSemester || 'HK1 2026–2027';
    const cols = kind === 'subjects' && withSummary ? ['ten', 'tinChi', 'hocKy', 'diem10', 'diem4', 'diemChu'] : headers[kind];
    const sample = kind === 'subjects'
      ? (withSummary ? ['Nguyên lý hệ điều hành', '2', sem, '5.6', '2', 'C'] : ['Cơ sở dữ liệu', '3', sem])
      : ['Cơ sở dữ liệu', '2', '07:00', '09:00', 'A201', 'Nguyễn Văn An', sem];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + cols.join(',') + '\r\n' + sample.join(',')], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `${kind}${withSummary ? '-tong-ket' : ''}-mau.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function commit() {
    if (commitLock.current || busy || !upload) return;
    commitLock.current = true; setCommitting(true);
    setBusy(true); setMessage('');
    try {
      const { data } = await api.post('/imports/commit', upload);
      setPreview(null); setUpload(null); if (fileRef.current) fileRef.current.value = '';
      setMessage(`Đã nhập ${data.count} dòng; bỏ qua ${data.skipped} dòng đã có.`);
      onImported?.();
    } catch (error) { setMessage(error.response?.data?.message || 'Chưa nhập được. Vui lòng thử lại.'); if (error.response?.data?.preview) setPreview(error.response.data.preview); }
    finally { commitLock.current = false; setCommitting(false); setBusy(false); }
  }
  const invalid = preview?.rows.some((row) => row.errors.length);
  const count = preview?.rows.filter((row) => !row.errors.length && !row.skip).length || 0;
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
    <button type="button" disabled={committing} onClick={toggle} aria-expanded={open} className="font-semibold text-ink-600 dark:text-ink-300">{open ? tr('Ẩn nhập tệp') : tr('Nhập từ Excel / CSV')}</button>
    {open && <div className="mt-4 space-y-3">
      <p className="text-slate-500 dark:text-slate-400">{tr("Tối đa 500 dòng, 1 MB. Dùng đúng cột trong mẫu; Excel chỉ có một trang tính. Các dòng đã tồn tại sẽ được bỏ qua.")}</p>
      <div className="flex flex-wrap gap-3 items-center"><button type="button" onClick={() => template(false)} className="rounded-lg border px-3 py-2 dark:border-slate-600 dark:hover:bg-slate-700">{tr("Tải mẫu CSV")}</button>{kind === 'subjects' && <button type="button" onClick={() => template(true)} className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-200">{tr("Tải mẫu kèm điểm tổng kết")}</button>}<label className="min-w-0">{tr("Chọn tệp")}<input ref={fileRef} type="file" accept=".csv,.xlsx" disabled={busy} onChange={read} className="block mt-1 max-w-full"/></label></div>
      {busy && <p role="status">{tr("Đang xử lý…")}</p>}
      {message && <p role="status" className="text-slate-700 dark:text-slate-300">{tr(message)}</p>}
      {preview && <>
        <p>{preview.rows.length}{tr(" dòng · ")}{count}{tr(" dòng mới · ")}{preview.rows.filter((row) => row.skip).length}{tr(" đã có · ")}{preview.rows.filter((row) => row.errors.length).length}{tr(" dòng lỗi")}</p>
        <div className="max-h-80 overflow-auto rounded-xl border dark:border-slate-700"><table className="w-full text-left text-xs"><thead className="bg-slate-50 dark:bg-slate-900"><tr><th className="p-2">{tr("Dòng")}</th>{preview.columns.map((name) => <th key={name} className="p-2">{name}</th>)}<th className="p-2">{tr("Kiểm tra")}</th></tr></thead><tbody>{preview.rows.map((row) => <tr key={row.line} className="border-t dark:border-slate-700"><td className="p-2">{row.line}</td>{preview.columns.map((name) => <td key={name} className="p-2 max-w-48 break-words">{String(row.data[name] ?? '')}</td>)}<td className={`p-2 min-w-40 ${row.errors.length ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-300'}`}>{row.errors.join(' ') || (row.skip ? tr('Đã có · bỏ qua') : tr('Hợp lệ'))}</td></tr>)}</tbody></table></div>
        {invalid && <p role="alert" className="text-rose-600 dark:text-rose-400">{tr("Sửa các dòng lỗi trong tệp rồi chọn lại. Chưa có dữ liệu nào được lưu.")}</p>}
        <button type="button" disabled={busy || invalid || !count} onClick={commit} className="rounded-xl bg-ink-600 px-4 py-2 text-white disabled:opacity-50">{tr("Xác nhận nhập ")}{count}{tr(" dòng")}</button>
      </>}
    </div>}
  </section>;
}
