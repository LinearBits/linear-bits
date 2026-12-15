import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  buildEvents,
  createState,
  isComplete,
  nextEvent,
  openSpans,
  peakMissed,
  peakOf,
  refusalMessage,
  simulateCanonical,
  type HorizonLevel,
  type HorizonMove,
  type HorizonState,
} from './horizon';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

/** Three spans where one closes exactly where the next opens — the tie case. */
const level: HorizonLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  spans: [
    { start: 0, end: 4 },
    { start: 2, end: 6 },
    { start: 4, end: 8 },
  ],
  mode: 'first-peak',
  par: 99,
};

/** Walk a list of moves, failing loudly the moment one is rejected. */
function walk(lv: HorizonLevel, moves: readonly HorizonMove[], from?: HorizonState): HorizonState {
  let state = from ?? createState(lv);
  for (const move of moves) {
    const result = applyMove(lv, state, move);
    if (!result.ok) throw new Error(`walk blocked by ${result.reason}`);
    state = result.state;
  }
  return state;
}

/** The canonical sweep, stopped the moment the queue empties. */
function sweepToLocate(lv: HorizonLevel): HorizonState {
  const events = buildEvents(lv);
  let state = createState(lv);
  while (state.phase === 'sweep') {
    const move: HorizonMove =
      state.count > state.best
        ? { kind: 'record' }
        : { kind: events[state.at]!.kind === 'start' ? 'open' : 'close' };
    state = walk(lv, [move], state);
  }
  return state;
}

const open: HorizonMove = { kind: 'open' };
const close: HorizonMove = { kind: 'close' };
const record: HorizonMove = { kind: 'record' };
const settle: HorizonMove = { kind: 'settle' };
const right: HorizonMove = { kind: 'marker', dir: 1 };
const left: HorizonMove = { kind: 'marker', dir: -1 };

describe('horizon engine', () => {
  it('sorts two events per span, ends before starts at a shared coordinate', () => {
    const events = buildEvents(level);
    expect(events).toHaveLength(level.spans.length * 2);
    expect(events.map((event) => `${event.pos}${event.kind === 'start' ? '+' : '-'}`)).toEqual([
      '0+',
      '2+',
      '4-',
      '4+',
      '6-',
      '8-',
    ]);
    // Opening first at 4 would read three spans at a coordinate covered by two.
    expect(peakOf(level)).toEqual({ overlap: 2, eventIndex: 1, pos: 2 });
  });

  it('runs the whole sweep, then points at where the peak began', () => {
    const state = walk(level, [open, record, open, record, close, open, close, close]);
    expect(state.count).toBe(0);
    expect(state.best).toBe(2);
    expect(state.phase).toBe('locate');
    expect(isComplete(state)).toBe(false);
    const settled = walk(level, [right, settle], state);
    expect(settled.marker).toBe(1);
    expect(isComplete(settled)).toBe(true);
  });

  it('tracks which spans the beam is standing on', () => {
    const start = createState(level);
    expect(openSpans(level, start)).toEqual([]);
    expect(nextEvent(level, start)).toEqual({ pos: 0, kind: 'start', span: 0 });
    const two = walk(level, [open, open]);
    expect(openSpans(level, two)).toEqual([0, 1]);
    expect(two.count).toBe(2);
  });

  it('refuses the wrong sign for the next event', () => {
    const start = createState(level);
    expect(applyMove(level, start, close)).toEqual({ ok: false, reason: 'notAnEnd' });
    const atEnd = walk(level, [open, open]);
    expect(applyMove(level, atEnd, open)).toEqual({ ok: false, reason: 'notAStart' });
  });

  it('records only a count that beats the best, and never mutates on refusal', () => {
    const start = createState(level);
    expect(applyMove(level, start, record)).toEqual({ ok: false, reason: 'nothingToRecord' });
    const held = walk(level, [open, record]);
    const before = structuredClone(held);
    expect(applyMove(level, held, record)).toEqual({ ok: false, reason: 'nothingToRecord' });
    expect(applyMove(level, held, close)).toEqual({ ok: false, reason: 'notAnEnd' });
    expect(applyMove(level, held, right)).toEqual({ ok: false, reason: 'stillSweeping' });
    expect(applyMove(level, held, settle)).toEqual({ ok: false, reason: 'stillSweeping' });
    expect(held).toEqual(before);
  });

  it('dead-ends a sweep that walked past the peak without recording it', () => {
    const missed = walk(level, [open, open, close, open, close, close]);
    expect(peakMissed(missed)).toBe(true);
    expect(isComplete(missed)).toBe(false);
    expect(missed.best).toBe(0);
    const before = structuredClone(missed);
    expect(applyMove(level, missed, open)).toEqual({ ok: false, reason: 'missed' });
    expect(missed).toEqual(before);
  });

  it('keeps the marker on the axis and refuses the wrong peak spot', () => {
    const located = walk(level, [open, record, open, record, close, open, close, close]);
    expect(applyMove(level, located, left)).toEqual({ ok: false, reason: 'markerEdge' });
    expect(applyMove(level, located, open)).toEqual({ ok: false, reason: 'queueEmpty' });
    expect(applyMove(level, located, record)).toEqual({ ok: false, reason: 'queueEmpty' });
    expect(applyMove(level, located, settle)).toEqual({ ok: false, reason: 'wrongPeakSpot' });
    const far = walk(level, [right, right, right, right, right], located);
    expect(far.marker).toBe(5);
    expect(applyMove(level, far, right)).toEqual({ ok: false, reason: 'markerEdge' });
  });

  it('refuses every move once the coastline is settled', () => {
    const run = simulateCanonical(level);
    expect(isComplete(run.state)).toBe(true);
    expect(run.actions).toBe(10);
    expect(applyMove(level, run.state, close)).toEqual({ ok: false, reason: 'done' });
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical sweep settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      expect(run.state.best).toBe(peakOf(lv).overlap);
      expect(run.state.count).toBe(0);
      expect(run.state.at).toBe(buildEvents(lv).length);
      if (lv.mode === 'first-peak') expect(run.state.marker).toBe(peakOf(lv).eventIndex);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('sl-01')?.spans).toHaveLength(3);
    expect(getLevel('sl-05')?.mode).toBe('first-peak');
  });
});

