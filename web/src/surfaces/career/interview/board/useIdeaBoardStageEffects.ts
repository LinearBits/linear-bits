import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type * as Y from 'yjs';
import { countLabel } from '@/lib/utils/plural';
import { toolkitTool } from '../toolkit/toolkitCatalog';
import { pinTool, readSharedRail, writeSharedPins } from './boardToolRail';
import type { BoardModeId } from './boardModeRegistry';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import { isLocked } from './ideaBoardNavigation';
import { noteSize, type Selection } from './ideaBoardSurfaceModel';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { setToolsOnBoard, toolCardOf } from './ideaToolCards';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

/** Keep the legacy session strip in sync and one-time migrate old tool cards to the rail. */
export function useLegacyToolCardMigration({
  doc,
  ready,
  canEdit,
  notes,
  allNotes,
  debriefBoard,
  viewerRole,
  toolRailShared,
  isSolo,
  removeItems,
  notify,
}: {
  doc: Y.Doc | null | undefined;
  ready: boolean;
  canEdit: boolean;
  notes: readonly IdeaNote[];
  allNotes: readonly IdeaNote[];
  debriefBoard: Y.Doc | null;
  viewerRole: string;
  toolRailShared: boolean;
  isSolo: boolean;
  removeItems: IdeaBoardApi['removeItems'];
  notify: (message: string) => void;
}) {
  const runtime = useAppRuntime();
  useEffect(() => setToolsOnBoard(notes, runtime), [notes, runtime]);
  useEffect(() => () => setToolsOnBoard([], runtime), [runtime]);

  const migratedToolCardsRef = useRef(new WeakSet<object>());
  useEffect(() => {
    if (!doc || !ready || !canEdit || debriefBoard || viewerRole === 'guest') return;
    if (migratedToolCardsRef.current.has(doc)) return;
    migratedToolCardsRef.current.add(doc);
    // Every page, not just the one on screen: a card left behind keeps the old card machinery alive.
    const cards = allNotes.filter((note) => note.kind === 'tool');
    if (!cards.length) return;
    const tools = [...new Set(cards.map((card) => toolCardOf(card).id))];
    for (const tool of tools) pinTool(tool);
    if (toolRailShared && !isSolo) writeSharedPins(doc, [...readSharedRail(doc).pins, ...tools]);
    const locked = cards.filter(isLocked);
    removeItems({ notes: cards.filter((card) => !isLocked(card)).map((card) => card.id) });
    const moved =
      tools.length === 1
        ? `${toolkitTool(tools[0])?.title ?? 'A tool'} moved to the tool rail on the right`
        : `${tools.length} tools moved to the tool rail on the right`;
    notify(
      locked.length
        ? `${moved}; ${countLabel(locked.length, 'locked card')} ${locked.length === 1 ? 'stays' : 'stay'} until unlocked`
        : moved,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, ready, canEdit, allNotes, debriefBoard, viewerRole]);
}

/** Keep inline edit/rename scoped to the selected card and bridge script <-> creative beat focus. */
export function useCreativeBeatFocusSync({
  selectedId,
  isolatedCanvas,
  notesById,
  boardRef,
  currentModeId,
  setInlineEditId,
  setRenamingId,
  setSelectedId,
  setMulti,
  setJumpedId,
  jumpTimerRef,
  revealRef,
}: {
  selectedId: Selection | null;
  isolatedCanvas: boolean;
  notesById: ReadonlyMap<string, IdeaNote>;
  boardRef: MutableRefObject<IdeaBoardApi>;
  currentModeId: BoardModeId;
  setInlineEditId: Dispatch<SetStateAction<string | null>>;
  setRenamingId: Dispatch<SetStateAction<string | null>>;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setJumpedId: Dispatch<SetStateAction<string | null>>;
  jumpTimerRef: MutableRefObject<number | null>;
  revealRef: MutableRefObject<(point: Point, size: { width: number; height: number }) => void>;
}) {
  useEffect(() => {
    const id = selectedId?.kind === 'note' ? selectedId.id : null;
    setInlineEditId((current) => (current && current !== id ? null : current));
    setRenamingId((current) => (current && current !== id ? null : current));
    if (typeof window !== 'undefined' && isolatedCanvas) {
      const note = id ? notesById.get(id) : undefined;
      window.dispatchEvent(
        new CustomEvent('linear-pad:creative-canvas:beat-selected', {
          detail: {
            noteId: note?.id ?? null,
            beatIndex: typeof note?.meta?.beatIndex === 'number' ? note.meta.beatIndex : null,
            timestamp: typeof note?.meta?.timestamp === 'string' ? note.meta.timestamp : null,
            creativeRole:
              typeof note?.meta?.creativeRole === 'string' ? note.meta.creativeRole : null,
          },
        }),
      );
    }
  }, [selectedId, isolatedCanvas, notesById, setInlineEditId, setRenamingId]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isolatedCanvas) return;
    const onFocusBeat = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          noteId?: string;
          beatIndex?: number;
          timestamp?: string;
        }>
      ).detail;
      if (!detail) return;
      const notes = boardRef.current.notes;
      const match =
        (detail.noteId ? notes.find((n) => n.id === detail.noteId) : undefined) ??
        (typeof detail.beatIndex === 'number'
          ? notes.find(
              (n) =>
                n.meta?.creativeRole === 'script-beat' && n.meta?.beatIndex === detail.beatIndex,
            )
          : undefined) ??
        (detail.timestamp
          ? notes.find(
              (n) =>
                n.meta?.creativeRole === 'script-beat' &&
                (n.meta?.timestamp === detail.timestamp ||
                  n.title.startsWith(`[${detail.timestamp}]`)),
            )
          : undefined);
      if (!match) return;
      setSelectedId({ id: match.id, kind: 'note' });
      setMulti([]);
      setJumpedId(match.id);
      if (jumpTimerRef.current) window.clearTimeout(jumpTimerRef.current);
      jumpTimerRef.current = window.setTimeout(() => setJumpedId(null), 650);
      revealRef.current({ x: match.x, y: match.y }, noteSize(match));
    };
    window.addEventListener('linear-pad:creative-canvas:focus-beat', onFocusBeat);
    return () => window.removeEventListener('linear-pad:creative-canvas:focus-beat', onFocusBeat);
  }, [
    isolatedCanvas,
    currentModeId,
    boardRef,
    jumpTimerRef,
    revealRef,
    setJumpedId,
    setMulti,
    setSelectedId,
  ]);
}

