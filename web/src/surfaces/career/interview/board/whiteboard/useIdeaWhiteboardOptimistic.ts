import { useCallback, useMemo, useRef, useState } from 'react';
import { decodeStrokesReusing, sameStrokeList, type SketchStroke } from '../ideaSketchStrokes';
import {
  decodeSystemElements,
  decodeSystemVersions,
  encodeSystemElements,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import type { IdeaNote } from '../ideaBoardDocument';
import { SKETCH_FULL_NOTICE } from './whiteboardPrefs';

export interface UseIdeaWhiteboardOptimisticOptions {
  readonly note: IdeaNote;
  readonly board: IdeaBoardApi;
  readonly notify: (message: string) => void;
  readonly viewHeight: number;
}

export function useIdeaWhiteboardOptimistic({
  note,
  board,
  notify,
  viewHeight,
}: UseIdeaWhiteboardOptimisticOptions) {
  // Optimistic local overrides so interactive moves/templates immediately render even on mock boards.
  const [optimisticSysRaw, setOptimisticSysRaw] = useState<string | null | undefined>(undefined);
  const lastPropSysRawRef = useRef(note.meta.sysElements);
  if (lastPropSysRawRef.current !== note.meta.sysElements) {
    lastPropSysRawRef.current = note.meta.sysElements;
    if (optimisticSysRaw !== undefined) setOptimisticSysRaw(undefined);
  }
  const effectiveSysRaw = optimisticSysRaw !== undefined ? optimisticSysRaw : note.meta.sysElements;

  const sysElements = useMemo(
    () => decodeSystemElements(effectiveSysRaw, viewHeight),
    [effectiveSysRaw, viewHeight],
  );

  const commitSysElements = useCallback(
    (next: readonly SystemDesignElement[]) => {
      const encoded = encodeSystemElements(next, viewHeight);
      // Over the card's meta cap the encode is null: writing it would wipe the diagram.
      if (encoded === null && next.length > 0) {
        notify(SKETCH_FULL_NOTICE);
        return;
      }
      setOptimisticSysRaw(encoded);
      board.setNoteMeta(note.id, { sysElements: encoded });
      board.checkpoint();
    },
    [board, notify, note.id, viewHeight],
  );

  const [optimisticStrokes, setOptimisticStrokes] = useState<readonly string[] | null>(null);
  const lastPropStrokesRef = useRef(note.strokes);
  if (!sameStrokeList(lastPropStrokesRef.current, note.strokes)) {
    lastPropStrokesRef.current = note.strokes;
    if (optimisticStrokes !== null) setOptimisticStrokes(null);
  }
  const activeStrokeStrings = optimisticStrokes ?? note.strokes;

  const commitNextStrokes = useCallback(
    (nextEncoded: string[]) => {
      setOptimisticStrokes(nextEncoded);
      board.checkpoint();
      const boardWithReplace = board as IdeaBoardApi & {
        replaceStrokes?: (id: string, next: readonly string[]) => boolean;
      };
      if (typeof boardWithReplace.replaceStrokes === 'function') {
        boardWithReplace.replaceStrokes(note.id, nextEncoded);
      } else {
        board.clearStrokes(note.id);
        for (const s of nextEncoded) {
          board.addStroke(note.id, s);
        }
      }
    },
    [board, note.id],
  );

  const [optimisticSysVersionsRaw, setOptimisticSysVersionsRaw] = useState<
    string | null | undefined
  >(undefined);
  const lastPropVersionsRawRef = useRef(note.meta.sysVersions);
  if (lastPropVersionsRawRef.current !== note.meta.sysVersions) {
    lastPropVersionsRawRef.current = note.meta.sysVersions;
    if (optimisticSysVersionsRaw !== undefined) setOptimisticSysVersionsRaw(undefined);
  }
  const effectiveSysVersionsRaw =
    optimisticSysVersionsRaw !== undefined ? optimisticSysVersionsRaw : note.meta.sysVersions;
  const savedVersions = useMemo(
    () => decodeSystemVersions(effectiveSysVersionsRaw, viewHeight),
    [effectiveSysVersionsRaw, viewHeight],
  );

  // The board hands every card a fresh strokes array on any change; decode only
  // when this sketch's own strokes changed.
  const strokeList = useRef(activeStrokeStrings);
  if (!sameStrokeList(strokeList.current, activeStrokeStrings))
    strokeList.current = activeStrokeStrings;
  const stableStrokes = strokeList.current;
  const decoded = useRef<ReadonlyMap<string, SketchStroke | null>>(new Map());
  const strokes = useMemo(() => {
    const next = decodeStrokesReusing(stableStrokes, decoded.current);
    decoded.current = next.byValue;
    return next.strokes;
  }, [stableStrokes]);

  return {
    sysElements,
    commitSysElements,
    activeStrokeStrings,
    setOptimisticStrokes,
    commitNextStrokes,
    savedVersions,
    setOptimisticSysVersionsRaw,
    strokes,
  };
}
