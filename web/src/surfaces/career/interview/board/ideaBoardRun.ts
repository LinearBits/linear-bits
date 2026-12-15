/**
 * Flow runner for the ideas board: play the connected cards as a live, timed
 * agenda (Strudel Flow's "play the graph", adapted to interviews).
 *
 * Run state lives in its own Yjs map — never the notes/sections/links maps the
 * undo manager tracks — so everyone in the room sees the same running card and
 * Cmd+Z never rewinds the agenda. Timing is wall-clock like the toolkit stage
 * timer: a running step carries `startedAt` (epoch ms) plus the `elapsedMs` it
 * banked before its last pause, so every client renders the same countdown
 * from its own clock. `projectRun` rolls that state forward through any steps
 * whose time is up; editors commit the projection, viewers just render it.
 */
import * as Y from 'yjs';
import type { IdeaLink, IdeaNote, IdeaSection } from './ideaBoardDocument';

const IDEA_BOARD_RUN_MAP = 'idea-board-run-v1';

export type IdeaBoardRunStatus = 'idle' | 'running' | 'paused' | 'finished';
export type IdeaRunCardState = 'active' | 'done' | 'queued' | 'muted';

/** Default pace: minutes per card without its own `meta.minutes`. */
const RUN_PACE_DEFAULT = 5;
export const RUN_PACE_MIN = 1;
export const RUN_PACE_MAX = 60;
const RUN_MINUTES_MIN = 1;
const RUN_MINUTES_MAX = 180;
const RUN_ORDER_LIMIT = 600;
const STATUSES: readonly IdeaBoardRunStatus[] = ['idle', 'running', 'paused', 'finished'];

/** What the room shares. `order` is the flow order snapshotted at start, muted cards included. */
export interface IdeaBoardRunStored {
  status: IdeaBoardRunStatus;
  order: string[];
  /** The card a "run from here" started at; earlier cards stay out of the run. */
  from: string | null;
  activeId: string | null;
  startedAt: number | null;
  elapsedMs: number;
  pace: number;
  /** "Run section": only these cards play (null = the whole board). */
  scope: string[] | null;
}

export const IDLE_IDEA_BOARD_RUN: IdeaBoardRunStored = {
  status: 'idle',
  order: [],
  from: null,
  activeId: null,
  startedAt: null,
  elapsedMs: 0,
  pace: RUN_PACE_DEFAULT,
  scope: null,
};

type RunNote = Pick<IdeaNote, 'id' | 'x' | 'y' | 'sectionId' | 'meta'>;
type RunLink = Pick<IdeaLink, 'source' | 'target'>;
type RunSection = Pick<IdeaSection, 'id'>;

export function isRunMuted(note: Pick<IdeaNote, 'meta'> | undefined): boolean {
  return note?.meta.muted === true;
}

export function clampRunPace(value: unknown): number {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return RUN_PACE_DEFAULT;
  return Math.max(RUN_PACE_MIN, Math.min(RUN_PACE_MAX, Math.round(minutes)));
}

/** A card's own planned minutes, or null when it follows the board pace. */
export function clampRunMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const minutes = Number(value);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.max(RUN_MINUTES_MIN, Math.min(RUN_MINUTES_MAX, Math.round(minutes)));
}

export function runMinutesOf(note: Pick<IdeaNote, 'meta'> | undefined, pace: number): number {
  return clampRunMinutes(note?.meta.minutes) ?? clampRunPace(pace);
}

/**
 * Cards in flow order: topological over links (sources first), ties broken by
 * section order then position (y, then x). Cards with no links follow, by
 * section and position. A cycle is entered at the card a processed link
 * already reaches (else the first by position), so it never hangs. Muted cards
 * are dropped unless `includeMuted`; `fromId` starts the order at that card.
 */
