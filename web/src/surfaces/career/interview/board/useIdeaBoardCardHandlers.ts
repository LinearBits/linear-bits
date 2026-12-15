/**
 * The handlers every card and section frame gets. They are spread into each
 * card's props, so they stay plain objects whose functions keep their identity
 * for the board's lifetime (memoised cards skip renders on drags, pans and
 * zooms); each call reaches this render's handlers through a ref.
 */
import { useMemo, useRef, type MutableRefObject, type PointerEvent } from 'react';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { IdeaNote, IdeaNotePreset, IdeaSection } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import type { IdeaNodeSide } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { isLocked } from './ideaBoardNavigation';
import { noteSize, type Gesture, type Selection, type Viewport } from './ideaBoardSurfaceModel';

type BeginGesture = (
  event: PointerEvent<HTMLElement>,
  requested: Gesture['kind'],
  id: string | undefined,
  x: number,
  y: number,
  width?: number,
  height?: number,
  extra?: Partial<Gesture>,
) => void;

/** What card and section handlers read or do, as of this render. */
export interface IdeaBoardCardHandlersContext {
  presentingRef: MutableRefObject<boolean>;
  /** Stops a presentation's camera glide when someone takes the camera. */
  cancelShowMotionRef: MutableRefObject<() => void>;
  viewportRef: MutableRefObject<Viewport>;
  boardRef: MutableRefObject<IdeaBoardApi>;
  notesById: ReadonlyMap<string, IdeaNote>;
  collab: Pick<CanvasCollabApi, 'broadcastEditing'>;
  beginGesture: BeginGesture;
  beginLinkDrag: (event: PointerEvent<HTMLElement>, noteId: string) => void;
  reveal: (point: Point, size: { width: number; height: number }) => void;
  notify: (message: string) => void;
  selectNote: (id: string, additive?: boolean) => void;
  selectNotes: (ids: string[]) => void;
  setSelectedId: (next: Selection | null) => void;
  setInlineEditId: (id: string | null) => void;
  setRenamingId: (id: string | null) => void;
  quickAdd: (id: string, side: IdeaNodeSide) => void;
  connect: (id: string) => void;
  duplicateNote: (id: string) => void;
  addNote: (section?: IdeaSection, requested?: IdeaNotePreset) => string | undefined;
  runSection: (sectionId: string) => void;
}

