/** Keyboard shortcuts reference overlay (desktop). Escape or ✕ closes. */
import { useRef } from 'react';
import { XIcon } from 'lucide-react';
import { focusRing, useFocusTrap } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';

export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  const t = useArcadeStrings();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef, { onEscape: onClose, initialFocusSelector: '[data-autofocus]' });

  const rows: [string, string][] = [
    ['/', t.shortcuts.searchLabel],
    ['1–9', t.shortcuts.digitsLabel],
    ['R', t.shortcuts.readyLabel],
    ['S', t.shortcuts.surpriseLabel],
    ['I', t.shortcuts.inviteLabel],
    ['M', t.shortcuts.recenterLabel],
    ['?', t.shortcuts.helpLabel],
  ];

  return (
    <div
      ref={dialogRef}
      className="absolute inset-0 z-[var(--z-modal)] grid place-items-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t.shortcuts.title}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={t.shortcuts.close}
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px]"
      />
      <div className="gn-fadein relative w-full max-w-sm rounded-[1.75rem] border border-edge bg-panel p-4 shadow-[0_30px_90px_rgba(15,23,42,0.35)]">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="m-0 text-xs font-black uppercase tracking-[0.18em] text-ink3">
            {t.shortcuts.title}
          </h2>
          <button
            tabIndex={0}
            type="button"
            data-autofocus
            aria-label={t.shortcuts.close}
            onClick={onClose}
            className={cn(
              focusRing,
              'grid h-9 w-9 touch-manipulation place-items-center rounded-xl text-ink3 transition hover:bg-panelup hover:text-ink motion-reduce:transition-none',
            )}
          >
            <XIcon aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <dl className="m-0 flex flex-col gap-1.5">
          {rows.map(([key, label]) => (
            <div key={key} className="flex items-center gap-3">
              <dt className="shrink-0">
                <kbd
                  dir="ltr"
                  className="grid min-w-[2.25rem] place-items-center rounded-lg border border-edge2 bg-panel px-1.5 py-1 font-mono text-[length:var(--fs-2xs)] font-black text-ink2 shadow-[0_2px_0_rgba(15,23,42,0.12)]"
                >
                  {key}
                </kbd>
              </dt>
              <dd className="m-0 text-xs font-semibold text-ink2">{label}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
