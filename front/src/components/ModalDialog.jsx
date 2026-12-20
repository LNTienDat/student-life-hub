import { t as tr } from '../i18n/language';
import useLanguage from '../hooks/useLanguage';
import CloseButton from './CloseButton';
import ConfirmModal from './ConfirmModal';
import { useEffect, useRef, useId, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';

export default function ModalDialog({
  open,
  onClose,
  title,
  children,
  busy = false,
  wide = false,
  extraWide = false,
  maxWidthClass = '',
  headerAction = null,
  scrollBody = true,
  closeLabel = 'Đóng',
  showCloseButton = true,
  protectUnsaved = false,
  dirty = undefined,
}) {
  useLanguage();
  const dialog = useRef(null);
  const [edited, setEdited] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const isDirty = typeof dirty === 'boolean' ? dirty : (protectUnsaved && edited);
  const state = useRef({ onClose, busy, isDirty, confirmDiscard });
  const titleId = useId();
  useEffect(() => {
    state.current = { onClose, busy, isDirty, confirmDiscard };
  }, [onClose, busy, isDirty, confirmDiscard]);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) {
      setEdited(false);
      setConfirmDiscard(false);
    }
  }
  const requestClose = useCallback(() => {
    if (state.current.busy || state.current.confirmDiscard) return;
    if (state.current.isDirty) {
      setConfirmDiscard(true);
      return;
    }
    state.current.onClose();
  }, []);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const element = dialog.current;
    const focusable = () => [...element.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]')].filter(el => el.getClientRects().length);
    (focusable().find(node=>!node.hasAttribute('data-dialog-close')) || focusable()[0] || element).focus();
    function keydown(event) {
      if (state.current.confirmDiscard) return;
      if (event.key === 'Escape') { event.preventDefault(); requestClose(); }
      if (event.key !== 'Tab') return;
      const nodes = focusable();
      if (!nodes.length) { event.preventDefault(); element.focus(); return; }
      if (event.shiftKey && (document.activeElement === nodes[0] || !element.contains(document.activeElement))) { event.preventDefault(); nodes.at(-1).focus(); }
      else if (!event.shiftKey && (document.activeElement === nodes.at(-1) || !element.contains(document.activeElement))) { event.preventDefault(); nodes[0].focus(); }
    }
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus(); };
  }, [open, requestClose]);
  if (!open) return null;
  return <>
    {createPortal(<div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm">
      <section
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onInputCapture={() => { if (protectUnsaved) setEdited(true); }}
        onChangeCapture={() => { if (protectUnsaved) setEdited(true); }}
        className={'max-h-[90dvh] w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-800 ' + (scrollBody ? 'overflow-y-auto ' : 'flex flex-col overflow-hidden ') + (maxWidthClass || (extraWide?'max-w-4xl':wide?'max-w-2xl':'max-w-lg'))}
      >
        <div className="mb-4 flex shrink-0 items-start justify-between gap-3">
          <h2 id={titleId} className="min-w-0 flex-1 break-words pt-2 text-lg font-bold text-slate-900 dark:text-white">{tr(title)}</h2>
          <div className="flex shrink-0 items-center gap-2">
            {headerAction}
            {showCloseButton && (
              <CloseButton data-dialog-close onClick={requestClose} disabled={busy} label={closeLabel} className="-mr-2 -mt-1"/>
            )}
          </div>
        </div>
        {children}
      </section>
    </div>, document.body)}
    <ConfirmModal
      isOpen={confirmDiscard}
      type="warning"
      title="Bỏ thay đổi?"
      message="Nội dung đang nhập chưa được lưu."
      confirmText="Bỏ thay đổi"
      cancelText="Tiếp tục nhập"
      onClose={() => setConfirmDiscard(false)}
      onConfirm={() => {
        setConfirmDiscard(false);
        setEdited(false);
        onClose();
      }}
    />
  </>;
}
