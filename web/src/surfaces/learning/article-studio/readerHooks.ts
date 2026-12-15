import { useEffect, useState, type RefObject } from 'react';
import { readViewerValue, writeViewerValue } from './viewerHooks';

type ReadingState = Readonly<{ progress: number; active: string | null }>;

/**
 * How far through the prose the reader is, and which section they are in. The
 * `.article-studio` element is the scroller (it owns `overflow-y`), so that is
 * where the scroll listener goes; a page that scrolls the window instead is
 * measured through the same prose rectangle.
 */
export function useReadingProgress(
  rootRef: RefObject<HTMLElement | null>,
  proseRef: RefObject<HTMLElement | null>,
  ids: readonly string[],
  enabled: boolean,
): ReadingState {
  const [state, setState] = useState<ReadingState>({ progress: 0, active: null });
  const key = ids.join('|');
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !enabled) {
      setState({ progress: 0, active: null });
      return;
    }
    let frame = 0;
    const elements: Array<HTMLElement | null> = ids.map((id) => document.getElementById(id));
    const measure = () => {
      frame = 0;
      const prose = proseRef.current;
      if (!prose) return;
      const scrolls = root.scrollHeight - root.clientHeight > 1;
      const viewTop = scrolls ? root.getBoundingClientRect().top : 0;
      const viewHeight = scrolls ? root.clientHeight : window.innerHeight;
      const rect = prose.getBoundingClientRect();
      const span = Math.max(1, rect.height - viewHeight * 0.55);
      const progress = Math.min(1, Math.max(0, (viewTop - rect.top + 80) / span));
      const line = viewTop + 140;
      let active: string | null = null;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (!id) continue;
        let heading = elements[i];
        if (!heading || !heading.isConnected) {
          heading = document.getElementById(id);
          elements[i] = heading;
        }
        if (!heading) continue;
        if (heading.getBoundingClientRect().top <= line) active = id;
        else break;
      }
      const rounded = Math.round(progress * 100) / 100;
      setState((previous) =>
        previous.progress === rounded && previous.active === active
          ? previous
          : { progress: rounded, active },
      );
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    root.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      root.removeEventListener('scroll', schedule);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
    // `ids` is compared by content through `key`, so a new array of the same ids does not re-bind.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootRef, proseRef, key, enabled]);
  return state;
}

/** True once the element has scrolled out above the scroller's top edge. */
export function usePassed(
  rootRef: RefObject<HTMLElement | null>,
  targetRef: RefObject<HTMLElement | null>,
) {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const target = targetRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const root = rootRef.current;
    const scrolls = root ? root.scrollHeight - root.clientHeight > 1 : false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        setPassed(
          !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0),
        );
      },
      { root: scrolls ? root : null, threshold: 0 },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [rootRef, targetRef]);
  return passed;
}

/** Text size, face and the side outline are a per-reader comfort, so they live in this browser only. */
export type TextSize = 's' | 'm' | 'l';
type TextFace = 'serif' | 'sans';
export type ReaderPrefs = Readonly<{ size: TextSize; face: TextFace; outline: boolean }>;
export const DEFAULT_READER_PREFS: ReaderPrefs = { size: 'm', face: 'serif', outline: true };
const PREFS_KEY = 'article-studio:reader-prefs';

function readReaderPrefs(): ReaderPrefs {
  try {
    const raw = JSON.parse(readViewerValue(PREFS_KEY) ?? '{}') as {
      size?: unknown;
      face?: unknown;
      outline?: unknown;
    };
    return {
      size: raw.size === 's' || raw.size === 'l' ? raw.size : DEFAULT_READER_PREFS.size,
      face: raw.face === 'sans' ? 'sans' : DEFAULT_READER_PREFS.face,
      outline: typeof raw.outline === 'boolean' ? raw.outline : DEFAULT_READER_PREFS.outline,
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

export function useReaderPrefs() {
  const [prefs, setPrefs] = useState(readReaderPrefs);
  const update = (patch: Partial<ReaderPrefs>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      writeViewerValue(PREFS_KEY, JSON.stringify(next));
      return next;
    });
  };
  return [prefs, update] as const;
}
