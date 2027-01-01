import { chordHint } from '@/lib/utils/keyboard';
import { Suspense, useCallback, useEffect, useRef } from 'react';
import { XIcon, Maximize2Icon, NotebookPenIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  useQuickScratchState,
  closeQuickScratch,
  toggleQuickScratch,
} from '@/store/learn/quickScratchStore';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useAuthDialogRequest } from '@/platform/session/authDialogStore';
import { QuickScratchDrawerBody, preloadQuickScratchDrawer } from './preloadQuickScratch';
import { useQuickScratchUrlSync } from './useQuickScratchUrlSync';
import './QuickScratchDrawer.css';

function QuickScratchDrawerLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-1 items-center justify-center text-[length:var(--fs-sm)] text-ink3"
    >
      Opening your scratch pad…
    </div>
  );
}

export function QuickScratchDrawer() {
  const runtime = useAppRuntime();
  useQuickScratchUrlSync();
  const { open, problemTitle } = useQuickScratchState();
  const authOpen = useAuthDialogRequest() !== null;
  const { enterScratch } = useWorkspaceNavigation();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const authWasOpenRef = useRef(authOpen);

  useEffect(() => {
    const authWasOpen = authWasOpenRef.current;
    authWasOpenRef.current = authOpen;
    if (!open || !authWasOpen || authOpen) return;
    const target = lastFocusedRef.current;
    if (target?.isConnected) target.focus({ preventScroll: true });
    else dialogRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [authOpen, open]);

  const close = useCallback(() => closeQuickScratch(runtime), [runtime]);

  // Global keyboard shortcut: Cmd+Shift+S or Ctrl+Shift+S toggles scratchpad drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        toggleQuickScratch(runtime);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [runtime]);

  // A modal drawer: move focus in on open, keep Tab inside, close on Escape,
  // and hand focus back to whatever opened it — a lesson's Edit & Run included,
  // which no longer has a dialog of its own. The page behind does not scroll.
  useFocusTrap(open, dialogRef, { onEscape: close });
  useBodyScrollLock(open);

  // When opened without prior button hover (e.g. ⌘⇧S or ?scratch= URL), kick
  // off CodeMirror and the runner stylesheets in parallel with the drawer body
  // so they do not cascade into a second Suspense flash after the body mounts.
  useEffect(() => {
    if (open) preloadQuickScratchDrawer();
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      className={`quick-scratch-drawer-root fixed inset-0 z-[90] flex justify-end bg-black/60 backdrop-blur-[2px]${authOpen ? ' invisible pointer-events-none' : ''}`}
      role="dialog"
      aria-modal={authOpen ? undefined : true}
      aria-hidden={authOpen || undefined}
      aria-label="Quick Scratchpad"
      data-testid="quick-scratch-drawer"
      onFocusCapture={(event) => {
        if (!authOpen) lastFocusedRef.current = event.target as HTMLElement;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        className="quick-scratch-drawer-panel flex h-full w-full max-w-[76rem] flex-col border-s border-edge/80 bg-bg shadow-2xl"
        data-analytics-sensitive="true"
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-edge/60 bg-panel px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <NotebookPenIcon aria-hidden="true" className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold tracking-tight text-ink">
                  {problemTitle ? `${problemTitle} · Scratch` : 'Scratchpad'}
                </span>
                <span className="rounded bg-accent/10 px-1.5 py-0.2 text-2xs font-mono text-accent">
                  {chordHint('⌘⇧S')}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                close();
                enterScratch();
              }}
              title="Expand to full Scratch page"
              aria-label="Open the full Scratch page"
              className="flex items-center gap-1 rounded-md border border-edge/60 bg-panel px-2.5 py-1 text-xs font-medium text-ink2 transition-colors hover:border-accent hover:text-ink"
            >
              <Maximize2Icon aria-hidden="true" className="h-3 w-3" />
              <span className="hidden sm:inline">Scratch page</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={close}
              aria-label="Close Scratchpad drawer"
              className="rounded-md p-1.5 text-ink3 transition-[color,background-color,transform] hover:bg-edge hover:text-ink active:scale-[0.95] pointer-coarse:size-11 pointer-coarse:grid pointer-coarse:place-items-center"
            >
              <XIcon aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* The same workspace as the Scratch page: navigator and panes */}
        <Suspense fallback={<QuickScratchDrawerLoading />}>
          <QuickScratchDrawerBody />
        </Suspense>
      </div>
    </div>
  );
}
