import { useEffect, useRef } from 'react';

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
