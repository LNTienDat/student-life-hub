import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { t as tr, getLocale } from '../i18n/language';
import { GRADE_SCALE_PRESETS } from '../utils/gradeScale';
import ModalDialog from './ModalDialog';

const gradeDescriptions = {
  'A+': 'Xuất sắc',
  A: 'Giỏi',
  'B+': 'Khá giỏi',
  B: 'Khá',
  'C+': 'Trung bình khá',
  C: 'Trung bình',
  'D+': 'Trung bình yếu',
  D: 'Yếu / Đạt tối thiểu',
  F: 'Kém (Không đạt)',
};

export default function GradeScaleReference() {
  const [open, setOpen] = useState(false);
  const locale = getLocale();
  const tiers = GRADE_SCALE_PRESETS['9_level'].tiers;
  const formatScore = (value) => Number(value).toLocaleString(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <div className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <BookOpen className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
        <span>{tr('Tham khảo điểm')}</span>
      </button>

      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Bảng tham khảo điểm LifeHub"
        extraWide
      >
        <div>
          <p className="mb-3 text-xs text-slate-600 dark:text-slate-300">
            {tr('Bảng quy đổi tham khảo của LifeHub. Mỗi trường có thể dùng thang điểm riêng.')}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600 dark:border-slate-700 dark:text-slate-300">
                  <th scope="col" className="px-2 py-2 font-semibold">{tr('Thang điểm 10')}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{tr('Điểm chữ')}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{tr('Thang điểm 4')}</th>
                  <th scope="col" className="px-2 py-2 font-semibold">{tr('Xếp loại học phần')}</th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((tier, index) => {
                  const upperBound = index === 0 ? 10 : tiers[index - 1].min10;
                  const range = index === 0
                    ? `${formatScore(tier.min10)}–${formatScore(upperBound)}`
                    : `${formatScore(tier.min10)} ${tr('đến dưới')} ${formatScore(upperBound)}`;
                  return (
                    <tr key={tier.letter} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <td className="px-2 py-2 tabular-nums text-slate-700 dark:text-slate-200">{range}</td>
                      <td className="px-2 py-2 font-semibold text-slate-900 dark:text-white">{tier.letter}</td>
                      <td className="px-2 py-2 tabular-nums text-slate-700 dark:text-slate-200">{formatScore(tier.gpa4)}</td>
                      <td className="px-2 py-2 text-slate-700 dark:text-slate-200">{tr(gradeDescriptions[tier.letter])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
