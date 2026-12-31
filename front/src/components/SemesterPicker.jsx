import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import SemesterDeleteModal from './SemesterDeleteModal';
import ModalDialog from './ModalDialog';
import { Pencil, Trash2, ChevronDown, GraduationCap } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { normalizeSemester } from '../utils/semester';
import { useEffect, useState } from 'react';
import { useSemester } from '../hooks/useSemester';
import { useCurrentSemester } from '../context/SemesterContext';
import useDataRevision from '../hooks/useDataRevision';
import { academicService } from '../services/academicService';
import { timetableService } from '../services/timetableService';
import { useAuth } from '../context/AuthContext';

export default function SemesterPicker({ className = '', variant = 'card' }) {
  useLanguage();
  const [semester,setSemester]=useSemester();
  const {currentSemester,loading,saving,error,retry,saveCurrentSemester}=useCurrentSemester();
  const [semesters,setSemesters]=useState([]),[changing,setChanging]=useState(false),[savedDraft,setSavedDraft]=useState(''),[message,setMessage]=useState(''),[deleting,setDeleting]=useState('');
  const {hienToast}=useToast(),{user}=useAuth();
  const revision=useDataRevision();
  useEffect(()=>{
    if(!changing)return undefined;
    let active=true;
    Promise.allSettled([academicService.layDanhSachMonHoc(),timetableService.layThoiKhoaBieu()]).then(([subjects,classes])=>{
      const values=[...(subjects.value?.data?.monHocs||[]),...(classes.value?.data?.thoiKhoaBieu||[])].map(item=>normalizeSemester(item.hocKy)).filter(Boolean);
      if(active)setSemesters([...new Set(values)].sort((a,b)=>b.localeCompare(a,'vi',{numeric:true})));
    });
    return()=>{active=false;};
  },[changing,revision,user.id]);
  const options=[...new Set([currentSemester,...(user.hocKyDaLuu||[]).map(normalizeSemester),...semesters].filter(Boolean))];
  useEffect(()=>{
    if(!loading&&!error&&semester!==currentSemester)setSemester(currentSemester);
  },[currentSemester,semester,setSemester,loading,error]);
  const [term, setTerm] = useState('');
  const [year, setYear] = useState('');
  const [customEndYear, setCustomEndYear] = useState(null);
  const endYear = customEndYear ?? (year.length === 2 ? String(2001 + Number(year)) : '');
  const reversedYears = year.length === 2 && endYear.length === 4 && Number(endYear) < 2000 + Number(year);
  const validYears = year.length === 2 && endYear.length === 4 && !reversedYears;
  const newName = Number(term) > 0 && validYears ? `HK${Number(term)} 20${year}-${endYear}` : '';
  const semesterKey = name => normalizeSemester(name).replace(/[ _-]/g, '');
  const draft = savedDraft || (newName && (options.find(name => semesterKey(name) === semesterKey(newName)) || newName));
  function clearNewSemester() { setTerm(''); setYear(''); setCustomEndYear(null); }
  function editNumber(value, setter) {
    setter(value.replace(/[^0-9]/g, ''));
    setSavedDraft('');
    setMessage('');
  }
  function openChange(){setSavedDraft(currentSemester);clearNewSemester();setMessage('');setChanging(true);}
  async function submit(event){
    event.preventDefault();setMessage('');
    if (!draft) return;
    try{if(await saveCurrentSemester(draft)){setChanging(false);hienToast('success','Đã áp dụng học kỳ '+normalizeSemester(draft)+'.');}}
    catch(failure){setMessage(failure.response?.data?.message||failure.message||'Chưa lưu được học kỳ.');}
  }
  const isCompact = variant === 'compact' || variant === 'header';
  const actionLabel = variant === 'header' ? tr('Chọn học kỳ') : (currentSemester ? tr('Đổi học kỳ') : tr('Chọn học kỳ'));
  const titleText = currentSemester ? `${tr('Chọn học kỳ')}: ${currentSemester}` : tr('Chọn học kỳ');
  return <section aria-label={tr("Thiết lập học kỳ")} className={(isCompact ? 'inline-flex min-w-0 max-w-full flex-col text-sm ' : 'w-full min-w-0 text-sm ') + className}>
    {variant === 'header' ? (
      <button
        type="button"
        disabled={loading || saving}
        onClick={openChange}
        aria-label={actionLabel}
        title={titleText}
        className="inline-flex h-10 max-w-[11rem] sm:max-w-[18rem] lg:max-w-[26rem] items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/80 px-2.5 min-[440px]:px-3 text-xs sm:text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/70 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-500/60 dark:hover:bg-slate-700 transition-colors"
      >
        <GraduationCap className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" aria-hidden="true" />
        <span className="hidden min-[440px]:inline max-w-[7.5rem] sm:max-w-[14rem] lg:max-w-[22rem] truncate">{currentSemester || tr('Tất cả học kỳ')}</span>
        <ChevronDown className="hidden min-[440px]:inline h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
      </button>
    ) : variant === 'compact' ? (
      <button
        type="button"
        disabled={loading || saving}
        onClick={openChange}
        aria-label={actionLabel}
        title={actionLabel}
        className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-sm hover:border-blue-300 hover:bg-blue-50/60 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 transition-colors"
      >
        <span className="truncate">{currentSemester || tr('Tất cả học kỳ')}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
      </button>
    ) : (
      <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700/60 dark:bg-slate-800 ">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr("Học kỳ")}</p>
            <p className="mt-1 break-words font-semibold text-slate-900 dark:text-white">{currentSemester||tr('Chưa chọn học kỳ')}</p>
          </div>
        </div>
        <button type="button" disabled={loading||saving} onClick={openChange} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2 font-medium text-ink-600 hover:bg-ink-50 disabled:opacity-50 dark:text-ink-300 dark:hover:bg-slate-700"><Pencil className="h-4 w-4" aria-hidden="true"/>{actionLabel}</button>
      </div>
    )}
    {error&&variant!=='header'&&<p role="alert" className="mt-2 text-rose-600">{tr(error)} <button type="button" onClick={retry} className="min-h-11 underline">{tr("Thử lại")}</button></p>}
    <ModalDialog wide open={changing} showCloseButton={false} title={currentSemester?tr('Đổi học kỳ'):tr('Chọn học kỳ đang học')} busy={saving} onClose={()=>{if(!saving)setChanging(false);}}>
      <p className="mb-4 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{tr("Chọn học kỳ đã lưu hoặc nhập học kỳ mới. Áp dụng cho Học tập và Lịch học.")}</p>
      <form aria-label={tr("Chọn học kỳ đang học")} onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <label htmlFor="saved-semester" className="mb-3 flex h-8 items-center text-sm font-semibold text-slate-700 dark:text-slate-200">{tr("Học kỳ đã lưu")}</label>
            <div className="flex items-center gap-2">
              <select id="saved-semester" aria-label={tr("Chọn học kỳ đã lưu")} value={savedDraft} onChange={event=>{setSavedDraft(event.target.value);clearNewSemester();setMessage('');}} disabled={saving||!options.length} className="min-h-11 w-full min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
                <option value="">{options.length?tr('Chọn học kỳ'):tr('Chưa có học kỳ đã lưu')}</option>{options.map(value=><option key={value} value={value}>{value}</option>)}
              </select>
              {savedDraft&&<button type="button" aria-label={tr("Xóa học kỳ đã chọn")} title={tr('Xóa ')+savedDraft} disabled={loading||saving} onClick={()=>{setChanging(false);setDeleting(savedDraft);}} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-500/10"><Trash2 className="h-4 w-4" aria-hidden="true"/></button>}
            </div>
          </div>
          <div className="min-w-0 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
            <label htmlFor="new-semester" className="mb-3 flex h-8 items-center text-sm font-semibold text-slate-700 dark:text-slate-200">{tr("Nhập học kỳ mới")}</label>
            <div className="flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white">
              <span>HK</span>
              <input id="new-semester" aria-label={tr('Số học kỳ')} inputMode="numeric" maxLength={2} value={term} onChange={event => editNumber(event.target.value, setTerm)} disabled={saving} placeholder="_" className="w-7 border-b bg-transparent text-center" />
              <span className="ml-2 inline-flex items-baseline tabular-nums">
                <span aria-hidden="true">20</span>
                <input aria-label={tr('Hai số cuối của năm bắt đầu')} inputMode="numeric" maxLength={2} value={year} onChange={event => { editNumber(event.target.value, setYear); setCustomEndYear(null); }} disabled={saving} placeholder="__" className="w-[2ch] border-b bg-transparent p-0 text-left" />
              </span>
              <span aria-hidden="true">–</span>
              <input aria-label={tr('Năm kết thúc')} aria-invalid={reversedYears} inputMode="numeric" maxLength={4} value={endYear} onFocus={event => event.target.select()} onChange={event => editNumber(event.target.value, setCustomEndYear)} disabled={saving} placeholder="20__" className="w-[4ch] border-b bg-transparent p-0 text-left tabular-nums" />
            </div>
            {reversedYears && <p role="alert" className="mt-2 text-sm text-rose-600">{tr('Năm kết thúc phải bằng hoặc sau năm bắt đầu.')}</p>}
          </div>
        </div>
        {message&&<p role="alert" className="text-sm text-rose-600">{tr(message)}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" disabled={saving} onClick={()=>setChanging(false)} className="min-h-11 rounded-xl px-4 text-sm text-slate-500">{tr("Hủy")}</button>
          <button type="submit" disabled={loading||saving||!draft} className="min-h-11 rounded-xl bg-ink-600 px-4 text-sm font-semibold text-white disabled:opacity-50">{saving?tr('Đang lưu…'):tr('Áp dụng học kỳ')}</button>
        </div>
      </form>
    </ModalDialog>
    {deleting&&<SemesterDeleteModal key={deleting} semester={deleting} onClose={()=>setDeleting('')} onDeleted={name=>{setSemesters(items=>items.filter(item=>item!==name));hienToast('success','Đã xóa học kỳ '+name+'.');}}/>}
  </section>;
}