/** 1-hop connected narrative path hover glow (direct DOM attributes, zero React re-renders). */
export function useHoverChainHighlight({
  stageRef,
  boardRef,
}: {
  stageRef: RefObject<HTMLDivElement | null>;
  boardRef: MutableRefObject<IdeaBoardApi>;
}) {
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let markedNotes: HTMLElement[] = [];
    let markedLinks: Element[] = [];
    let activeKey: string | null = null;
    const clearMarks = () => {
      for (const el of markedNotes) el.removeAttribute('data-hover-chain');
      for (const el of markedLinks) el.removeAttribute('data-hover-chain');
      markedNotes = [];
      markedLinks = [];
      activeKey = null;
    };
    const resolveHoverTarget = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      const noteEl = target.closest('[data-note-id]');
      if (noteEl) return { kind: 'note' as const, id: noteEl.getAttribute('data-note-id')! };
      const linkEl = target.closest('[data-link-id]');
      if (linkEl) return { kind: 'link' as const, id: linkEl.getAttribute('data-link-id')! };
      return null;
    };
    const onOver = (event: Event) => {
      const hit = resolveHoverTarget(event.target);
      const nextKey = hit ? `${hit.kind}:${hit.id}` : null;
      if (nextKey === activeKey) return;
      clearMarks();
      if (!hit) return;
      activeKey = nextKey;
      const links = boardRef.current.links;
      const noteIds = new Set<string>();
      const linkIds = new Set<string>();
      if (hit.kind === 'note') {
        noteIds.add(hit.id);
        for (const l of links) {
          if (l.source === hit.id) {
            linkIds.add(l.id);
            noteIds.add(l.target);
          } else if (l.target === hit.id) {
            linkIds.add(l.id);
            noteIds.add(l.source);
          }
        }
        if (linkIds.size === 0) return;
      } else {
        const l = links.find((item) => item.id === hit.id);
        if (!l) return;
        linkIds.add(l.id);
        noteIds.add(l.source);
        noteIds.add(l.target);
      }
      for (const nId of noteIds) {
        const el = stage.querySelector<HTMLElement>(
          `.idea-board__note[data-note-id="${CSS.escape(nId)}"]`,
        );
        if (el) {
          el.setAttribute('data-hover-chain', 'true');
          markedNotes.push(el);
        }
      }
      for (const lId of linkIds) {
        const el = stage.querySelector(
          `g.idea-board__link[data-chain-link-id="${CSS.escape(lId)}"]`,
        );
        if (el) {
          el.setAttribute('data-hover-chain', 'true');
          markedLinks.push(el);
        }
      }
    };
    const onLeave = () => clearMarks();
    stage.addEventListener('pointerover', onOver);
    stage.addEventListener('pointerleave', onLeave);
    return () => {
      clearMarks();
      stage.removeEventListener('pointerover', onOver);
      stage.removeEventListener('pointerleave', onLeave);
    };
  }, [stageRef, boardRef]);
}
