/**
 * React side of the ideas-board flow runner (see `ideaBoardRun.ts`): reads the
 * shared run map, ticks ~4×/s while a step runs, commits auto-advances when
 * this client can edit, and exposes the transport controls.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { sharedOnly } from './boardSharePolicy';
import { sendBoardToToolkit, type BoardToolkitIntent } from './boardToolkitBridge';
import type { IdeaNote } from './ideaBoardDocument';
import {
  IDLE_IDEA_BOARD_RUN,
  buildRunOrder,
  clampRunMinutes,
  clampRunPace,
  ideaBoardRunMap,
  isRunMuted,
  nextEligible,
  prevEligible,
  projectRun,
  readIdeaBoardRun,
  runMinutesOf,
  runPlan,
  sameRunProjection,
  writeIdeaBoardRun,
  type IdeaBoardRunPatch,
  type IdeaBoardRunProjection,
  type IdeaBoardRunStatus,
  type IdeaBoardRunStored,
  type IdeaRunCardState,
} from './ideaBoardRun';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

const TICK_MS = 250;
const EMPTY: ReadonlySet<string> = new Set<string>([]);
/** Stands in for the flow order while idle; `fresh` builds the real one if a run started since. */
const IDLE_ORDER: string[] = [];

interface IdeaBoardRunState {
  status: IdeaBoardRunStatus;
  /**
   * Playable cards in run order (muted cards excluded); a live preview while
   * idle. Built on first read while idle: the flow sort is the expensive part
   * of the run, so a view that only needs the count reads `size`.
   */
  order: string[];
  /** `order.length`, without building the idle preview order. */
  size: number;
  /** Whether a card is in `order`, without building the idle preview order. */
  inOrder: (noteId: string) => boolean;
  /** Position of the active card in `order`; -1 when idle, `order.length` when finished. */
  index: number;
  activeId: string | null;
  /** 0–1 through the active step, as of `measuredAt`. */
  stepProgress: number;
  remainingMs: number;
  stepElapsedMs: number;
  measuredAt: number;
  /** Planned length of the active step. */
  stepMs: number;
  /** Planned length of the whole order. */
  planMs: number;
  /** Minutes per card for cards without their own minutes. */
  paceMinutes: number;
  doneIds: ReadonlySet<string>;
  queuedIds: ReadonlySet<string>;
  mutedIds: ReadonlySet<string>;
  /** Links into or out of the active card. */
  activeLinkIds: ReadonlySet<string>;
  canEdit: boolean;
  minutesFor: (noteId: string) => number;
  runState: (noteId: string) => IdeaRunCardState | null;
  /** 1-based position in `order`, or null. */
  orderOf: (noteId: string) => number | null;
}

interface IdeaBoardRunControls {
  /** Play from `fromId` (or the first card); `scope` limits the run to those cards. */
  start: (fromId?: string, scope?: readonly string[]) => void;
  pause: () => void;
  resume: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  jump: (noteId: string) => void;
  stop: () => void;
  setPace: (minutes: number) => void;
  toggleMute: (noteId: string) => void;
  /** `null` (or anything not positive) returns the card to the board pace. */
  setMinutes: (noteId: string, minutes: number | null) => void;
  /** One Session Timer stage per card, in run order. False when no timer is reachable. */
  syncToTimer: () => boolean;
}

export type IdeaBoardRun = IdeaBoardRunState & IdeaBoardRunControls;

interface RunSnapshot {
  board: IdeaBoardApi;
  stored: IdeaBoardRunStored;
  notesById: Map<string, IdeaNote>;
  fullOrder: string[];
}

function eligibleIn(notesById: Map<string, IdeaNote>) {
  return (id: string) => {
    const note = notesById.get(id);
    return !!note && !isRunMuted(note);
  };
}

function durationIn(notesById: Map<string, IdeaNote>, pace: number) {
  return (id: string) => runMinutesOf(notesById.get(id), pace) * 60_000;
}

const isLive = (stored: IdeaBoardRunStored) =>
  stored.status === 'running' || stored.status === 'paused';

