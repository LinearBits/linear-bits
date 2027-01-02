/**
 * What reaches the board from outside it: deep links (`?card=`, `#board=`),
 * cards sent in from the rest of the app (pending canvas additions, pushed
 * questions and notes), save failures, interview-panel and tool requests, and
 * the template a new board starts from.
 */
import { safeLocal } from '@/lib/persistence/safeStorage';
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import type { Catalog } from '@/content/catalog';
import {
  clearPendingCanvasAddition,
  peekPendingCanvasAddition,
  PENDING_CANVAS_ADDITION_EVENT,
} from '@/store/canvas/pendingProblemDrop';
import type { IdeaNote, IdeaNotePreset, IdeaSection } from './ideaBoardDocument';
import { boundsOf, type Point } from './ideaBoardGeometry';
import {
  REVEAL_INTERVIEW_PANEL_EVENT,
  interviewPanel,
  interviewPanelForKind,
  interviewPanelOf,
  requestInterviewPanel,
} from './ideaInterviewPanels';
import { toolkitTool } from '../toolkit/toolkitCatalog';
import { openToolPanel } from './boardToolRail';
import { BOARD_PRESETS, applyBoardPreset, blueprintBounds } from './ideaBoardPresets';
import {
  PUSH_NOTE_EVENT,
  PUSH_NOTES_EVENT,
  PUSH_QUESTION_EVENT,
  pushNotePreset,
  questionNote,
  type PushNoteDetail,
  type PushNotesDetail,
  type PushQuestionDetail,
} from './boardPushEvents';
import { LOCAL_IDEA_BOARD_SAVE_EVENT } from './localIdeaBoardDoc';
import { boardNoRoomNotice } from './boardCapNotices';
import { ownedStorageKey } from './boardLocalOwner';
import { PRIVATE_LAYER_SAVE_EVENT } from './ideaBoardPrivateLayer';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import {
  MIN_ZOOM,
  SECTION_H,
  SECTION_W,
  findOpenSpot,
  noteSize,
  type BoardRect,
  type Viewport,
} from './ideaBoardSurfaceModel';
import type { PendingToolRequest } from './useIdeaBoardLinksIntake';

export {
  useIdeaBoardCardLink,
  useIdeaBoardShareLink,
  type PendingToolRequest,
} from './useIdeaBoardLinksIntake';

type Size = { width: number; height: number };
type Reveal = (point: Point, size: Size) => void;

/**
 * Cards and requests from the rest of the app: pending canvas additions,
 * save-failure notices, pushed questions and notes, interview-panel and tool
 * reveals, and the starting template.
 */
