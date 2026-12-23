import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  buildFlipFaces,
  captureBookSpread,
  prefersReducedMotion,
  waitForPaint,
  type BookFlipFaces,
  type BookSpreadSnapshot,
} from './bookSpreadSnapshot';
import { takeBookTurnDirection, type BookTurnDirection } from '@/store/study/bookTurnStore';

/** Delay after an open/theme change before the rolling snapshot is attempted. */
const SNAPSHOT_SETTLE_MS = 600;
/** Upper bound on waiting for an idle period once settled. */
const SNAPSHOT_IDLE_TIMEOUT_MS = 2000;

interface BookPageTurnState {
  /**
   * Last problem the book rendered. Stored per runtime so it survives the
   * overview remounting between stages — the page-flip fires only on a real
   * problem switch, never on a stage return or first open.
   */
  lastBookItemId: string | null;
  /** Rolling full-spread PNG so the next turn has an outgoing face immediately. */
  cachedSpreadSnapshot: BookSpreadSnapshot | null;
  /** Problem the cached snapshot shows; null when unknown (test seeds). */
  cachedSpreadItemId: string | null;
}

const BOOK_PAGE_TURN_TOKEN = createRuntimeToken<BookPageTurnState>('learning/book-page-turn');

function stateOf(runtime: AppRuntime): BookPageTurnState {
  return runtime.get(BOOK_PAGE_TURN_TOKEN, () => ({
    lastBookItemId: null,
    cachedSpreadSnapshot: null,
    cachedSpreadItemId: null,
  }));
}

type BookFlip = {
  direction: BookTurnDirection;
  id: number;
  faces: BookFlipFaces;
};

/** Test seam: clear runtime flip cache between Vitest cases. */
export function __resetBookOverviewStateForTests(runtime: AppRuntime = currentAppRuntime()) {
  const state = stateOf(runtime);
  state.lastBookItemId = null;
  state.cachedSpreadSnapshot = null;
  state.cachedSpreadItemId = null;
}

/** Test seam: seed the rolling outgoing snapshot used by content-aware flips. */
export function __setCachedSpreadForTests(
  snapshot: BookSpreadSnapshot | null,
  runtime: AppRuntime = currentAppRuntime(),
) {
  const state = stateOf(runtime);
  state.cachedSpreadSnapshot = snapshot;
  state.cachedSpreadItemId = null;
}

export type UseBookPageTurnOptions = {
  itemId: string;
  theme: string;
  typeSize: number;
  pagesRef: RefObject<HTMLDivElement | null>;
};

export type UseBookPageTurnResult = {
  flip: BookFlip | null;
  freezeSrc: string | null;
  clearTurn: (flipId: number) => void;
};

/**
 * Content-aware page-turn state machine for the problem overview book.
 * Captures outgoing/incoming spread halves and drives freeze + flip overlays.
 */
export function useBookPageTurn({
  itemId,
  theme,
  typeSize,
  pagesRef,
}: UseBookPageTurnOptions): UseBookPageTurnResult {
  const runtime = useAppRuntime();
  const state = stateOf(runtime);
  const [flip, setFlip] = useState<BookFlip | null>(null);
  const [freezeSrc, setFreezeSrc] = useState<string | null>(null);
  const flipSeq = useRef(0);
  const turnGen = useRef(0);
  const snapshotGen = useRef(0);
  const busyRef = useRef(false);

  // Keep a rolling outgoing snapshot while the spread is idle. The capture
  // (html-to-image + PNG encode) is main-thread heavy, so it waits for the newly
  // opened spread to settle and then for an idle period rather than landing in
  // the open itself.
  useEffect(() => {
    if (flip || freezeSrc || prefersReducedMotion()) return;
    let idleId: number | null = null;
    // A capture still encoding when the spread switches (or unmounts) shows the
    // page that was open when it started; labelled with this run's itemId it
    // would hand the next turn a stale outgoing face.
    const gen = ++snapshotGen.current;
    const capture = () => {
      idleId = null;
      const el = pagesRef.current;
      if (!el || busyRef.current) return;
      void captureBookSpread(el).then((snap) => {
        if (snap && snapshotGen.current === gen && !busyRef.current) {
          state.cachedSpreadSnapshot = snap;
          state.cachedSpreadItemId = itemId;
        }
      });
    };
    const id = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(capture, { timeout: SNAPSHOT_IDLE_TIMEOUT_MS });
      } else {
        capture();
      }
    }, SNAPSHOT_SETTLE_MS);
    return () => {
      snapshotGen.current += 1;
      window.clearTimeout(id);
      if (idleId != null) window.cancelIdleCallback(idleId);
    };
  }, [itemId, theme, typeSize, flip, freezeSrc, pagesRef, state]);

  // Unmount invalidates any turn still awaiting paint or capture.
  useEffect(
    () => () => {
      turnGen.current += 1;
    },
    [],
  );

  // Trigger the turn in the SAME commit as the content swap (layout effect, before
  // paint). Freeze with the outgoing snapshot so the new page never flashes.
  useLayoutEffect(() => {
    const previousItemId = state.lastBookItemId;
    if (previousItemId === null || previousItemId === itemId) {
      state.lastBookItemId = itemId;
      takeBookTurnDirection();
      return;
    }
    state.lastBookItemId = itemId;

    // Invalidate any in-flight capture from the previous switch.
    const gen = ++turnGen.current;

    const dir = takeBookTurnDirection(itemId);
    if ((dir !== 'next' && dir !== 'prev') || prefersReducedMotion()) {
      busyRef.current = false;
      setFreezeSrc(null);
      setFlip(null);
      return;
    }

    // A switch before the idle capture ran must not show an older problem's page.
    const outgoing =
      state.cachedSpreadItemId === null || state.cachedSpreadItemId === previousItemId
        ? state.cachedSpreadSnapshot
        : null;
    const seq = ++flipSeq.current;
    busyRef.current = true;

    if (outgoing) setFreezeSrc(outgoing.dataUrl);
    else setFreezeSrc(null);

    void (async () => {
      await waitForPaint();
      if (turnGen.current !== gen) return;

      const incoming = pagesRef.current ? await captureBookSpread(pagesRef.current) : null;
      if (turnGen.current !== gen) return;

      const faces = buildFlipFaces(dir, outgoing, incoming);
      setFlip({ direction: dir, id: seq, faces });
      // Leaf covers the turn; drop the full-spread freeze once the flip mounts.
      setFreezeSrc(null);
    })();
  }, [itemId, pagesRef, state]);

  const clearTurn = (flipId: number) => {
    setFlip((cur) => (cur?.id === flipId ? null : cur));
    setFreezeSrc(null);
    busyRef.current = false;
  };

  return { flip, freezeSrc, clearTurn };
}
