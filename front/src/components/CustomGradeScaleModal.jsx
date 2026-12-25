import { useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import ModalDialog from './ModalDialog';
import useLanguage from '../hooks/useLanguage';
import { t as tr } from '../i18n/language';
import {
  GRADE_SCALE_PRESETS,
  clonePresetTiers,
  validateCustomTiers,
} from '../utils/gradeScale';

const SCALE_CHOICES = [
  { id: '8_level', title: 'Chuẩn 8 bậc', desc: 'A, B+, B, C+, C, D+, D, F (phổ biến nhất)' },
  { id: '9_level', title: 'Chuẩn LifeHub 9 bậc', desc: 'A+ (9,0–10) và A (8,5–<9) đều quy đổi thành 4,0' },
  { id: '5_level', title: 'Chuẩn 5 bậc', desc: 'A, B, C, D, F cơ bản' },
  { id: 'custom', title: 'Tùy chỉnh theo trường', desc: 'Tự đặt ngưỡng điểm 10, hệ 4 và điểm chữ riêng' },
];

export default function CustomGradeScaleModal({
  open,
  onClose,
  initialScaleId = '9_level',
  initialTiers,
  onSave,
}) {
  useLanguage();
  const [selectedScale, setSelectedScale] = useState(
    initialScaleId === 'custom' || GRADE_SCALE_PRESETS[initialScaleId] ? initialScaleId : '9_level'
  );
  const [rows, setRows] = useState(() =>
    Array.isArray(initialTiers) && initialTiers.length >= 2
      ? initialTiers.map((t) => ({ ...t }))
      : clonePresetTiers('9_level')
  );
  const [error, setError] = useState('');

  function updateRow(idx, field, value) {
    setError('');
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setError('');
    setRows((prev) => {
      const idx = prev.length > 0 ? prev.length - 1 : 0;
      const copy = [...prev];
      copy.splice(idx, 0, { letter: 'B+', min10: 7.5, gpa4: 3.3 });
      return copy;
    });
  }

  function removeRow(idx) {
    setError('');
    setRows((prev) => (prev.length <= 2 ? prev : prev.filter((_, i) => idx !== i)));
  }

  function loadPreset(presetId) {
    setError('');
    setRows(clonePresetTiers(presetId));
  }

  function handleSave(e) {
    e.preventDefault();
    if (selectedScale !== 'custom') {
      onSave?.({ scaleId: selectedScale, customTiers: rows });
      onClose?.();
      return;
    }
    const check = validateCustomTiers(rows);
    if (!check.valid) {
      setError(check.error);
      return;
    }
    onSave?.({ scaleId: 'custom', customTiers: check.tiers });
    onClose?.();
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Quy đổi điểm"
      wide={selectedScale === 'custom'}
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SCALE_CHOICES.map((choice) => {
            const active = selectedScale === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                aria-pressed={active}
                onClick={() => { setSelectedScale(choice.id); setError(''); }}
                className={`rounded-xl border p-3 text-left transition-all ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/30 dark:border-blue-400 dark:bg-blue-950/40'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/40'
                }`}
              >
                <p className={`text-sm font-semibold ${active ? 'text-blue-700 dark:text-blue-300' : 'text-slate-900 dark:text-white'}`}>
                  {tr(choice.title)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {tr(choice.desc)}
                </p>
              </button>
            );
          })}
        </div>

        {selectedScale === 'custom' && (
          <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Nạp nhanh từ mẫu:')}
              </span>
              {Object.values(GRADE_SCALE_PRESETS).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => loadPreset(preset.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3 w-3" />
                  {tr(preset.id === '8_level' ? 'Mẫu 8 bậc' : preset.id === '9_level' ? 'Mẫu 9 bậc' : 'Mẫu 5 bậc')}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{tr('Điểm chữ')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('Từ điểm hệ 10')}</th>
                    <th className="px-3 py-2 font-semibold">{tr('Quy đổi hệ 4')}</th>
                    <th className="px-2 py-2 text-right font-semibold">{tr('Xóa')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {rows.map((row, idx) => (
                    <tr key={idx} className="bg-white dark:bg-slate-800">
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          maxLength={4}
                          aria-label={tr('Điểm chữ')}
                          value={row.letter}
                          onChange={(e) => updateRow(idx, 'letter', e.target.value)}
                          className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          aria-label={tr('Từ điểm hệ 10')}
                          value={row.min10}
                          onChange={(e) => updateRow(idx, 'min10', e.target.value)}
                          className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          max="4"
                          aria-label={tr('Quy đổi hệ 4')}
                          value={row.gpa4}
                          onChange={(e) => updateRow(idx, 'gpa4', e.target.value)}
                          className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          disabled={rows.length <= 2}
                          title={tr('Xóa bậc này')}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={addRow}
              className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-600 dark:text-slate-200"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr('Thêm bậc điểm')}
            </button>
          </div>
        )}

        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {tr('Quy tắc quy đổi điểm chữ có thể khác nhau theo từng trường. Bảng mặc định chỉ mang tính tham khảo, vui lòng kiểm tra quy chế đào tạo của trường bạn.')}
        </p>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            {tr(error)}
          </p>
        )}

        <div className="flex items-center justify-end pt-1">
          <button
            type="submit"
            className="min-h-10 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            {tr('Áp dụng quy chuẩn này')}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
