import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../services/api';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import StudySectionTabs from '../components/StudySectionTabs';
import { RagStudyWorkspace } from '../components/RagStudyModal';

export default function OnTap() {
  useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedDocParam = searchParams.get('doc') || '';
  const [documents, setDocuments] = useState([]);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    api.get('/tai-lieu', { signal: abort.signal })
      .then((res) => {
        const list = [res.data?.huongDan, ...(res.data?.taiLieus || [])].filter(Boolean);
        setDocuments(list);
        setLoadError('');
      })
      .catch((e) => {
        if (!abort.signal.aborted) {
          setLoadError(e.response?.data?.message || 'Chưa tải được danh sách tài liệu.');
        }
      });
    return () => abort.abort();
  }, []);

  const selectedDoc = useMemo(
    () => documents.find((d) => String(d.id) === String(selectedDocParam)) || null,
    [documents, selectedDocParam]
  );

  function handleSelectDocId(nextId) {
    if (nextId) setSearchParams({ doc: String(nextId) }, { replace: true });
    else setSearchParams({}, { replace: true });
  }

  return (
    <div className="w-full min-w-0 space-y-5 pb-12">
      <StudySectionTabs activeTab="review" />

      <header>
        <h1 className="font-display text-[26px] sm:text-[28px] leading-tight font-bold text-slate-900 dark:text-white tracking-tight">
          {tr('Ôn tập')}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {tr('Ôn thẻ ghi nhớ theo lịch lặp lại ngắt quãng hoặc tạo bộ câu hỏi từ tài liệu của bạn.')}
        </p>
      </header>

      {loadError && (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
          {tr(loadError)}
        </p>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <RagStudyWorkspace
          key={selectedDocParam ? `doc:${selectedDocParam}` : 'default'}
          doc={selectedDoc}
          initialTab={selectedDocParam ? 'generate' : 'sm2'}
          documents={documents}
          onSelectDocId={handleSelectDocId}
        />
      </div>
    </div>
  );
}
