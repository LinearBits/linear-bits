/**
 * The board's keyboard: card and canvas keys on the stage (nudge, Enter,
 * F2, type-to-edit, Alt+Arrow mind-map growth) and the window shortcuts
 * (⌘Z, ⌘A, tools, navigation, Esc, Space to pan).
 *
 * The handlers are rebuilt on every render from this render's state; the
 * window listener itself is registered once per activation (re-adding window
 * listeners on every drag frame was measurable).
 */
import {
  useEffect,
  useRef,
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { IdeaNote, IdeaNotePreset, IdeaSection } from './ideaBoardDocument';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { BoardCamera } from './useIdeaBoardCamera';
import type { IdeaBoardRun } from './useIdeaBoardRun';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import type { IdeaInteractionMode } from './IdeaBoardFloatingToolbar';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaNodeSide } from './ideaNodeTypes';
import { nodeKind } from './ideaNodeKinds';
import { LOCK_META_KEY, isLocked, pinnedNotes } from './ideaBoardNavigation';
import { requestBoardPresentation } from './ideaBoardPresentation';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { dropTypedStart, hasTypedStart, queueTypedStart } from './ideaTypedStart';
import {
  BOARD_SHORTCUT_KEYS,
  CONTROL_TARGETS,
  EDITABLE,
  TOOL_BODIES,
  TYPE_TO_EDIT_KINDS,
  WIDGET_TARGETS,
  type Selection,
} from './ideaBoardSurfaceModel';

type AddNote = (
  section?: IdeaSection,
  requested?: IdeaNotePreset,
  customPoint?: { x: number; y: number },
) => string | undefined;

/** Everything the board's keys read or do, as of this render. */
export interface IdeaBoardShortcutsContext {
  active: boolean;
  /** Presentation mode owns the keyboard while a show runs. */
  presentingRef: MutableRefObject<boolean>;
  board: IdeaBoardApi;
  camera: Pick<BoardCamera, 'fitAll' | 'zoomStep'>;
  run: Pick<IdeaBoardRun, 'canEdit' | 'toggle'>;
  notesById: ReadonlyMap<string, IdeaNote>;
  selectedId: Selection | null;
  multi: string[];
  multiSections: string[];
  selectedLink: string | null;
  inlineEditId: string | null;
  renamingId: string | null;
  settingsTab: BoardSettingsTab | null;
  interactionMode: IdeaInteractionMode;
  spacePan: boolean;
  menu: object | null;
  exportOpen: boolean;
  pendingSource: string | null;
  connectMode: boolean;
  density: BoardDensity;
  searchRef: RefObject<HTMLInputElement | null>;
  setEditingId: (id: string | null) => void;
  setExportOpen: (open: boolean) => void;
  setGalleryOpen: (open: boolean) => void;
  setInlineEditId: (id: string | null) => void;
  setInteractionMode: (mode: IdeaInteractionMode) => void;
  setMenu: (menu: null) => void;
  setPaletteOpen: Dispatch<SetStateAction<boolean>>;
  setRenamingId: (id: string | null) => void;
  setSettingsTab: (tab: BoardSettingsTab | null) => void;
  setSpacePan: (on: boolean) => void;
  /** Esc mid-gesture: true when there was a gesture to drop. */
  abortGesture: () => boolean;
  addNote: AddNote;
  addSection: () => void;
  clearSelection: () => void;
  closeDrawers: () => void;
  completeSelected: (mode: 'toggle' | 'done-and-next') => void;
  connect: (id: string) => void;
  deleteSelected: () => void;
  duplicateNote: (id: string) => void;
  duplicateSelection: () => void;
  followLink: (dir: 'out' | 'in') => void;
  groupSelection: () => void;
  jumpTo: (id: string) => void;
  notify: (message: string) => void;
  nudgeSelected: (dx: number, dy: number) => void;
  openLibrary: (tab: IdeaLibraryTab) => void;
  openSettings: (tab?: BoardSettingsTab) => void;
  quickAdd: (id: string, side: IdeaNodeSide) => void;
  selectAll: () => void;
  selectedNoteIds: () => string[];
  stepInOrder: (delta: 1 | -1) => void;
  stepPage: (by: -1 | 1) => void;
  togglePinSelected: () => void;
}

