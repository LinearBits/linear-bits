/**
 * What reaches the board from outside it: deep links (`?card=`, `#board=`),
 * cards sent in from the rest of the app (pending canvas additions, pushed
 * questions and notes), save failures, interview-panel and tool requests, and
 * the template a new board starts from.
 *
 * The board calls each hook where these effects always ran: their order is
 * part of the behaviour (the opening viewport reads the tool request the
 * reveal bridge holds back, a page switch clears the selection first…).
 */
import { useEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import type { Catalog } from '@/content/catalog';
import { countLabel } from '@/lib/utils/plural';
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
import {
  applySharedBoard,
  clearShareFromLocation,
  decodeBoardShare,
  readShareFromLocation,
  type SharedBoard,
} from './ideaBoardShare';
import { BOARD_PRESETS, applyBoardPreset, blueprintBounds } from './ideaBoardPresets';
import {
  PUSH_NOTE_EVENT,
  PUSH_NOTES_EVENT,
  PUSH_QUESTION_EVENT,
  pushNotePreset,
  questionNote,
  type PushNoteDetail,
  type PushNotesDetail,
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

type Size = { width: number; height: number };
type Reveal = (point: Point, size: Size) => void;

/** A tool asked for before the board could show it (hidden, or still loading). */
export type PendingToolRequest = { kind: 'interview' | 'tool'; id: string; add: boolean };

/**
 * `?card=<id>` (Copy link to card): select the card and fly to it once it
 * exists, on whichever page it is (the board turns to that page first).
 */
export function useIdeaBoardCardLink({
  active,
  ready,
  notesById,
  board,
  selectNotes,
  reveal,
  notify,
}: {
  active: boolean;
  ready: boolean;
  notesById: ReadonlyMap<string, IdeaNote>;
  board: Pick<
    IdeaBoardApi,
    'allNotes' | 'pageOf' | 'activePage' | 'setActivePage' | 'awaitingRoom'
  >;
  selectNotes: (ids: string[]) => void;
  reveal: Reveal;
  notify?: ((message: string) => void) | undefined;
}) {
  const cardLinkRef = useRef(
    typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('card'),
  );
  const { allNotes, pageOf, activePage, setActivePage, awaitingRoom } = board;
  const turnedPageRef = useRef(false);
  useEffect(() => {
    const id = cardLinkRef.current;
    if (!id || !ready || !active) return;
    const dropParam = () => {
      cardLinkRef.current = null;
      const url = new URL(window.location.href);
      url.searchParams.delete('card');
      window.history.replaceState(window.history.state, '', url.toString());
    };
    const note = notesById.get(id);
    if (!note) {
      // On another page: go there; this runs again once that page's cards arrive.
      const elsewhere = allNotes.find((item) => item.id === id);
      if (elsewhere && pageOf(elsewhere) !== activePage) {
        turnedPageRef.current = true;
        setActivePage(pageOf(elsewhere));
      } else if (!elsewhere && !awaitingRoom) {
        // On no page of a loaded board: the link is stale; stop carrying it.
        dropParam();
        notify?.('That card is no longer on this board');
      }
      return;
    }
    dropParam();
    const show = () => {
      selectNotes([id]);
      reveal({ x: note.x, y: note.y }, noteSize(note));
    };
    // A page turn drops the selection and frames the page as it lands: select
    // and reveal the frame after that.
    if (turnedPageRef.current) {
      requestAnimationFrame(() => requestAnimationFrame(show));
      return;
    }
    selectNotes([id]);
    requestAnimationFrame(() => reveal({ x: note.x, y: note.y }, noteSize(note)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active, notesById, allNotes, awaitingRoom]);
}

/**
 * A `#board=` link (Strudel-style URL state) offers its board once the room is
 * ready; nothing is written until the viewer says so.
 */
export function useIdeaBoardShareLink({
  active,
  ready,
  canEdit,
  boardRef,
  centerWorld,
  notify,
  fit,
}: {
  active: boolean;
  ready: boolean;
  canEdit: boolean;
  boardRef: MutableRefObject<IdeaBoardApi>;
  centerWorld: () => Point;
  notify: (message: string) => void;
  fit: () => unknown;
}) {
  const sharedImportRef = useRef(false);
  const [pendingShare, setPendingShare] = useState<SharedBoard | null>(null);
  const acceptShare = () => {
    const shared = pendingShare;
    setPendingShare(null);
    if (!shared) return;
    boardRef.current.checkpoint();
    const applied = applySharedBoard(boardRef.current, shared, centerWorld());
    if (applied.refused) {
      notify(applied.refused);
      return;
    }
    notify(
      `Added the shared board — ${countLabel(applied.noteIds.length, 'card')}${applied.shortfall ? ` (${applied.shortfall})` : ''}`,
    );
    requestAnimationFrame(fit);
  };
  useEffect(() => {
    if (!active || !ready || !canEdit || sharedImportRef.current) return;
    const payload = readShareFromLocation();
    if (!payload) return;
    sharedImportRef.current = true;
    void decodeBoardShare(payload).then((shared) => {
      clearShareFromLocation();
      if (!shared) {
        notify('That share link could not be read');
        return;
      }
      setPendingShare(shared);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the link once the board can take it, not per notify
  }, [active, ready, canEdit]);
  return { pendingShare, acceptShare, dismissShare: () => setPendingShare(null) };
}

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
  /** Held here while the board cannot show a tool; the opening viewport reads it too. */
  pendingToolRef: MutableRefObject<PendingToolRequest | null>;
  hideInterviewTools: boolean;
  fitRef: MutableRefObject<() => unknown>;
  seedTemplate: string | undefined;
  inRoom: boolean;
  debriefBoard: unknown;
  /** Only re-runs the seed check when the room connection changes. */
  collaborating: boolean | undefined;
  reveal: Reveal;
  /**
   * Off on a problem's study canvas: cards sent "to the board" from elsewhere
   * belong on the collaboration board, not on one problem's canvas.
   */
  takesPending?: boolean | undefined;
}) {
  // Interviewer tools stay off a candidate's board.
  const hideInterviewToolsRef = useRef(hideInterviewTools);
  hideInterviewToolsRef.current = hideInterviewTools;
  // A request that arrives while the Tools view is up (or the board is still
  // loading) waits for the board.
  const activeRef = useRef(active);
  activeRef.current = active;
  const showToolRef = useRef<
    (kind: 'interview' | 'tool', id: string | null | undefined, add: boolean) => void
  >(() => {});
  const placeCardsRef = useRef(placeCards);
  placeCardsRef.current = placeCards;

  // Consume pending additions sent from studio/problem headers or query params:
  // when the board becomes active, and whenever a new one is set while it is.
  const consumePending = () => {
    if (!active || !board.canEdit || !takesPending) return;

    // Peeked, not taken: a stored addition is cleared only once it is on the
    // board, so a refused one (a full board) is still there to place later.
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
      // A problem and its room in a frame: on a full board, say so instead of
      // leaving an empty frame (or one card) behind.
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

  // Solo boards save to localStorage; say so when that stops working (quota).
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

  // Collaboration tools push questions and notes here (boardPushEvents):
  // each listener records how many cards it added, so the sender can say so.
  // One board takes a push: the board on screen first; one behind the Tools
  // view only on the second round, when none on screen did (`anyBoard`).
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
      const detail = (e as CustomEvent<{ text: string; category?: string; added?: number }>).detail;
      if (!detail?.text || taken(detail)) return;
      detail.added = placeCardsRef.current([noteOf(questionNote(detail.text, detail.category))]);
    };
    const handlePushNote = (e: Event) => {
      const detail = (e as CustomEvent<PushNoteDetail & { added?: number }>).detail;
      if (!detail?.body || taken(detail)) return;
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
  }, []);

  // Interview tools asked for by the transport (readiness gaps, debrief jumps)
  // and Session Toolkit tools asked for by the HUD or a bridge: bring that
  // tool's card into view, adding it when the board has none.
  useEffect(() => {
    const zoomToCard = (found: IdeaNote) => {
      nodeEnv.select(found.id);
      // Zoom in far enough to use the tool, centred on it.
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
      // Session tools open in the rail's side panel, never as cards.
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
        // A card folded away in a collapsed section is opened up first.
        const folded = current.sections.find(
          (section) => section.id === found.sectionId && section.collapsed,
        );
        if (folded && current.canEdit) {
          current.updateSection(folded.id, { collapsed: false });
          requestAnimationFrame(() => zoomToCard(found));
        } else zoomToCard(found);
        return;
      }
      // Interview tools live in the mode dock; only older boards still carry
      // their cards. Open the dock's panel (which comes back here with
      // add: false and frames the board), or just frame the board.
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
    // A timeline beat names the card it happened on (a candidate's code card…).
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
    // After the board is laid out, so the reveal can measure the stage.
    requestAnimationFrame(() => showToolRef.current(kind, id, add));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pendingToolRef is a ref
  }, [active, board.ready, board.isSolo]);

  // A board starts with its template once — beside anything already there, and
  // not at all when the board already has interview tools. Removing the cards
  // later is respected (the gallery can add the template again).
  // Per account, as the solo board is: another account's empty board still gets its template.
  const seedKey = ownedStorageKey(`linear-pad:idea-board-seeded:solo:${seedTemplate ?? ''}`);
  useEffect(() => {
    if (!active || !seedTemplate || !board.ready || !board.canEdit) return;
    // Only the host's own board is seeded; a room's board is the one they bring.
    if (inRoom || debriefBoard) return;
    // Someone on a room link is about to join it (a guest at the name gate):
    // their private board must not get the interviewer's template meanwhile.
    if (new URLSearchParams(window.location.search).has('room')) return;
    let seeded = false;
    try {
      seeded = localStorage.getItem(seedKey) === '1';
    } catch {
      seeded = false;
    }
    const mark = () => {
      try {
        localStorage.setItem(seedKey, '1');
      } catch {
        // Storage blocked: the board just is not seeded twice in this tab.
      }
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
    // The starting template is not an edit to undo.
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