export function useIdeaBoardIntake({
  active,
  board,
  boardRef,
  catalog,
  addNote,
  centerWorld,
  occupiedRects,
  notify,
  placeCards,
  nodeEnv,
  stageRef,
  setViewport,
  pendingToolRef,
  hideInterviewTools,
  fitRef,
  seedTemplate,
  inRoom,
  hostRoom,
  debriefBoard,
  collaborating,
  reveal,
  takesPending = true,
}: {
  active: boolean;
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  catalog: Pick<Catalog, 'getItem'>;
  addNote: (
    section?: IdeaSection,
    requested?: IdeaNotePreset,
    customPoint?: { x: number; y: number },
  ) => string | undefined;
  centerWorld: () => Point;
  occupiedRects: () => BoardRect[];
  notify: (message: string) => void;
  placeCards: (presets: readonly IdeaNotePreset[]) => number;
  nodeEnv: IdeaNodeEnv;
  stageRef: RefObject<HTMLDivElement | null>;
  setViewport: (next: Viewport) => void;
  pendingToolRef: MutableRefObject<PendingToolRequest | null>;
  hideInterviewTools: boolean;
  fitRef: MutableRefObject<() => unknown>;
  seedTemplate: string | undefined;
  inRoom: boolean;
  hostRoom: string | null;
  debriefBoard: unknown;
  collaborating: boolean | undefined;
  reveal: Reveal;
  takesPending?: boolean | undefined;
}) {
  const hideInterviewToolsRef = useRef(hideInterviewTools);
  hideInterviewToolsRef.current = hideInterviewTools;
  const activeRef = useRef(active);
  activeRef.current = active;
  const roomRef = useRef<string | null>(null);
  roomRef.current = inRoom ? hostRoom : null;
  const showToolRef = useRef<
    (kind: 'interview' | 'tool', id: string | null | undefined, add: boolean) => void
  >(() => {});
  const placeCardsRef = useRef(placeCards);
  placeCardsRef.current = placeCards;

  const consumePending = () => {
    if (!active || !board.canEdit || !takesPending) return;

    let pending = peekPendingCanvasAddition();
    const stored = !!pending;

    if (!pending && typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const urlItem = sp.get('addProblem') || sp.get('addRoom') || sp.get('item');
      if (urlItem) {
        pending = {
          kind: sp.get('addRoom') ? 'scene' : 'problem',
          id: urlItem,
        };
        sp.delete('addProblem');
        sp.delete('addRoom');
        sp.delete('item');
        const nextQuery = sp.toString();
        const nextUrl =
          window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    }

    if (!pending) return;

    let placed = true;
    if (pending.kind === 'problem') {
      const item = catalog.getItem(pending.id);
      placed = !!addNote(
        undefined,
        {
          kind: 'problem',
          color: 'sky',
          title: item?.title ?? pending.title ?? pending.id,
          referenceId: pending.id,
        },
        pending.position ?? undefined,
      );
    } else if (pending.kind === 'scene') {
      placed = !!addNote(
        undefined,
        {
          kind: 'room',
          color: 'mint',
          title: pending.title ?? pending.id,
          referenceId: pending.id,
        },
        pending.position ?? undefined,
      );
    } else if (pending.kind === 'animation') {
      const item = catalog.getItem(pending.id);
      placed = !!addNote(
        undefined,
        {
          kind: 'animation',
          color: 'mint',
          title: item?.title ? `${item.title} Replay` : (pending.title ?? pending.id),
          referenceId: pending.id,
        },
        pending.position ?? undefined,
      );
    } else if (pending.kind === 'bundle') {
      const room = board.noteRoom();
      if (room < 2) {
        notify(boardNoRoomNotice(2, room));
        return;
      }
      const item = catalog.getItem(pending.id);
      const sectionPoint =
        pending.position ??
        findOpenSpot(centerWorld(), { width: SECTION_W, height: SECTION_H }, occupiedRects()) ??
        centerWorld();
      const secId = board.addSection(sectionPoint);
      placed = !!secId;
      if (secId) {
        board.updateSection(secId, {
          title: item?.title ?? pending.title ?? pending.id,
          color: 'sky',
        });
        board.addNote({ x: sectionPoint.x + 24, y: sectionPoint.y + 60 }, secId, {
          kind: 'problem',
          color: 'sky',
          title: item?.title ?? pending.title ?? pending.id,
          referenceId: pending.id,
        });
        board.addNote({ x: sectionPoint.x + 420, y: sectionPoint.y + 60 }, secId, {
          kind: 'room',
          color: 'mint',
          title: `${item?.title ?? pending.id} Palace`,
          referenceId: pending.id,
        });
      }
    } else if (pending.kind === 'article') {
      placed = !!addNote(
        undefined,
        {
          kind: 'idea',
          color: 'lavender',
          title: pending.title ?? pending.id,
          body: `Concept guide: ${pending.id}`,
          referenceId: pending.id,
          tags: ['concept', 'guide'],
        },
        pending.position ?? undefined,
      );
    }
    if (stored && placed) clearPendingCanvasAddition();
  };
  const consumePendingRef = useRef(consumePending);
  consumePendingRef.current = consumePending;
  useEffect(() => {
    consumePendingRef.current();
    const onPending = () => consumePendingRef.current();
    window.addEventListener(PENDING_CANVAS_ADDITION_EVENT, onPending);
    return () => window.removeEventListener(PENDING_CANVAS_ADDITION_EVENT, onPending);
  }, [active, board.ready, board.canEdit]);

  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  useEffect(() => {
    const onSave = (event: Event) => {
      const error = (event as CustomEvent<string | null>).detail;
      if (error) notifyRef.current(error);
    };
    window.addEventListener(LOCAL_IDEA_BOARD_SAVE_EVENT, onSave);
    window.addEventListener(PRIVATE_LAYER_SAVE_EVENT, onSave);
    return () => {
      window.removeEventListener(LOCAL_IDEA_BOARD_SAVE_EVENT, onSave);
      window.removeEventListener(PRIVATE_LAYER_SAVE_EVENT, onSave);
    };
  }, []);

  useEffect(() => {
    const noteOf = pushNotePreset;
    const taken = (
      detail: { added?: number; deferred?: boolean; anyBoard?: boolean } | null | undefined,
    ) => {
      if ((detail?.added ?? 0) > 0) return true;
      if (activeRef.current || detail?.anyBoard) return false;
      if (detail) detail.deferred = true;
      return true;
    };
    const handlePushQuestion = (e: Event) => {
      const detail = (e as CustomEvent<PushQuestionDetail>).detail;
      if (!detail?.text || detail.added || detail.duplicate) return;
      if (detail.targetRoom) {
        const current = boardRef.current;
        if (
          roomRef.current !== detail.targetRoom ||
          current.status !== 'connected' ||
          !current.canEdit ||
          current.isGuest ||
          current.isSolo ||
          detail.text.length > 4000
        )
          return;
        if (
          current.allNotes.some((note) => note.kind === 'question' && note.body === detail.text)
        ) {
          detail.duplicate = true;
          return;
        }
        if (current.noteRoom() < 1) return;
      } else if (taken(detail)) return;
      detail.added = placeCardsRef.current([noteOf(questionNote(detail.text, detail.category))]);
    };
    const handlePushNote = (e: Event) => {
      const detail = (e as CustomEvent<PushNoteDetail & { added?: number }>).detail;
      const hasWhiteboardData =
        detail?.kind === 'whiteboard' &&
        (Boolean(detail.strokes?.length) || Boolean(detail.meta?.sysElements));
      if ((!detail?.body && !hasWhiteboardData) || taken(detail)) return;
      detail.added = placeCardsRef.current([noteOf(detail)]);
    };
    const handlePushNotes = (e: Event) => {
      const detail = (e as CustomEvent<PushNotesDetail>).detail;
      const list = Array.isArray(detail?.notes) ? detail.notes : [];
      const notes = list.filter((note) => note?.body);
      if (!notes.length || taken(detail)) return;
      detail.added = placeCardsRef.current(notes.map(noteOf));
    };

    window.addEventListener(PUSH_QUESTION_EVENT, handlePushQuestion);
    window.addEventListener(PUSH_NOTE_EVENT, handlePushNote);
    window.addEventListener(PUSH_NOTES_EVENT, handlePushNotes);
    return () => {
      window.removeEventListener(PUSH_QUESTION_EVENT, handlePushQuestion);
      window.removeEventListener(PUSH_NOTE_EVENT, handlePushNote);
      window.removeEventListener(PUSH_NOTES_EVENT, handlePushNotes);
    };
  }, [boardRef]);

  useEffect(() => {
    const zoomToCard = (found: IdeaNote) => {
      nodeEnv.select(found.id);
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect || rect.width < 100 || rect.height < 100) return;
      const size = noteSize(found);
      const zoom = Math.max(
        MIN_ZOOM,
        Math.min(1, (rect.width - 72) / size.width, (rect.height - 72) / size.height),
      );
      setViewport({
        zoom,
        x: rect.width / 2 - (found.x + size.width / 2) * zoom,
        y: rect.height / 2 - (found.y + size.height / 2) * zoom,
      });
    };
    const show = (kind: 'interview' | 'tool', id: string | null | undefined, add: boolean) => {
      if (kind === 'tool') {
        const tool = toolkitTool(id);
        if (tool) openToolPanel(tool.id);
        return;
      }
      const interview = interviewPanel(id);
      const key = interview?.id ?? null;
      if (!interview || !key) return;
      if (!activeRef.current || !boardRef.current.ready) {
        pendingToolRef.current = { kind, id: key, add };
        return;
      }
      const current = boardRef.current;
      const found = current.notes.find(
        (note) => note.kind === 'interview' && interviewPanelOf(note).id === key,
      );
      if (found) {
        const folded = current.sections.find(
          (section) => section.id === found.sectionId && section.collapsed,
        );
        if (folded && current.canEdit) {
          current.updateSection(folded.id, { collapsed: false });
          requestAnimationFrame(() => zoomToCard(found));
        } else zoomToCard(found);
        return;
      }
      if (add && current.canEdit && !hideInterviewToolsRef.current) {
        requestInterviewPanel(key, { add: false });
        notifyRef.current(`Opened ${interview.label} in the dock below`);
        return;
      }
      fitRef.current();
    };
    showToolRef.current = show;
    const onReveal = (event: Event) => {
      const detail = (event as CustomEvent<{ panel?: string; add?: boolean }>).detail;
      show('interview', detail?.panel, detail?.add !== false);
    };
    const onFocusPrep = (event: Event) =>
      show(
        'interview',
        interviewPanelForKind((event as CustomEvent<{ kind?: string }>).detail?.kind),
        true,
      );
    const onJumpBeat = (event: Event) => {
      const panelId = (event as CustomEvent<{ panelId?: string }>).detail?.panelId;
      if (!panelId || !boardRef.current.notes.some((note) => note.id === panelId)) return;
      nodeEnv.select(panelId);
      nodeEnv.reveal(panelId);
    };
    window.addEventListener(REVEAL_INTERVIEW_PANEL_EVENT, onReveal);
    window.addEventListener('studio-focus-prep', onFocusPrep);
    window.addEventListener('studio-jump-beat', onJumpBeat);
    return () => {
      window.removeEventListener(REVEAL_INTERVIEW_PANEL_EVENT, onReveal);
      window.removeEventListener('studio-focus-prep', onFocusPrep);
      window.removeEventListener('studio-jump-beat', onJumpBeat);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and setters; nodeEnv is the stable identity
  }, [nodeEnv]);
  useEffect(() => {
    if (!active || !board.ready || !pendingToolRef.current) return;
    const { kind, id, add } = pendingToolRef.current;
    pendingToolRef.current = null;
    requestAnimationFrame(() => showToolRef.current(kind, id, add));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pendingToolRef is a ref
  }, [active, board.ready, board.isSolo]);

  const seedKey = ownedStorageKey(`linear-pad:idea-board-seeded:solo:${seedTemplate ?? ''}`);
  useEffect(() => {
    if (!active || !seedTemplate || !board.ready || !board.canEdit) return;
    if (inRoom || debriefBoard) return;
    if (new URLSearchParams(window.location.search).has('room')) return;
    const seeded = safeLocal.getItem(seedKey) === '1';
    const mark = () => {
      safeLocal.setItem(seedKey, '1');
    };
    if (seeded) return;
    if (board.notes.some((note) => note.kind === 'interview')) {
      mark();
      return;
    }
    const preset = BOARD_PRESETS.find((entry) => entry.id === seedTemplate);
    if (!preset) return;
    const size = blueprintBounds(preset);
    const content = boundsOf([
      ...board.notes.map((note) => ({ x: note.x, y: note.y, ...noteSize(note) })),
      ...board.sections,
    ]);
    const anchor =
      content && size
        ? { x: content.x + content.width + 160 + size.width / 2, y: content.y + size.height / 2 }
        : size
          ? { x: size.width / 2, y: size.height / 2 }
          : { x: 0, y: 0 };
    const applied = applyBoardPreset(board, preset, anchor);
    if (applied.refused) return;
    mark();
    board.clearHistory();
    const firstSection = applied.sectionIds[0];
    requestAnimationFrame(() => {
      const section = boardRef.current.sections.find((item) => item.id === firstSection);
      if (section) reveal({ x: section.x, y: section.y }, section);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    active,
    seedTemplate,
    seedKey,
    board.ready,
    board.canEdit,
    inRoom,
    debriefBoard,
    collaborating,
  ]);
}
