/**
 * Pure sweep-line engine for the Horizon Sweep dojo game.
 * A coastline of spans becomes a queue of +1/-1 events sorted by position, and
 * the whole answer falls out of one walk: the running count IS the overlap at
 * the beam, so the maximum can only change in the instant after an opening —
 * which is why the sweep costs O(n log n) instead of a scan of every coordinate.
 */

import { countLabel } from '@/lib/utils/plural';

export interface HorizonSpan {
  /** Inclusive left edge. */
  start: number;
  /** Exclusive right edge: a span ending at x does not cover x. */
  end: number;
}

/** `peak` asks only how high the count ever got; `first-peak` also asks where. */
type HorizonMode = 'peak' | 'first-peak';

export interface HorizonLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  spans: HorizonSpan[];
  mode: HorizonMode;
  par: number;
}

type HorizonEventKind = 'start' | 'end';

export interface HorizonEvent {
  pos: number;
  kind: HorizonEventKind;
  /** Index into level.spans, so the board can light the bar the beam is on. */
  span: number;
}

/**
 * `sweep` reads the queue, `locate` points at where the peak began, `missed` is
 * the dead end a sweep reaches when it walked past the peak without recording
 * it, and `done` is a settled coastline.
 */
type HorizonPhase = 'sweep' | 'locate' | 'missed' | 'done';

export interface HorizonState {
  /** Index of the next unread event. */
  at: number;
  /** Spans the beam is standing on right now. */
  count: number;
  /** The largest count recorded so far. */
  best: number;
  /** Event the locate marker sits on. */
  marker: number;
  phase: HorizonPhase;
}

export type HorizonMove =
  | { kind: 'open' }
  | { kind: 'close' }
  | { kind: 'record' }
  | { kind: 'marker'; dir: -1 | 1 }
  | { kind: 'settle' };

export type HorizonMoveError =
  | 'done'
  | 'missed'
  | 'queueEmpty'
  | 'notAStart'
  | 'notAnEnd'
  | 'nothingToRecord'
  | 'stillSweeping'
  | 'markerEdge'
  | 'wrongPeakSpot';

export type HorizonMoveResult =
  | { ok: true; state: HorizonState; kind: HorizonMove['kind'] }
  | { ok: false; reason: HorizonMoveError };

/** Ends sort before starts, which is the whole point of the half-open interval. */
function rank(kind: HorizonEventKind): number {
  return kind === 'end' ? 0 : 1;
}

/**
 * The setup the drill takes as given: two events per span, sorted by position,
 * with ends read before starts at a shared coordinate. Opening first there would
 * count a span that closed at x and one that opened at x as overlapping, and the
 * running count would read one too high for an overlap that never existed.
 */
export function buildEvents(level: HorizonLevel): HorizonEvent[] {
  const events: HorizonEvent[] = [];
  level.spans.forEach((span, index) => {
    events.push({ pos: span.start, kind: 'start', span: index });
    events.push({ pos: span.end, kind: 'end', span: index });
  });
  return events.sort((a, b) => a.pos - b.pos || rank(a.kind) - rank(b.kind) || a.span - b.span);
}

export interface HorizonPeak {
  /** The true maximum overlap on this coastline. */
  overlap: number;
  /** Index of the event that first raises the count to that maximum. */
  eventIndex: number;
  /** Coordinate where that happens. */
  pos: number;
}

/** The answer the sweep is supposed to find, computed the same honest way. */
export function peakOf(level: HorizonLevel): HorizonPeak {
  const events = buildEvents(level);
  let count = 0;
  let overlap = 0;
  let eventIndex = 0;
  let pos = events[0]?.pos ?? 0;
  events.forEach((event, index) => {
    count += event.kind === 'start' ? 1 : -1;
    if (count > overlap) {
      overlap = count;
      eventIndex = index;
      pos = event.pos;
    }
  });
  return { overlap, eventIndex, pos };
}

export function createState(level: HorizonLevel): HorizonState {
  const empty = level.spans.length === 0;
  return { at: 0, count: 0, best: 0, marker: 0, phase: empty ? 'done' : 'sweep' };
}

export function nextEvent(level: HorizonLevel, state: HorizonState): HorizonEvent | null {
  return buildEvents(level)[state.at] ?? null;
}

/** Spans the beam currently covers, in the order they were opened. */
export function openSpans(level: HorizonLevel, state: HorizonState): number[] {
  const events = buildEvents(level);
  const open: number[] = [];
  for (let index = 0; index < state.at; index += 1) {
    const event = events[index]!;
    if (event.kind === 'start') open.push(event.span);
    else {
      const at = open.indexOf(event.span);
      if (at >= 0) open.splice(at, 1);
    }
  }
  return open;
}

export function isComplete(state: HorizonState): boolean {
  return state.phase === 'done';
}

/** The sweep ran out of events with the true peak never recorded — restart it. */
export function peakMissed(state: HorizonState): boolean {
  return state.phase === 'missed';
}

