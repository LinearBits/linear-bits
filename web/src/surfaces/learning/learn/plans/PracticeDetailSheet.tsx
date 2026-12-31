import { useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PanelRightCloseIcon } from 'lucide-react';
import { useBodyScrollLock, useFocusTrap } from '@linearbits/design';
import './practice-detail-sheet.css';

export function PracticeDetailSheet({
  title,
  onClose,
  children,
  footer,
  initialFocusSelector,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  initialFocusSelector?: string;
}) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  useFocusTrap(true, panel, {
    onEscape: onClose,
    ...(initialFocusSelector ? { initialFocusSelector } : {}),
  });
  useBodyScrollLock(true);

  return createPortal(
    <div className="practice-detail-layer" data-feedback-yield>
      <button
        className="practice-detail-backdrop"
        type="button"
        tabIndex={-1}
        aria-label="Dismiss practice details"
        onClick={onClose}
      />
      <div
        ref={panel}
        className="practice-detail-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClickCapture={(event) => {
          const button = event.target instanceof Element ? event.target.closest('button') : null;
          if (button && event.currentTarget.contains(button) && document.activeElement !== button) {
            // Touch browsers may activate a button without focusing it. Nested dialogs
            // capture the active element as their return target in the click handler.
            button.focus({ preventScroll: true });
          }
        }}
      >
        <header className="practice-detail-sheet__bar">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            tabIndex={0}
            onClick={onClose}
            aria-label="Close practice details"
            className="practice-detail-sheet__close"
          >
            <PanelRightCloseIcon aria-hidden="true" size={19} />
          </button>
        </header>
        <div className="practice-detail-sheet__body">{children}</div>
        {footer && <div className="practice-detail-sheet__footer">{footer}</div>}
      </div>
    </div>,
    document.getElementById('root') ?? document.body,
  );
}
