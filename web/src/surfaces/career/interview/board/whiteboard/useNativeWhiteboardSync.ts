import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';
import {
  migrateLegacyWhiteboardPayload,
  resolveStrokeIndexes,
  sameStrokeList,
} from '../ideaSketchStrokes';
import { encodeSystemElements, type SystemDesignElement } from '../ideaSystemPrimitives';
import {
  UNDO_COALESCE_MS,
  mergePendingWhiteboard,
  whiteboardPayload,
  whiteboardUndoStep,
  type WhiteboardLists,
  type WhiteboardUndoStep,
} from './nativeWhiteboardModel';

export interface UseNativeWhiteboardSyncOptions {
  readonly initial: WhiteboardLists;
  readonly initialData: WhiteboardPayload | Partial<WhiteboardPayload> | undefined;
  readonly remoteRev: number | undefined;
  readonly boardRef: MutableRefObject<WhiteboardLists>;
  readonly onChange: ((payload: WhiteboardPayload) => void) | undefined;
  readonly flushOnUnmount: boolean;
  readonly setRawStrokes: Dispatch<SetStateAction<string[]>>;
  readonly setSysElements: Dispatch<SetStateAction<SystemDesignElement[]>>;
  readonly setSelectedStrokeIdx: Dispatch<SetStateAction<number | null>>;
  readonly setUndoStack: Dispatch<SetStateAction<WhiteboardUndoStep[]>>;
}

export function useNativeWhiteboardSync({
  initial,
  initialData,
  remoteRev,
  boardRef,
  onChange,
  flushOnUnmount,
  setRawStrokes,
  setSysElements,
  setSelectedStrokeIdx,
  setUndoStack,
}: UseNativeWhiteboardSyncOptions) {
  const lastAppliedRev = useRef<number | undefined>(remoteRev);
  // The last remote state applied; local edits not yet sent are the diff
  // between it and the pending payload.
  const remoteBaseRef = useRef(initial);

  // Debounced change emission to parent. Callers often pass an inline
  // onChange, so it is read through a ref: an identity change must not cancel
  // the pending write.
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<WhiteboardPayload | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const flushOnUnmountRef = useRef(flushOnUnmount);
  flushOnUnmountRef.current = flushOnUnmount;
  const hasOnChange = Boolean(onChange);

  // Synchronize incoming initialData or remote revisions.
  useEffect(() => {
    if (initialData === undefined || remoteRev === undefined) return;
    if (remoteRev === lastAppliedRev.current) return;
    lastAppliedRev.current = remoteRev;

    const migrated = migrateLegacyWhiteboardPayload(initialData);
    const pending = pendingPayloadRef.current;
    const merged = pending
      ? mergePendingWhiteboard(
          remoteBaseRef.current,
          { strokes: pending.strokes ?? [], sysElements: pending.sysElements ?? [] },
          migrated,
        )
      : migrated;
    remoteBaseRef.current = migrated;
    if (pending) {
      pendingPayloadRef.current = whiteboardPayload(merged.strokes, merged.sysElements);
    }
    // A selected stroke is followed by value: the peer's edit may have shifted
    // the list under it (or removed it).
    const shown = boardRef.current.strokes;
    setSelectedStrokeIdx((index) => {
      const value = index === null ? undefined : shown[index];
      if (index === null || value === undefined) return null;
      return resolveStrokeIndexes(merged.strokes, [{ index, value }])[0] ?? null;
    });
    boardRef.current = merged;
    setRawStrokes((prev) => (sameStrokeList(prev, merged.strokes) ? prev : merged.strokes));
    setSysElements((prev) => {
      if (
        prev.length === merged.sysElements.length &&
        encodeSystemElements(prev) === encodeSystemElements(merged.sysElements)
      ) {
        return prev;
      }
      return merged.sysElements;
    });
  }, [initialData, remoteRev, boardRef, setRawStrokes, setSysElements, setSelectedStrokeIdx]);

  const emitChange = useCallback(
    (
      nextStrokes: string[],
      nextElements: SystemDesignElement[],
      /** false: not an undo step (undo itself); a key: coalesce with the last step under it. */
      record: boolean | string = true,
    ) => {
      const next = { strokes: nextStrokes, sysElements: nextElements };
      const step = record === false ? null : whiteboardUndoStep(boardRef.current, next);
      boardRef.current = next;
      if (step) {
        const key = typeof record === 'string' ? record : null;
        const at = Date.now();
        setUndoStack((stack) => {
          const top = stack[stack.length - 1];
          if (key && top?.key === key && at - top.at < UNDO_COALESCE_MS)
            return [...stack.slice(0, -1), { ...top, at }];
          return [...stack, { ...step, key, at }];
        });
      }
      if (!hasOnChange) return;
      pendingPayloadRef.current = whiteboardPayload(nextStrokes, nextElements);
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      debounceTimer.current = setTimeout(() => {
        const flushed = pendingPayloadRef.current;
        if (flushed) {
          onChangeRef.current?.(flushed);
          remoteBaseRef.current = {
            strokes: flushed.strokes ?? [],
            sysElements: flushed.sysElements ?? [],
          };
          pendingPayloadRef.current = null;
        }
      }, 150);
    },
    [hasOnChange, boardRef, setUndoStack],
  );

  useEffect(() => {
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      if (flushOnUnmountRef.current && pendingPayloadRef.current) {
        onChangeRef.current?.(pendingPayloadRef.current);
        pendingPayloadRef.current = null;
      }
    };
  }, []);

  return { emitChange };
}
