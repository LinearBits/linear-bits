import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@linearbits/design/ui/cn';
import { CodeBlueprintPanel, type CodeBlueprintPanelProps } from './CodeBlueprintPanel';
import { isEditableTarget } from './internal/keyboard';
import { useBodyScrollLock } from '@linearbits/design/ui/useBodyScrollLock';
import { useFocusTrap } from '@linearbits/design/ui/useFocusTrap';

export type CodeBlueprintOverlayProps = Omit<CodeBlueprintPanelProps, 'inline' | 'closeRef'>;

/** Desktop full-page modal for the solution blueprint. */
export function CodeBlueprintOverlay({
  pieces,
  lang,
  wrap = false,
  onClose,
}: CodeBlueprintOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  // Escape is owned by the focus trap below, which also restores focus to
  // whatever opened this. This handler keeps the `b` shortcut only.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      if (isEditableTarget(target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // This is a full-page modal that also sets `body { overflow: hidden }` and
  // declares aria-modal, so Tab must not walk out of it into page content the
  // assistive tech has been told is inert. The trap must also own the initial
  // focus: focusing Close from an earlier effect made the trap snapshot *that*
  // button as "previously focused", so closing dropped focus to <body>.
  useFocusTrap(true, overlayRef, {
    onEscape: onClose,
    initialFocusSelector: '.code-blueprint-close',
  });
  useBodyScrollLock(true);

  return createPortal(
    <div
      ref={overlayRef}
      className={cn('code-blueprint-overlay nodrag')}
      role="dialog"
      aria-modal="true"
      aria-label="Solution blueprint"
    >
      <button
        tabIndex={0}
        type="button"
        className="code-blueprint-backdrop"
        aria-label="Close blueprint"
        onClick={onClose}
      />
      <CodeBlueprintPanel pieces={pieces} lang={lang} wrap={wrap} onClose={onClose} />
    </div>,
    document.body,
  );
}
