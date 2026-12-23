import { useRef, useState, type DragEvent, type MutableRefObject, type RefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Catalog } from '@/content/catalog';
import {
  PROBLEM_DND_KEY,
  SCENE_DND_KEY,
  readProblemDrop,
  readSceneDrop,
} from '@/lib/dnd/problemDnD';
import { countLabel } from '@/lib/utils/plural';
import {
  TOOL_CARDS_DND_TYPE,
  markToolCardsLanded,
  pushNotePreset,
  readToolCardsDrop,
  type PushNoteDetail,
} from './boardPushEvents';
import {
  sectionAtPoint,
  type IdeaKind,
  type IdeaNote,
  type IdeaSection,
} from './ideaBoardDocument';
import type { Point, Rect } from './ideaBoardGeometry';
import { nodeKind } from './ideaNodeKinds';
import { SECTION_H, SECTION_W, defaultNoteSize } from './ideaBoardSurfaceModel';
import { appPresetFromDrop } from './useIdeaBoardInbox';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';

type Placement = ReturnType<typeof useIdeaBoardPlacement>;

/** Stage drag-and-drop handling (ghost preview, card/section targets, catalog & file drops). */
export function useIdeaBoardStageDnd({
  canEdit,
  presentingRef,
  stageRef,
  toWorld,
  hitSections,
  markDropSection,
  shownRects,
  notesById,
  addLinkedCards,
  placeCards,
  notify,
  addImageFiles,
  catalog,
  addNote,
  addSection,
  centredAt,
}: {
  canEdit: boolean;
  presentingRef: MutableRefObject<boolean>;
  stageRef: RefObject<HTMLDivElement | null>;
  toWorld: (clientX: number, clientY: number) => Point;
  hitSections: readonly IdeaSection[];
  markDropSection: (id: string | null) => void;
  shownRects: ReadonlyMap<string, Rect>;
  notesById: ReadonlyMap<string, IdeaNote>;
  addLinkedCards: Placement['addLinkedCards'];
  placeCards: Placement['placeCards'];
  notify: (message: string) => void;
  addImageFiles: Placement['addImageFiles'];
  catalog: Catalog;
  addNote: Placement['addNote'];
  addSection: Placement['addSection'];
  centredAt: Placement['centredAt'];
}) {
  /** Where a palette tile, library item or file would land (HTML5 drag). */
  const runtime = useAppRuntime();
  const [dropGhost, setDropGhost] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
  } | null>(null);
  const dropGhostRef = useRef(dropGhost);
  // The card a dragged tool item would connect to, outlined while it is over it.
  const dropCardRef = useRef<string | null>(null);
  const markDropCard = (id: string | null) => {
    if (dropCardRef.current === id) return;
    const root = stageRef.current;
    const card = (cardId: string) => root?.querySelector(`[data-note-id="${CSS.escape(cardId)}"]`);
    if (dropCardRef.current) card(dropCardRef.current)?.removeAttribute('data-drop-target');
    if (id) card(id)?.setAttribute('data-drop-target', '');
    dropCardRef.current = id;
  };
  const clearDropGhost = () => {
    dropGhostRef.current = null;
    setDropGhost(null);
    markDropSection(null);
    markDropCard(null);
  };
  /** The card on screen under a board point (the last drawn wins). */
  const cardAtPoint = (point: Point): { id: string; rect: Rect } | null => {
    let hit: { id: string; rect: Rect } | null = null;
    for (const [id, rect] of shownRects)
      if (
        point.x >= rect.x &&
        point.x <= rect.x + rect.width &&
        point.y >= rect.y &&
        point.y <= rect.y + rect.height
      )
        hit = { id, rect };
    return hit;
  };
  /**
   * Items dragged out of a tool: on the canvas they land where they fall; on a
   * card they join it, wired in on the side they were dropped.
   */
  const dropToolCards = (cards: readonly PushNoteDetail[], point: Point) => {
    const presets = cards.map(pushNotePreset);
    const target = cardAtPoint(point);
    if (target) {
      const side = point.x < target.rect.x + target.rect.width / 2 ? 'left' : 'right';
      const ids = addLinkedCards(
        target.id,
        presets.map((preset) => ({ preset })),
        side,
      );
      const title = notesById.get(target.id)?.title.trim();
      if (!ids.length) return;
      markToolCardsLanded(runtime);
      notify(
        `Connected ${countLabel(ids.length, 'card')} to ${title ? `“${title.slice(0, 40)}”` : 'the card'}`,
      );
      return;
    }
    if (placeCards(presets, point)) markToolCardsLanded(runtime);
  };
  // The tool panel and rail sit on the stage: nothing lands under them.
  const overToolChrome = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest('.idea-tool-panel, .idea-tool-rail');

  const handleStageDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (overToolChrome(event.target)) {
      event.dataTransfer.dropEffect = 'none';
      if (dropGhostRef.current) clearDropGhost();
      return;
    }
    if (!canEdit) {
      event.dataTransfer.dropEffect = 'none';
      return;
    }
    event.dataTransfer.dropEffect = 'copy';
    const types = [...event.dataTransfer.types];
    if (types.includes(TOOL_CARDS_DND_TYPE)) {
      const point = toWorld(event.clientX, event.clientY);
      const target = cardAtPoint(point);
      const title = target ? notesById.get(target.id)?.title.trim() : '';
      const size = defaultNoteSize('idea');
      const next = {
        x: Math.round(point.x - size.width / 2),
        y: Math.round(point.y - size.height / 2),
        ...size,
        label: target
          ? `Connect to ${title ? `“${title.slice(0, 32)}”` : 'this card'}`
          : 'Drop to add here',
      };
      markDropCard(target?.id ?? null);
      const current = dropGhostRef.current;
      if (
        current &&
        current.label === next.label &&
        Math.abs(current.x - next.x) < 3 &&
        Math.abs(current.y - next.y) < 3
      )
        return;
      dropGhostRef.current = next;
      setDropGhost(next);
      markDropSection(target ? null : sectionAtPoint(hitSections, point.x, point.y));
      return;
    }
    const isSection = types.includes('application/x-idea-section');
    const isProblem = types.includes(PROBLEM_DND_KEY);
    const isRoom = types.includes(SCENE_DND_KEY);
    const kindMatch = types.find((t) => t.startsWith('application/x-idea-kind-'));
    const kind: IdeaKind = isProblem
      ? 'problem'
      : isRoom
        ? 'room'
        : kindMatch
          ? (kindMatch.replace('application/x-idea-kind-', '') as IdeaKind)
          : types.includes('Files')
            ? 'image'
            : 'idea';
    const size = isSection ? { width: SECTION_W, height: SECTION_H } : defaultNoteSize(kind);
    const point = toWorld(event.clientX, event.clientY);
    const next = {
      x: Math.round(point.x - size.width / 2),
      y: Math.round(point.y - (isSection ? 40 : size.height / 2)),
      ...size,
      label: isSection
        ? 'New section'
        : isProblem
          ? 'Problem card'
          : isRoom
            ? 'Memory room'
            : types.includes('Files')
              ? 'Drop to add an image'
              : `Drop ${nodeKind(kind).label || kind} here`,
    };
    const current = dropGhostRef.current;
    if (current && Math.abs(current.x - next.x) < 3 && Math.abs(current.y - next.y) < 3) return;
    dropGhostRef.current = next;
    setDropGhost(next);
    markDropSection(sectionAtPoint(hitSections, point.x, point.y));
  };

  const handleStageDragLeave = (event: DragEvent<HTMLDivElement>) => {
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    clearDropGhost();
  };

  const handleStageDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    clearDropGhost();
    if (!canEdit || presentingRef.current || overToolChrome(event.target)) return;
    const dropPoint = toWorld(event.clientX, event.clientY);

    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      addImageFiles(Array.from(event.dataTransfer.files), dropPoint);
      return;
    }

    const problemId = readProblemDrop(event.dataTransfer);
    if (problemId) {
      const item = catalog.getItem(problemId);
      addNote(
        undefined,
        {
          kind: 'problem',
          color: 'sky',
          title: item?.title ?? problemId,
          referenceId: problemId,
        },
        {
          x: dropPoint.x - defaultNoteSize('problem').width / 2,
          y: dropPoint.y - defaultNoteSize('problem').height / 2,
        },
      );
      return;
    }

    const sceneId = readSceneDrop(event.dataTransfer);
    if (sceneId) {
      addNote(
        undefined,
        {
          kind: 'room',
          color: 'mint',
          title: sceneId,
          referenceId: sceneId,
        },
        {
          x: dropPoint.x - defaultNoteSize('room').width / 2,
          y: dropPoint.y - defaultNoteSize('room').height / 2,
        },
      );
      return;
    }

    const toolCards = readToolCardsDrop(event.dataTransfer);
    if (toolCards) {
      dropToolCards(toolCards, dropPoint);
      return;
    }

    const appPreset = event.dataTransfer.types.includes('application/json')
      ? null
      : appPresetFromDrop(event.dataTransfer);
    if (appPreset) {
      addNote(undefined, appPreset, centredAt(dropPoint, appPreset));
      return;
    }

    try {
      const raw = event.dataTransfer.getData('application/json');
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data.type === 'section') {
        addSection({ x: dropPoint.x - SECTION_W / 2, y: dropPoint.y - 40 });
      } else if (data.type === 'note') {
        const size = defaultNoteSize(data.kind ?? 'idea');
        addNote(
          undefined,
          {
            kind: data.kind ?? 'idea',
            color: data.color,
            title: data.title ?? 'Note',
            language: data.language,
            referenceId: data.referenceId,
            palaceId: data.palaceId,
            body: data.body,
            blocksJson: data.blocksJson,
            tags: data.tags,
            meta: data.meta,
            shape: data.shape,
            width: data.width,
            height: data.height,
          },
          {
            x: dropPoint.x - (data.width ?? size.width) / 2,
            y: dropPoint.y - (data.height ?? size.height) / 2,
          },
        );
      }
    } catch {
      // ignore invalid drag payloads
    }
  };

  return {
    dropGhost,
    dropToolCards,
    handleStageDragOver,
    handleStageDragLeave,
    handleStageDrop,
  };
}
