import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';
import { useState } from 'react';
import ModalDialog from '../../components/ModalDialog';
import timetableService from '../../services/timetableService';
import { CAC_THU, gioSangPhut } from './timetableUtils';

const fieldClass = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-white';

export default function TimetableAdjustmentModal({ item, onClose, onSaved }) {
  useLanguage();
  const base = item.baseItem || item;
  const [tab, setTab] = useState('single'); // 'single' | 'weekly'

  // Tab 1: Điều chỉnh 1 buổi
  const [kind, setKind] = useState('nghi');
  const [date, setDate] = useState(item.ngayGoc || item.ngayHoc || '');
  const [start, setStart] = useState(item.gioBatDau || '07:00');
  const [end, setEnd] = useState(item.gioKetThuc || '09:00');
  const [room, setRoom] = useState(item.phongHoc || '');
  const [teacher, setTeacher] = useState(item.giangVien || '');

  // Tab 2: Sửa lịch lặp hằng tuần
  const [hocKy, setHocKy] = useState(base.hocKy || '');
  const [tenMon, setTenMon] = useState(base.tenMon || '');
  const [thu, setThu] = useState(base.thu || 2);
  const [weeklyStart, setWeeklyStart] = useState(base.gioBatDau || '07:00');
  const [weeklyEnd, setWeeklyEnd] = useState(base.gioKetThuc || '09:00');
  const [weeklyRoom, setWeeklyRoom] = useState(base.phongHoc || '');
  const [weeklyTeacher, setWeeklyTeacher] = useState(base.giangVien || '');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submitSingle(e) {
    e.preventDefault();
    if (busy) return;
    if (kind === 'doi' && gioSangPhut(end) <= gioSangPhut(start)) {
      setError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await timetableService.datDieuChinh(item.id, {
        ngayGoc: item.ngayGoc,
        loai: kind,
        ngayMoi: date,
        gioBatDau: start,
        gioKetThuc: end,
        phongHoc: room,
        giangVien: teacher,
      });
      onSaved();
      onClose();
    } catch (failure) {
      setError(failure.response?.data?.message || 'Chưa điều chỉnh được buổi học.');
    } finally {
      setBusy(false);
    }
  }

  async function submitWeekly(e) {
    e.preventDefault();
    if (busy) return;
    if (gioSangPhut(weeklyEnd) <= gioSangPhut(weeklyStart)) {
      setError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await timetableService.suaBuoiHoc(base.id, {
        tenMon,
        thu: Number(thu),
        gioBatDau: weeklyStart,
        gioKetThuc: weeklyEnd,
        phongHoc: weeklyRoom,
        giangVien: weeklyTeacher,
        hocKy,
      });
      onSaved();
      onClose();
    } catch (failure) {
      setError(failure.response?.data?.message || 'Chưa cập nhật được lịch hằng tuần.');
    } finally {
      setBusy(false);
    }
  }

  const ngayFormatted = item.ngayGoc ? item.ngayGoc.split('-').reverse().join('/') : '';

  return (
    <ModalDialog open wide title={tr('Chỉnh sửa buổi học')} busy={busy} onClose={() => { if (!busy) onClose(); }}>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
        <strong className="text-slate-700 dark:text-slate-200">{item.tenMon}</strong>
        {ngayFormatted ? ` · ${ngayFormatted}` : ''}
      </p>

      <div role="tablist" aria-label={tr('Phạm vi chỉnh sửa')} className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900/60">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'single'}
          disabled={busy}
          onClick={() => { setTab('single'); setError(''); }}
          className={`min-h-10 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            tab === 'single'
              ? 'bg-white text-sky-700 shadow-sm dark:bg-slate-800 dark:text-sky-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {tr('Chỉ buổi này')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'weekly'}
          disabled={busy}
          onClick={() => { setTab('weekly'); setError(''); }}
          className={`min-h-10 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            tab === 'weekly'
              ? 'bg-white text-sky-700 shadow-sm dark:bg-slate-800 dark:text-sky-300'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {tr('Tất cả các tuần')}
        </button>
      </div>

      {tab === 'single' ? (
        <form onSubmit={submitSingle} className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Chỉ áp dụng cho ngày này; lịch hằng tuần được giữ nguyên.')}
          </p>
          <fieldset disabled={busy} className="space-y-3">
            <label className="block text-sm dark:text-white">
              {tr('Thay đổi')}
              <select aria-label={tr('Thay đổi')} value={kind} onChange={(e) => setKind(e.target.value)} className={fieldClass}>
                <option value="nghi">{tr('Nghỉ buổi này')}</option>
                <option value="doi">{tr('Đổi ngày, giờ hoặc phòng')}</option>
              </select>
            </label>
            {kind === 'doi' && (
              <>
                <label className="block text-sm dark:text-white">
                  {tr('Ngày học mới')}
                  <input type="date" min="1000-01-01" max="9999-12-31" required value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm dark:text-white">
                    {tr('Bắt đầu')}
                    <input type="time" required value={start} onChange={(e) => setStart(e.target.value)} className={fieldClass} />
                  </label>
                  <label className="text-sm dark:text-white">
                    {tr('Kết thúc')}
                    <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} className={fieldClass} />
                  </label>
                </div>
                <label className="block text-sm dark:text-white">
                  {tr('Phòng học')}
                  <input maxLength={50} value={room} onChange={(e) => setRoom(e.target.value)} className={fieldClass} />
                </label>
                <label className="block text-sm dark:text-white">
                  {tr('Giảng viên')}
                  <input maxLength={100} value={teacher} onChange={(e) => setTeacher(e.target.value)} className={fieldClass} />
                </label>
              </>
            )}
          </fieldset>
          {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{tr(error)}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="min-h-11 px-3 text-slate-500">{tr('Hủy')}</button>
            <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-ink-600 px-4 font-semibold text-white">
              {busy ? tr('Đang lưu…') : tr('Lưu điều chỉnh')}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={submitWeekly} className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Cập nhật lịch lặp hằng tuần cho toàn bộ các tuần trong học kỳ.')}
          </p>
          <fieldset disabled={busy} className="space-y-3">
            <label className="block text-sm dark:text-white">
              {tr('Học kỳ')}
              <input maxLength={100} value={hocKy} onChange={(e) => setHocKy(e.target.value)} className={fieldClass} />
            </label>
            <label className="block text-sm dark:text-white">
              {tr('Tên môn học')}
              <input maxLength={100} required value={tenMon} onChange={(e) => setTenMon(e.target.value)} className={fieldClass} />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="text-sm dark:text-white">
                {tr('Thứ')}
                <select value={thu} onChange={(e) => setThu(Number(e.target.value))} className={fieldClass}>
                  {CAC_THU.map((t) => (
                    <option key={t.gia} value={t.gia}>{tr(t.ten)}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm dark:text-white">
                {tr('Giờ bắt đầu')}
                <input type="time" required value={weeklyStart} onChange={(e) => setWeeklyStart(e.target.value)} className={fieldClass} />
              </label>
              <label className="text-sm dark:text-white">
                {tr('Giờ kết thúc')}
                <input type="time" required value={weeklyEnd} onChange={(e) => setWeeklyEnd(e.target.value)} className={fieldClass} />
              </label>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-sm dark:text-white">
                {tr('Phòng học')}
                <input maxLength={50} value={weeklyRoom} onChange={(e) => setWeeklyRoom(e.target.value)} className={fieldClass} />
              </label>
              <label className="text-sm dark:text-white">
                {tr('Giảng viên')}
                <input maxLength={100} value={weeklyTeacher} onChange={(e) => setWeeklyTeacher(e.target.value)} className={fieldClass} />
              </label>
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{tr(error)}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="min-h-11 px-3 text-slate-500">{tr('Hủy')}</button>
            <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-ink-600 px-4 font-semibold text-white">
              {busy ? tr('Đang lưu…') : tr('Lưu lịch hằng tuần')}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