type RunCards = Pick<IdeaBoardApi, 'notes' | 'links' | 'sections'>;

function flowOrder(board: RunCards): string[] {
  return buildRunOrder(board.notes, board.links, board.sections, { includeMuted: true });
}

/**
 * The run map is shared: in a room a run plays shared cards only. A private or
 * host-only card's id in its order would reach guests, whose run bar skips it
 * and drifts from the host's.
 */
function playable(board: IdeaBoardApi, cards: RunCards): RunCards {
  return board.isSolo ? cards : sharedOnly(cards);
}

/**
 * The cards a live run plays: those on the page it runs on, whatever page this
 * screen shows. Read off the page on screen, the run's cards looked deleted to
 * anyone on another page, and their client skipped or finished the room's run.
 */
function runCards(board: IdeaBoardApi, stored: IdeaBoardRunStored): RunCards {
  const { notes, links, sections, allNotes, allSections, allLinks, pageOf, activePage } = board;
  if (!isLive(stored)) return playable(board, board);
  const byId = new Map(allNotes.map((note) => [note.id, note]));
  let page = activePage;
  for (const id of [stored.activeId, ...stored.order]) {
    const note = id ? byId.get(id) : undefined;
    if (!note) continue;
    page = pageOf(note);
    break;
  }
  if (page === activePage) return playable(board, { notes, links, sections });
  const here = (item: { page?: string | undefined }) => pageOf(item) === page;
  const pageNotes = allNotes.filter(here);
  const ids = new Set(pageNotes.map((note) => note.id));
  return playable(board, {
    notes: pageNotes,
    sections: allSections.filter(here),
    links: allLinks.filter((link) => ids.has(link.source) && ids.has(link.target)),
  });
}

/** Controls can fire twice before a re-render, so they read the run map straight from the doc. */
function fresh(snapshot: RunSnapshot): RunSnapshot {
  const { board } = snapshot;
  const stored = board.doc ? readIdeaBoardRun(board.doc) : snapshot.stored;
  const cards = runCards(board, stored);
  return {
    board,
    stored,
    notesById: new Map(cards.notes.map((note) => [note.id, note])),
    fullOrder: isLive(stored) ? flowOrder(cards) : IDLE_ORDER,
  };
}

function project(snapshot: Omit<RunSnapshot, 'board'>, now: number) {
  const { stored, notesById, fullOrder } = snapshot;
  const plan = runPlan(stored, fullOrder);
  const eligible = eligibleIn(notesById);
  const projection = projectRun(stored, plan, eligible, durationIn(notesById, stored.pace), now);
  return { plan, eligible, projection };
}

function cardTitle(note: IdeaNote | undefined, position: number): string {
  // The Session Timer is shared with everyone in the toolkit session.
  if (note?.visibility) return 'Private step';
  const title = note?.title.replace(/\s+/g, ' ').trim();
  return title || `Card ${position}`;
}

