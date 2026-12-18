import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, BrainCircuit } from 'lucide-react';
import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import { useAuth } from '../context/AuthContext';
import { getDeckStats, subscribeStudyDeck } from '../services/studyDeckService';

export default function StudySectionTabs({ activeTab = 'grades', dueCount: dueCountProp }) {
  useLanguage();
  const { user } = useAuth();
  const [deckRev, setDeckRev] = useState(0);

  useEffect(() => {
    return subscribeStudyDeck((changedUserId) => {
      if (!changedUserId || changedUserId === user?.id) setDeckRev((v) => v + 1);
    });
  }, [user?.id]);

  const computedDue = deckRev >= 0 ? getDeckStats(user?.id).dueNow : 0;
  const dueCount = dueCountProp ?? computedDue;
  const tabs = [
    { id: 'grades', to: '/mon-hoc', label: tr('Điểm & môn học'), Icon: BookOpen },
    { id: 'documents', to: '/tai-lieu', label: tr('Tài liệu'), Icon: FileText },
    { id: 'review', to: '/on-tap', label: tr('Ôn tập'), Icon: BrainCircuit, badge: dueCount > 0 ? dueCount : 0 },
  ];

  return (
    <nav
      aria-label={tr('Phân khu Học tập')}
      className="inline-flex w-full sm:w-auto items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-700 dark:bg-slate-800 overflow-x-auto"
    >
      {tabs.map(({ id, to, label, Icon, badge }) => {
        const active = activeTab === id;
        return (
          <Link
            key={id}
            to={to}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex min-h-10 flex-1 sm:flex-initial items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-semibold transition-all ${
              active
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/25'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60 dark:hover:text-white'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
            {badge > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-200'
                }`}
              >
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
