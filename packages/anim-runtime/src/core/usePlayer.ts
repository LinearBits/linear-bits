import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface Player {
  index: number;
  total: number;
  isPlaying: boolean;
  next: () => void;
  prev: () => void;
  reset: () => void;
  togglePlay: () => void;
  goTo: (i: number) => void;
  /** Playback speed multiplier (1 = base). */
  speed: number;
  setSpeed: (s: number) => void;
  /** A–B repeat segment (inclusive). null when unset. */
  loopStart: number | null;
  loopEnd: number | null;
  setLoopStart: (i: number | null) => void;
  setLoopEnd: (i: number | null) => void;
  clearLoop: () => void;
  /** Frame indices that auto-pause playback when reached. */
  breakpoints: Set<number>;
  toggleBreakpoint: (i: number) => void;
  /** Frame index → annotation note (bookmarks). */
  bookmarks: Map<number, string>;
  setBookmark: (i: number, note: string) => void;
  removeBookmark: (i: number) => void;
  /** Play backwards toward frame 0 (#109). */
  reversed: boolean;
  toggleReverse: () => void;
}

const BASE_MS = 1100;
const MIN_MS = 80;
const MIN_SPEED = 0.25;
const MAX_SPEED = 4;

function safeTotal(total: number): number {
  return Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
}

function clampFrameIndex(i: number, total: number): number {
  const max = Math.max(0, total - 1);
  return Number.isFinite(i) ? Math.max(0, Math.min(Math.round(i), max)) : 0;
}

function clampSpeed(s: number): number {
  return Number.isFinite(s) ? Math.max(MIN_SPEED, Math.min(MAX_SPEED, s)) : 1;
}

/**
 * @param total Frame count.
 * @param sequenceKey Identity of the sequence being played, compared by reference.
 *   Two different sequences — another animation variant, another sample input —
 *   often share a frame count, and watching `total` alone leaves the scrubber and
 *   any breakpoints from the previous timeline in place. Pass the memoized frame
 *   array (or any value whose identity changes with the sequence) to reset then.
 */
