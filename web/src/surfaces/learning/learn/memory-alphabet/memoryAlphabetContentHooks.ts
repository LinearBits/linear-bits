import { useCallback, useEffect, useRef, useState } from 'react';
import { subscribeAppUrl } from '@/lib/navigation/appRoute';
import {
  parseMemoryAlphabetHash,
  writeMemoryAlphabetHash,
  type MemoryAlphabetMode,
} from '@/lib/navigation/memoryAlphabetRoute';
import { readAlphabetMode } from './memoryAlphabetContentModel';

/**
 * A callback with one identity for the studio's life that always runs the
 * latest render's handler. Every shown tab stays mounted (the story and room
 * drafts live in them), so a fresh closure per render re-rendered all of them
 * on each search keystroke and each tick of the picture-size slider.
 */
export function useLatestHandler<Args extends unknown[], Result>(
  handler: (...args: Args) => Result,
): (...args: Args) => Result {
  const ref = useRef(handler);
  ref.current = handler;
  return useCallback((...args: Args) => ref.current(...args), []);
}

/**
 * The studio tab, kept in step with the URL hash, plus every tab shown so far
 * (a shown panel stays mounted).
 */
export function useAlphabetMode() {
  const [mode, setMode] = useState<MemoryAlphabetMode>(readAlphabetMode);
  const [shownModes, setShownModes] = useState<ReadonlySet<MemoryAlphabetMode>>(
    () => new Set([mode]),
  );
  if (!shownModes.has(mode)) setShownModes(new Set(shownModes).add(mode));
  const goToMode = useCallback((next: MemoryAlphabetMode) => {
    setMode(next);
    writeMemoryAlphabetHash(next, { replace: false });
  }, []);
  useEffect(() => {
    const sync = () => {
      const parsed = parseMemoryAlphabetHash(location.hash, location.pathname);
      if (!parsed?.mode) return;
      setMode(parsed.mode);
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
      unsub();
    };
  }, []);
  return { mode, shownModes, goToMode };
}

export function useBeforeUnloadWarning(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [active]);
}

/** True while the browser prints, so the print sheet renders its plates. */
export function usePrintPlates() {
  const [printPlates, setPrintPlates] = useState(false);
  useEffect(() => {
    const enable = () => setPrintPlates(true);
    const disable = () => setPrintPlates(false);
    window.addEventListener('beforeprint', enable);
    window.addEventListener('afterprint', disable);
    return () => {
      window.removeEventListener('beforeprint', enable);
      window.removeEventListener('afterprint', disable);
    };
  }, []);
  return [printPlates, setPrintPlates] as const;
}
