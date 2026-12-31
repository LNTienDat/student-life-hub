import { creationId } from '../../utils/creationRequest';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import ModalDialog from '../../components/ModalDialog';
import useLanguage from '../../hooks/useLanguage';
import { t as tr } from '../../i18n/language';
import { normalizeSemester } from '../../utils/semester';

function stripExamPrefix(title) {
  return String(title || '').replace(/^Thi\s*[·:-]\s*/i, '').trim();
}

export default function ExamModal({
  open,
  initialExam = null,
  subjects = [],
  defaultSemester = '',
  defaultDate = '',
  saving = false,
  onClose,
  onSave,
  onDelete,
}) {
  useLanguage();
  const [requestId] = useState(creationId);
  const [subjectId, setSubjectId] = useState(initialExam?.idMonHoc ?? null);
  const [monThi, setMonThi] = useState(() => stripExamPrefix(initialExam?.tieuDe || ''));
  const [ngayThi, setNgayThi] = useState(() => initialExam?.ngayThi || defaultDate || '');
  const [gioThi, setGioThi] = useState(() => initialExam?.gioThi || '08:00');
  const [gioKetThuc, setGioKetThuc] = useState(() => initialExam?.examEndTime || '');
  const [phongThi, setPhongThi] = useState(() => initialExam?.phongHoc || '');
  const [error, setError] = useState('');

  if (!open) return null;

  const isEditing = Boolean(initialExam?.id);
  const subjectNames = [...new Set((subjects || []).map((m) => String(m?.ten || '').trim()).filter(Boolean))];

  function handleSubmit(e) {
    e.preventDefault();
    const cleanName = stripExamPrefix(monThi);
    if (!cleanName) {
      setError('Nhập tên môn thi.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ngayThi)) {
      setError('Chọn ngày thi hợp lệ.');
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(gioThi)) {
      setError('Nhập giờ thi hợp lệ.');
      return;
    }
    if (gioKetThuc && gioKetThuc <= gioThi) {
      setError('Giờ kết thúc phải sau giờ bắt đầu.');
      return;
    }
    const matchedSubject = subjects.find(m => m.id === subjectId);
    const resolvedHocKy = normalizeSemester(
      matchedSubject?.hocKy || initialExam?.hocKy || initialExam?.meta?.hocKy || defaultSemester || ''
    );
    onSave?.({
      id: initialExam?.id || null,
      tieuDe: cleanName,
      ngayThi,
      gioThi,
      gioKetThuc: gioKetThuc || '',
      phongThi: phongThi.trim().slice(0, 60),
      hocKy: resolvedHocKy.slice(0, 100),
      idMonHoc: subjectId,
      requestId,
      existingMeta: initialExam?.meta || null,
    });
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      busy={saving}
      protectUnsaved
      title={isEditing ? 'Cập nhật lịch thi' : 'Thêm lịch thi'}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="exam-subject" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
            {tr('Môn thi')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
          </label>
          <input
            id="exam-subject"
            type="text"
            list="exam-subject-list"
            maxLength={100}
            required
            value={monThi}
            onChange={(e) => { const name = e.target.value;
              setMonThi(name);
              const matches = subjects.filter(m => m.ten.trim().toLowerCase() === name.trim().toLowerCase());
              setSubjectId(matches.length === 1 ? matches[0].id : null);
              setError(''); }}
            placeholder={tr('Chọn môn trong kỳ hoặc gõ tên môn thi')}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
          />
          <label className="mt-3 block text-sm">{tr('Liên kết môn học')}
            <select className="mt-1 block w-full rounded-xl border p-2 dark:bg-slate-900" value={subjectId ?? ''}
              onChange={e => {
                const subject = subjects.find(m => String(m.id) === e.target.value);
                setSubjectId(subject?.id ?? null);
                if (subject) setMonThi(subject.ten);
              }}>
              <option value="">{tr('Không liên kết')}</option>
              {subjectId && !subjects.some(m => m.id === subjectId) && <option value={subjectId}>{monThi} · {initialExam?.hocKy || subjectId}</option>}
              {subjects.map(m => <option key={m.id} value={m.id}>{m.ten} · {m.hocKy} (#{m.id})</option>)}
            </select>
          </label>
          {subjectNames.length > 0 && (
            <datalist id="exam-subject-list">
              {subjectNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="exam-date" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Ngày thi')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
            </label>
            <input
              id="exam-date"
              type="date"
              required
              value={ngayThi}
              onChange={(e) => { setNgayThi(e.target.value); setError(''); }}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
            />
          </div>

          <div className="col-span-1">
            <label htmlFor="exam-start-time" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Giờ thi')}<span aria-hidden="true" className="ml-0.5 text-rose-500 after:content-['*']" />
            </label>
            <input
              id="exam-start-time"
              type="time"
              required
              value={gioThi}
              onChange={(e) => { setGioThi(e.target.value); setError(''); }}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
            />
          </div>

          <div className="col-span-1">
            <label htmlFor="exam-end-time" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
              {tr('Giờ kết thúc')}
            </label>
            <input
              id="exam-end-time"
              type="time"
              value={gioKetThuc}
              onChange={(e) => { setGioKetThuc(e.target.value); setError(''); }}
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label htmlFor="exam-room" className="mb-1.5 block text-sm font-medium text-slate-600 dark:text-slate-300">
            {tr('Phòng thi')}
          </label>
          <input
            id="exam-room"
            type="text"
            maxLength={60}
            value={phongThi}
            onChange={(e) => setPhongThi(e.target.value)}
            placeholder={tr('Ví dụ: B203')}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/30 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
          />
        </div>

        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{tr(error)}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {isEditing && typeof onDelete === 'function' ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => onDelete(initialExam)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300 dark:hover:bg-rose-950/30"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Hủy lịch thi')}</span>
            </button>
          ) : <span />}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-10 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {saving ? tr('Đang lưu…') : isEditing ? tr('Lưu thay đổi') : tr('Lưu lịch thi')}
            </button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