export function usePlayer(total: number, sequenceKey?: unknown): Player {
  const frameTotal = safeTotal(total);
  const [index, setIndex] = useState(0);
  const [isPlaying, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);
  const [breakpoints, setBreakpoints] = useState(() => new Set<number>());
  const [bookmarks, setBookmarks] = useState(() => new Map<number, string>());
  const [reversed, setReversed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The playback tick and togglePlay read through this instead of closing over
  // state directly, so toggling a breakpoint/loop/direction mid-playback doesn't
  // reset the timer, and togglePlay keeps a stable identity like next/prev/goTo
  // — only total/speed (below) should restart the loop.
  const latest = useRef({
    index,
    isPlaying,
    loopStart,
    loopEnd,
    breakpoints,
    reversed,
    frameTotal,
  });
  latest.current = { index, isPlaying, loopStart, loopEnd, breakpoints, reversed, frameTotal };

  const clear = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  // New sequence: rewind and drop frame-specific loop + breakpoints (speed is a user preference, kept).
  useEffect(() => {
    clear();
    setIndex(0);
    setPlaying(false);
    setLoopStart(null);
    setLoopEnd(null);
    setBreakpoints((old) => (old.size ? new Set<number>() : old));
    setBookmarks((old) => (old.size ? new Map<number, string>() : old));
    setReversed(false);
  }, [frameTotal, sequenceKey, clear]);

  // Auto-stop at the boundary: frame 0 when reversed, the last frame otherwise.
  // An A–B loop wraps instead of stopping — reverse wraps at loopStart, forward at loopEnd.
  useEffect(() => {
    if (!isPlaying) return;
    if (loopStart !== null || loopEnd !== null) {
      const start = loopStart ?? 0;
      const end = loopEnd ?? frameTotal - 1;
      if (start === end) {
        setIndex(start);
        setPlaying(false);
      }
      return;
    }
    if (reversed ? index <= 0 : index >= frameTotal - 1) setPlaying(false);
  }, [index, isPlaying, frameTotal, loopStart, loopEnd, reversed]);

  useEffect(() => {
    if (!isPlaying) return;
    const safeSpeed = Number.isFinite(speed) ? Math.max(MIN_SPEED, Math.min(MAX_SPEED, speed)) : 1;
    const ms = Math.max(MIN_MS, Math.round(BASE_MS / safeSpeed));

    let last = performance.now();
    let acc = 0;
    // Local mirror so multi-threshold catch-up steps see the updated index
    // before React re-renders `latest.current`.
    let cursor = latest.current.index;
    let alive = true;

    const stepOnce = (): boolean => {
      const { loopStart: ls, loopEnd: le, breakpoints: bps, reversed: rev } = latest.current;
      const start = ls ?? 0;
      const end = le ?? frameTotal - 1;
      let candidate = cursor + (rev ? -1 : 1);
      if ((ls !== null || le !== null) && (candidate < start || candidate > end)) {
        candidate = rev ? end : start;
      }
      const nextI = clampFrameIndex(candidate, frameTotal);
      if (nextI === cursor) {
        setPlaying(false);
        return false;
      }
      cursor = nextI;
      setIndex(nextI);
      if (bps.has(nextI)) {
        setPlaying(false); // hit a breakpoint
        return false;
      }
      return true;
    };

    const schedule = () => {
      timer.current = setTimeout(tick, Math.max(1, ms - acc));
    };

    const tick = () => {
      if (!alive) return;
      timer.current = null;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        acc = 0;
        return;
      }
      // A seek and resume in one React batch can leave the same timer running.
      cursor = latest.current.index;
      const now = performance.now();
      const dt = Math.max(0, now - last);
      last = now;
      // A long main-thread stall must not replay an entire A–B loop in one task.
      acc = Math.min(acc + dt, ms * 4);
      while (acc >= ms) {
        acc -= ms;
        if (!stepOnce()) {
          return;
        }
      }
      schedule();
    };

    const syncVisibility = () => {
      last = performance.now();
      acc = 0;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        clear();
      } else if (timer.current === null) {
        schedule();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', syncVisibility);
    }
    syncVisibility();
    return () => {
      alive = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', syncVisibility);
      }
      clear();
    };
  }, [isPlaying, frameTotal, speed, clear]);

  const next = useCallback(() => {
    setPlaying(false);
    setIndex((i) => clampFrameIndex(i + 1, latest.current.frameTotal));
  }, []);

  const prev = useCallback(() => {
    setPlaying(false);
    setIndex((i) => clampFrameIndex(i - 1, latest.current.frameTotal));
  }, []);

  const reset = useCallback(() => {
    setPlaying(false);
    setIndex(0);
  }, []);

  const goTo = useCallback((i: number) => {
    setPlaying(false);
    setIndex(clampFrameIndex(i, latest.current.frameTotal));
  }, []);

  const togglePlay = useCallback(() => {
    const total = latest.current.frameTotal;
    const { loopStart, loopEnd } = latest.current;
    if (total <= 1 || (loopStart ?? 0) === (loopEnd ?? total - 1)) {
      if (total > 1) setIndex(loopStart ?? 0);
      setPlaying(false);
      return;
    }
    // Resuming (not pausing): rewind into the loop segment, or from the boundary
    // playback last stopped at — frame 0 when reversed, the last frame otherwise.
    if (!latest.current.isPlaying) {
      setIndex((i) => {
        const { loopStart: ls, loopEnd: le, reversed: rev } = latest.current;
        const start = ls ?? 0;
        const end = le ?? total - 1;
        if (rev) {
          return i <= start || i > end ? end : i;
        }
        return i >= end || i < start ? start : i;
      });
    }
    setPlaying((p) => !p);
  }, []);

  const clearLoop = useCallback(() => {
    setLoopStart(null);
    setLoopEnd(null);
  }, []);

  const setClampedLoopStart = useCallback((i: number | null) => {
    if (i == null) {
      setLoopStart(null);
      return;
    }
    if (!latest.current.frameTotal || !Number.isFinite(i)) return;
    const clamped = clampFrameIndex(i, latest.current.frameTotal);
    setLoopStart(clamped);
    setLoopEnd((le) => (le !== null && clamped > le ? clamped : le));
  }, []);

  const setClampedLoopEnd = useCallback((i: number | null) => {
    if (i == null) {
      setLoopEnd(null);
      return;
    }
    if (!latest.current.frameTotal || !Number.isFinite(i)) return;
    const clamped = clampFrameIndex(i, latest.current.frameTotal);
    setLoopEnd(clamped);
    setLoopStart((ls) => (ls !== null && clamped < ls ? clamped : ls));
  }, []);

  const toggleBreakpoint = useCallback((i: number) => {
    if (!latest.current.frameTotal || !Number.isFinite(i)) return;
    setBreakpoints((prev) => {
      const frame = clampFrameIndex(i, latest.current.frameTotal);
      const next = new Set(prev);
      if (next.has(frame)) next.delete(frame);
      else next.add(frame);
      return next;
    });
  }, []);

  const setBookmark = useCallback((i: number, note: string) => {
    if (!latest.current.frameTotal || !Number.isFinite(i)) return;
    setBookmarks((prev) => {
      const frame = clampFrameIndex(i, latest.current.frameTotal);
      const cleanNote = note.trim();
      const next = new Map(prev);
      if (cleanNote) next.set(frame, cleanNote);
      else next.delete(frame);
      return next;
    });
  }, []);

  const removeBookmark = useCallback((i: number) => {
    if (!latest.current.frameTotal || !Number.isFinite(i)) return;
    setBookmarks((prev) => {
      const frame = clampFrameIndex(i, latest.current.frameTotal);
      const next = new Map(prev);
      next.delete(frame);
      return next;
    });
  }, []);

  const toggleReverse = useCallback(() => setReversed((r) => !r), []);

  const setClampedSpeed = useCallback((s: number) => setSpeed(clampSpeed(s)), []);

  return useMemo(
    () => ({
      index: clampFrameIndex(index, frameTotal),
      total: frameTotal,
      isPlaying,
      next,
      prev,
      reset,
      togglePlay,
      goTo,
      speed,
      setSpeed: setClampedSpeed,
      loopStart,
      loopEnd,
      setLoopStart: setClampedLoopStart,
      setLoopEnd: setClampedLoopEnd,
      clearLoop,
      breakpoints,
      toggleBreakpoint,
      bookmarks,
      setBookmark,
      removeBookmark,
      reversed,
      toggleReverse,
    }),
    [
      index,
      frameTotal,
      isPlaying,
      next,
      prev,
      reset,
      togglePlay,
      goTo,
      speed,
      setClampedSpeed,
      loopStart,
      loopEnd,
      setClampedLoopStart,
      setClampedLoopEnd,
      clearLoop,
      breakpoints,
      toggleBreakpoint,
      bookmarks,
      setBookmark,
      removeBookmark,
      reversed,
      toggleReverse,
    ],
  );
}
