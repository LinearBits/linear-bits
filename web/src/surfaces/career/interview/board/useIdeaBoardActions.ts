import {
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import { flushSync } from 'react-dom';
import { BoxSelectIcon, ClipboardPasteIcon, EraserIcon, Trash2Icon } from 'lucide-react';
import { layoutIdeaGraph, type IdeaLayoutDirection } from '@/lib/canvas/ideaBoardLayout';
import { countLabel } from '@/lib/utils/plural';
import type { IdeaClipboard } from './ideaBoardClipboard';
import { sectionAtPoint, type IdeaNote, type IdeaSection } from './ideaBoardDocument';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { downloadBoardImage, downloadBoardMarkdown } from './ideaBoardExport';
import { boundsOf, resolveCollisions, type Point, type Rect } from './ideaBoardGeometry';
import { isLocked } from './ideaBoardNavigation';
import { boardMarkdown, exportBoardJson } from './ideaBoardShare';
import {
  COLLAPSED_H,
  NOTE_H,
  NOTE_W,
  hitSectionsOf,
  noteSize,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';
import { UNDO_KEYS } from './ideaBoardSurfaceParts';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { preloadNodeKinds } from './ideaNodeLoader';
import { cardSummary } from './ideaNodeKinds';
import type { IdeaCatalogItem } from './ideaNodeCatalog';
import { catalogRadialCategories, type IdeaRadialCategory } from './IdeaRadialMenu';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';

type Placement = ReturnType<typeof useIdeaBoardPlacement>;

/** Selection transforms, board clearing, exports, radial menus, and context hit-testing. */
export function useIdeaBoardActions({
  board,
  boardRef,
  viewerBoard,
  boardTitle,
  stageRef,
  worldRef,
  viewportRef,
  notesById,
  shownRects,
  hitSections,
  selectionRects,
  selectedNoteIds,
  selectedId,
  setSelectedId,
  multi,
  setMulti,
  multiSections,
  setMultiSections,
  selectedLink,
  setSelectedLink,
  clearSelection,
  selectAll,
  setRadial,
  clipboardRef,
  pasteClip,
  addCatalogItem,
  addConnectedAt,
  insertOnLink,
  catalogFor,
  editAccess,
  presentingRef,
  hasProblemCanvas,
  setMountAll,
  toWorld,
  notify,
}: {
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  viewerBoard: IdeaBoardApi;
  boardTitle: () => string;
  stageRef: RefObject<HTMLDivElement | null>;
  worldRef: RefObject<HTMLDivElement | null>;
  viewportRef: MutableRefObject<Viewport>;
  notesById: ReadonlyMap<string, IdeaNote>;
  shownRects: ReadonlyMap<string, Rect>;
  hitSections: readonly IdeaSection[];
  selectionRects: (ids: readonly string[]) => { id: string; rect: Rect }[];
  selectedNoteIds: () => string[];
  selectedId: Selection | null;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  multi: readonly string[];
  setMulti: Dispatch<SetStateAction<string[]>>;
  multiSections: readonly string[];
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  selectedLink: string | null;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  clearSelection: () => void;
  selectAll: () => void;
  setRadial: Dispatch<
    SetStateAction<{
      x: number;
      y: number;
      title: string;
      categories: IdeaRadialCategory[];
    } | null>
  >;
  clipboardRef: MutableRefObject<IdeaClipboard | null>;
  pasteClip: Placement['pasteClip'];
  addCatalogItem: Placement['addCatalogItem'];
  addConnectedAt: Placement['addConnectedAt'];
  insertOnLink: Placement['insertOnLink'];
  catalogFor: (item: IdeaCatalogItem) => boolean;
  editAccess: boolean;
  presentingRef: MutableRefObject<boolean>;
  hasProblemCanvas: boolean;
  setMountAll: Dispatch<SetStateAction<boolean>>;
  toWorld: (clientX: number, clientY: number) => Point;
  notify: (message: string) => void;
}) {
  const runtime = useAppRuntime();
  const lastNudgeRef = useRef(0);

  const toClient = (point: Point) => {
    const rect = stageRef.current?.getBoundingClientRect();
    const view = viewportRef.current;
    return {
      x: (rect?.left ?? 0) + point.x * view.zoom + view.x,
      y: (rect?.top ?? 0) + point.y * view.zoom + view.y,
    };
  };

  const emptySectionIds = () => {
    const filled = new Set(boardRef.current.notes.map((note) => note.sectionId));
    return boardRef.current.sections
      .filter((section) => !filled.has(section.id))
      .map((section) => section.id);
  };

  const removeEmptySections = () => {
    const ids = emptySectionIds();
    if (!ids.length) return;
    board.checkpoint();
    board.removeItems({ sections: ids });
    notify(`Removed ${countLabel(ids.length, 'empty section')} · ${UNDO_KEYS} brings them back`);
  };

  /**
   * Every unlocked card and every section on this page, as one undo step (no
   * confirm: undo is the way back). Offered only with full edit access.
   */
  const clearBoard = () => {
    const api = boardRef.current;
    const locked = api.notes.filter(isLocked).length;
    api.checkpoint();
    api.removeItems({
      notes: api.notes.filter((note) => !isLocked(note)).map((note) => note.id),
      sections: api.sections.map((section) => section.id),
    });
    const where = api.pages.length > 1 ? 'this page' : 'the board';
    notify(
      locked
        ? `Cleared ${where} except ${countLabel(locked, 'locked card')} · ${UNDO_KEYS} brings it back`
        : `Cleared ${where} · ${UNDO_KEYS} brings it back`,
    );
  };

  const openStageRadial = (clientX: number, clientY: number) => {
    const point = toWorld(clientX, clientY);
    const canvas: IdeaRadialCategory = {
      id: 'canvas',
      label: 'Canvas',
      icon: BoxSelectIcon,
      items: [
        {
          id: 'paste',
          label: 'Paste here',
          icon: ClipboardPasteIcon,
          disabled: !editAccess || !clipboardRef.current,
          onSelect: () => {
            if (clipboardRef.current) pasteClip(clipboardRef.current, point);
          },
        },
        {
          id: 'select-all',
          label: 'Select all cards',
          icon: BoxSelectIcon,
          disabled: !board.notes.length,
          onSelect: selectAll,
        },
        {
          id: 'remove-empty-sections',
          label: 'Remove empty sections',
          icon: EraserIcon,
          disabled: !editAccess || !emptySectionIds().length,
          onSelect: removeEmptySections,
        },
        ...(hasProblemCanvas
          ? []
          : [
              {
                id: 'clear',
                label: 'Clear board',
                icon: Trash2Icon,
                disabled: !editAccess || (!board.notes.length && !board.sections.length),
                onSelect: clearBoard,
              },
            ]),
      ],
    };
    setRadial({
      x: clientX,
      y: clientY,
      title: 'Add here',
      categories: [
        ...catalogRadialCategories((item) => addCatalogItem(item, point), {
          canEdit: board.canEdit,
          filter: catalogFor,
        }),
        canvas,
      ],
    });
  };

  const openConnectRadial = (fromId: string, point: Point, clientX: number, clientY: number) => {
    if (!editAccess) return;
    setRadial({
      x: clientX,
      y: clientY,
      title: 'Connect to',
      categories: catalogRadialCategories((item) => addConnectedAt(fromId, item, point), {
        connectable: true,
        filter: catalogFor,
      }),
    });
  };

  const openInsertRadial = (linkId: string, at: Point) => {
    if (presentingRef.current || !editAccess) return;
    const client = toClient(at);
    setRadial({
      x: client.x,
      y: client.y,
      title: 'Insert a step',
      categories: catalogRadialCategories(
        (item) => {
          if (item.action.type === 'note') insertOnLink(linkId, at, item.action.preset);
        },
        { connectable: true, filter: catalogFor },
      ),
    });
  };

  const nudgeSelected = (dx: number, dy: number) => {
    if (!board.canEdit) return;
    const now = Date.now();
    if (now - lastNudgeRef.current > 800) board.checkpoint();
    lastNudgeRef.current = now;
    if (multi.length || multiSections.length) {
      const carried = new Set(multiSections);
      for (const id of multiSections) {
        const section = board.sections.find((item) => item.id === id);
        if (section) board.updateSection(id, { x: section.x + dx, y: section.y + dy });
      }
      const landed = hitSections.map((section) =>
        carried.has(section.id) ? { ...section, x: section.x + dx, y: section.y + dy } : section,
      );
      board.moveNotes(
        multi.flatMap((id) => {
          const note = notesById.get(id);
          if (!note || (note.sectionId && carried.has(note.sectionId))) return [];
          const size = noteSize(note);
          const x = note.x + dx;
          const y = note.y + dy;
          return [
            {
              id,
              x,
              y,
              sectionId: sectionAtPoint(landed, x + size.width / 2, y + size.height / 2),
            },
          ];
        }),
      );
      return;
    }
    if (!selectedId) return;
    if (selectedId.kind === 'note') {
      const note = notesById.get(selectedId.id);
      if (!note) return;
      if (isLocked(note)) {
        notify('Unlock the card to move it');
        return;
      }
      const x = note.x + dx;
      const y = note.y + dy;
      const size = noteSize(note);
      board.updateNote(note.id, {
        x,
        y,
        sectionId: sectionAtPoint(hitSections, x + size.width / 2, y + size.height / 2),
      });
    } else {
      const section = board.sections.find((item) => item.id === selectedId.id);
      if (!section) return;
      board.updateSection(section.id, { x: section.x + dx, y: section.y + dy });
    }
  };

  /** The focused card just went: the keyboard stays on the canvas, not the page body. */
  const keepKeyboardOnStage = () =>
    requestAnimationFrame(() => {
      if (document.activeElement === document.body)
        stageRef.current?.focus({ preventScroll: true });
    });

  const deleteSelected = () => {
    if (!board.canEdit) return;
    if (multi.length || multiSections.length) {
      const kept = multi.filter((id) => isLocked(notesById.get(id)));
      board.checkpoint();
      board.removeItems({
        notes: multi.filter((id) => !kept.includes(id)),
        sections: [...multiSections],
      });
      setMulti([]);
      setMultiSections([]);
      if (kept.length)
        notify(
          kept.length === 1
            ? 'A locked card stayed — unlock it to delete it'
            : `${kept.length} locked cards stayed — unlock them to delete them`,
        );
      keepKeyboardOnStage();
      return;
    }
    if (selectedLink && !selectedId) {
      board.checkpoint();
      board.removeLink(selectedLink);
      setSelectedLink(null);
      return;
    }
    if (!selectedId) return;
    if (selectedId.kind === 'note' && isLocked(notesById.get(selectedId.id))) {
      notify('Unlock the card to delete it');
      return;
    }
    board.checkpoint();
    if (selectedId.kind === 'note') board.removeNoteBridged(selectedId.id);
    else board.removeSection(selectedId.id);
    setSelectedId(null);
    keepKeyboardOnStage();
  };

  /** Write many card moves as one undo step; cards join whichever section they land in. */
  const commitMoves = (positions: Map<string, Point>) => {
    const current = boardRef.current;
    if (!positions.size) return;
    current.checkpoint();
    current.moveNotes(
      [...positions].map(([id, point]) => {
        const note = current.notes.find((item) => item.id === id);
        const size = note ? noteSize(note) : { width: NOTE_W, height: NOTE_H };
        return {
          id,
          x: point.x,
          y: point.y,
          sectionId: sectionAtPoint(
            hitSectionsOf(current.sections),
            point.x + size.width / 2,
            point.y + size.height / 2,
          ),
        };
      }),
    );
  };

  /** Layered (dagre) layout of the selection, or of every loose card on the board. */
  const autoLayout = async (direction: IdeaLayoutDirection) => {
    if (!board.canEdit) return;
    if (multiSections.length) {
      notify('Select cards inside a section to lay them out');
      return;
    }
    const ids =
      multi.length > 1
        ? multi
        : board.notes
            .filter((note) => !note.sectionId && shownRects.has(note.id))
            .map((note) => note.id);
    const items = selectionRects(ids);
    if (items.length < 2) return;
    commitMoves(await layoutIdeaGraph(items, board.links, direction));
  };

  /** Push overlapping cards apart (React Flow's node-collisions example). */
  const spreadOverlaps = () => {
    if (!board.canEdit) return;
    if (multiSections.length) {
      notify('Select cards inside a section to spread them');
      return;
    }
    const ids = multi.length > 1 ? multi : [...shownRects.keys()];
    const pinned = new Set(ids.filter((id) => isLocked(notesById.get(id))));
    commitMoves(resolveCollisions(selectionRects(ids), { pinned }));
  };

  /** Wrap the selection in a new section sized to fit (selection grouping). */
  const groupSelection = () => {
    const ids = selectedNoteIds();
    const bounds = boundsOf(selectionRects(ids).map((item) => item.rect));
    if (!bounds || !board.canEdit) return;
    if (ids.some((id) => isLocked(notesById.get(id)))) {
      notify('Unlock the locked card to group it');
      return;
    }
    board.checkpoint();
    const sectionId = board.groupNotes(
      ids,
      bounds,
      ids.length === 1 ? 'Section' : `Group of ${ids.length}`,
    );
    if (sectionId) {
      setMulti([]);
      setMultiSections([]);
      setSelectedId({ id: sectionId, kind: 'section' });
    } else notify('Could not group these cards; the selection may exceed one section');
  };

  const exportBoard = async () => {
    if (!board.ready) return;
    await preloadNodeKinds(
      board.exportable.notes.map((note) => note.kind),
      runtime,
    );
    downloadBoardMarkdown(
      boardTitle(),
      boardMarkdown(viewerBoard.exportable, {
        title: boardTitle(),
        summarize: (note) => cardSummary(note, runtime),
        pages: board.pages,
      }),
    );
  };

  /** Whole board as a PNG (React Flow's "download image"), not just the visible part. */
  const exportImage = async () => {
    const world = worldRef.current;
    const shared = {
      notes: board.notes.filter((note) => !note.visibility),
      sections: board.sections.filter((section) => !section.visibility),
    };
    const bounds = boundsOf([
      ...shared.notes.flatMap((note) => shownRects.get(note.id) ?? []),
      ...shared.sections.map((section) =>
        section.collapsed ? { ...section, height: COLLAPSED_H } : section,
      ),
    ]);
    if (!world || !bounds) {
      notify('Nothing shared on this page to put in an image');
      return;
    }
    const background = getComputedStyle(stageRef.current ?? world).backgroundColor || '#ffffff';
    await preloadNodeKinds(
      shared.notes.map((note) => note.kind),
      runtime,
    );
    clearSelection();
    flushSync(() => setMountAll(true));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await downloadBoardImage(world, bounds, boardTitle(), background)
      .catch((error: unknown) => {
        if (import.meta.env.DEV) console.warn('[ideas board] image export failed', error);
        notify('Could not export the image. Try a smaller board, or Markdown.');
      })
      .finally(() => setMountAll(false));
  };

  const handleSaveBoardJson = () => {
    const json = exportBoardJson(viewerBoard.exportable, { title: boardTitle() });
    const safeName = (boardTitle() || 'idea-board')
      .toLowerCase()
      .replace(/[^\w-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    downloadBlob(
      `${safeName || 'idea-board'}.json`,
      new Blob([json], { type: 'application/json' }),
      60_000,
    );
    notify('Board downloaded as JSON');
  };

  /** Resolve the board item under a pointer event for the context menu. */
  const menuTargetAt = (
    target: EventTarget | null,
    clientX: number,
    clientY: number,
  ): IdeaMenuTarget | null => {
    const el = target as HTMLElement | null;
    const noteId = el?.closest?.('[data-note-id]')?.getAttribute('data-note-id');
    if (noteId) {
      const note = notesById.get(noteId);
      return note ? { kind: 'note', note } : null;
    }
    const linkId = el?.closest?.('[data-link-id]')?.getAttribute('data-link-id');
    if (linkId) {
      const link = board.links.find((item) => item.id === linkId);
      return link ? { kind: 'link', link } : null;
    }
    const sectionId = el?.closest?.('[data-section-id]')?.getAttribute('data-section-id');
    if (sectionId) {
      const section = board.sections.find((item) => item.id === sectionId);
      return section ? { kind: 'section', section } : null;
    }
    if (
      el?.closest?.(
        '.idea-board__drawer, .idea-menu, .idea-board__floating-toolbar, .idea-board__floating-actions',
      )
    )
      return null;
    return { kind: 'stage', point: toWorld(clientX, clientY) };
  };

  return {
    removeEmptySections,
    clearBoard,
    openStageRadial,
    openConnectRadial,
    openInsertRadial,
    nudgeSelected,
    deleteSelected,
    commitMoves,
    autoLayout,
    spreadOverlaps,
    groupSelection,
    exportBoard,
    exportImage,
    handleSaveBoardJson,
    menuTargetAt,
  };
}
