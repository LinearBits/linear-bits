import { useEffect, useId, useRef, useState, useMemo } from 'react';
import { Keyboard, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import { compactShortcutHelp, pressableShortcuts, type DojoStep } from './DojoControlDock';
import { useDojoKeyboardFeedback } from './DojoKeyboardFeedback';

export interface DojoShortcutsPopoverProps {
  steps: DojoStep[];
  guidedKey?: string | undefined;
  className?: string;
}

export function DojoShortcutsPopover({ steps, guidedKey, className }: DojoShortcutsPopoverProps) {
  const [open, setOpen] = useState(false);
  const popoverId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const feedback = useDojoKeyboardFeedback();

  const parsedSteps = useMemo(
    () =>
      steps.map(([key, help], index) => ({
        key,
        help,
        short: compactShortcutHelp(help),
        presses: pressableShortcuts(key),
        id: `${key}-${index}`,
      })),
    [steps],
  );

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  if (!steps.length) return null;

  return (
    <div
      ref={containerRef}
      aria-label="Available shortcuts"
      className={cn('dojo-shortcuts-popover-anchor relative', className)}
    >
      <button
        type="button"
        className={cn(
          'dojo-shortcuts-toggle flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg transition-all',
          open
            ? 'bg-accent text-accent-contrast shadow-sm'
            : 'bg-surface/80 hover:bg-surface border border-edge text-ink2 hover:text-ink',
        )}
        onClick={() => {
          playDojoClick();
          setOpen((v) => !v);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
        aria-label="Toggle keyboard shortcuts reference"
        title="View keyboard controls"
      >
        <Keyboard className="h-3.5 w-3.5" aria-hidden />
        <span className="dojo-control-dock__label">Keys</span>
      </button>

      {open && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Keyboard controls reference"
          className="dojo-shortcuts-popover absolute right-0 top-full mt-2 w-72 max-w-[90vw] z-50 rounded-xl border border-edge/80 bg-panel p-3 shadow-xl animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="flex items-center justify-between pb-2 border-b border-edge/60 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink3">
              Keyboard controls
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-ink3 hover:text-ink rounded-md hover:bg-surface2 transition-colors"
              aria-label="Close shortcuts popover"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {parsedSteps.map((step) => {
              const isGuided =
                guidedKey !== undefined &&
                step.presses.some((p) => p.key.toLowerCase() === guidedKey.toLowerCase());
              return (
                <li
                  key={step.id}
                  className={cn(
                    'flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors',
                    isGuided ? 'bg-accent/10 border border-accent/20 font-medium' : 'bg-panel2/50',
                  )}
                >
                  <span className="text-ink truncate">{step.short}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {step.presses.map((press) => (
                      <kbd
                        key={press.key}
                        className="px-1.5 py-0.5 text-[length:var(--fs-tight)] font-mono font-bold rounded bg-panel border border-edge text-ink shadow-sm"
                      >
                        {press.label}
                      </kbd>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-3 pt-2 border-t border-edge/40 flex items-center justify-between text-[length:var(--fs-tight)] text-ink3">
            <span>Last key:</span>
            <span className="font-mono font-bold text-accent">{feedback.currentKey ?? '·'}</span>
          </div>
        </div>
      )}
    </div>
  );
}
