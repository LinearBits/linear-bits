/**
 * What is selected on the board and how the selection moves: one card or
 * section (`selectedId`, with its toolbar), a group (`multi` cards plus
 * `multiSections`) or a link; jumps in reading order, along links and to the
 * next open card; and the done / pin marks that act on the selection.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point, Rect } from './ideaBoardGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  PIN_META_KEY,
  isLocked,
  isPinned,
  linkedNeighbours,
  nextInOrder,
  nextOpen,
  readingOrderIds,
} from './ideaBoardNavigation';
import { batchBoardWrites } from './ideaBoardPresets';
import { noteSize, type Selection } from './ideaBoardSurfaceModel';

/** The selection state, with refs for handlers that outlive a render (window listeners, the camera). */
export function useIdeaBoardSelectionState() {
  const [selectedLink, setSelectedLink] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<Selection | null>(null);
  /** Multi-selection (marquee, lasso, shift-click, ⌘A). A single card uses `selectedId`. */
  const [multi, setMulti] = useState<string[]>([]);
  /** Sections in the multi-selection (⌘A); their visible cards are in `multi` too. */
  const [multiSections, setMultiSections] = useState<string[]>([]);
  const multiRef = useRef(multi);
  multiRef.current = multi;
  const multiSectionsRef = useRef(multiSections);
  multiSectionsRef.current = multiSections;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  // A single selection always replaces a multi-selection.
  useEffect(() => {
    if (!selectedId) return;
    setMulti((current) => (current.length ? [] : current));
    setMultiSections((current) => (current.length ? [] : current));
  }, [selectedId]);
  return {
    selectedLink,
    setSelectedLink,
    selectedId,
    setSelectedId,
    multi,
    setMulti,
    multiSections,
    setMultiSections,
    multiRef,
    multiSectionsRef,
    selectedRef,
  };
}

/** What selecting and jumping read or do, as of this render. */
export interface IdeaBoardNavigationContext {
  board: IdeaBoardApi;
  notesById: ReadonlyMap<string, IdeaNote>;
  /** Cards on screen with their live rects (members of folded sections are not). */
  shownRects: ReadonlyMap<string, Rect>;
  reveal: (point: Point, size: { width: number; height: number }) => void;
  notify: (message: string) => void;
  stageRef: RefObject<HTMLDivElement | null>;
  presentingRef: MutableRefObject<boolean>;
  multiRef: MutableRefObject<string[]>;
  selectedRef: MutableRefObject<Selection | null>;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  /** The card just jumped to pulses until this clears. */
  setJumpedId: Dispatch<SetStateAction<string | null>>;
  jumpTimerRef: MutableRefObject<number | null>;
}

