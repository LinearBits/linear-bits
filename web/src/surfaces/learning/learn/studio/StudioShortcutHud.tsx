import { useEffect, useId, useRef, useState } from 'react';
import { KeyboardIcon, XIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { isEditableTarget } from '@/lib/utils/keyboard';

const STUDIO_SHORTCUTS: readonly { readonly keys: string; readonly action: string }[] = [
  { keys: '← / →', action: 'Previous / next problem in current list' },
  { keys: 'p / n', action: 'Previous / next step during a Practice Plan run' },
  { keys: '⌘K / Ctrl+K', action: 'Global search & command palette' },
  { keys: '⌘J / Ctrl+J', action: 'Open AI Coach chat drawer' },
  { keys: '⌘⇧S / Ctrl+Shift+S', action: 'Toggle Quick Scratch pad drawer' },
  { keys: 'M', action: 'Jump to Course Map & Pattern Flowchart' },
  { keys: '[', action: 'Toggle Learn navigation sidebar' },
  { keys: '?', action: 'Toggle this Studio shortcuts sheet' },
];

/**
 * Compact keyboard-shortcut cheat sheet trigger for Studio power users.
 * Opens on click or pressing `?` outside editable inputs.
 */
export function StudioShortcutHud() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && open) {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (
        event.key === '?' &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (open && rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={rootRef}>
      <Tooltip label="Keyboard shortcuts (?)" side="bottom">
        <button
          ref={triggerRef}
          tabIndex={0}
          type="button"
          data-testid="studio-shortcuts-trigger"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-label="Studio keyboard shortcuts"
          onClick={() => setOpen((prev) => !prev)}
          className="grid size-7 place-items-center rounded-md border border-edge bg-panel2/70 text-ink3 transition-[color,border-color,transform] duration-150 hover:border-border-control-hover hover:text-ink active:scale-[0.97]"
        >
          <KeyboardIcon className="size-3.5" aria-hidden="true" />
        </button>
      </Tooltip>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Studio keyboard shortcuts"
          className="absolute end-0 top-full z-[var(--z-dropdown)] mt-1.5 w-80 max-w-[calc(100vw-1.5rem)] rounded-lg border border-edge bg-panel p-3 shadow-floating"
        >
          <div className="mb-2 flex items-center justify-between gap-2 border-b border-edge/60 pb-2">
            <span className="text-xs font-semibold text-ink">Studio Keyboard Shortcuts</span>
            <button
              tabIndex={0}
              type="button"
              aria-label="Close shortcuts"
              onClick={() => setOpen(false)}
              className="grid size-6 place-items-center rounded text-ink3 hover:bg-panel2 hover:text-ink"
            >
              <XIcon className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <ul className="space-y-1.5">
            {STUDIO_SHORTCUTS.map((row) => (
              <li key={row.keys} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-ink2">{row.action}</span>
                <kbd className="shrink-0 rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-xs text-ink">
                  {row.keys}
                </kbd>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