export function buildRunOrder(
  notes: readonly RunNote[],
  links: readonly RunLink[],
  sections: readonly RunSection[],
  options: { fromId?: string | undefined; includeMuted?: boolean | undefined } = {},
): string[] {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const sectionRank = new Map(sections.map((section, index) => [section.id, index]));
  const rank = (note: RunNote) =>
    (note.sectionId !== null ? sectionRank.get(note.sectionId) : undefined) ?? sections.length;
  const compare = (a: RunNote, b: RunNote) =>
    rank(a) - rank(b) || a.y - b.y || a.x - b.x || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  const outgoing = new Map<string, string[]>();
  const indegree = new Map<string, number>();
  const connected = new Set<string>();
  const seen = new Set<string>();
  for (const link of links) {
    const { source, target } = link;
    if (source === target || !byId.has(source) || !byId.has(target)) continue;
    const key = `${source}\u0000${target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    outgoing.set(source, [...(outgoing.get(source) ?? []), target]);
    indegree.set(target, (indegree.get(target) ?? 0) + 1);
    connected.add(source);
    connected.add(target);
  }

  const flow: string[] = [];
  const remaining = notes.filter((note) => connected.has(note.id)).sort(compare);
  const ready = remaining.filter((note) => !indegree.get(note.id));
  const reached = new Set<string>();
  const insertReady = (note: RunNote) => {
    const at = ready.findIndex((other) => compare(note, other) < 0);
    if (at < 0) ready.push(note);
    else ready.splice(at, 0, note);
  };
  const done = new Set<string>();
  while (remaining.length) {
    const next =
      ready.shift() ??
      // Cycle: enter where a processed link already points, else the first card.
      remaining.find((note) => reached.has(note.id)) ??
      remaining[0]!;
    remaining.splice(remaining.indexOf(next), 1);
    done.add(next.id);
    flow.push(next.id);
    for (const target of outgoing.get(next.id) ?? []) {
      if (done.has(target)) continue;
      reached.add(target);
      const left = (indegree.get(target) ?? 0) - 1;
      indegree.set(target, left);
      if (left === 0) insertReady(byId.get(target)!);
    }
  }

  const loose = notes
    .filter((note) => !connected.has(note.id))
    .sort(compare)
    .map((note) => note.id);
  let order = [...flow, ...loose];
  if (options.fromId) {
    const start = order.indexOf(options.fromId);
    if (start > 0) order = order.slice(start);
  }
  if (!options.includeMuted) order = order.filter((id) => !isRunMuted(byId.get(id)));
  return order;
}

/**
 * While a run is live, cards added after start join the end of the agenda
 * (unless they flow before the card a "run from here" started at).
 */
export function runPlan(stored: IdeaBoardRunStored, fullOrder: readonly string[]): string[] {
  if (stored.status !== 'running' && stored.status !== 'paused') return stored.order;
  const fromAt = stored.from ? fullOrder.indexOf(stored.from) : -1;
  const scope = stored.scope ? new Set(stored.scope) : null;
  const candidates = (fromAt > 0 ? fullOrder.slice(fromAt) : fullOrder).filter(
    (id) => !scope || scope.has(id),
  );
  const planned = new Set(stored.order);
  const added = candidates.filter((id) => !planned.has(id));
  return added.length ? [...stored.order, ...added] : stored.order;
}

export function nextEligible(
  plan: readonly string[],
  from: number,
  eligible: (id: string) => boolean,
): number {
  for (let index = Math.max(0, from); index < plan.length; index++) {
    if (eligible(plan[index]!)) return index;
  }
  return -1;
}

export function prevEligible(
  plan: readonly string[],
  from: number,
  eligible: (id: string) => boolean,
): number {
  for (let index = Math.min(plan.length - 1, from); index >= 0; index--) {
    if (eligible(plan[index]!)) return index;
  }
  return -1;
}

export interface IdeaBoardRunProjection {
  status: IdeaBoardRunStatus;
  activeId: string | null;
  /** Banked elapsed time of the active step (what gets stored). */
  elapsedMs: number;
  startedAt: number | null;
  /** Live elapsed time of the active step at `now`. */
  stepElapsedMs: number;
}

const FINISHED: IdeaBoardRunProjection = {
  status: 'finished',
  activeId: null,
  elapsedMs: 0,
  startedAt: null,
  stepElapsedMs: 0,
};

/**
 * Roll the stored run forward to `now`: skip cards that were muted or deleted
 * mid-run and advance through every step whose time is up. Each next step
 * starts at the previous step's scheduled end, so the result does not depend
 * on when (or by whom) it is committed.
 */
export function projectRun(
  stored: IdeaBoardRunStored,
  plan: readonly string[],
  eligible: (id: string) => boolean,
  durationMs: (id: string) => number,
  now: number,
): IdeaBoardRunProjection {
  if (stored.status === 'idle') {
    return { status: 'idle', activeId: null, elapsedMs: 0, startedAt: null, stepElapsedMs: 0 };
  }
  if (stored.status === 'finished') return FINISHED;
  const at = stored.activeId ? plan.indexOf(stored.activeId) : -1;
  let pos = nextEligible(plan, Math.max(0, at), eligible);
  if (pos < 0) return FINISHED;
  // The stored card was deleted or muted mid-step: the next card starts fresh
  // instead of inheriting its time.
  const replaced = plan[pos] !== stored.activeId;
  if (stored.status === 'paused') {
    const elapsedMs = replaced ? 0 : stored.elapsedMs;
    return {
      status: 'paused',
      activeId: plan[pos]!,
      elapsedMs,
      startedAt: null,
      stepElapsedMs: elapsedMs,
    };
  }
  let banked = replaced ? 0 : stored.elapsedMs;
  let startedAt = replaced ? now : (stored.startedAt ?? now);
  for (let guard = 0; guard <= plan.length; guard++) {
    const id = plan[pos]!;
    const duration = durationMs(id);
    const live = banked + Math.max(0, now - startedAt);
    if (live < duration) {
      return { status: 'running', activeId: id, elapsedMs: banked, startedAt, stepElapsedMs: live };
    }
    startedAt += Math.max(0, duration - banked);
    banked = 0;
    pos = nextEligible(plan, pos + 1, eligible);
    if (pos < 0) return FINISHED;
  }
  return FINISHED;
}

export function sameRunProjection(
  stored: IdeaBoardRunStored,
  projection: IdeaBoardRunProjection,
): boolean {
  return (
    stored.status === projection.status &&
    stored.activeId === projection.activeId &&
    stored.elapsedMs === projection.elapsedMs &&
    stored.startedAt === projection.startedAt
  );
}

/* ---- Yjs ---- */

export function ideaBoardRunMap(doc: Y.Doc): Y.Map<unknown> {
  return doc.getMap<unknown>(IDEA_BOARD_RUN_MAP);
}

const finiteOrNull = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export function readIdeaBoardRun(doc: Y.Doc | null): IdeaBoardRunStored {
  if (!doc) return IDLE_IDEA_BOARD_RUN;
  const map = ideaBoardRunMap(doc);
  const rawStatus = map.get('status');
  const status = STATUSES.includes(rawStatus as IdeaBoardRunStatus)
    ? (rawStatus as IdeaBoardRunStatus)
    : 'idle';
  const rawOrder = map.get('order');
  const order = Array.isArray(rawOrder)
    ? [...new Set(rawOrder.filter((id): id is string => typeof id === 'string'))].slice(
        0,
        RUN_ORDER_LIMIT,
      )
    : [];
  const activeId = map.get('activeId');
  const from = map.get('from');
  const rawScope = map.get('scope');
  const elapsed = finiteOrNull(map.get('elapsedMs'));
  return {
    status,
    order,
    from: typeof from === 'string' && from ? from : null,
    activeId: typeof activeId === 'string' && activeId ? activeId : null,
    startedAt: finiteOrNull(map.get('startedAt')),
    elapsedMs: elapsed !== null && elapsed > 0 ? elapsed : 0,
    pace: map.has('pace') ? clampRunPace(map.get('pace')) : RUN_PACE_DEFAULT,
    scope: Array.isArray(rawScope)
      ? rawScope.filter((id): id is string => typeof id === 'string').slice(0, RUN_ORDER_LIMIT)
      : null,
  };
}

export type IdeaBoardRunPatch = Partial<IdeaBoardRunStored>;

/** Write the changed fields in one transaction; `null` clears a field. */
export function writeIdeaBoardRun(doc: Y.Doc, patch: IdeaBoardRunPatch): void {
  const map = ideaBoardRunMap(doc);
  doc.transact(() => {
    for (const [key, value] of Object.entries(patch) as [keyof IdeaBoardRunStored, unknown][]) {
      if (value === undefined) continue;
      if (value === null) {
        if (map.has(key)) map.delete(key);
        continue;
      }
      if (key === 'order' || key === 'scope') {
        const next = (value as string[]).slice(0, RUN_ORDER_LIMIT);
        const before = map.get(key);
        if (
          Array.isArray(before) &&
          before.length === next.length &&
          before.every((id, index) => id === next[index])
        )
          continue;
        map.set(key, next);
        continue;
      }
      if (map.get(key) !== value) map.set(key, value);
    }
  });
}
