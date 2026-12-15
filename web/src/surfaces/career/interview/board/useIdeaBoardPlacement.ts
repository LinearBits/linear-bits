/**
 * Where new cards go: free space in view (never on top of what is there),
 * inside a section, beside the card they link from, on a connection, or under
 * a drop or paste; plus the duplicate paths. Every add is one undo step and
 * leaves the new card selected and on screen.
 *
 * The functions are rebuilt on every render from this render's board, like
 * the rest of the surface's handlers; `addNoteRef` is the latest `addNote`
 * for callers that keep one identity.
 */
import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import { getLiveCatalog } from '@/content/catalogStore';
import {
  sectionAtPoint,
  type IdeaLinkStyle,
  type IdeaNote,
  type IdeaNotePreset,
  type IdeaSection,
} from './ideaBoardDocument';
import { boundsOf, type Point, type Rect } from './ideaBoardGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { BoardAppearance } from './ideaBoardAppearance';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import type { IdeaNodeEnv, IdeaNodeSide } from './ideaNodeTypes';
import type { IdeaCatalogItem } from './ideaNodeCatalog';
import { SECTION_INSET, sectionInsetTop } from './ideaSectionActions';
import { animationPreset } from './ideaAnimationNode';
import { requestInterviewPanel, type InterviewPanelId } from './ideaInterviewPanels';
import type { ToolkitToolConfig } from '../toolkit/toolkitCatalog';
import { isInterviewerResult, resultNotes, type ToolResults } from '../toolkit/toolkitResults';
import { pushNotePreset } from './boardPushEvents';
import { openToolPanel, pinTool } from './boardToolRail';
import { shapeAllowed } from './IdeaNoteShape';
import { copyIdeaSelection, type IdeaClipboard } from './ideaBoardClipboard';
import { BOARD_FULL_NOTICE, boardRoomNotice, clipboardCapNotice } from './boardCapNotices';
import { commentPasteNotice, refusedPasteCount } from './boardSharePolicy';
import {
  fittedImageCardSize,
  prepareBoardImage,
  sourceImageError,
  type PreparedBoardImage,
} from './ideaBoardImage';
import { isLocked } from './ideaBoardNavigation';
import {
  SECTION_H,
  SECTION_W,
  defaultNoteSize,
  findOpenSpot,
  noteSize,
  overlaps,
  presetSize,
  type BoardRect,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';

export { BOARD_FULL_NOTICE } from './boardCapNotices';

/** What placing cards reads or does, as of this render. */
export interface IdeaBoardPlacementContext {
  appearance: Pick<BoardAppearance, 'kindColors'>;
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  notesById: ReadonlyMap<string, IdeaNote>;
  /** This page's sections as cards hit them (folded ones at their header height). */
  hitSections: readonly IdeaSection[];
  centerWorld: () => Point;
  reveal: (point: Point, size: { width: number; height: number }) => void;
  notify: (message: string) => void;
  stageRef: RefObject<HTMLDivElement | null>;
  viewportRef: MutableRefObject<Viewport>;
  /** The link look this viewer last chose: new links copy it. */
  linkDefaultsRef: MutableRefObject<Partial<IdeaLinkStyle>>;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  setRenamingId: Dispatch<SetStateAction<string | null>>;
  openLibrary: (tab: IdeaLibraryTab) => void;
  nodeEnv: Pick<IdeaNodeEnv, 'reportActivity'>;
  selectNotes: (ids: string[]) => void;
  selectedNoteIds: () => string[];
  selectionRects: (ids: readonly string[]) => { id: string; rect: Rect }[];
  /** A candidate is on this board (a live interview): panel scores and hire calls stay off it. */
  interviewAudience?: boolean | undefined;
}

export const INTERVIEWER_RESULTS_NOTICE =
  'Panel scores and hire calls stay off the board while a candidate is on it';

export function useIdeaBoardPlacement(context: IdeaBoardPlacementContext) {
  const {
    appearance,
    board,
    boardRef,
    notesById,
    hitSections,
    centerWorld,
    reveal,
    notify,
    stageRef,
    viewportRef,
    linkDefaultsRef,
    setSelectedId,
    setSelectedLink,
    setRenamingId,
    openLibrary,
    nodeEnv,
    selectNotes,
    selectedNoteIds,
    selectionRects,
    interviewAudience = false,
  } = context;

  /** A card the board refused: when it is full, say so instead of doing nothing. */
  const refusedCard = () => {
    if (board.noteRoom() <= 0) notify(BOARD_FULL_NOTICE);
  };

  const occupiedRects = (): BoardRect[] => [
    ...board.notes.map((note) => ({ x: note.x, y: note.y, ...noteSize(note) })),
    ...board.sections.map((item) => ({
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    })),
  ];

  const moveNoteToSection = (id: string, sectionId: string | null) => {
    const note = notesById.get(id);
    if (!note || note.sectionId === sectionId) return;
    const section = sectionId ? board.sections.find((item) => item.id === sectionId) : undefined;
    // Joining a section moves the card into it; a locked card stays where it is.
    if (section && isLocked(note)) {
      notify('Unlock the card to move it');
      return;
    }
    board.checkpoint();
    if (!section) {
      board.updateNote(id, { sectionId: null });
      return;
    }
    const size = noteSize(note);
    const others = board.notes
      .filter((item) => item.id !== id)
      .map((item) => ({ x: item.x, y: item.y, ...noteSize(item) }));
    const start = { x: section.x + SECTION_INSET.left, y: section.y + sectionInsetTop(section) };
    const point =
      findOpenSpot(start, size, others, {
        x: section.x + SECTION_INSET.left,
        y: section.y + sectionInsetTop(section),
        width: section.width - SECTION_INSET.left - SECTION_INSET.right,
        height: 2000,
      }) ?? start;
    const height = point.y + size.height + 24 - section.y;
    if (height > section.height) board.updateSection(section.id, { height });
    board.updateNote(id, { sectionId: section.id, x: point.x, y: point.y });
    reveal(point, size);
  };

  const addNote = (
    section?: IdeaSection,
    requested: IdeaNotePreset = {},
    customPoint?: { x: number; y: number },
    /** The card it comes from: a card made from a private card stays private. */
    like?: string,
  ) => {
    // A card with no colour of its own starts in this viewer's colour for its kind.
    const kindColor = appearance.kindColors[requested.kind ?? 'idea'];
    const preset = !requested.color && kindColor ? { ...requested, color: kindColor } : requested;
    if (preset.kind === 'interview') {
      const panel = (preset.meta?.panel as InterviewPanelId | undefined) ?? 'setup';
      requestInterviewPanel(panel, { add: false });
      notify(`Opened ${preset.title || 'the tool'} in the dock below`);
      return undefined;
    }
    const world = customPoint ?? centerWorld();
    const base = defaultNoteSize(preset.kind);
    const size = { width: preset.width ?? base.width, height: preset.height ?? base.height };
    board.checkpoint();
    nodeEnv.reportActivity?.('board');
    if (customPoint) {
      const id = board.addNote(
        customPoint,
        section?.id ??
          sectionAtPoint(
            hitSections,
            customPoint.x + size.width / 2,
            customPoint.y + size.height / 2,
          ),
        preset,
        { like },
      );
      if (id) setSelectedId({ id, kind: 'note' });
      else refusedCard();
      reveal(customPoint, size);
      return id;
    }
    const notes = board.notes.map((note) => ({ x: note.x, y: note.y, ...noteSize(note) }));
    if (section) {
      const otherSections = board.sections.filter((item) => item.id !== section.id);
      const nextSection = otherSections
        .filter(
          (item) =>
            item.y >= section.y + section.height &&
            overlaps(
              { x: section.x, y: section.y, width: section.width, height: 2000 },
              { x: item.x, y: item.y, width: item.width, height: item.height },
            ),
        )
        .reduce((bottom, item) => Math.min(bottom, item.y - 20), section.y + 2000);
      const bounds = {
        x: section.x + SECTION_INSET.left,
        y: section.y + sectionInsetTop(section),
        width: section.width - SECTION_INSET.left - SECTION_INSET.right,
        height: Math.max(
          0,
          nextSection - section.y - sectionInsetTop(section) - SECTION_INSET.bottom,
        ),
      };
      const point = findOpenSpot(
        { x: section.x + SECTION_INSET.left, y: section.y + sectionInsetTop(section) },
        size,
        notes,
        bounds,
      );
      if (point) {
        const height = point.y + size.height + SECTION_INSET.bottom - section.y;
        if (height > section.height) board.updateSection(section.id, { height });
        const id = board.addNote(point, section.id, preset);
        if (id) setSelectedId({ id, kind: 'note' });
        else refusedCard();
        reveal(point, size);
        return id;
      }
    }
    const point = findOpenSpot(
      { x: Math.max(0, world.x - size.width / 2), y: Math.max(0, world.y - size.height / 2) },
      size,
      occupiedRects(),
    );
    if (point) {
      const id = board.addNote(point, null, preset);
      if (id) setSelectedId({ id, kind: 'note' });
      else refusedCard();
      reveal(point, size);
      return id;
    }
    return undefined;
  };

  const addNoteRef = useRef(addNote);
  addNoteRef.current = addNote;
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** What this viewer sees, in world units, minus an open tool panel on the right edge. */
  const openViewWorld = (): BoardRect => {
    const rect = stageRef.current?.getBoundingClientRect();
    const view = viewportRef.current;
    const width = rect?.width ?? 900;
    const panel = stageRef.current?.querySelector('.idea-tool-panel')?.getBoundingClientRect();
    const right = panel && rect ? Math.max(160, Math.min(width, panel.left - rect.left)) : width;
    return {
      x: -view.x / view.zoom,
      y: -view.y / view.zoom,
      width: right / view.zoom,
      height: (rect?.height ?? 600) / view.zoom,
    };
  };

  /**
   * Cards sent in from tools and the rest of the app: placed together in free
   * space in view (beside an open tool panel, never under it), one undo step,
   * then selected and shown. Returns how many landed, so senders tell the truth.
   */
  /** Cards in the open view (or gathered around `at`, a drop point): one undo step. */
  const placeCards = (incoming: readonly IdeaNotePreset[], at?: Point): number => {
    const api = boardRef.current;
    const presets = interviewAudience
      ? incoming.filter((preset) => !isInterviewerResult(preset.tags))
      : incoming;
    if (presets.length < incoming.length) notify(INTERVIEWER_RESULTS_NOTICE);
    if (!presets.length || !api.canEdit) return 0;
    const view = openViewWorld();
    // Dropped into a section, the cards fill its inside (around the cards
    // already there) and join it; the section grows to hold them.
    const sectionId = at ? sectionAtPoint(hitSections, at.x, at.y) : null;
    const section = sectionId ? api.sections.find((item) => item.id === sectionId) : undefined;
    const inside = section && {
      x: section.x + SECTION_INSET.left,
      y: section.y + sectionInsetTop(section),
      width: section.width - SECTION_INSET.left - SECTION_INSET.right,
      height: 2000,
    };
    // Around a drop point: anywhere near it, not only the open view.
    const area =
      inside ?? (at ? { x: at.x - 4000, y: at.y - 4000, width: 8000, height: 8000 } : view);
    const occupied = inside
      ? api.notes.map((note) => ({ x: note.x, y: note.y, ...noteSize(note) }))
      : occupiedRects();
    const center = at ?? { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    api.checkpoint();
    const placed: { id: string; rect: BoardRect }[] = [];
    let bottom = 0;
    const wanted = presets.slice(0, 12);
    for (const requested of wanted) {
      const kindColor = appearance.kindColors[requested.kind ?? 'idea'];
      const preset = !requested.color && kindColor ? { ...requested, color: kindColor } : requested;
      const size = presetSize(preset);
      const start = { x: center.x - size.width / 2, y: center.y - size.height / 2 };
      const spot =
        findOpenSpot(start, size, occupied, area) ??
        (inside ? null : findOpenSpot(start, size, occupied));
      if (inside && !spot) continue;
      const point = spot ?? start;
      const id = api.addNote(point, section?.id, preset);
      if (!id) continue;
      const rect = { ...point, ...size };
      placed.push({ id, rect });
      occupied.push(rect);
      bottom = Math.max(bottom, rect.y + rect.height);
    }
    if (placed.length < wanted.length && api.noteRoom() <= 0)
      notify(boardRoomNotice('Added', placed.length, wanted.length));
    if (!placed.length) return 0;
    if (section && bottom + SECTION_INSET.bottom - section.y > section.height)
      api.updateSection(section.id, { height: bottom + SECTION_INSET.bottom - section.y });
    // One card is the single selection; several become a group, all of them selected.
    selectNotes(placed.map((item) => item.id));
    // Dropped cards are where the pointer left them: the camera stays put.
    const bounds = at ? null : boundsOf(placed.map((item) => item.rect));
    if (bounds) reveal(bounds, bounds);
    return placed.length;
  };

  /** A tool's results as cards beside the open panel: one undo step. */
  const dropToolResults = (tool: ToolkitToolConfig, results: ToolResults) =>
    placeCards(resultNotes(tool.id, results).map(pushNotePreset));
  const centredAt = (point: Point, preset: IdeaNotePreset) => {
    const size = presetSize(preset);
    return { x: point.x - size.width / 2, y: point.y - size.height / 2 };
  };
  /** + on a connection: a card in the middle, wired into the flow. */
  const insertOnLink = (linkId: string, at: Point, preset: IdeaNotePreset = { kind: 'idea' }) => {
    const current = boardRef.current;
    const link = current.links.find((item) => item.id === linkId);
    if (!link || !current.canEdit) return;
    const source = current.notes.find((note) => note.id === link.source);
    // A step on a private card's connection stays private with it.
    const like = [link.source, link.target].find(
      (end) => current.notes.find((note) => note.id === end)?.visibility,
    );
    const size = defaultNoteSize(preset.kind);
    current.checkpoint();
    const point = { x: Math.round(at.x - size.width / 2), y: Math.round(at.y - size.height / 2) };
    const id = current.addNote(
      point,
      sectionAtPoint(hitSections, at.x, at.y),
      { title: 'New step', color: source?.color ?? 'sun', ...preset },
      { like },
    );
    if (!id) {
      if (current.noteRoom() <= 0) notify(BOARD_FULL_NOTICE);
      return;
    }
    if (!current.insertOnLink(linkId, id)) {
      current.removeNote(id);
      notify('That connection could not take another card — the board is at its link limit');
      return;
    }
    setSelectedLink(null);
    setSelectedId({ id, kind: 'note' });
    setRenamingId(id);
  };
  /** Palette tile, radial item or drop: add the catalog item (centred on `point` when given). */
  const addCatalogItem = (item: IdeaCatalogItem, point?: Point) => {
    if (item.action.type === 'library') {
      openLibrary(item.action.tab);
      return;
    }
    if (item.action.type === 'section') {
      addSection(point ? { x: point.x - 40, y: point.y - 24 } : undefined);
      return;
    }
    if (item.action.type === 'tool') {
      pinTool(item.action.tool);
      openToolPanel(item.action.tool);
      notify(`Pinned ${item.label} to the tool rail`);
      return;
    }
    // Catalog presets carry a colour; the viewer's kind colour wins, except for
    // entries whose colour is the point (the coloured stickies).
    const kindColor = appearance.kindColors[item.action.preset.kind ?? 'idea'];
    const preset =
      kindColor && !item.id.startsWith('sticky-')
        ? { ...item.action.preset, color: kindColor }
        : item.action.preset;
    const size = presetSize(preset);
    addNote(
      undefined,
      preset,
      point ? { x: point.x - size.width / 2, y: point.y - size.height / 2 } : undefined,
    );
  };
  /** A card of the picked kind at `point`, linked from `fromId`. */
  const addConnectedAt = (fromId: string, item: IdeaCatalogItem, point: Point) => {
    if (item.action.type !== 'note') return;
    const preset = item.action.preset;
    const source = boardRef.current.notes.find((note) => note.id === fromId);
    const size = presetSize(preset);
    const id = addNoteRef.current(
      undefined,
      { color: source?.color ?? 'sun', ...preset },
      { x: point.x - size.width / 2, y: point.y - size.height / 2 },
      fromId,
    );
    if (id) boardRef.current.addLink(fromId, id, linkDefaultsRef.current);
  };
  /** Where a card linked from `source` goes on `side`; several fan out along that side. */
  const linkedPoint = (
    source: IdeaNote,
    size: { width: number; height: number },
    side: IdeaNodeSide,
    index: number,
    count: number,
  ) => {
    const own = noteSize(source);
    const spread = index - (count - 1) / 2;
    const gap = 64;
    switch (side) {
      case 'left':
        return { x: source.x - gap - size.width, y: source.y + spread * (size.height + 24) };
      case 'top':
        return { x: source.x + spread * (size.width + 24), y: source.y - gap - size.height };
      case 'bottom':
        return { x: source.x + spread * (size.width + 24), y: source.y + own.height + gap };
      default:
        return { x: source.x + own.width + gap, y: source.y + spread * (size.height + 24) };
    }
  };

  /** New cards beside `fromId`, each linked from it; one undo step removes them all. */
  const addLinkedCards = (
    fromId: string,
    items: { preset: IdeaNotePreset; label?: string | undefined }[],
    side: IdeaNodeSide,
    link: {
      direction?: 'out' | 'into' | undefined;
      style?: Partial<IdeaLinkStyle> | undefined;
    } = {},
  ): string[] => {
    const current = boardRef.current;
    const source = current.notes.find((note) => note.id === fromId);
    if (!source || !current.canEdit || !items.length) return [];
    current.checkpoint();
    const occupied: BoardRect[] = current.notes.map((note) => ({
      x: note.x,
      y: note.y,
      ...noteSize(note),
    }));
    const ids: string[] = [];
    let lastPoint: { x: number; y: number } | null = null;
    let lastSize = defaultNoteSize('idea');
    for (const [index, { preset, label }] of items.entries()) {
      const base = defaultNoteSize(preset.kind);
      const size = { width: preset.width ?? base.width, height: preset.height ?? base.height };
      const wanted = linkedPoint(source, size, side, index, items.length);
      const point =
        findOpenSpot(wanted, size, occupied, {
          x: -10000,
          y: -10000,
          width: 20000,
          height: 20000,
        }) ?? wanted;
      const id = current.addNote(
        point,
        sectionAtPoint(hitSections, point.x + size.width / 2, point.y + size.height / 2),
        { color: source.color, ...preset },
        { like: fromId },
      );
      if (!id) continue;
      occupied.push({ ...point, ...size });
      const style = { ...linkDefaultsRef.current, ...link.style };
      if (link.direction === 'into') current.addLink(id, fromId, style, label);
      else current.addLink(fromId, id, style, label);
      ids.push(id);
      lastPoint = point;
      lastSize = size;
    }
    if (ids.length < items.length && current.noteRoom() <= 0)
      notify(boardRoomNotice('Added', ids.length, items.length));
    if (ids.length === 1) setSelectedId({ id: ids[0]!, kind: 'note' });
    else if (ids.length) selectNotes(ids);
    if (lastPoint) reveal(lastPoint, lastSize);
    return ids;
  };

  /** Click on a card's + knob: a linked sibling of the same text kind, title ready to type. */
  const quickAdd = (id: string, side: IdeaNodeSide) => {
    const source = boardRef.current.notes.find((note) => note.id === id);
    if (!source) return;
    const textual =
      source.kind === 'idea' || source.kind === 'question' || source.kind === 'decision';
    const [created] = addLinkedCards(
      id,
      [
        {
          preset: {
            kind: textual ? source.kind : 'idea',
            ...(shapeAllowed(source.kind) && source.shape !== 'card'
              ? { shape: source.shape }
              : {}),
          },
        },
      ],
      side,
    );
    if (created) setRenamingId(created);
  };

  const addSection = (customPoint?: { x: number; y: number }) => {
    board.checkpoint();
    const size = { width: SECTION_W, height: SECTION_H };
    const center = customPoint ? null : centerWorld();
    const point =
      customPoint ??
      findOpenSpot(
        { x: Math.max(0, center!.x - SECTION_W / 2), y: Math.max(0, center!.y - SECTION_H / 2) },
        size,
        occupiedRects(),
      );
    if (point) {
      const id = board.addSection(point);
      if (id) setSelectedId({ id, kind: 'section' });
      reveal(point, size);
    }
  };

  const addCodeCard = (customPoint?: { x: number; y: number }) => {
    addNote(
      undefined,
      {
        kind: 'code',
        title: 'Solution.java',
        language: 'java',
        body: 'public class Solution {\n    public static void main(String[] args) {\n        // Implementation\n    }\n}\n',
      },
      customPoint,
    );
  };

  const addWhiteboardCard = (customPoint?: { x: number; y: number }) => {
    addNote(
      undefined,
      {
        kind: 'whiteboard',
        title: 'Sketch',
      },
      customPoint,
    );
  };

  /** An image card; with a prepared picture the card takes the image's aspect. */
  const addImageCard = (
    image?: PreparedBoardImage,
    customPoint?: { x: number; y: number },
    title = 'Image',
  ) => {
    const base = defaultNoteSize('image');
    const size = image ? fittedImageCardSize(base, image, 31) : base;
    // The latest addNote: an image prepared asynchronously lands on the board
    // shown now (the room it switched to), not the one it was pasted on.
    return addNoteRef.current(
      undefined,
      {
        kind: 'image',
        title,
        ...(image ? { media: image.dataUrl, meta: { w: image.width, h: image.height } } : {}),
        width: size.width,
        height: size.height,
      },
      customPoint,
    );
  };
  /** Downscale an image file, then drop it on the board as a card. */
  const addImageFile = (file: File, point?: { x: number; y: number }) =>
    prepareBoardImage(file)
      .then((image) => {
        if (!mountedRef.current) return;
        addImageCard(image, point, file.name.replace(/\.[^/.]+$/, '') || 'Image');
      })
      .catch((error: Error) => notify(error.message));
  /** Dropped or pasted image files: the first three, checked first, fanned out from `point`. */
  const addImageFiles = (dropped: readonly File[], point: { x: number; y: number }) => {
    const files = dropped.slice(0, 3);
    const error = files.map(sourceImageError).find(Boolean);
    if (error) {
      notify(error);
      return;
    }
    files.forEach((file, index) => {
      void addImageFile(file, { x: point.x + index * 24, y: point.y + index * 24 });
    });
    if (dropped.length > files.length)
      notify('Added the first three images — add up to three at a time');
  };

  const addAnimationCard = (customPoint?: { x: number; y: number }) => {
    const problemNote = board.notes.find((n) => n.kind === 'problem' && n.referenceId);
    const catalog = getLiveCatalog();
    const problemId = problemNote?.referenceId;
    // With no problem on the board, the learner picks one: never an unrelated
    // problem's replay.
    if (problemId) {
      const preset = animationPreset(problemId, catalog.getItem(problemId));
      if (preset) {
        addNote(undefined, preset, customPoint);
        return;
      }
    }
    openLibrary('problem');
  };

  const duplicateNote = (id: string) => {
    board.checkpoint();
    const copyId = board.duplicateNote(id);
    if (!copyId) {
      refusedCard();
      return;
    }
    setSelectedId({ id: copyId, kind: 'note' });
    requestAnimationFrame(() => {
      const copy = boardRef.current.notes.find((note) => note.id === copyId);
      if (copy) reveal(copy, noteSize(copy));
    });
  };

  /**
   * Paste `clip` at `anchor`; a paste the full board cut short, or comment
   * access refused in part, says so.
   */
  const pasteClip = (clip: IdeaClipboard, anchor: Point): string[] => {
    if (!board.canEdit) return [];
    board.checkpoint();
    const ids = board.paste(clip, anchor, (note) => noteSize(note));
    if (ids.length) selectNotes(ids);
    if (ids.length < clip.notes.length && refusedPasteCount(board.guestAccess, clip.notes) > 0)
      notify(commentPasteNotice(ids.length, clip.notes.length));
    else if (ids.length < clip.notes.length && board.noteRoom() <= 0)
      notify(boardRoomNotice('Pasted', ids.length, clip.notes.length));
    return ids;
  };

  const duplicateSelection = () => {
    const ids = selectedNoteIds();
    const clip = copyIdeaSelection(board, ids);
    const bounds = boundsOf(selectionRects(ids).map((item) => item.rect));
    if (!clip || !bounds) return;
    const pasted = pasteClip(clip, { x: bounds.x + 40, y: bounds.y + 40 });
    // One copy carries MAX_CLIPBOARD_NOTES cards; the rest of a bigger selection is left out.
    const wanted = new Set(ids);
    const selected = board.notes.filter((note) => wanted.has(note.id)).length;
    if (pasted.length === clip.notes.length && selected > clip.notes.length)
      notify(clipboardCapNotice('Duplicated', clip.notes.length, selected));
  };

  return {
    occupiedRects,
    moveNoteToSection,
    addNote,
    addNoteRef,
    placeCards,
    dropToolResults,
    centredAt,
    insertOnLink,
    addCatalogItem,
    addConnectedAt,
    addLinkedCards,
    quickAdd,
    addSection,
    addCodeCard,
    addWhiteboardCard,
    addImageCard,
    addImageFiles,
    addAnimationCard,
    duplicateNote,
    pasteClip,
    duplicateSelection,
  };
}
