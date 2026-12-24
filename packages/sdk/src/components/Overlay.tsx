import { useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@linearbits/design/ui/cn';
import { useBodyScrollLock } from '@linearbits/design/ui/useBodyScrollLock';
import { useFocusTrap } from '@linearbits/design/ui/useFocusTrap';
import { useModuleScreen } from './screen';

/**
 * Right-hand side sheet (record detail, create / edit forms) and the centred
 * confirm dialog. Both trap focus, close on Escape, and restore focus to the
 * trigger — Learn's dialog behaviour, drawn in ERP proportions. When the
 * trigger is removed or disabled by what the dialog did, focus goes to
 * `restoreFocusTo` instead of the page body.
 */
export function Overlay({
  open,
  onClose,
  labelledBy,
  describedBy,
  className,
  role = 'dialog',
  dir,
  restoreFocusTo,
  children,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly labelledBy: string;
  readonly describedBy?: string | undefined;
  readonly className: string;
  readonly role?: 'dialog' | 'alertdialog';
  readonly dir?: 'ltr' | 'rtl' | 'auto' | undefined;
  readonly restoreFocusTo?: RefObject<HTMLElement | null> | undefined;
  readonly children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Portalled out of the app frame, so the screen's hue is set here again.
  const hue = useModuleScreen()?.hue ?? 'indigo';
  useFocusTrap(open, panelRef, { onEscape: onClose, fallbackFocusRef: restoreFocusTo });
  useBodyScrollLock(open);
  if (!open || typeof document === 'undefined') return null;
  // The ERP page's compact or spacious type scale; comfortable follows the app's, as the page does.
  const erpDensity = document.documentElement.dataset['erpDensity'];
  const density = erpDensity === 'compact' || erpDensity === 'spacious' ? erpDensity : undefined;
  return createPortal(
    <div
      data-erp-hue={hue}
      data-density={density}
      className="erp-overlay fixed inset-0 z-[80] flex"
    >
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="absolute inset-0 cursor-default bg-[color:color-mix(in_srgb,var(--bg)_70%,transparent)] backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role={role}
        dir={dir}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={cn('relative flex min-w-0 flex-col bg-panel text-ink shadow-xl', className)}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
