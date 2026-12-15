import { useCallback, useEffect, useRef, useState } from 'react';

interface PageHiddenInfo {
  final: boolean;
}

export type PageHiddenHandler = (info: PageHiddenInfo) => void;

export function onPageHidden(handler: PageHiddenHandler): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => undefined;
  const onPageHide = (): void => handler({ final: true });
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') handler({ final: false });
  };
  window.addEventListener('pagehide', onPageHide);
  document.addEventListener('visibilitychange', onVisibility);
  return () => {
    window.removeEventListener('pagehide', onPageHide);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

export function useOnPageHidden(handler: PageHiddenHandler): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => onPageHidden((info) => handlerRef.current(info)), []);
}

export function usePendingEditorChange<T, Handler>(
  delay: number,
  readOnly: boolean,
  onChange: Handler,
  commit: (value: T, handler: Handler, mounted: boolean) => void,
) {
  const onChangeRef = useRef(onChange);
  // A pending edit belongs to the last editable render.
  if (!readOnly) onChangeRef.current = onChange;
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const mountedRef = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<T | null>(null);
  const deferred = useRef(false);
  const [resyncTick, setResyncTick] = useState(0);

  const stopTimer = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const deferIncoming = useCallback(() => {
    if (pending.current === null) return false;
    deferred.current = true;
    return true;
  }, []);
  const settle = useCallback(
    (save: boolean) => {
      stopTimer();
      const value = pending.current;
      pending.current = null;
      if (save && value !== null) commitRef.current(value, onChangeRef.current, mountedRef.current);
      if (deferred.current) {
        deferred.current = false;
        if (mountedRef.current) setResyncTick((tick) => tick + 1);
      }
    },
    [stopTimer],
  );
  const cancel = useCallback(() => settle(false), [settle]);
  const flush = useCallback(() => settle(true), [settle]);
  const schedule = useCallback(
    (value: T) => {
      stopTimer();
      pending.current = value;
      timer.current = setTimeout(flush, delay);
    },
    [delay, flush, stopTimer],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      flush();
    };
  }, [flush]);
  useOnPageHidden(flush);

  return { onChangeRef, mountedRef, schedule, stopTimer, flush, cancel, deferIncoming, resyncTick };
}
