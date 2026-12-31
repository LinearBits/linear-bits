import { useEffect, useRef } from 'react';
import { useWorkspaceAppearance } from '@/store/workspace';
import { TransportBar } from './TransportBarCore';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { XIcon } from 'lucide-react';

/** Collapsible mobile transport — hamburger sheet on narrow viewports. */
export function MobileTransportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { tweaks } = useWorkspaceAppearance();
  const sheetRef = useRef<HTMLDivElement>(null);
  const shown = open && tweaks.controls;
  useFocusTrap(shown, sheetRef, { onEscape: onClose });

  useEffect(() => {
    if (!shown) return;
    const prevOverflow = document.body.style.overflow;
    const prevTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.touchAction = prevTouchAction;
    };
  }, [shown]);

  if (!shown) return null;

  return (
    <>
      <div
        className="mobile-transport-sheet__backdrop fixed inset-0 z-[calc(var(--z-modal,100)-1)] bg-bg/60 backdrop-blur-sm md:hidden"
        style={{ touchAction: 'none' }}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={sheetRef}
        className={cn(
          'mobile-transport-sheet fixed inset-x-0 bottom-0 z-[var(--z-modal,100)] max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-edge bg-[var(--surface-glass)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-theme-xl backdrop-blur-xl md:hidden',
          'motion-safe:animate-in motion-safe:slide-in-from-bottom motion-safe:duration-200',
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Transport controls"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="h-1.5 w-12 rounded-full bg-edge" aria-hidden />
          <span className="text-[length:var(--fs-tight)] font-semibold uppercase tracking-[0.14em] text-ink3">
            Transport
          </span>
          <button
            tabIndex={0}
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-full text-ink3 transition-colors hover:bg-panel2 hover:text-ink active:scale-95"
            aria-label="Close transport controls"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <TransportBar />
      </div>
    </>
  );
}
