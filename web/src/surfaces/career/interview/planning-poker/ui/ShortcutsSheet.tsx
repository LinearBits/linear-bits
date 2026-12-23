/**
 * Keyboard-shortcut cheat sheet. Opened with `?`, closed with `?` / Escape /
 * the backdrop. Host-only rows (reveal, next, timer) are hidden for guests so
 * the list only shows what that person can actually do.
 */
import { memo, useEffect, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from 'lucide-react';
import { trapSheetTab } from './pokerFocusTrap';
import { usePokerStrings } from '../strings';

const Keys = memo(function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {keys.map((k) => (
        <kbd
          key={k}
          className="min-w-6 rounded-md border border-white/60 bg-white/80 px-1.5 py-0.5 text-center font-mono text-xs font-black text-slate-700 shadow-sm dark:border-white/15 dark:bg-white/10 dark:text-slate-100"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
});

export const ShortcutsSheet = memo(function ShortcutsSheet({
  isHost,
  onClose,
}: {
  isHost: boolean;
  onClose: () => void;
}) {
  const t = usePokerStrings();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rows = useMemo(
    () => [
      { keys: ['1', '–', '9'], label: t.poker.shortcuts.vote },
      { keys: ['C'], label: t.poker.shortcuts.clear },
      ...(isHost
        ? [
            { keys: ['Space'], label: t.poker.shortcuts.reveal },
            { keys: ['N'], label: t.poker.shortcuts.next },
            { keys: ['T'], label: t.poker.shortcuts.timer },
          ]
        : []),
      { keys: ['B'], label: t.poker.shortcuts.backlog },
      { keys: ['Z'], label: 'Zen Focus Mode' },
      { keys: ['M'], label: 'Toggle Sound Effects' },
      { keys: ['?'], label: t.poker.shortcuts.help },
    ],
    [isHost, t],
  );

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusFrame = requestAnimationFrame(() => closeRef.current?.focus());
    return () => {
      cancelAnimationFrame(focusFrame);
      requestAnimationFrame(() => {
        if (previouslyFocused?.isConnected) previouslyFocused.focus();
      });
    };
  }, []);

  const trapFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    trapSheetTab(event, dialogRef.current);
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={t.poker.shortcutsTitle}
        onKeyDown={trapFocus}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-sm flex-col rounded-[1.5rem] border border-white/60 bg-white/95 p-4 shadow-[0_24px_70px_rgba(15,23,42,0.3)] gn-fadein dark:border-white/10 dark:bg-slate-950/95"
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-black text-slate-950 dark:text-white">
            {t.poker.shortcutsTitle}
          </span>
          <button
            tabIndex={0}
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.header.close}
            className="grid h-11 w-11 place-items-center rounded-xl text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
        <ul className="ws-scroll min-h-0 flex-1 overflow-y-auto flex flex-col gap-1.5">
          {rows.map((r) => (
            <li
              key={r.label}
              className="flex items-center justify-between gap-3 rounded-xl border border-white/60 bg-white/60 px-3 py-2 dark:border-white/10 dark:bg-white/5"
            >
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {r.label}
              </span>
              <Keys keys={r.keys} />
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
});