/** Three crossing pairs, so the count touches its peak of two at three boundaries. */
const tiedPeaks: HorizonLevel = {
  id: 'tied',
  title: 't',
  objective: 'o',
  lesson: 'l',
  spans: [
    { start: 0, end: 3 },
    { start: 2, end: 5 },
    { start: 6, end: 9 },
    { start: 8, end: 11 },
    { start: 12, end: 15 },
    { start: 14, end: 17 },
  ],
  mode: 'first-peak',
  par: 99,
};

describe('horizon refusal copy', () => {
  it('names the tie rule only where a start really shares the coordinate', () => {
    // sl-01 is three spans with real gaps: nothing opens where anything closes.
    const quiet = getLevel('sl-01')!;
    const afterOpen = walk(quiet, [open]);
    expect(applyMove(quiet, afterOpen, open)).toEqual({ ok: false, reason: 'notAStart' });
    const plain = refusalMessage(quiet, afterOpen, 'notAStart');
    expect(plain).toContain('The next event is an end at 2 — press − first.');
    expect(plain).toContain('2 is the smallest boundary left');
    expect(plain).not.toContain('never overlaps');

    // sl-04 hands off at 4, which is the one place the rule explains anything.
    const shared = getLevel('sl-04')!;
    const atSeam = walk(shared, [open, record, open, record]);
    expect(buildEvents(shared)[atSeam.at]).toEqual({ pos: 4, kind: 'end', span: 0 });
    expect(applyMove(shared, atSeam, open)).toEqual({ ok: false, reason: 'notAStart' });
    expect(refusalMessage(shared, atSeam, 'notAStart')).toContain(
      'A span opens at 4 too, but one that closes there never overlaps one that opens there',
    );
  });

  it('appends the tie sentence at exactly the ties, everywhere on the ladder', () => {
    const wrong: string[] = [];
    for (const lv of LEVELS) {
      const events = buildEvents(lv);
      let state = createState(lv);
      while (state.phase === 'sweep') {
        const event = events[state.at]!;
        if (event.kind === 'end') {
          const behind = events[state.at + 1];
          const tied = behind?.kind === 'start' && behind.pos === event.pos;
          const line = refusalMessage(lv, state, 'notAStart');
          if (line.includes('never overlaps') !== tied) wrong.push(`${lv.id}@${state.at}: ${line}`);
        }
        const move = state.count > state.best ? record : event.kind === 'start' ? open : close;
        state = walk(lv, [move], state);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('refuses a record on the rule that actually blocked it', () => {
    const quiet = getLevel('sl-01')!;
    // Open, record, close, open: the player HAS just opened a span, so the
    // refusal cannot be blamed on "a maximum only changes after an opening".
    const reopened = walk(quiet, [open, record, close, open]);
    expect(reopened).toMatchObject({ at: 3, count: 1, best: 1, phase: 'sweep' });
    expect(applyMove(quiet, reopened, record)).toEqual({ ok: false, reason: 'nothingToRecord' });
    const line = refusalMessage(quiet, reopened, 'nothingToRecord');
    expect(line).toBe(
      'The beam is over 1 span and your best is already 1 — a record only lands on a count that beats it.',
    );

    // With nothing open at all, say so rather than quoting a count of zero.
    expect(refusalMessage(quiet, createState(quiet), 'nothingToRecord')).toContain(
      'No span is open',
    );

    // Only when the count has just fallen is the "wait for a start" line true.
    const nest = getLevel('sl-03')!;
    const unwinding = walk(nest, [open, record, open, record, open, record, close]);
    expect(unwinding).toMatchObject({ count: 2, best: 3 });
    expect(applyMove(nest, unwinding, record)).toEqual({ ok: false, reason: 'nothingToRecord' });
    expect(refusalMessage(nest, unwinding, 'nothingToRecord')).toContain(
      'The count came down at 6, and only a start can lift it past your best.',
    );
  });

  it('never tells the player that a count of N is not the peak of N', () => {
    const lv = getLevel('sl-05')!;
    const located = sweepToLocate(lv);
    expect(located.phase).toBe('locate');
    expect(located.best).toBe(peakOf(lv).overlap);
    expect(peakOf(lv).eventIndex).toBe(2);

    // Event 4 ties the peak of three; event 2 is where it first got there.
    const tie = { ...located, marker: 4 };
    expect(openSpans(lv, { ...tie, at: 5 })).toHaveLength(3);
    expect(applyMove(lv, tie, settle)).toEqual({ ok: false, reason: 'wrongPeakSpot' });
    const tied = refusalMessage(lv, tie, 'wrongPeakSpot');
    expect(tied).toBe(
      'The count is back up to 3 spans at this boundary, but it first hit 3 earlier in the sweep — walk left to where it got there.',
    );

    // A genuinely lower boundary still gets the plain "not the peak" wording.
    expect(refusalMessage(lv, { ...located, marker: 0 }, 'wrongPeakSpot')).toBe(
      'The beam covers 1 span at this boundary, not the peak of 3 — walk to the first boundary where the count hit it.',
    );

    for (const board of [lv, tiedPeaks]) {
      const axis = buildEvents(board);
      const from = sweepToLocate(board);
      for (let marker = 0; marker < axis.length; marker += 1) {
        const state = { ...from, marker };
        const result = applyMove(board, state, settle);
        if (result.ok) continue;
        const here = openSpans(board, { ...state, at: marker + 1 }).length;
        const line = refusalMessage(board, state, result.reason);
        expect(line).not.toContain(`not the peak of ${here}`);
        if (here === from.best) expect(line).toContain('walk left');
      }
    }
  });

  it('covers every refusal the engine can raise', () => {
    const sweeping = createState(level);
    const located = sweepToLocate(level);
    const atSeam = walk(level, [open, record, open, record]);
    const lines = [
      refusalMessage(level, sweeping, 'done'),
      refusalMessage(level, sweeping, 'missed'),
      refusalMessage(level, located, 'queueEmpty'),
      refusalMessage(level, atSeam, 'notAStart'),
      refusalMessage(level, sweeping, 'notAnEnd'),
      refusalMessage(level, sweeping, 'nothingToRecord'),
      refusalMessage(level, sweeping, 'stillSweeping'),
      refusalMessage(level, located, 'markerEdge'),
      refusalMessage(level, { ...located, marker: 3 }, 'wrongPeakSpot'),
    ];
    for (const line of lines) expect(line.length).toBeGreaterThan(20);
    expect(new Set(lines).size).toBe(lines.length);
  });
});