export function useIdeaBoardRun(board: IdeaBoardApi): IdeaBoardRun {
  const { doc } = board;
  const canEdit = board.canEdit && (!board.isGuest || board.guestAccess === 'edit');
  const [stored, setStored] = useState<IdeaBoardRunStored>(() => readIdeaBoardRun(doc));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!doc) {
      setStored(IDLE_IDEA_BOARD_RUN);
      return;
    }
    const map = ideaBoardRunMap(doc);
    const refresh = () => {
      setStored(readIdeaBoardRun(doc));
      setNow(Date.now());
    };
    refresh();
    map.observe(refresh);
    return () => map.unobserve(refresh);
  }, [doc]);

  const { notes, links, sections } = useMemo(
    () => runCards(board, stored),
    // Only what `runCards` reads: the board object is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      stored,
      board.notes,
      board.links,
      board.sections,
      board.allNotes,
      board.allSections,
      board.allLinks,
      board.pageOf,
      board.activePage,
      board.isSolo,
    ],
  );
  const allNotes = board.allNotes;
  const notesById = useMemo(() => new Map(notes.map((note) => [note.id, note])), [notes]);
  // Only a live run plans against the flow order (cards added mid-run join it);
  // idle boards build their preview order lazily, when something reads it.
  const storedLive = isLive(stored);
  const fullOrder = useMemo(
    () => (storedLive ? flowOrder({ notes, links, sections }) : IDLE_ORDER),
    [storedLive, notes, links, sections],
  );
  const latest = useRef<RunSnapshot>({ board, stored, notesById, fullOrder });
  latest.current = { board, stored, notesById, fullOrder };

  const { plan, eligible, projection } = useMemo(
    () => project({ stored, notesById, fullOrder }, now),
    [stored, notesById, fullOrder, now],
  );

  // Re-render the board only when the running step ends (auto-advance), not on
  // every tick: the run bar keeps its own clock and cards animate progress in CSS.
  const stepEndsIn =
    projection.status === 'running' && projection.activeId
      ? Math.max(
          0,
          runMinutesOf(notesById.get(projection.activeId), stored.pace) * 60_000 -
            projection.stepElapsedMs,
        )
      : null;
  useEffect(() => {
    if (stepEndsIn === null) return;
    // `now` may be stale (a minutes change re-renders without a run write).
    const delay = stepEndsIn - (Date.now() - now);
    if (delay <= 0) {
      setNow(Date.now());
      return;
    }
    const timer = window.setTimeout(() => setNow(Date.now()), delay + TICK_MS);
    return () => window.clearTimeout(timer);
    // `now` is read for the correction only; re-arming on every `now` change is fine.
  }, [stepEndsIn, projection.activeId, now]);

  // Editors commit what every client already renders (auto-advance, skips).
  // The projection is deterministic, so two editors write the same values.
  const drift =
    storedLive && !sameRunProjection(stored, projection)
      ? `${projection.status}:${projection.activeId}:${projection.startedAt}:${projection.elapsedMs}`
      : '';
  // A guest may not see every card the run plays (the host's private or
  // host-only cards, hidden interviewer and tool cards) and would commit them
  // as skipped; in a room the host commits.
  const commits = canEdit && !board.isGuest;
  useEffect(() => {
    if (!drift || !commits) return;
    const current = fresh(latest.current);
    const { plan: nextPlan, projection: next } = project(current, Date.now());
    if (sameRunProjection(current.stored, next)) return;
    current.board.transact((active) =>
      writeIdeaBoardRun(active, {
        status: next.status,
        activeId: next.activeId,
        elapsedMs: next.elapsedMs,
        startedAt: next.startedAt,
        order: nextPlan,
      }),
    );
  }, [drift, commits]);

  const controls = useMemo<IdeaBoardRunControls>(() => {
    const write = (patch: IdeaBoardRunPatch) =>
      latest.current.board.transact((active) => writeIdeaBoardRun(active, patch));
    const finish = () =>
      write({ status: 'finished', activeId: null, startedAt: null, elapsedMs: 0 });
    const moveTo = (
      plan: string[],
      projection: IdeaBoardRunProjection,
      pos: number,
      at: number,
    ): IdeaBoardRunPatch => ({
      status: projection.status,
      order: plan,
      activeId: plan[pos]!,
      elapsedMs: 0,
      startedAt: projection.status === 'running' ? at : null,
    });

    const canControl = (current: IdeaBoardApi) =>
      current.canEdit && (!current.isGuest || current.guestAccess === 'edit');

    const start = (fromId?: string, scope?: readonly string[]) => {
      const { board: current } = latest.current;
      if (!canControl(current)) return;
      // A new run plays the page on screen, which a live run may not be on.
      const cards = playable(current, current);
      const byId = new Map(cards.notes.map((note) => [note.id, note]));
      const inScope = scope ? new Set(scope) : null;
      const order = buildRunOrder(cards.notes, cards.links, cards.sections, {
        includeMuted: true,
        fromId,
      }).filter((id) => !inScope || inScope.has(id));
      const first = order.find(eligibleIn(byId));
      if (!first) return;
      write({
        status: 'running',
        order,
        from: fromId && order[0] === fromId ? fromId : null,
        scope: inScope ? [...inScope] : null,
        activeId: first,
        startedAt: Date.now(),
        elapsedMs: 0,
      });
    };
    const pause = () => {
      const at = Date.now();
      const { projection } = project(fresh(latest.current), at);
      if (projection.status === 'finished') finish();
      if (projection.status !== 'running') return;
      write({
        status: 'paused',
        activeId: projection.activeId,
        elapsedMs: projection.stepElapsedMs,
        startedAt: null,
      });
    };
    const resume = () => {
      const at = Date.now();
      const { projection } = project(fresh(latest.current), at);
      if (projection.status === 'running') return;
      if (projection.status !== 'paused') {
        start();
        return;
      }
      write({
        status: 'running',
        activeId: projection.activeId,
        elapsedMs: projection.elapsedMs,
        startedAt: at,
      });
    };
    const step = (direction: 1 | -1) => {
      const at = Date.now();
      const { plan, eligible, projection } = project(fresh(latest.current), at);
      if (projection.status === 'finished' && direction < 0) {
        const last = prevEligible(plan, plan.length - 1, eligible);
        if (last >= 0) write(moveTo(plan, { ...projection, status: 'paused' }, last, at));
        return;
      }
      if (projection.status !== 'running' && projection.status !== 'paused') return;
      const pos = projection.activeId ? plan.indexOf(projection.activeId) : -1;
      if (direction > 0) {
        const target = nextEligible(plan, pos + 1, eligible);
        if (target < 0) finish();
        else write(moveTo(plan, projection, target, at));
        return;
      }
      const target = prevEligible(plan, pos - 1, eligible);
      write(moveTo(plan, projection, target < 0 ? pos : target, at));
    };
    const jump = (noteId: string) => {
      const at = Date.now();
      const { plan, eligible, projection } = project(fresh(latest.current), at);
      const pos = plan.indexOf(noteId);
      const live = projection.status === 'running' || projection.status === 'paused';
      if (live && pos >= 0 && eligible(noteId)) {
        write(moveTo(plan, projection, pos, at));
        return;
      }
      // Off the run (another page's run, or outside its scope): a run from it.
      const note = latest.current.board.notes.find((item) => item.id === noteId);
      if (!note || isRunMuted(note)) return;
      start(noteId);
    };
    const toggleMute = (noteId: string) => {
      const current = fresh(latest.current);
      if (!canControl(current.board)) return;
      // A card on the page on screen while the run plays another one.
      const note =
        current.notesById.get(noteId) ?? current.board.allNotes.find((item) => item.id === noteId);
      if (!note) return;
      const muting = !isRunMuted(note);
      const at = Date.now();
      const { plan, eligible, projection } = project(current, at);
      current.board.setNoteMeta(noteId, { muted: muting ? true : null });
      if (!muting || projection.activeId !== noteId) return;
      // Skipping the card on stage moves the run straight on.
      const pos = plan.indexOf(noteId);
      const target = nextEligible(plan, pos + 1, (id) => id !== noteId && eligible(id));
      write(
        target < 0
          ? { status: 'finished', activeId: null, startedAt: null, elapsedMs: 0 }
          : moveTo(plan, projection, target, at),
      );
    };
    const syncToTimer = () => {
      const { board: current, stored: run, notesById: byId, fullOrder } = fresh(latest.current);
      if (!canControl(current)) return false;
      const eligible = eligibleIn(byId);
      const ids = (isLive(run) ? runPlan(run, fullOrder) : flowOrder(current)).filter(eligible);
      if (!ids.length) return false;
      // One plan that replaces the timer's stages (it holds 12), not appended stages.
      const stages = ids.map((id, index) => ({
        name: cardTitle(byId.get(id), index + 1),
        minutes: runMinutesOf(byId.get(id), run.pace),
      }));
      const intents: BoardToolkitIntent[] = [{ type: 'timer-plan', stages }];
      return sendBoardToToolkit({ intents, open: 'timer' });
    };

    return {
      start,
      pause,
      resume,
      toggle: () => {
        const { projection } = project(fresh(latest.current), Date.now());
        if (projection.status === 'running') pause();
        else if (projection.status === 'paused') resume();
        else start();
      },
      next: () => step(1),
      prev: () => step(-1),
      jump,
      stop: () =>
        write({
          status: 'idle',
          order: [],
          scope: null,
          from: null,
          activeId: null,
          startedAt: null,
          elapsedMs: 0,
        }),
      setPace: (minutes: number) => write({ pace: clampRunPace(minutes) }),
      toggleMute,
      setMinutes: (noteId: string, minutes: number | null) => {
        latest.current.board.setNoteMeta(noteId, { minutes: clampRunMinutes(minutes) });
      },
      syncToTimer,
    };
  }, []);

  // One object with the controls (not a spread), so the idle preview order stays lazy.
  return useMemo<IdeaBoardRun>(() => {
    const pace = stored.pace;
    let allById: Map<string, IdeaNote> | null = null;
    // Cards on the page on screen too, while the run plays another page.
    const minutesFor = (id: string) =>
      runMinutesOf(
        notesById.get(id) ?? (allById ??= new Map(allNotes.map((note) => [note.id, note]))).get(id),
        pace,
      );
    const mutedIds = new Set(allNotes.filter(isRunMuted).map((note) => note.id));
    const { status, activeId, stepElapsedMs } = projection;
    const live = status === 'running' || status === 'paused';
    const idle = status === 'idle';
    let order: string[] | null = idle ? null : plan.filter(eligible);
    const orderNow = () => (order ??= flowOrder({ notes, links, sections }).filter(eligible));
    let positions: Map<string, number> | null = null;
    const index = idle
      ? -1
      : status === 'finished'
        ? orderNow().length
        : orderNow().indexOf(activeId ?? '');
    const doneIds =
      live || status === 'finished' ? new Set(orderNow().slice(0, Math.max(0, index))) : EMPTY;
    const queuedIds = live && index >= 0 ? new Set(orderNow().slice(index + 1)) : EMPTY;
    const activeLinkIds = activeId
      ? new Set(
          links
            .filter((link) => link.source === activeId || link.target === activeId)
            .map((link) => link.id),
        )
      : EMPTY;
    const stepMs = activeId ? minutesFor(activeId) * 60_000 : 0;
    // Every playable card is in the preview order (buildRunOrder places each
    // note once), so the idle total, count and membership need no ordering.
    const planIds = idle
      ? notes.filter((note) => !isRunMuted(note)).map((note) => note.id)
      : orderNow();
    let members: ReadonlySet<string> | null = null;
    return {
      status,
      get order() {
        return orderNow();
      },
      size: planIds.length,
      inOrder: (noteId: string) => (members ??= new Set(planIds)).has(noteId),
      index,
      activeId,
      stepProgress: stepMs ? Math.min(1, Math.max(0, stepElapsedMs / stepMs)) : 0,
      stepElapsedMs,
      /** Wall clock the projection was taken at; live views add `Date.now() - measuredAt`. */
      measuredAt: now,
      remainingMs: stepMs ? Math.max(0, stepMs - stepElapsedMs) : 0,
      stepMs,
      planMs: planIds.reduce((total, id) => total + minutesFor(id) * 60_000, 0),
      paceMinutes: pace,
      doneIds,
      queuedIds,
      mutedIds,
      activeLinkIds,
      canEdit,
      minutesFor,
      runState: (noteId: string): IdeaRunCardState | null => {
        if (mutedIds.has(noteId)) return 'muted';
        if (noteId === activeId) return 'active';
        if (doneIds.has(noteId)) return 'done';
        if (queuedIds.has(noteId)) return 'queued';
        return null;
      },
      orderOf: (noteId: string) =>
        (positions ??= new Map(orderNow().map((id, position) => [id, position + 1]))).get(noteId) ??
        null,
      ...controls,
    };
  }, [
    stored.pace,
    notesById,
    notes,
    allNotes,
    links,
    sections,
    projection,
    plan,
    eligible,
    canEdit,
    now,
    controls,
  ]);
}