/**
 * An emptied queue decides the level: the recorded best either matches the true
 * maximum or the run is dead, and only `first-peak` still owes an answer.
 */
function afterEvent(
  level: HorizonLevel,
  events: readonly HorizonEvent[],
  state: HorizonState,
): HorizonState {
  if (state.at < events.length) return state;
  if (state.best < peakOf(level).overlap) return { ...state, phase: 'missed' };
  return { ...state, phase: level.mode === 'first-peak' ? 'locate' : 'done' };
}

export function applyMove(
  level: HorizonLevel,
  state: HorizonState,
  move: HorizonMove,
): HorizonMoveResult {
  if (state.phase === 'done') return { ok: false, reason: 'done' };
  if (state.phase === 'missed') return { ok: false, reason: 'missed' };
  const events = buildEvents(level);

  if (move.kind === 'open' || move.kind === 'close') {
    if (state.phase !== 'sweep') return { ok: false, reason: 'queueEmpty' };
    const event = events[state.at]!;
    const wanted: HorizonEventKind = move.kind === 'open' ? 'start' : 'end';
    if (event.kind !== wanted) {
      return { ok: false, reason: wanted === 'start' ? 'notAStart' : 'notAnEnd' };
    }
    const count = state.count + (wanted === 'start' ? 1 : -1);
    const walked: HorizonState = { ...state, at: state.at + 1, count };
    return { ok: true, kind: move.kind, state: afterEvent(level, events, walked) };
  }

  if (move.kind === 'record') {
    if (state.phase !== 'sweep') return { ok: false, reason: 'queueEmpty' };
    // Only a strictly higher count is news; anything else is a wasted action.
    if (state.count <= state.best) return { ok: false, reason: 'nothingToRecord' };
    return { ok: true, kind: move.kind, state: { ...state, best: state.count } };
  }

  if (move.kind === 'marker') {
    if (state.phase !== 'locate') return { ok: false, reason: 'stillSweeping' };
    const marker = state.marker + move.dir;
    if (marker < 0 || marker >= events.length) return { ok: false, reason: 'markerEdge' };
    return { ok: true, kind: move.kind, state: { ...state, marker } };
  }

  if (state.phase !== 'locate') return { ok: false, reason: 'stillSweeping' };
  if (state.marker !== peakOf(level).eventIndex) return { ok: false, reason: 'wrongPeakSpot' };
  return { ok: true, kind: move.kind, state: { ...state, phase: 'done' } };
}

/**
 * Why a move was refused, phrased against the board in front of the player.
 *
 * It lives here rather than in the provider so every sentence sits beside the
 * predicate it explains and the engine test can pin it: the copy has to name the
 * rule that actually blocked the move, and a rule that happens to be true of the
 * game — ends before starts, the count only climbs at a start — is not allowed
 * to stand in as the reason on a board where it had nothing to do with it.
 */
export function refusalMessage(
  level: HorizonLevel,
  state: HorizonState,
  reason: HorizonMoveError,
): string {
  const events = buildEvents(level);

  if (reason === 'notAStart') {
    const event = events[state.at];
    if (!event) return 'The queue is spent — there is no event left to read.';
    const behind = events[state.at + 1];
    // The tie rule only explains this refusal when a start really is queued at
    // the same coordinate; otherwise the end simply holds the smaller boundary.
    const tied = behind?.kind === 'start' && behind.pos === event.pos;
    const head = `The next event is an end at ${event.pos} — press − first. The queue runs in coordinate order, and ${event.pos} is the smallest boundary left.`;
    return tied
      ? `${head} A span opens at ${event.pos} too, but one that closes there never overlaps one that opens there, so the end is read first.`
      : head;
  }

  if (reason === 'notAnEnd') {
    const event = events[state.at];
    if (!event) return 'The queue is spent — there is no event left to read.';
    return `The next event is a start at ${event.pos} — press + to raise the running count.`;
  }

  if (reason === 'nothingToRecord') {
    // The gate is `count <= best`: only a count that BEATS the best is news.
    if (state.count === 0) {
      return 'No span is open, so the beam is over nothing — a record only lands on a count that beats your best.';
    }
    const line = `The beam is over ${countLabel(state.count, 'span')} and your best is already ${state.best} — a record only lands on a count that beats it.`;
    const lastRead = state.at > 0 ? events[state.at - 1] : undefined;
    return lastRead?.kind === 'end'
      ? `${line} The count came down at ${lastRead.pos}, and only a start can lift it past your best.`
      : line;
  }

  if (reason === 'stillSweeping') {
    return `The queue still holds ${countLabel(events.length - state.at, 'event')} — read them off with + and − before anything else.`;
  }

  if (reason === 'queueEmpty') {
    return 'The queue is spent. Walk the marker with ← and → to where the peak first appeared, then press ↵.';
  }

  if (reason === 'markerEdge') {
    return 'The marker is already at the edge of the event axis — the peak sits on one of the boundaries you swept.';
  }

  if (reason === 'wrongPeakSpot') {
    const here = openSpans(level, { ...state, at: state.marker + 1 }).length;
    // The count can tie the recorded peak at several boundaries, and on those
    // the level is asking for the FIRST one — not for a taller count.
    if (here >= state.best) {
      return `The count is back up to ${countLabel(here, 'span')} at this boundary, but it first hit ${state.best} earlier in the sweep — walk left to where it got there.`;
    }
    return `The beam covers ${countLabel(here, 'span')} at this boundary, not the peak of ${state.best} — walk to the first boundary where the count hit it.`;
  }

  if (reason === 'missed') {
    return 'The sweep is over and the peak went unrecorded — press r to run it again.';
  }

  return 'This coastline is settled — nothing left to sweep.';
}

