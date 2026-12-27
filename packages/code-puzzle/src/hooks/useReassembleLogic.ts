import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core';
import type { CodePiece } from '../code/codePieces';
import { shuffle } from '../internal/shuffle';
import { balanceTrayColumns } from '../code/trayLayout';
import { hapticError, hapticSuccess } from '@linearbits/design/ui/haptic';
import { isEditableTarget } from '../internal/keyboard';

const FINISH_MS = 400;
const WRONG_MS = 350;
const PLACE_ENTER_MS = 220;

function isButtonTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('button, a[href], [role="button"]') !== null;
}

const MOBILE_WRAP_COLS = 22;

function isCodePiece(value: CodePiece | undefined): value is CodePiece {
  return Boolean(value);
}

function normalizeMistakes(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/**
 * Placement is strictly in order, so saved progress is only good as far as it
 * still matches the pieces in order. Dropping just the stale ids turned
 * [p0, p1-old, p2] into [p0, p2]: the drill then asked for p2 again while the
 * real p1 sat in the tray, and nothing could be placed until Reset.
 */
function piecesFromIds(all: CodePiece[], ids: string[] | undefined): CodePiece[] {
  if (!ids?.length) return [];
  const restored: CodePiece[] = [];
  for (let index = 0; index < ids.length && index < all.length; index += 1) {
    if (ids[index] !== all[index]!.id) break;
    restored.push(all[index]!);
  }
  return restored;
}

function orderTray(all: CodePiece[], placedIds: string[], trayIds: string[]): CodePiece[] {
  const byId = new Map(all.map((p) => [p.id, p]));
  const placedSet = new Set(placedIds);
  const traySet = new Set<string>();
  const ordered = trayIds
    .map((id) => {
      if (traySet.has(id) || placedSet.has(id)) return undefined;
      traySet.add(id);
      return byId.get(id);
    })
    .filter(isCodePiece);
  const missing = all.filter((p) => !placedSet.has(p.id) && !traySet.has(p.id));
  return [...ordered, ...missing];
}

export function useReassembleLogic({
  pieces,
  variant = 'default',
  initialPlacedIds,
  initialTrayIds,
  initialMistakes = 0,
  initialBlueprint = false,
  onComplete,
  onProgress,
  resetOnWrong = false,
  rootRef,
  assembledRef,
}: {
  pieces: CodePiece[];
  variant?: 'default' | 'mobile';
  initialPlacedIds?: string[];
  initialTrayIds?: string[];
  initialMistakes?: number;
  /** Open the solution blueprint on mount (mobile assembly studies it first). */
  initialBlueprint?: boolean;
  onComplete: (placed: CodePiece[], mistakes: number) => void;
  onProgress?: (placedIds: string[], trayIds: string[], mistakes: number) => void;
  resetOnWrong?: boolean;
  rootRef: RefObject<HTMLDivElement | null>;
  assembledRef: RefObject<HTMLDivElement | null>;
}) {
  const [placed, setPlaced] = useState<CodePiece[]>(() => piecesFromIds(pieces, initialPlacedIds));
  // The tray is built from what was actually restored, so pieces cut from a
  // stale prefix fall back into it instead of vanishing from both lists.
  const [tray, setTray] = useState<CodePiece[]>(() => {
    const restoredIds = piecesFromIds(pieces, initialPlacedIds).map((p) => p.id);
    if (initialTrayIds?.length) return orderTray(pieces, restoredIds, initialTrayIds);
    const placedSet = new Set(restoredIds);
    return shuffle(pieces.filter((p) => !placedSet.has(p.id)));
  });
  const [mistakes, setMistakes] = useState(() => normalizeMistakes(initialMistakes));
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showOverview, setShowOverview] = useState(initialBlueprint);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [lastPlacedId, setLastPlacedId] = useState<string | null>(null);
  const [liveMessage, setLiveMessage] = useState('');
  const completedRef = useRef(false);
  const lastPlacedTimerRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const focusRafRef = useRef<number | null>(null);
  const piecesSig = useMemo(() => pieces.map((p) => p.id).join('\0'), [pieces]);
  const prevPiecesSigRef = useRef(piecesSig);

  useEffect(() => {
    if (prevPiecesSigRef.current === piecesSig) return;
    prevPiecesSigRef.current = piecesSig;
    if (lastPlacedTimerRef.current !== null) window.clearTimeout(lastPlacedTimerRef.current);
    if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
    lastPlacedTimerRef.current = null;
    wrongTimerRef.current = null;
    const restored = piecesFromIds(pieces, initialPlacedIds);
    const restoredIds = restored.map((p) => p.id);
    setPlaced(restored);
    if (initialTrayIds?.length) {
      setTray(orderTray(pieces, restoredIds, initialTrayIds));
    } else {
      const placedSet = new Set(restoredIds);
      setTray(shuffle(pieces.filter((p) => !placedSet.has(p.id))));
    }
    setMistakes(normalizeMistakes(initialMistakes));
    setWrongId(null);
    setLastPlacedId(null);
    setLiveMessage('');
    setShowHint(false);
    setSelectedIdx(null);
    setCompleting(false);
    completedRef.current = false;
  }, [pieces, piecesSig, initialPlacedIds, initialTrayIds, initialMistakes]);
  const mobileWrap = variant === 'mobile';
  const mobileTrayColumns = useMemo(
    () => (mobileWrap ? balanceTrayColumns(tray, 2, MOBILE_WRAP_COLS) : null),
    [mobileWrap, tray],
  );

  const expected = pieces[placed.length];
  const done =
    prevPiecesSigRef.current === piecesSig && pieces.length > 0 && placed.length === pieces.length;
  const progressPct = pieces.length > 0 ? (placed.length / pieces.length) * 100 : 0;

  const emitProgress = useCallback(
    (nextPlaced: CodePiece[], nextTray: CodePiece[], nextMistakes: number) => {
      onProgress?.(
        nextPlaced.map((p) => p.id),
        nextTray.map((p) => p.id),
        nextMistakes,
      );
    },
    [onProgress],
  );

  const resetBoard = useCallback(
    (nextMistakes: number) => {
      if (lastPlacedTimerRef.current !== null) window.clearTimeout(lastPlacedTimerRef.current);
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
      lastPlacedTimerRef.current = null;
      wrongTimerRef.current = null;
      completedRef.current = false;
      setCompleting(false);
      const shuffled = shuffle(pieces);
      setPlaced([]);
      setTray(shuffled);
      setMistakes(nextMistakes);
      setWrongId(null);
      setShowHint(false);
      setShowOverview(false);
      setSelectedIdx(null);
      setLastPlacedId(null);
      setLiveMessage('');
      emitProgress([], shuffled, nextMistakes);
    },
    [pieces, emitProgress],
  );

  const reset = useCallback(() => {
    resetBoard(0);
  }, [resetBoard]);

  const tryPlace = useCallback(
    (piece: CodePiece, trayIndex?: number) => {
      if (!expected || done || completing) return false;
      if (trayIndex !== undefined) setSelectedIdx(trayIndex);
      if (piece.id === expected.id) {
        if (wrongTimerRef.current !== null) {
          window.clearTimeout(wrongTimerRef.current);
          wrongTimerRef.current = null;
        }
        setWrongId(null);
        const nextPlaced = [...placed, piece];
        const nextTray = tray.filter((x) => x.id !== piece.id);
        setPlaced(nextPlaced);
        setTray(nextTray);
        setShowHint(false);
        setSelectedIdx(null);
        setLastPlacedId(piece.id);
        if (lastPlacedTimerRef.current !== null) window.clearTimeout(lastPlacedTimerRef.current);
        lastPlacedTimerRef.current = window.setTimeout(() => {
          setLastPlacedId(null);
          lastPlacedTimerRef.current = null;
        }, PLACE_ENTER_MS);
        hapticSuccess();
        setLiveMessage(`Correct — block ${nextPlaced.length} of ${pieces.length}`);
        emitProgress(nextPlaced, nextTray, mistakes);
        const rootEl = rootRef.current;
        if (rootEl && rootEl.contains(document.activeElement)) {
          if (focusRafRef.current !== null) cancelAnimationFrame(focusRafRef.current);
          focusRafRef.current = requestAnimationFrame(() => {
            focusRafRef.current = null;
            if (rootRef.current && !rootRef.current.contains(document.activeElement)) {
              rootRef.current.focus({ preventScroll: true });
            }
          });
        }
        return true;
      }
      // Emit outside the state updater: updaters must stay pure (StrictMode and
      // render rebasing re-run them, which double-reported the mistake).
      const nextMistakes = mistakes + 1;
      setMistakes(nextMistakes);
      emitProgress(placed, tray, nextMistakes);
      setWrongId(piece.id);
      hapticError();
      setLiveMessage(resetOnWrong ? 'Wrong order — blocks cleared' : 'Wrong order — try again');
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = window.setTimeout(() => {
        setWrongId(null);
        if (resetOnWrong) resetBoard(nextMistakes);
        wrongTimerRef.current = null;
      }, WRONG_MS);
      return false;
    },
    [
      expected,
      done,
      completing,
      placed,
      tray,
      mistakes,
      pieces.length,
      emitProgress,
      resetOnWrong,
      resetBoard,
      rootRef,
    ],
  );

  // Read the completion payload through a ref so the timer effect depends only on
  // `done`. Depending on `onComplete` meant an inline callback (or any state
  // change to `placed`/`mistakes`) re-ran the effect inside the finish delay:
  // cleanup cancelled the timer, `completedRef` short-circuited the rerun, and the
  // puzzle finished without ever reporting — losing the learner's progress.
  const completePayloadRef = useRef({ onComplete, placed, mistakes });
  completePayloadRef.current = { onComplete, placed, mistakes };

  useEffect(() => {
    if (!done || completedRef.current) return;
    setShowOverview(false);
    setCompleting(true);
    const t = window.setTimeout(() => {
      completedRef.current = true;
      const payload = completePayloadRef.current;
      payload.onComplete(payload.placed, payload.mistakes);
    }, FINISH_MS);
    return () => window.clearTimeout(t);
  }, [done]);

  useEffect(
    () => () => {
      if (lastPlacedTimerRef.current !== null) window.clearTimeout(lastPlacedTimerRef.current);
      if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
      if (focusRafRef.current !== null) cancelAnimationFrame(focusRafRef.current);
    },
    [],
  );

  useEffect(() => {
    const el = assembledRef.current;
    if (!el || placed.length === 0) return;
    const frame = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [placed.length, assembledRef]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const onKey = (e: KeyboardEvent) => {
      // ⌘B, Ctrl+R, ⌘1 and the like belong to the browser.
      if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;

      if (showOverview && (e.key === 'Escape' || e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        setShowOverview(false);
        return;
      }

      if ((e.key === 'b' || e.key === 'B') && !showOverview) {
        e.preventDefault();
        setShowOverview(true);
        return;
      }

      if (done || completing) return;

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setShowHint((h) => !h);
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        reset();
        return;
      }
      const selectedPiece = selectedIdx !== null ? tray[selectedIdx] : undefined;
      // Enter on a toolbar button (Hint, Shuffle, Close…) activates that button;
      // it must not also place whichever tray block was last focused.
      if (e.key === 'Enter' && selectedPiece && !isButtonTarget(e.target)) {
        e.preventDefault();
        tryPlace(selectedPiece, selectedIdx ?? undefined);
        return;
      }
      const num = parseInt(e.key, 10);
      if (variant !== 'mobile' && num >= 1 && num <= 9 && num <= tray.length) {
        e.preventDefault();
        setSelectedIdx(num - 1);
      }
    };

    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, [done, completing, selectedIdx, tray, tryPlace, reset, variant, showOverview, rootRef]);

  const onDndDragStart = useCallback((event: DragStartEvent) => {
    setDragOver(false);
    void event;
  }, []);

  const onDndDragOver = useCallback((event: DragOverEvent) => {
    setDragOver(event.over?.id === 'assembled-drop');
  }, []);

  const onDndDragCancel = useCallback(() => setDragOver(false), []);

  const onDndDragEnd = useCallback(
    (event: DragEndEvent) => {
      setDragOver(false);
      if (event.over?.id !== 'assembled-drop') return;
      const piece = tray.find((p) => p.id === String(event.active.id));
      if (piece) tryPlace(piece);
    },
    [tray, tryPlace],
  );

  return {
    placed,
    tray,
    mistakes,
    wrongId,
    showHint,
    setShowHint,
    showOverview,
    setShowOverview,
    selectedIdx,
    setSelectedIdx,
    dragOver,
    setDragOver,
    completing,
    lastPlacedId,
    liveMessage,
    expected,
    done,
    progressPct,
    mobileWrap,
    mobileTrayColumns,
    reset,
    tryPlace,
    onDndDragStart,
    onDndDragOver,
    onDndDragEnd,
    onDndDragCancel,
    trayIds: tray.map((p) => p.id),
  };
}
