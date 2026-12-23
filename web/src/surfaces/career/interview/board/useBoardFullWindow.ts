/**
 * Full window for the Ideas board: the app header, tab strip, studio transport
 * and sidebar step aside and the canvas takes the whole viewport. Optionally
 * the real Fullscreen API on top. `\` toggles it, Esc leaves it (after Esc has
 * cleared the selection), and it survives reloads within the browser session.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import './idea-board-nav.css';

const STORAGE_KEY = 'linear-pad:board-full-window';
const CHANGE_EVENT = 'linear-pad:board-full-window-change';
const TYPING = 'input, textarea, select, [contenteditable="true"]';
const TOOL_BODIES = '.idea-interview, .idea-tool';

/** Fallback when session storage is blocked, scoped per runtime. */
const FULL_WINDOW_MEMORY_TOKEN = createRuntimeToken<{ on: boolean }>(
  'career/board-full-window-memory',
);

function memoryOf(runtime: AppRuntime): { on: boolean } {
  return runtime.get(FULL_WINDOW_MEMORY_TOKEN, () => ({ on: false }));
}

function snapshot(runtime: AppRuntime): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return memoryOf(runtime).on;
  }
}

function writeFullWindow(runtime: AppRuntime, on: boolean) {
  try {
    if (on) sessionStorage.setItem(STORAGE_KEY, 'on');
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // A blocked store keeps the mode for this page only.
  }
  memoryOf(runtime).on = on;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  document.addEventListener('fullscreenchange', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    document.removeEventListener('fullscreenchange', listener);
  };
}

const fullscreenSnapshot = () => typeof document !== 'undefined' && !!document.fullscreenElement;

export const fullscreenSupported = () =>
  typeof document !== 'undefined' &&
  !!document.fullscreenEnabled &&
  typeof document.documentElement.requestFullscreen === 'function';

export interface BoardFullWindow {
  on: boolean;
  fullscreen: boolean;
  toggle: () => void;
  exit: () => void;
  /** Real fullscreen (implies full window); toggles off when already fullscreen. */
  toggleFullscreen: () => void;
  /** A short "Esc to exit" hint is showing. */
  hint: boolean;
}

export function useBoardFullWindow({
  enabled,
  canExitOnEscape,
}: {
  /** The board is the visible view. */
  enabled: boolean;
  /** Esc only leaves full window when nothing else (a selection, a gesture) wants it. */
  canExitOnEscape: () => boolean;
}): BoardFullWindow {
  const runtime = useAppRuntime();
  const readOn = useCallback(() => snapshot(runtime), [runtime]);
  const on = useSyncExternalStore(subscribe, readOn, () => false);
  const fullscreen = useSyncExternalStore(subscribe, fullscreenSnapshot, () => false);
  const [hint, setHint] = useState(false);
  const canExitRef = useRef(canExitOnEscape);
  canExitRef.current = canExitOnEscape;
  const hintTimer = useRef<number | undefined>(undefined);

  const flashHint = useCallback(() => {
    setHint(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(false), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(hintTimer.current), []);
  // Real fullscreen is the page's, not the board's: leaving the board (another
  // route, another problem's canvas) must not strand the app in it.
  useEffect(
    () => () => {
      if (typeof document !== 'undefined' && document.fullscreenElement)
        void document.exitFullscreen?.().catch(() => {});
    },
    [],
  );

  const exit = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    writeFullWindow(runtime, false);
    setHint(false);
  }, [runtime]);

  const toggle = useCallback(() => {
    if (snapshot(runtime)) exit();
    else {
      writeFullWindow(runtime, true);
      flashHint();
    }
  }, [exit, flashHint, runtime]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
      return;
    }
    writeFullWindow(runtime, true);
    // The whole page goes fullscreen so popovers and dialogs portalled to <body> still show.
    void document.documentElement.requestFullscreen?.().catch(() => flashHint());
  }, [flashHint, runtime]);

  // The page-level switch the CSS keys off; only while the board is on screen.
  useEffect(() => {
    if (!enabled || !on) return;
    const root = document.documentElement;
    root.dataset.boardFullWindow = '';
    return () => {
      delete root.dataset.boardFullWindow;
    };
  }, [enabled, on]);

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as Element | null;
      if (target instanceof Element && (target.closest(TYPING) || target.closest(TOOL_BODIES)))
        return;
      if (event.key === '\\') {
        event.preventDefault();
        toggle();
      } else if (event.key === 'Escape' && snapshot(runtime) && canExitRef.current()) {
        exit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, toggle, exit, runtime]);

  // One object per state change, not per render: the nav controls are memoised on it.
  return useMemo(
    () => ({ on, fullscreen, toggle, exit, toggleFullscreen, hint }),
    [on, fullscreen, toggle, exit, toggleFullscreen, hint],
  );
}
