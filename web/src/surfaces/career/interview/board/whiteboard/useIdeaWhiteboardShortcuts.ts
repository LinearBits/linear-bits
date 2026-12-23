import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { TOOL_KEY_SHORTCUTS } from './whiteboardSystemActions';
import type { PenPrefs, SizeIndex } from './whiteboardPrefs';

const TEXT_ENTRY_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [aria-modal="true"]';

export interface IdeaWhiteboardShortcutsOptions {
  readonly selected: boolean;
  readonly selectedElementId: string | null;
  readonly canEdit: boolean;
  readonly drawing: boolean;
  readonly setPrefs: (patch: Partial<PenPrefs>) => void;
  readonly setActiveNoteElementId: Dispatch<SetStateAction<string | null>>;
  readonly setSelectedElementId: Dispatch<SetStateAction<string | null>>;
  readonly handleDeleteSelection: () => boolean;
  readonly handleDuplicateSelection: () => boolean;
  readonly handleNudgeSelection: (dx: number, dy: number) => boolean;
  readonly undo: () => void;
  readonly exitDrawing: () => void;
}

export function useIdeaWhiteboardShortcuts({
  selected,
  selectedElementId,
  canEdit,
  drawing,
  setPrefs,
  setActiveNoteElementId,
  setSelectedElementId,
  handleDeleteSelection,
  handleDuplicateSelection,
  handleNudgeSelection,
  undo,
  exitDrawing,
}: IdeaWhiteboardShortcutsOptions): void {
  // Outside draw mode: delete or toggle note on selected system element.
  useEffect(() => {
    if (!selected || !selectedElementId || !canEdit || drawing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as Element | null;
      if (target?.closest?.(TEXT_ENTRY_SELECTOR)) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        e.stopPropagation();
        setActiveNoteElementId((prev) => (prev === selectedElementId ? null : selectedElementId));
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteSelection();
      } else if (e.key === 'Escape') {
        setActiveNoteElementId(null);
        setSelectedElementId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    selected,
    selectedElementId,
    canEdit,
    drawing,
    handleDeleteSelection,
    setActiveNoteElementId,
    setSelectedElementId,
  ]);

  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyHandler.current = (event) => {
    const target = event.target as Element | null;
    if (target?.closest?.(TEXT_ENTRY_SELECTOR)) return;

    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === 'd') {
      if (handleDuplicateSelection()) {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (
      event.key === 'Enter' &&
      target?.closest?.('button, a, [role="menuitem"], .idea-sketch__bar')
    )
      return;

    const shortcutTool = TOOL_KEY_SHORTCUTS[key];
    if (event.key === 'Escape' || event.key === 'Enter') {
      exitDrawing();
    } else if (key === 'n' && selectedElementId !== null) {
      setActiveNoteElementId((prev) => (prev === selectedElementId ? null : selectedElementId));
    } else if (shortcutTool) {
      setPrefs({ tool: shortcutTool });
    } else if (key === '1' || key === '2' || key === '3') {
      setPrefs({ size: (Number(key) - 1) as SizeIndex });
    } else if (
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight'
    ) {
      const step = event.shiftKey ? 20 : 5;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      if (!handleNudgeSelection(dx, dy)) return;
    } else if (event.key === 'Backspace' || event.key === 'Delete') {
      if (!handleDeleteSelection()) {
        undo();
      }
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  useEffect(() => {
    if (!drawing) return;
    const listener = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, [drawing]);
}
