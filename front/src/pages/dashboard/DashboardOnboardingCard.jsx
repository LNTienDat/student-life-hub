import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, CalendarPlus, BookOpen, Clock, X } from 'lucide-react';
import { t as tr } from '../../i18n/language';
import useLanguage from '../../hooks/useLanguage';

export default function DashboardOnboardingCard({
  currentSemester = '',
  hasClasses = false,
  hasDeadlines = false,
  onAddDeadline,
  onDismiss,
}) {
  useLanguage();

  const steps = [
    {
      id: 'semester',
      done: Boolean(currentSemester && currentSemester.trim()),
      title: '1. Chọn học kỳ hiện hành',
      desc: currentSemester
        ? tr('Đang chọn: {0}', currentSemester)
        : tr('Đặt học kỳ để lọc môn học và lịch học gọn hơn.'),
      Icon: BookOpen,
      to: '/mon-hoc',
      actionLabel: currentSemester ? 'Đổi học kỳ' : 'Thiết lập ngay',
    },
    {
      id: 'schedule',
      done: Boolean(hasClasses),
      title: '2. Nhập thời khóa biểu',
      desc: hasClasses
        ? tr('Đã có lịch học trong tuần.')
        : tr('Thêm buổi học hoặc quét ảnh TKB chỉ trong vài giây.'),
      Icon: CalendarPlus,
      to: '/lich-hoc',
      actionLabel: hasClasses ? 'Xem lịch học' : 'Nhập lịch học',
    },
    {
      id: 'deadline',
      done: Boolean(hasDeadlines),
      title: '3. Thêm deadline đầu tiên',
      desc: hasDeadlines
        ? tr('Đã có công việc cần theo dõi.')
        : tr('Ghi lại bài tập hoặc mốc nộp để được nhắc hạn sớm.'),
      Icon: Clock,
      onClick: onAddDeadline,
      actionLabel: 'Thêm việc',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <section
      aria-label={tr('Hướng dẫn bắt đầu nhanh')}
      className="relative rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/70 p-4 shadow-sm dark:border-indigo-800/60 dark:from-indigo-950/40 dark:via-slate-800 dark:to-slate-800 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {tr('Bắt đầu nhanh với LifeHub')}
            </h2>
            <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
              {completedCount}/3 {tr('bước')}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
            {tr('Hoàn thành 3 bước cơ bản dưới đây để hệ thống tự động theo dõi lịch học và nhắc hạn cho bạn.')}
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          aria-label={tr('Bỏ qua hướng dẫn bắt đầu')}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tr('Bỏ qua')}</span>
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {steps.map((step) => {
          const StepIcon = step.Icon;
          return (
            <div
              key={step.id}
              className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                step.done
                  ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-800/50 dark:bg-emerald-950/30'
                  : 'border-slate-200/90 bg-white dark:border-slate-700 dark:bg-slate-900/60'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {step.done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Circle className="h-4 w-4 shrink-0 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />
                    )}
                    <span>{tr(step.title)}</span>
                  </span>
                  <StepIcon className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {step.desc}
                </p>
              </div>
              <div className="mt-3">
                {step.to ? (
                  <Link
                    to={step.to}
                    className="inline-flex min-h-9 items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                  >
                    {tr(step.actionLabel)}
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={step.onClick}
                    className="inline-flex min-h-9 items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors"
                  >
                    {tr(step.actionLabel)}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
