import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import {
  SKETCH_WIDTH,
  encodeStroke,
  translateStroke,
  type SketchStroke,
} from '../ideaSketchStrokes';
import { createSystemElement, type SystemDesignElement } from '../ideaSystemPrimitives';
import { CLEAR_CONFIRM_MS, type PenPrefs, type SizeIndex } from './whiteboardPrefs';
import { TOOL_KEY_SHORTCUTS } from './whiteboardSystemActions';
import {
  isSurfaceKeyTarget,
  undoWhiteboardStep,
  type WhiteboardUndoStep,
} from './nativeWhiteboardModel';

export function useNativeWhiteboardKeyboard({
  readOnly,
  drawing,
  viewHeight,
  rootRef,
  sysElements,
  rawStrokes,
  strokes,
  undoStack,
  selectedElementId,
  selectedStrokeIdx,
  activeNoteElementId,
  setPrefsState,
  setSysElements,
  setRawStrokes,
  setUndoStack,
  setSelectedElementId,
  setSelectedStrokeIdx,
  setActiveNoteElementId,
  setQuickInsertOpen,
  emitChange,
}: {
  readOnly: boolean;
  drawing: boolean;
  viewHeight: number;
  rootRef: RefObject<HTMLDivElement | null>;
  sysElements: SystemDesignElement[];
  rawStrokes: string[];
  strokes: readonly (SketchStroke | null)[];
  undoStack: WhiteboardUndoStep[];
  selectedElementId: string | null;
  selectedStrokeIdx: number | null;
  activeNoteElementId: string | null;
  setPrefsState: Dispatch<SetStateAction<PenPrefs>>;
  setSysElements: Dispatch<SetStateAction<SystemDesignElement[]>>;
  setRawStrokes: Dispatch<SetStateAction<string[]>>;
  setUndoStack: Dispatch<SetStateAction<WhiteboardUndoStep[]>>;
  setSelectedElementId: Dispatch<SetStateAction<string | null>>;
  setSelectedStrokeIdx: Dispatch<SetStateAction<number | null>>;
  setActiveNoteElementId: Dispatch<SetStateAction<string | null>>;
  setQuickInsertOpen: Dispatch<SetStateAction<boolean>>;
  emitChange: (
    nextStrokes: string[],
    nextElements: SystemDesignElement[],
    record?: boolean | string,
  ) => void;
}) {
  const [confirmingClear, setConfirmingClear] = useState(false);

  const handleDuplicateSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedElementId !== null) {
      const target = sysElements.find((el) => el.id === selectedElementId);
      if (!target) return;
      const cloned = createSystemElement(
        target.type,
        Math.min(SKETCH_WIDTH - target.width, target.x + 24),
        Math.min(viewHeight - target.height, target.y + 24),
        target.label,
      );
      // The copy keeps the node's spec (notes, telemetry, protocol); the
      // comment thread and lock belong to the original.
      const { comments: _comments, locked: _locked, ...spec } = target;
      const copy: SystemDesignElement = { ...spec, id: cloned.id, x: cloned.x, y: cloned.y };
      const next = [...sysElements, copy];
      setSysElements(next);
      setSelectedElementId(copy.id);
      emitChange(rawStrokes, next);
      return;
    }
    if (selectedStrokeIdx !== null) {
      const target = strokes[selectedStrokeIdx];
      if (!target) return;
      const shifted = translateStroke(target, 24, 24);
      const encoded = encodeStroke(shifted);
      if (!encoded) return;
      const next = [...rawStrokes, encoded];
      setRawStrokes(next);
      setSelectedStrokeIdx(next.length - 1);
      emitChange(next, sysElements);
    }
  }, [
    readOnly,
    selectedElementId,
    selectedStrokeIdx,
    sysElements,
    viewHeight,
    rawStrokes,
    strokes,
    setSysElements,
    setSelectedElementId,
    setRawStrokes,
    setSelectedStrokeIdx,
    emitChange,
  ]);

  const handleDeleteSelection = useCallback(() => {
    if (readOnly) return;
    if (selectedElementId !== null) {
      const targetElem = sysElements.find((el) => el.id === selectedElementId);
      if (targetElem?.locked) return;
      const next = sysElements.filter((el) => el.id !== selectedElementId);
      setSysElements(next);
      if (activeNoteElementId === selectedElementId) setActiveNoteElementId(null);
      setSelectedElementId(null);
      emitChange(rawStrokes, next);
    } else if (selectedStrokeIdx !== null) {
      const next = rawStrokes.filter((_, i) => i !== selectedStrokeIdx);
      setRawStrokes(next);
      setSelectedStrokeIdx(null);
      emitChange(next, sysElements);
    }
  }, [
    readOnly,
    selectedElementId,
    activeNoteElementId,
    selectedStrokeIdx,
    sysElements,
    rawStrokes,
    setSysElements,
    setActiveNoteElementId,
    setSelectedElementId,
    setRawStrokes,
    setSelectedStrokeIdx,
    emitChange,
  ]);

  // Scoped Delete/Backspace, Cmd/Ctrl+D duplicate, N for node notes, and arrow-key nudge
  useEffect(() => {
    if ((selectedElementId === null && selectedStrokeIdx === null) || readOnly || drawing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isSurfaceKeyTarget(rootRef.current, e.target)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        e.stopPropagation();
        handleDuplicateSelection();
        return;
      }
      if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'n' &&
        selectedElementId !== null
      ) {
        e.preventDefault();
        e.stopPropagation();
        setActiveNoteElementId((prev) => (prev === selectedElementId ? null : selectedElementId));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteSelection();
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        e.preventDefault();
        e.stopPropagation();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        if (selectedElementId !== null) {
          const next = sysElements.map((el) =>
            el.id === selectedElementId
              ? {
                  ...el,
                  x: Math.max(0, Math.min(SKETCH_WIDTH - el.width, el.x + dx)),
                  y: Math.max(0, Math.min(viewHeight - el.height, el.y + dy)),
                }
              : el,
          );
          setSysElements(next);
          emitChange(rawStrokes, next);
        } else if (selectedStrokeIdx !== null) {
          const target = strokes[selectedStrokeIdx];
          if (target) {
            const encoded = encodeStroke(translateStroke(target, dx, dy));
            if (encoded) {
              const next = rawStrokes.map((raw, idx) =>
                idx === selectedStrokeIdx ? encoded : raw,
              );
              setRawStrokes(next);
              emitChange(next, sysElements);
            }
          }
        }
      } else if (e.key === 'Escape') {
        setActiveNoteElementId(null);
        setSelectedElementId(null);
        setSelectedStrokeIdx(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    rootRef,
    selectedElementId,
    selectedStrokeIdx,
    sysElements,
    rawStrokes,
    strokes,
    viewHeight,
    readOnly,
    drawing,
    setActiveNoteElementId,
    setSelectedElementId,
    setSelectedStrokeIdx,
    setSysElements,
    setRawStrokes,
    emitChange,
    handleDuplicateSelection,
    handleDeleteSelection,
  ]);

  const handleUndo = useCallback(() => {
    const step = undoStack[undoStack.length - 1];
    if (!step) return;
    setUndoStack((u) => u.slice(0, -1));
    const next = undoWhiteboardStep({ strokes: rawStrokes, sysElements }, step);
    setRawStrokes(next.strokes);
    setSysElements(next.sysElements);
    setSelectedStrokeIdx(null);
    setSelectedElementId((id) => (id && next.sysElements.some((el) => el.id === id) ? id : null));
    emitChange(next.strokes, next.sysElements, false);
  }, [
    undoStack,
    rawStrokes,
    sysElements,
    setUndoStack,
    setRawStrokes,
    setSysElements,
    setSelectedStrokeIdx,
    setSelectedElementId,
    emitChange,
  ]);

  const handleClear = useCallback(() => {
    if (!confirmingClear) {
      setConfirmingClear(true);
      return;
    }
    setConfirmingClear(false);
    setRawStrokes([]);
    setSysElements([]);
    setSelectedElementId(null);
    setSelectedStrokeIdx(null);
    setActiveNoteElementId(null);
    emitChange([], []);
  }, [
    confirmingClear,
    setRawStrokes,
    setSysElements,
    setSelectedElementId,
    setSelectedStrokeIdx,
    setActiveNoteElementId,
    emitChange,
  ]);

  useEffect(() => {
    if (!confirmingClear) return;
    const timer = window.setTimeout(() => setConfirmingClear(false), CLEAR_CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [confirmingClear]);

  // Keys typed with nothing focused are this surface's only when it was the
  // last thing pressed: beside another board they belong to that board.
  const lastPressedRef = useRef(false);
  useEffect(() => {
    const onDocPointerDown = (event: PointerEvent) => {
      lastPressedRef.current =
        event.target instanceof Node && !!rootRef.current?.contains(event.target);
    };
    window.addEventListener('pointerdown', onDocPointerDown, true);
    return () => window.removeEventListener('pointerdown', onDocPointerDown, true);
  }, [rootRef]);

  // Keyboard shortcut routing
  useEffect(() => {
    if (readOnly) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // Cmd+C / Cmd+V / Cmd+A belong to the browser, and another surface or
      // the page owns keys typed outside this one.
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!isSurfaceKeyTarget(rootRef.current, e.target, lastPressedRef.current)) return;
      const k = e.key.toLowerCase();
      const shortcutTool = TOOL_KEY_SHORTCUTS[k];
      if (k === '/') {
        e.preventDefault();
        setQuickInsertOpen((open) => !open);
      } else if (shortcutTool) {
        setPrefsState((p) => ({ ...p, tool: shortcutTool }));
      } else if (k === '1' || k === '2' || k === '3')
        setPrefsState((p) => ({ ...p, size: (Number(k) - 1) as SizeIndex }));
      else if (e.key === 'Escape') setPrefsState((p) => ({ ...p, tool: 'select' }));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [readOnly, rootRef, setPrefsState, setQuickInsertOpen]);

  return {
    confirmingClear,
    handleDuplicateSelection,
    handleDeleteSelection,
    handleUndo,
    handleClear,
  };
}