/** Selecting cards and moving between them (handlers rebuilt every render, except `selectLink`). */
export function useIdeaBoardNavigation(context: IdeaBoardNavigationContext) {
  const {
    board,
    notesById,
    shownRects,
    reveal,
    notify,
    stageRef,
    presentingRef,
    multiRef,
    selectedRef,
    setSelectedId,
    setSelectedLink,
    setMulti,
    setMultiSections,
    setJumpedId,
    jumpTimerRef,
  } = context;
  /** The last `>` / `<` jump, so pressing it again walks on from the same card. */
  const linkCycleRef = useRef<{
    from: string;
    dir: 'out' | 'in';
    index: number;
    target: string;
  } | null>(null);

  const selectedNoteIds = (): string[] =>
    multiRef.current.length
      ? multiRef.current
      : selectedRef.current?.kind === 'note'
        ? [selectedRef.current.id]
        : [];

  const clearSelection = () => {
    setSelectedId(null);
    setSelectedLink(null);
    setMulti([]);
    setMultiSections([]);
  };

  /**
   * One id becomes the single selection (with its toolbar); more become a
   * group. Sections ride along in the group (select all) without a toolbar.
   */
  const selectNotes = (requested: string[], sectionIds: string[] = []) => {
    setSelectedLink(null);
    // Locked cards stay out of group selections (marquee, select all), so a
    // group drag or delete never carries them; picked alone they still select.
    const ids =
      requested.length + sectionIds.length > 1
        ? requested.filter((id) => !isLocked(notesById.get(id)))
        : requested;
    if (ids.length === 1 && !sectionIds.length) {
      setSelectedId({ id: ids[0]!, kind: 'note' });
      setMulti([]);
      setMultiSections([]);
    } else if (!ids.length && sectionIds.length === 1) {
      setSelectedId({ id: sectionIds[0]!, kind: 'section' });
      setMulti([]);
      setMultiSections([]);
    } else {
      setSelectedId(null);
      setMulti(ids);
      setMultiSections(sectionIds);
    }
  };

  /** Every card on screen and every section: ⌘A, the palette and the context menu. */
  const selectAll = () =>
    selectNotes(
      [...shownRects.keys()],
      board.sections.map((section) => section.id),
    );

  const selectNote = (id: string, additive = false) => {
    if (!additive) {
      selectNotes([id]);
      return;
    }
    const next = new Set(selectedNoteIds());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selectNotes([...next]);
  };

  /** Select a card, bring it into view, pulse it and hand it keyboard focus. */
  const jumpTo = (id: string) => {
    const note = notesById.get(id);
    if (!note) return;
    selectNotes([id]);
    reveal(note, noteSize(note));
    setJumpedId(id);
    if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
    jumpTimerRef.current = window.setTimeout(() => setJumpedId(null), 600);
    requestAnimationFrame(() => {
      stageRef.current
        ?.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(id)}"]`)
        ?.focus({ preventScroll: true });
    });
  };
  /** Visible cards in reading order: sections by position, rows left to right, loose cards last. */
  const readingOrder = () =>
    readingOrderIds(
      board.notes.filter((note) => shownRects.has(note.id)),
      board.sections,
    );
  const stepInOrder = (delta: 1 | -1) => {
    const next = nextInOrder(readingOrder(), selectedNoteIds()[0] ?? null, delta);
    if (next) jumpTo(next);
  };
  /** `>` / `<`: the selected card's first linked card; pressed again, the next one from the same origin. */
  const followLink = (dir: 'out' | 'in') => {
    const current = selectedNoteIds()[0] ?? null;
    if (!current) {
      notify('Select a card to follow its links');
      return;
    }
    const cycle = linkCycleRef.current;
    const from = cycle && cycle.dir === dir && cycle.target === current ? cycle.from : current;
    const list = linkedNeighbours(board.links, from)[dir].filter((id) => shownRects.has(id));
    if (!list.length) {
      notify(dir === 'out' ? 'No outgoing links' : 'No incoming links');
      return;
    }
    const index = from === current ? 0 : ((cycle?.index ?? -1) + 1) % list.length;
    const target = list[index]!;
    linkCycleRef.current = { from, dir, index, target };
    jumpTo(target);
  };
  const jumpToNextOpen = (afterIds: readonly string[] = selectedNoteIds()) => {
    const next = nextOpen(
      readingOrder(),
      (id) => (afterIds.includes(id) ? 'done' : notesById.get(id)?.status),
      afterIds[afterIds.length - 1] ?? null,
    );
    if (next) jumpTo(next);
    else notify('Every card is done');
  };
  const batched = (fn: () => void) => batchBoardWrites(board, fn);
  /** D: done ↔ reopened for the selection; ⇧D marks done and moves on to the next unfinished card. */
  const completeSelected = (mode: 'toggle' | 'done-and-next') => {
    // Only cards this viewer may change: a commenting guest's write to a host card is dropped.
    const ids = selectedNoteIds().filter((id) => notesById.has(id) && board.mayEditNote(id));
    if (!ids.length || !board.canEdit) return;
    const allDone = ids.every((id) => notesById.get(id)!.status === 'done');
    const done = mode === 'done-and-next' ? true : !allDone;
    board.checkpoint();
    batched(() => {
      for (const id of ids) board.updateNote(id, { status: done ? 'done' : 'open' });
    });
    if (mode === 'done-and-next') jumpToNextOpen(ids);
  };
  /** X: pin the selection (unpin when every selected card is already pinned). */
  const togglePinSelected = () => {
    const ids = selectedNoteIds().filter((id) => notesById.has(id) && board.mayEditNote(id));
    if (!ids.length || !board.canEdit) return;
    const allPinned = ids.every((id) => isPinned(notesById.get(id)!));
    board.checkpoint();
    const now = Date.now();
    batched(() =>
      ids.forEach((id, index) => {
        if (allPinned) board.setNoteMeta(id, { [PIN_META_KEY]: null });
        else if (!isPinned(notesById.get(id)!))
          board.setNoteMeta(id, { [PIN_META_KEY]: now + index });
      }),
    );
    if (!allPinned) notify(ids.length === 1 ? 'Pinned — press 1–9 to jump back' : 'Pinned');
  };

  const selectLink = useCallback((id: string) => {
    if (presentingRef.current) return;
    setSelectedLink(id);
    setSelectedId(null);
    setMulti([]);
    setMultiSections([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a ref and state setters: one identity for the link layer's memo
  }, []);

  return {
    selectedNoteIds,
    clearSelection,
    selectNotes,
    selectAll,
    selectNote,
    jumpTo,
    readingOrder,
    stepInOrder,
    followLink,
    jumpToNextOpen,
    completeSelected,
    togglePinSelected,
    selectLink,
  };
}
