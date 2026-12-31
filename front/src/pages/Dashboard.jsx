import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import useSessionDraft from '../hooks/useSessionDraft';
import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useCurrentSemester } from '../context/SemesterContext';
import { useAuth } from '../context/AuthContext';
import useDataRevision from '../hooks/useDataRevision';
import QuickEntry from './dashboard/QuickEntry';
import { academicService } from '../services/academicService';
import { deadlineService } from '../services/deadlineService';
import { financeService } from '../services/financeService';
import { Plus, CalendarPlus, Wallet } from 'lucide-react';
import { loadGradePrefs, calcOverallGpa } from '../utils/gradeScale';
import SplitActionButton from '../components/SplitActionButton';

import DashboardKpiCards from './dashboard/DashboardKpiCards';
import DashboardOnboardingCard from './dashboard/DashboardOnboardingCard';
import DashboardToday from './dashboard/DashboardToday';
import { PageSkeleton } from '../components/Skeleton';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: 'easeOut' },
  },
};

const DASHBOARD_TIMEOUT_MS = 8000;

function withTimeout(promise, ms = DASHBOARD_TIMEOUT_MS) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error('Quá thời gian tải dữ liệu');
      err.code = 'TIMEOUT';
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

function Dashboard() {
  useLanguage();
  const { user } = useAuth();
  const { currentSemester } = useCurrentSemester();
  const revision = useDataRevision();
  const semester = ''; // Today always shows all semesters; filters belong to the detail pages.
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const [quickEntry, setQuickEntry] = useSessionDraft('dashboard:quickEntry', null);
  const [gradePrefs, setGradePrefs] = useState(() => loadGradePrefs(user?.id));
  const onboardingKey = `slh:onboarding-dismissed:v1:${user?.id || 'guest'}`;
  const [dismissedKeys, setDismissedKeys] = useState({});
  const onboardingDismissed = Boolean(dismissedKeys[onboardingKey]) || (() => {
    try { return localStorage.getItem(onboardingKey) === '1'; } catch { return false; }
  })();
  const [todayCounts, setTodayCounts] = useState({ classCount: 0, deadlineCount: 0 });

  useEffect(() => {
    const syncPrefs = () => setGradePrefs(loadGradePrefs(user?.id));
    window.addEventListener('slh:grade-prefs', syncPrefs);
    return () => window.removeEventListener('slh:grade-prefs', syncPrefs);
  }, [user?.id]);

  function dismissOnboarding() {
    setDismissedKeys((prev) => ({ ...prev, [onboardingKey]: true }));
    try { localStorage.setItem(onboardingKey, '1'); } catch { /* Optional */ }
  }

  const handleTodaySummary = useCallback((counts) => {
    setTodayCounts((prev) => {
      const classCount = counts.classCount ?? prev.classCount;
      const deadlineCount = counts.deadlineCount ?? prev.deadlineCount;
      if (classCount === prev.classCount && deadlineCount === prev.deadlineCount) return prev;
      return { classCount, deadlineCount };
    });
  }, []);

  const queryKey = `${revision}:${semester}:${retry}:${user?.id}:${gradePrefs.scaleId}:${JSON.stringify(gradePrefs.customTiers || [])}`;
  const sameUserResult = result?.userId === user?.id ? result : null;
  const data = sameUserResult?.data || {};
  const errors = result?.key === queryKey ? result.errors : [];
  const loading = result?.key !== queryKey || !result.done;
  useEffect(() => {
    let active = true;
    const update = (change) => setResult((previous) => change(
      previous?.key === queryKey
        ? previous
        : {
          userId: user?.id,
          key: queryKey,
          data: previous?.userId === user?.id ? (previous.data || {}) : {},
          errors: [],
          done: false,
        }
    ));
    const sources = [
      gradePrefs.scaleId === 'custom'
        ? ['gpa', () => academicService.layDanhSachMonHoc(semester), (r) => {
          const ov = calcOverallGpa(r.data.monHocs || [], 'custom', gradePrefs.customTiers);
          return ov.hasGrades ? { gpa: ov.gpa10, gpaHe4: ov.gpa4 } : null;
        }]
        : ['gpa', () => academicService.tinhGPA(semester, gradePrefs.scaleId), (r) => r.data.hasGrades === false ? null : { gpa: r.data.hasScale10Grades === false ? null : r.data.gpa, gpaHe4: r.data.hasScale4Grades === false ? null : r.data.gpaHe4 }],
      ['deadlinesSapToi', () => deadlineService.layDeadlineSapToi(7, semester), (r) => r.data.deadlines || []],
      ['thongKeTaiChinh', () => financeService.layThongKe(), (r) => r.data],
    ];
    Promise.allSettled(sources.map(async ([key, request, select]) => {
      try {
        const result = await withTimeout(request());
        if (active) update((previous) => ({ ...previous, data: { ...previous.data, [key]: select(result) } }));
      } catch {
        if (active) update((previous) => ({ ...previous, errors: [...previous.errors, key] }));
      }
    })).then(() => { if (active) update((previous) => ({ ...previous, done: true })); });
    return () => { active = false; };
  }, [queryKey, semester, gradePrefs.scaleId, gradePrefs.customTiers, user?.id]);

  return (
    <div className="w-full min-w-0 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[26px] sm:text-[28px] leading-tight font-bold tracking-tight text-slate-900 dark:text-white">{tr("Xin chào, ")}{user?.ten || tr('bạn')}!</h1>
        </div>
        <SplitActionButton
          mode="menu"
          label={tr('Thêm nhanh')}
          icon={Plus}
          menuAriaLabel={tr('Thêm nhanh')}
          buttonClassName="bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25 hover:from-indigo-500 hover:to-violet-500"
          menuItems={[
            {
              key: 'deadline',
              label: tr('Thêm việc'),
              icon: Plus,
              iconClassName: 'text-violet-600',
              onClick: () => setQuickEntry('deadline'),
            },
            {
              key: 'class',
              label: tr('Thêm lịch'),
              icon: CalendarPlus,
              iconClassName: 'text-sky-600',
              onClick: () => setQuickEntry('class'),
            },
            {
              key: 'expense',
              label: tr('Ghi khoản chi'),
              icon: Wallet,
              iconClassName: 'text-emerald-600',
              onClick: () => setQuickEntry('expense'),
            },
          ]}
        />
      </header>

      {quickEntry && <QuickEntry key={quickEntry} kind={quickEntry} onClose={() => setQuickEntry(null)} />}

      {errors.length > 0 && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 flex flex-wrap justify-between gap-2">
        <span>{tr("Một số số liệu chưa tải được. Các mục còn lại vẫn sử dụng được.")}</span>
        <button onClick={() => setRetry((value) => value + 1)} className="font-semibold underline">{tr("Thử lại")}</button>
      </div>}
      {loading && Object.keys(data).length === 0 ? <PageSkeleton /> : <motion.div aria-busy={loading} variants={containerVariants} initial="hidden" animate="visible" className="space-y-5">
        {!onboardingDismissed && (
          <DashboardOnboardingCard
            currentSemester={currentSemester}
            hasClasses={todayCounts.classCount > 0}
            hasDeadlines={(data.deadlinesSapToi?.length || 0) > 0 || todayCounts.deadlineCount > 0}
            onAddDeadline={() => setQuickEntry('deadline')}
            onDismiss={dismissOnboarding}
          />
        )}
        <DashboardToday
          key={user?.id}
          userId={user?.id}
          semester={currentSemester}
          onLoadedSummary={handleTodaySummary}
        />
        <section aria-label={tr("Tổng quan")}>
        <DashboardKpiCards gpa={data.gpa?.gpa !== undefined ? data.gpa.gpa : data.gpa} gpaHe4={data.gpa?.gpaHe4} displayMode={gradePrefs.displayMode} deadlinesSapToi={data.deadlinesSapToi} thongKeTaiChinh={data.thongKeTaiChinh} itemVariants={itemVariants} deadlineUnavailable={!data.deadlinesSapToi} semester={semester} /></section>
      </motion.div>}

    </div>
  );
}

export default Dashboard;
