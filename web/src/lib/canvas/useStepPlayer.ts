import { useEffect, useState } from 'react';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';

export interface StepPlayerOptions {
  intervalMs: number;
  /** Pause without unmounting (e.g. card scrolled offscreen). */
  playing?: boolean;
}

/**
 * The one looping step driver for preview/motion canvases (replaces the
 * per-page 520/620/1050ms interval implementations). Freezes under
 * prefers-reduced-motion and when the document is hidden.
 */
export function useStepPlayer(
  stepCount: number,
  { intervalMs, playing = true }: StepPlayerOptions,
): number {
  const [step, setStep] = useState(0);
  // Reactive rather than snapshotted at mount: a ref meant toggling the OS
  // setting did nothing until every animated card happened to remount.
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!playing || reduced || stepCount <= 1) return undefined;
    if (typeof document === 'undefined' || !Number.isFinite(intervalMs) || intervalMs <= 0) {
      return undefined;
    }
    let id: number | null = null;
    const tick = () => setStep((s) => (s + 1) % stepCount);
    const syncVisibility = () => {
      if (document.hidden) {
        if (id !== null) window.clearInterval(id);
        id = null;
      } else if (id === null) {
        id = window.setInterval(tick, Math.max(16, intervalMs));
      }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      if (id !== null) window.clearInterval(id);
    };
  }, [playing, reduced, stepCount, intervalMs]);

  useEffect(() => {
    setStep((s) => (stepCount > 0 ? s % stepCount : 0));
  }, [stepCount]);

  return step;
}
