import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, FileArchive, ExternalLink, AlertTriangle, RefreshCw } from 'lucide-react';
import useLanguage from '../../hooks/useLanguage';
import { t as tr } from '../../i18n/language';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import academicService from '../../services/academicService';
import financeService from '../../services/financeService';
import timetableService from '../../services/timetableService';
import deadlineService from '../../services/deadlineService';
import { loadGradePrefs } from '../../utils/gradeScale';
import { decodeDeadlineMeta } from '../../utils/deadlineMeta';
import { downloadIcs, timetableToIcs } from '../../utils/icsExport';
import { vietnamDate } from '../thoikhoabieu/weekUtils';

function triggerBlobDownload(filename, content, mimeType) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(val) {
  const s = String(val ?? '').replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export default function ProfileExportCard() {
  useLanguage();
  const { hienToast } = useToast();
  const [busyKey, setBusyKey] = useState('');
  const [docExportIssue, setDocExportIssue] = useState(null);

  async function runExport(key, fn) {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await fn();
    } catch (err) {
      hienToast('error', err?.response?.data?.message || err?.message || 'Chưa xuất được dữ liệu. Hãy thử lại.');
    } finally {
      setBusyKey('');
    }
  }

  async function exportGradesPdf() {
    const prefs = loadGradePrefs();
    const apiScale = prefs.scaleId === 'custom' ? '8_level' : prefs.scaleId;
    const res = await academicService.xuatBangDiemPDF('', apiScale);
    triggerBlobDownload('bang-diem-lifehub.pdf', new Blob([res.data], { type: 'application/pdf' }));
    hienToast('success', 'Đã tải bảng điểm PDF.');
  }

  async function exportFinanceExcel() {
    const today = vietnamDate();
    const [year, month] = today.split('-').map(Number);
    const res = await financeService.xuatBaoCaoExcel(month, year);
    triggerBlobDownload(`bao-cao-tai-chinh-${month}-${year}.xlsx`, new Blob([res.data]));
    hienToast('success', `Đã tải báo cáo tài chính tháng ${month}/${year}.`);
  }

  async function exportTimetableIcs() {
    const res = await timetableService.layThoiKhoaBieu('');
    const list = res.data?.thoiKhoaBieu || [];
    if (!list.length) {
      hienToast('info', 'Chưa có buổi học nào để xuất lịch.');
      return;
    }
    const content = timetableToIcs(list, { weeks: 15 });
    downloadIcs('thoi-khoa-bieu-lifehub.ics', content);
    hienToast('success', 'Đã tải tệp lịch học (.ics).');
  }

  async function exportDeadlinesCsv() {
    const res = await deadlineService.layDanhSachDeadline('');
    const list = [...(res.data?.deadlines || []), ...(res.data?.daXoa || [])];
    if (!list.length) {
      hienToast('info', 'Chưa có công việc nào để xuất.');
      return;
    }
    const header = ['TieuDe', 'HanChot', 'UuTien', 'TrangThai', 'Loai', 'LinkDeBai', 'LinkNopBai', 'GhiChu', 'Checklist'];
    const rows = list.map((d) => {
      const meta = decodeDeadlineMeta(d.moTa);
      const steps = Array.isArray(d.checklist)
        ? d.checklist.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join(' | ')
        : '';
      return [
        d.tieuDe,
        d.hanChot,
        d.doUuTien,
        d.trangThai,
        meta.isExam ? 'Lịch thi' : 'Deadline',
        meta.briefUrl,
        meta.submitUrl,
        meta.note,
        steps,
      ].map(csvCell).join(',');
    });
    triggerBlobDownload('deadline-lifehub.csv', '\uFEFF' + [header.join(','), ...rows].join('\r\n'), 'text/csv;charset=utf-8');
    hienToast('success', 'Đã tải danh sách Deadline (.csv).');
  }

  function buildDocsMarkdown(docList) {
    return docList
      .map((d) => {
        const body = (d.cacDoan || []).map((p) => p.noiDung).join('\n\n');
        return `# ${d.tieuDe}\n\n_(Tệp: ${d.tenTep} · ${d.soTrang} trang)_\n\n${body}`;
      })
      .join('\n\n---\n\n');
  }

  async function exportDocumentsMd() {
    setDocExportIssue(null);
    const res = await api.get('/tai-lieu');
    const docs = res.data?.taiLieus || [];
    if (!docs.length) {
      hienToast('info', 'Bạn chưa tải lên tài liệu riêng nào để xuất.');
      return;
    }
    const results = await Promise.all(
      docs.map((d) =>
        api.get(`/tai-lieu/${encodeURIComponent(d.id)}`)
          .then((r) => (r.data?.taiLieu ? { ok: true, doc: r.data.taiLieu } : { ok: false, doc: d }))
          .catch(() => ({ ok: false, doc: d }))
      )
    );
    const okDocs = results.filter((r) => r.ok).map((r) => r.doc);
    const failedNames = results
      .filter((r) => !r.ok)
      .map((r) => r.doc?.tieuDe || r.doc?.tenTep || `#${r.doc?.id || '?'}`);

    if (failedNames.length > 0) {
      const md = okDocs.length > 0 ? buildDocsMarkdown(okDocs) : '';
      setDocExportIssue({
        total: docs.length,
        okCount: okDocs.length,
        failedNames,
        md,
      });
      hienToast(
        okDocs.length === 0 ? 'error' : 'info',
        okDocs.length === 0
          ? `Không tải được tài liệu nào (0/${docs.length}).`
          : `Chỉ tải được ${okDocs.length}/${docs.length} tài liệu. Kiểm tra danh sách lỗi trước khi tải về.`
      );
      return;
    }

    const md = buildDocsMarkdown(okDocs);
    triggerBlobDownload('tai-lieu-lifehub.md', md, 'text/markdown;charset=utf-8');
    hienToast('success', 'Đã tải gói tài liệu (.md).');
  }

  const items = [
    {
      key: 'grades',
      title: 'Bảng điểm học tập (.pdf)',
      desc: 'Tổng hợp môn học, tín chỉ và GPA các học kỳ.',
      to: '/mon-hoc',
      action: exportGradesPdf,
    },
    {
      key: 'finance',
      title: 'Sổ thu chi tháng này (.xlsx)',
      desc: 'Bảng kê giao dịch và thống kê chi tiêu theo danh mục.',
      to: '/tai-chinh',
      action: exportFinanceExcel,
    },
    {
      key: 'timetable',
      title: 'Thời khóa biểu (.ics)',
      desc: 'Nhập trực tiếp vào Google Calendar, Apple Calendar.',
      to: '/lich-hoc',
      action: exportTimetableIcs,
    },
    {
      key: 'deadlines',
      title: 'Công việc & Lịch thi (.csv)',
      desc: 'Bao gồm hạn chót, link đề, link nộp và các bước checklist.',
      to: '/deadline',
      action: exportDeadlinesCsv,
    },
    {
      key: 'docs',
      title: 'Tài liệu cá nhân (.md)',
      desc: 'Xuất toàn bộ tài liệu riêng bạn đã lưu trong kho.',
      to: '/tai-lieu',
      action: exportDocumentsMd,
    },
  ];

  return (
    <section
      aria-label={tr('Xuất dữ liệu của tôi')}
      className="bg-white dark:bg-slate-800 p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-700/60 space-y-4"
    >
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 rounded-xl">
          <FileArchive className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="font-display font-semibold text-lg text-slate-800 dark:text-slate-200">
            {tr('Xuất dữ liệu của tôi')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Tải về bảng điểm, lịch học, deadline, thu chi và tài liệu của bạn bất cứ lúc nào.')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-900/40"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {tr(item.title)}
                </span>
                <Link
                  to={item.to}
                  aria-label={tr('Mở trang {0}', tr(item.title))}
                  className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-300 shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {tr(item.desc)}
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => runExport(item.key, item.action)}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{busyKey === item.key ? tr('Đang xuất…') : tr('Tải xuống')}</span>
            </button>
          </div>
        ))}
      </div>

      {docExportIssue && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-1">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>{tr('Chỉ tải được {0}/{1} tài liệu.', docExportIssue.okCount, docExportIssue.total)}</span>
            </p>
            <p className="break-words text-amber-800 dark:text-amber-200">
              {tr('Bài bị lỗi: {0}', docExportIssue.failedNames.join(', '))}
            </p>
          </div>
          <div className="flex flex-wrap shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => runExport('docs', exportDocumentsMd)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyKey === 'docs' ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{tr('Thử lại')}</span>
            </button>
            {docExportIssue.okCount > 0 && (
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={() => {
                  const { okCount, total, md } = docExportIssue;
                  triggerBlobDownload('tai-lieu-lifehub.md', md, 'text/markdown;charset=utf-8');
                  setDocExportIssue(null);
                  hienToast('info', `Đã tải bản thiếu (${okCount}/${total} tài liệu).`);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-600 dark:bg-slate-800 dark:text-amber-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Tải bản thiếu ({0}/{1})', docExportIssue.okCount, docExportIssue.total)}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