export function useIdeaBoardCardHandlers(context: IdeaBoardCardHandlersContext) {
  const {
    presentingRef,
    cancelShowMotionRef,
    viewportRef,
    boardRef,
    notesById,
    collab,
    beginGesture,
    beginLinkDrag,
    reveal,
    notify,
    selectNote,
    selectNotes,
    setSelectedId,
    setInlineEditId,
    setRenamingId,
    quickAdd,
    connect,
    duplicateNote,
    addNote,
    runSection,
  } = context;
  // While presenting the board is a stage, not a canvas: pressing anywhere
  // pans the camera, and nothing is selected, moved, resized or created.
  const presenting = () => presentingRef.current;
  const panInstead = (event: PointerEvent<HTMLElement>) => {
    cancelShowMotionRef.current();
    beginGesture(event, 'pan', undefined, viewportRef.current.x, viewportRef.current.y);
  };
  const stackedGroupOf = (noteId: string) => {
    const current = boardRef.current;
    const sectionId = current.notes.find((note) => note.id === noteId)?.sectionId;
    const section = sectionId ? current.sections.find((item) => item.id === sectionId) : undefined;
    return section?.stacked && !section.collapsed ? section : null;
  };
  const cardHandlerImpl = {
    onSelect: (id: string, additive?: boolean, clicked?: boolean) => {
      if (presenting()) return;
      // Clicking a card in a stacked group opens the stack out, then selects it.
      const stacked = clicked ? stackedGroupOf(id) : null;
      if (stacked && !additive && boardRef.current.canEdit) {
        boardRef.current.checkpoint();
        boardRef.current.updateSection(stacked.id, { stacked: false });
        // The card goes back to its own spot: keep it on screen.
        const note = boardRef.current.notes.find((item) => item.id === id);
        if (note) reveal({ x: note.x, y: note.y }, noteSize(note));
      }
      selectNote(id, additive);
    },
    onHandle: (event: PointerEvent<HTMLElement>, id: string) => {
      if (!presenting()) beginLinkDrag(event, id);
    },
    onQuickAdd: (id: string, side: IdeaNodeSide) => (presenting() ? undefined : quickAdd(id, side)),
    onConnect: (id: string) => {
      if (!presenting()) connect(id);
    },
    onDrag: (event: PointerEvent<HTMLElement>, id: string, x: number, y: number) => {
      // A locked card is background: pressing it pans (a click still selects it).
      if (presenting() || isLocked(notesById.get(id))) return panInstead(event);
      // Dragging a stacked card carries the whole deck.
      const stacked = stackedGroupOf(id);
      if (stacked) return beginGesture(event, 'section', stacked.id, stacked.x, stacked.y);
      return beginGesture(event, 'note', id, x, y);
    },
    onResize: (event: PointerEvent<HTMLElement>, card: IdeaNote) => {
      if (presenting() || isLocked(card)) return;
      const size = noteSize(card);
      beginGesture(event, 'resize-note', card.id, card.x, card.y, size.width, size.height);
    },
    onEditingChange: (id: string | null) => {
      if (id && presenting()) return;
      if (id) setSelectedId({ id, kind: 'note' });
      setInlineEditId(id);
      collab.broadcastEditing?.(id);
    },
    onRenamingChange: (id: string | null) => {
      if (!(id && presenting())) setRenamingId(id);
    },
    onDuplicate: (id: string) => {
      if (!presenting()) duplicateNote(id);
    },
    onDelete: (id: string) => {
      if (presenting()) return;
      if (isLocked(notesById.get(id))) return notify('Unlock the card to delete it');
      boardRef.current.checkpoint();
      boardRef.current.removeNoteBridged(id);
    },
  };
  const sectionHandlerImpl = {
    onSelect: (id: string) => {
      if (!presenting()) setSelectedId({ id, kind: 'section' });
    },
    onDrag: (event: PointerEvent<HTMLElement>, id: string, x: number, y: number) =>
      presenting() ? panInstead(event) : beginGesture(event, 'section', id, x, y),
    onResize: (event: PointerEvent<HTMLElement>, item: IdeaSection) => {
      if (!presenting())
        beginGesture(event, 'resize', item.id, item.x, item.y, item.width, item.height);
    },
    onAddNote: (section: IdeaSection, preset?: IdeaNotePreset) =>
      presenting() ? undefined : addNote(section, preset),
    onSelectNotes: (ids: string[]) => {
      if (!presenting()) selectNotes(ids);
    },
    onRunSection: (id: string) => {
      if (!presenting()) runSection(id);
    },
  };
  const sectionHandlerRef = useRef(sectionHandlerImpl);
  sectionHandlerRef.current = sectionHandlerImpl;
  const sectionHandlers = useMemo<typeof sectionHandlerImpl>(
    () => ({
      onSelect: (id) => sectionHandlerRef.current.onSelect(id),
      onDrag: (event, id, x, y) => sectionHandlerRef.current.onDrag(event, id, x, y),
      onResize: (event, item) => sectionHandlerRef.current.onResize(event, item),
      onAddNote: (section, preset) => sectionHandlerRef.current.onAddNote(section, preset),
      onSelectNotes: (ids) => sectionHandlerRef.current.onSelectNotes(ids),
      onRunSection: (id) => sectionHandlerRef.current.onRunSection(id),
    }),
    [],
  );
  const cardHandlerRef = useRef(cardHandlerImpl);
  cardHandlerRef.current = cardHandlerImpl;
  const cardHandlers = useMemo<typeof cardHandlerImpl>(
    () => ({
      onSelect: (id, additive, clicked) => cardHandlerRef.current.onSelect(id, additive, clicked),
      onHandle: (event, id) => cardHandlerRef.current.onHandle(event, id),
      onQuickAdd: (id, side) => cardHandlerRef.current.onQuickAdd(id, side),
      onConnect: (id) => cardHandlerRef.current.onConnect(id),
      onDrag: (event, id, x, y) => cardHandlerRef.current.onDrag(event, id, x, y),
      onResize: (event, card) => cardHandlerRef.current.onResize(event, card),
      onEditingChange: (id) => cardHandlerRef.current.onEditingChange(id),
      onRenamingChange: (id) => cardHandlerRef.current.onRenamingChange(id),
      onDuplicate: (id) => cardHandlerRef.current.onDuplicate(id),
      onDelete: (id) => cardHandlerRef.current.onDelete(id),
    }),
    [],
  );
  return { cardHandlers, sectionHandlers, panInstead };
}