export function useIdeaBoardShortcuts(context: IdeaBoardShortcutsContext) {
  const runtime = useAppRuntime();
  const {
    active,
    presentingRef,
    board,
    camera,
    run,
    notesById,
    selectedId,
    multi,
    multiSections,
    selectedLink,
    inlineEditId,
    renamingId,
    settingsTab,
    interactionMode,
    spacePan,
    menu,
    exportOpen,
    pendingSource,
    connectMode,
    density,
    searchRef,
    setEditingId,
    setExportOpen,
    setGalleryOpen,
    setInlineEditId,
    setInteractionMode,
    setMenu,
    setPaletteOpen,
    setRenamingId,
    setSettingsTab,
    setSpacePan,
    abortGesture,
    addNote,
    addSection,
    clearSelection,
    closeDrawers,
    completeSelected,
    connect,
    deleteSelected,
    duplicateNote,
    duplicateSelection,
    followLink,
    groupSelection,
    jumpTo,
    notify,
    nudgeSelected,
    openLibrary,
    openSettings,
    quickAdd,
    selectAll,
    selectedNoteIds,
    stepInOrder,
    stepPage,
    togglePinSelected,
  } = context;

  // A key parked for a card whose editor never took it (a locked code card)
  // must not turn up in that card's next editing session.
  useEffect(() => {
    if (!inlineEditId) return;
    return () => dropTypedStart(inlineEditId, runtime);
  }, [inlineEditId, runtime]);

  const handleStageKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (presentingRef.current) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest?.(EDITABLE)) return;
    // A tool card is a form: its keys (arrows, Delete) stay in it.
    if (target?.closest?.(TOOL_BODIES)) return;
    // Card and canvas keys only apply to the canvas or a focused card/frame —
    // a focused button, tab or menu item keeps Enter, Space and arrows.
    if (
      target !== event.currentTarget &&
      !target?.matches?.('[data-note-id], [data-section-id]') &&
      target?.closest?.(CONTROL_TARGETS)
    )
      return;
    // Alt+Arrow grows a mind map: a linked card on that side. (Tab stays focus navigation.)
    const side = (
      { ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'top', ArrowDown: 'bottom' } as const
    )[event.key as 'ArrowRight'];
    if (event.altKey && side && selectedId?.kind === 'note' && board.canEdit) {
      event.preventDefault();
      quickAdd(selectedId.id, side);
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = event.shiftKey ? 1 : 20;
    const move = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    }[event.key];
    if (move && (selectedId || multi.length || multiSections.length)) {
      event.preventDefault();
      nudgeSelected(move.x, move.y);
      return;
    }
    if (event.key === 'Enter' && connectMode) {
      const noteId = target?.closest?.('[data-note-id]')?.getAttribute('data-note-id');
      if (noteId) {
        event.preventDefault();
        connect(noteId);
      }
      return;
    }
    if (event.key === 'Enter' && selectedId?.kind === 'note') {
      const note = notesById.get(selectedId.id);
      const module = note ? nodeKind(note.kind) : null;
      if (note && module?.edit === 'inline' && board.canEdit) {
        event.preventDefault();
        setInlineEditId(note.id);
      } else if (note && module?.reader && !board.canEdit) {
        // Viewers read a text card in the full reader, as double-click does.
        event.preventDefault();
        setEditingId(note.id);
      }
      return;
    }
    if (event.key === 'F2' && selectedId?.kind === 'note' && board.canEdit) {
      event.preventDefault();
      setRenamingId(selectedId.id);
      return;
    }
    // Typing on a selected card starts editing it; a card whose editor opens on
    // a text field keeps the key as its first letter.
    if (
      event.key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !BOARD_SHORTCUT_KEYS.has(event.key.toLowerCase()) &&
      selectedId?.kind === 'note' &&
      !multi.length &&
      board.canEdit &&
      inlineEditId !== selectedId.id &&
      !renamingId
    ) {
      const note = notesById.get(selectedId.id);
      // Mini tiles have no body to edit in: typing there does nothing.
      if (note && nodeKind(note.kind).edit === 'inline' && density !== 'mini') {
        if (TYPE_TO_EDIT_KINDS.has(note.kind)) {
          event.preventDefault();
          queueTypedStart(note.id, event.key, runtime);
        }
        setInlineEditId(note.id);
      }
      return;
    }
    // Keys typed while that editor is still loading (a code-split kind) join
    // the parked first key instead of falling on the card.
    if (
      event.key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey &&
      selectedId?.kind === 'note' &&
      inlineEditId === selectedId.id &&
      hasTypedStart(selectedId.id, runtime)
    ) {
      event.preventDefault();
      queueTypedStart(selectedId.id, event.key, runtime);
    }
  };

  // The handler reads this render's state; the listener itself stays put
  // (re-adding window listeners on every drag frame was measurable).
  // Comment access adds and edits only one's own text cards: the keys for
  // sections, links, the eraser and the libraries follow full edit access, as
  // the toolbar's buttons do.
  const fullEdit = board.canEdit && board.guestAccess === 'edit';
  const keyDownRef = useRef<(event: KeyboardEvent) => void>(() => {});
  keyDownRef.current = (event: KeyboardEvent) => {
    if (presentingRef.current) return;
    // A key another layer already used (a dialog closing on Escape, a reaction
    // on 1–6 while the tray is open) is not also a board shortcut.
    if (event.defaultPrevented) return;
    const target = event.target as HTMLElement | null;
    const typing = target instanceof Element && !!target.closest(EDITABLE);
    if (typing) return;
    // Inside a tool card every key is the tool's, ⌘ combos included.
    if (event.key !== 'Escape' && target instanceof Element && target.closest(TOOL_BODIES)) return;
    const meta = event.metaKey || event.ctrlKey;
    // A card in edit mode owns plain keys even while its editor is still
    // loading or lost focus; Esc still leaves it.
    if (inlineEditId && !meta && event.key !== 'Escape') return;
    // Widgets with their own keyboard (palette, run bar, toolbars, menus,
    // dialogs) keep plain keys; ⌘/Ctrl combos like undo still work there.
    if (
      !meta &&
      event.key !== 'Escape' &&
      target instanceof Element &&
      target.closest(WIDGET_TARGETS)
    )
      return;
    // ⌥[ / ⌥] step pages (by key position, so it works on any layout).
    if (event.altKey && !meta && (event.code === 'BracketLeft' || event.code === 'BracketRight')) {
      if (inlineEditId || settingsTab) return;
      event.preventDefault();
      stepPage(event.code === 'BracketLeft' ? -1 : 1);
      return;
    }
    if (meta && !event.altKey) {
      const key = event.key.toLowerCase();
      // Select all, duplicate and group act on the cards: from inside a dialog
      // over the board they would reach past it (⌘A there selects its text).
      const dialog = target instanceof Element ? target.closest('[role="dialog"]') : null;
      if (
        (key === 'a' || key === 'd' || key === 'g') &&
        dialog &&
        !dialog.querySelector('.idea-board__stage')
      )
        return;
      // A held ⌘D / ⌘G would duplicate or group again on every auto-repeat.
      if (event.repeat && (key === 'd' || key === 'g')) {
        event.preventDefault();
        return;
      }
      if (key === ',') {
        event.preventDefault();
        openSettings();
      } else if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) board.redo();
        else board.undo();
      } else if (key === 'y') {
        event.preventDefault();
        board.redo();
      } else if (key === 'd' && multi.length && board.canEdit) {
        event.preventDefault();
        duplicateSelection();
      } else if (key === 'd' && selectedId?.kind === 'note' && board.canEdit) {
        event.preventDefault();
        duplicateNote(selectedId.id);
      } else if (key === 'a') {
        event.preventDefault();
        selectAll();
      } else if (key === 'g' && fullEdit && selectedNoteIds().length) {
        event.preventDefault();
        groupSelection();
      } else if (key === '0') {
        event.preventDefault();
        camera.fitAll();
      } else if (key === '=' || key === '+') {
        event.preventDefault();
        camera.zoomStep(1);
      } else if (key === '-') {
        event.preventDefault();
        camera.zoomStep(-1);
      }
      return;
    }
    if (event.altKey) return;
    if (event.key === 'Escape') {
      if (abortGesture()) return;
      if (menu) {
        setMenu(null);
        return;
      }
      if (exportOpen) {
        setExportOpen(false);
        return;
      }
      // The first Esc drops a half-made link; the next one leaves Connect mode.
      if (pendingSource) return;
      if (interactionMode === 'connect') {
        setInteractionMode('select');
        return;
      }
      if (
        interactionMode === 'lasso' ||
        interactionMode === 'eraser' ||
        interactionMode === 'laser'
      ) {
        setInteractionMode('select');
        return;
      }
      clearSelection();
      closeDrawers();
      setGalleryOpen(false);
      return;
    }
    if (event.key === ' ' && !spacePan) {
      // Space presses a focused control; it only pans from the canvas or a card.
      if (target instanceof Element && target.closest(CONTROL_TARGETS)) return;
      event.preventDefault();
      setSpacePan(true);
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      // A focused palette tile or toolbar button is not the selection.
      if (
        target instanceof Element &&
        !target.matches('[data-note-id], [data-section-id]') &&
        target.closest(CONTROL_TARGETS)
      )
        return;
      if ((selectedId || multi.length || multiSections.length || selectedLink) && board.canEdit) {
        event.preventDefault();
        deleteSelected();
      }
      return;
    }
    const key = event.key.toLowerCase();
    if (event.key === '.' || event.key === ',') {
      event.preventDefault();
      stepInOrder(event.key === '.' ? 1 : -1);
      return;
    }
    if (event.key === '>' || event.key === '<') {
      event.preventDefault();
      followLink(event.key === '>' ? 'out' : 'in');
      return;
    }
    // Holding a key steps and zooms; it never adds, toggles or jumps again per
    // auto-repeat (a held N would flood the room with cards).
    if (event.repeat && !['+', '=', '-', '_'].includes(event.key)) return;
    if (!event.shiftKey && /^[1-9]$/.test(event.key)) {
      const pin = pinnedNotes(board.notes)[Number(event.key) - 1];
      if (pin) {
        event.preventDefault();
        jumpTo(pin.id);
      }
      return;
    }
    // ⇧L is lock / unlock, never the lasso (L), even when nothing lockable is selected.
    if (key === 'l' && event.shiftKey) {
      event.preventDefault();
      if (board.canEdit && selectedId?.kind === 'note' && board.mayEditNote(selectedId.id)) {
        const locked = isLocked(notesById.get(selectedId.id));
        board.checkpoint();
        board.setNoteMeta(selectedId.id, { [LOCK_META_KEY]: locked ? null : true });
        notify(locked ? 'Unlocked' : 'Locked — it stays put until unlocked');
      }
      return;
    }
    if (key === 'x' && board.canEdit && selectedNoteIds().length) {
      event.preventDefault();
      togglePinSelected();
      return;
    }
    if (key === 'd' && board.canEdit && selectedNoteIds().length) {
      event.preventDefault();
      completeSelected(event.shiftKey ? 'done-and-next' : 'toggle');
      return;
    }
    if (event.key === '/' || key === 'j') {
      event.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    } else if (event.key === '?') {
      event.preventDefault();
      if (settingsTab === 'shortcuts') setSettingsTab(null);
      else openSettings('shortcuts');
    } else if (key === 'f' || event.key === '0') {
      event.preventDefault();
      camera.fitAll();
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      camera.zoomStep(1);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      camera.zoomStep(-1);
    } else if (key === 'v') {
      event.preventDefault();
      setInteractionMode('select');
    } else if (key === 'h') {
      event.preventDefault();
      setInteractionMode('pan');
    } else if (key === 'l') {
      event.preventDefault();
      setInteractionMode(interactionMode === 'lasso' ? 'select' : 'lasso');
    } else if (fullEdit && key === 'e') {
      event.preventDefault();
      setInteractionMode(interactionMode === 'eraser' ? 'select' : 'eraser');
    } else if (fullEdit && key === 'c') {
      event.preventDefault();
      setInteractionMode(interactionMode === 'connect' ? 'select' : 'connect');
    } else if (key === 'k') {
      event.preventDefault();
      setInteractionMode(interactionMode === 'laser' ? 'select' : 'laser');
    } else if (key === 'r' && run.canEdit && board.notes.length) {
      // R plays / pauses the board as a timed flow (Strudel's space bar; Space pans here).
      event.preventDefault();
      run.toggle();
    } else if (board.canEdit && key === 'a') {
      event.preventDefault();
      setPaletteOpen((open) => !open);
    } else if (board.canEdit && key === 'n') {
      event.preventDefault();
      addNote();
    } else if (fullEdit && key === 's') {
      event.preventDefault();
      addSection();
    } else if (event.shiftKey && key === 'p') {
      event.preventDefault();
      requestBoardPresentation();
    } else if (fullEdit && key === 'p') {
      event.preventDefault();
      openLibrary('problem');
    } else if (fullEdit && key === 'm') {
      event.preventDefault();
      openLibrary('room');
    }
  };
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => keyDownRef.current(event);
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === ' ') setSpacePan(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setSpacePan is a state setter (stable)
  }, [active]);

  // Space-pan ends when the window loses focus (the keyup never arrives).
  useEffect(() => {
    const release = () => setSpacePan(false);
    const hidden = () => {
      if (document.visibilityState === 'hidden') release();
    };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', hidden);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setSpacePan is a state setter (stable)
  }, []);

  return { handleStageKeyDown };
}
