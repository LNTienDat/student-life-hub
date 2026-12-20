import { useEffect, useMemo, useRef, useState } from 'react';
import { GripVertical, Pin, Plus, RotateCcw, Trash2 } from 'lucide-react';
import ModalDialog from '../../components/ModalDialog';
import useLanguage from '../../hooks/useLanguage';
import { t as tr } from '../../i18n/language';
import { useFinanceCategories } from '../../context/FinanceCategoryContext';
import { dinhDangTien } from '../../utils/formatters';
import { moveTemplateInOrder } from './transactionTemplates';

function reorderIdsByTarget(order, activeId, targetIdx) {
  const clean = order.filter((id) => id !== activeId);
  const clamped = Math.max(0, Math.min(targetIdx, clean.length));
  return [...clean.slice(0, clamped), activeId, ...clean.slice(clamped)];
}

export default function TransactionTemplatesModal({
  open,
  templates = [],
  pinLimitError = '',
  deletedUndo = null,
  persistWarning = false,
  onClose,
  onUseTemplate,
  onTogglePin,
  onDeleteTemplate,
  onUndoDelete,
  onUndoPauseChange,
  onReorderTemplates,
}) {
  useLanguage();
  const { label: categoryLabel } = useFinanceCategories();
  const [confirmDeleteTpl, setConfirmDeleteTpl] = useState(null);
  const [pointerDrag, setPointerDrag] = useState(null); // { activeId, previewOrder }
  const [kbGrab, setKbGrab] = useState(null); // { id, previewOrder }
  const listRef = useRef(null);
  const latestOrderRef = useRef(null);
  const originOrderRef = useRef(null);

  const displayedTemplates = useMemo(() => {
    const activeOrder = kbGrab?.previewOrder || pointerDrag?.previewOrder;
    if (!activeOrder) return templates;
    const map = new Map(templates.map((t) => [t.id, t]));
    const ordered = activeOrder.map((id) => map.get(id)).filter(Boolean);
    for (const t of templates) {
      if (!activeOrder.includes(t.id)) ordered.push(t);
    }
    return ordered;
  }, [templates, pointerDrag, kbGrab]);

  useEffect(() => {
    if (!pointerDrag?.activeId) return undefined;
    const activeId = pointerDrag.activeId;

    function handleMove(event) {
      const container = listRef.current;
      if (!container) return;
      const rows = [...container.querySelectorAll('li[data-template-row-id]')];
      if (!rows.length) return;
      const curOrder = latestOrderRef.current || [];
      let targetIdx = rows.length - 1;
      for (let i = 0; i < rows.length; i += 1) {
        const rect = rows[i].getBoundingClientRect();
        const midpoint = rect.top + rect.height / 2;
        if (event.clientY < midpoint) {
          targetIdx = i;
          break;
        }
      }
      const nextOrder = reorderIdsByTarget(curOrder, activeId, targetIdx);
      if (nextOrder.join('|') !== curOrder.join('|')) {
        latestOrderRef.current = nextOrder;
        setPointerDrag({ activeId, previewOrder: nextOrder });
      }
    }

    function finishDrag() {
      const finalOrder = latestOrderRef.current;
      const startOrder = originOrderRef.current;
      setPointerDrag(null);
      latestOrderRef.current = null;
      originOrderRef.current = null;
      if (finalOrder && startOrder && finalOrder.join('|') !== startOrder.join('|')) {
        onReorderTemplates?.(finalOrder);
      }
    }

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [pointerDrag?.activeId, onReorderTemplates]);

  if (!open) return null;

  function startPointerDrag(event, tplId) {
    if (event.button > 0) return;
    event.preventDefault();
    const currentIds = templates.map((t) => t.id);
    setKbGrab(null);
    originOrderRef.current = currentIds;
    latestOrderRef.current = currentIds;
    setPointerDrag({ activeId: tplId, previewOrder: currentIds });
  }

  function handleHandleKeyDown(event, tpl) {
    const currentIds = templates.map((t) => t.id);
    if (event.key === ' ') {
      event.preventDefault();
      if (kbGrab?.id === tpl.id) {
        if (kbGrab.previewOrder.join('|') !== currentIds.join('|')) {
          onReorderTemplates?.(kbGrab.previewOrder);
        }
        setKbGrab(null);
      } else {
        setKbGrab({ id: tpl.id, previewOrder: currentIds });
      }
      return;
    }

    if (kbGrab?.id !== tpl.id) return;

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = moveTemplateInOrder(kbGrab.previewOrder, tpl.id, -1);
      setKbGrab({ id: tpl.id, previewOrder: next });
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = moveTemplateInOrder(kbGrab.previewOrder, tpl.id, 1);
      setKbGrab({ id: tpl.id, previewOrder: next });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (kbGrab.previewOrder.join('|') !== currentIds.join('|')) {
        onReorderTemplates?.(kbGrab.previewOrder);
      }
      setKbGrab(null);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setKbGrab(null);
    }
  }

  const showDragHandle = displayedTemplates.length >= 2;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={tr('Tất cả mẫu ({0})', templates.length)}
      maxWidthClass="max-w-[560px]"
    >
      <div className="space-y-3">

        {kbGrab && (
          <p role="status" aria-live="polite" className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">
            {tr('Đang di chuyển mẫu. Dùng mũi tên lên/xuống, Enter để đặt hoặc Esc để hủy.')}
          </p>
        )}

        {pinLimitError && (
          <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100">
            {tr(pinLimitError)}
          </p>
        )}

        {persistWarning && (
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100"
          >
            {tr('Trình duyệt đang chặn hoặc đầy bộ nhớ cục bộ. Thay đổi mẫu chỉ giữ tạm trong phiên này và có thể mất khi tải lại.')}
          </div>
        )}

        {deletedUndo && (
          <div
            role="status"
            onMouseEnter={() => onUndoPauseChange?.(true)}
            onMouseLeave={() => onUndoPauseChange?.(false)}
            onFocus={() => onUndoPauseChange?.(true)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) onUndoPauseChange?.(false);
            }}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
          >
            <span>
              {tr('Đã xóa mẫu “{0}”', deletedUndo.template.moTa)}
            </span>
            <button
              type="button"
              onClick={() => onUndoDelete?.()}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Hoàn tác')}</span>
            </button>
          </div>
        )}

        {confirmDeleteTpl && (
          <div
            role="alertdialog"
            aria-labelledby="confirm-delete-template-title"
            className="rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 text-xs text-rose-950 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-100"
          >
            <p id="confirm-delete-template-title" className="font-bold text-sm">
              {tr('Xóa mẫu')}
            </p>
            <p className="mt-1 leading-relaxed text-rose-900 dark:text-rose-200">
              {tr('Xóa mẫu ghi nhanh “{0}”? Danh mục thu/chi và các giao dịch đã lưu vẫn được giữ nguyên.', confirmDeleteTpl.moTa)}
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteTpl(null)}
                className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
              >
                {tr('Hủy')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = confirmDeleteTpl;
                  setConfirmDeleteTpl(null);
                  onDeleteTemplate?.(target);
                }}
                className="inline-flex min-h-9 items-center rounded-lg bg-rose-600 px-3 font-semibold text-white hover:bg-rose-700"
              >
                {tr('Xóa mẫu')}
              </button>
            </div>
          </div>
        )}

        {displayedTemplates.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {tr('Chưa có mẫu nào. Hãy dùng nút Thêm mẫu trên trang Tài chính để tạo mẫu mới.')}
          </p>
        ) : (
          <ul ref={listRef} className="divide-y divide-slate-100 rounded-2xl border border-slate-200 dark:divide-slate-700/60 dark:border-slate-700 max-h-[55dvh] overflow-y-auto">
            {displayedTemplates.map((tpl) => {
              const isGrabbed = kbGrab?.id === tpl.id || pointerDrag?.activeId === tpl.id;
              return (
                <li
                  key={tpl.id}
                  data-template-row-id={tpl.id}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2.5 transition-colors ${
                    isGrabbed
                      ? 'bg-indigo-50/90 ring-1 ring-inset ring-indigo-300 dark:bg-indigo-950/50 dark:ring-indigo-700'
                      : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/30'
                  }`}
                >
                  {showDragHandle && (
                    <button
                      type="button"
                      aria-label={tr('Kéo để sắp xếp mẫu {0}', tpl.moTa)}
                      title={tr('Kéo để sắp xếp mẫu {0}', tpl.moTa)}
                      aria-pressed={kbGrab?.id === tpl.id}
                      onPointerDown={(e) => startPointerDrag(e, tpl.id)}
                      onKeyDown={(e) => handleHandleKeyDown(e, tpl)}
                      className={`inline-flex h-10 w-8 shrink-0 touch-none items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-700 dark:hover:text-slate-200 ${
                        isGrabbed ? 'cursor-grabbing text-indigo-600 dark:text-indigo-300' : 'cursor-grab'
                      }`}
                    >
                      <GripVertical className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="line-clamp-2 font-semibold text-sm text-slate-900 dark:text-white break-words">
                        {tpl.moTa}
                      </span>
                      <span className={`text-xs font-bold tabular-nums ${tpl.loai === 'thu' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {tpl.loai === 'thu' ? '+' : ''}{dinhDangTien(tpl.soTien)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {categoryLabel(tpl.danhMuc, tpl.loai)}
                      {' · '}{tpl.loai === 'thu' ? tr('Thu nhập') : tr('Chi tiêu')}
                      {' · '}
                      <span className="font-medium">{tpl.saved ? tr('Mẫu tự tạo') : tr('Mẫu có sẵn')}</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTogglePin?.(tpl)}
                      aria-pressed={tpl.pinned}
                      aria-label={tpl.pinned ? tr('Bỏ ghim mẫu {0}', tpl.moTa) : tr('Ghim mẫu {0}', tpl.moTa)}
                      title={tpl.pinned ? tr('Bỏ ghim mẫu {0}', tpl.moTa) : tr('Ghim mẫu {0}', tpl.moTa)}
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                        tpl.pinned
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:text-emerald-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Pin className={`h-4 w-4 ${tpl.pinned ? 'fill-current' : ''}`} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onUseTemplate?.(tpl)}
                      aria-label={tr('Dùng mẫu {0}', tpl.moTa)}
                      title={tr('Dùng mẫu {0}', tpl.moTa)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteTpl(tpl)}
                      aria-label={tr('Xóa mẫu {0}', tpl.moTa)}
                      title={tr('Xóa mẫu {0}', tpl.moTa)}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalDialog>
  );
}