export interface CanonicalRun {
  actions: number;
  state: HorizonState;
}

/**
 * The textbook run: read every event in order, record the count the instant it
 * beats the best — which is exactly `best = max(best, count)` after an opening —
 * then walk the marker to where that first happened.
 */
export function simulateCanonical(level: HorizonLevel): CanonicalRun {
  const events = buildEvents(level);
  const peak = peakOf(level);
  let state = createState(level);
  let actions = 0;
  const limit = events.length * 2 + events.length + 4;
  for (let guard = 0; guard <= limit; guard += 1) {
    if (isComplete(state)) return { actions, state };
    let move: HorizonMove;
    if (state.phase === 'sweep') {
      if (state.count > state.best) move = { kind: 'record' };
      else move = events[state.at]!.kind === 'start' ? { kind: 'open' } : { kind: 'close' };
    } else if (state.phase === 'locate') {
      move =
        state.marker === peak.eventIndex
          ? { kind: 'settle' }
          : { kind: 'marker', dir: state.marker < peak.eventIndex ? 1 : -1 };
    } else {
      throw new Error(`canonical sweep missed the peak on ${level.id}`);
    }
    const result = applyMove(level, state, move);
    if (!result.ok) throw new Error(`canonical sweep blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical sweep did not finish ${level.id}`);
}

export const LEVELS: HorizonLevel[] = [
  {
    id: 'sl-01',
    title: 'Three quiet coves',
    objective: 'Sweep three spans that never touch.',
    lesson:
      'A sweep only ever stops where a span starts or ends. Three spans that never touch give six stops, the count rises to one and falls back each time, and every coordinate in between is skipped entirely.',
    spans: [
      { start: 0, end: 2 },
      { start: 3, end: 5 },
      { start: 6, end: 8 },
    ],
    mode: 'peak',
    par: 7,
  },
  {
    id: 'sl-02',
    title: 'Two beams cross',
    objective: 'Catch the moment two spans are lit at once.',
    lesson:
      'Overlap is not a property of a coordinate, it is the value of the running count. The second start lifts the count to two before either end pulls it back, and that instant is the only place the maximum could have changed.',
    spans: [
      { start: 1, end: 5 },
      { start: 3, end: 7 },
      { start: 8, end: 10 },
    ],
    mode: 'peak',
    par: 8,
  },
  {
    id: 'sl-03',
    title: 'A nest of three',
    objective: 'Ride the count up to three, then let it unwind.',
    lesson:
      'The count can only rise right after an opening, so that is the only moment worth recording. Three nested spans push it up three times in a row and then unwind it — one record per rise, and nothing to record on the way down.',
    spans: [
      { start: 0, end: 10 },
      { start: 2, end: 8 },
      { start: 4, end: 6 },
      { start: 12, end: 14 },
    ],
    mode: 'peak',
    par: 11,
  },
  {
    id: 'sl-04',
    title: 'The shared coordinate',
    objective: 'Sweep a coast where one span ends exactly where the next begins.',
    lesson:
      'Spans are half open: [0, 4) does not cover 4, so a span closing at 4 and a span opening at 4 never overlap. Read the end first and the count reads two; read the start first and it reads three — a phantom overlap that was never on the coastline.',
    spans: [
      { start: 0, end: 4 },
      { start: 2, end: 6 },
      { start: 4, end: 9 },
      { start: 7, end: 12 },
      { start: 14, end: 17 },
    ],
    mode: 'peak',
    par: 12,
  },
  {
    id: 'sl-05',
    title: 'Where the peak began',
    objective: 'Sweep the whole coast, then point at where the peak first appeared.',
    lesson:
      'One pass answers two questions: how high the count ever got, and the boundary where it first got there. Sorting the events costs O(n log n) and the walk costs O(n) — the width of the coastline never enters the bill.',
    spans: [
      { start: 0, end: 9 },
      { start: 1, end: 5 },
      { start: 3, end: 7 },
      { start: 6, end: 12 },
      { start: 10, end: 14 },
      { start: 13, end: 16 },
    ],
    mode: 'first-peak',
    par: 18,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
