import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  createState,
  currentOp,
  guestSlot,
  guestsIn,
  isComplete,
  lowestFreeSlot,
  occupiedCount,
  simulateCanonical,
  type DeskLevel,
  type DeskMove,
  type DeskState,
} from './desk';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const level: DeskLevel = {
  id: 'test',
  title: 't',
  objective: 'o',
  lesson: 'l',
  slots: 3,
  ops: [
    { kind: 'arrive', guest: 'Al' },
    { kind: 'arrive', guest: 'Bo' },
    { kind: 'leave', guest: 'Al' },
    { kind: 'arrive', guest: 'Cy' },
  ],
  par: 99,
};

function must(lv: DeskLevel, state: DeskState, move: DeskMove): DeskState {
  const result = applyMove(lv, state, move);
  if (!result.ok) throw new Error(`move refused: ${result.reason}`);
  return result.state;
}

describe('desk engine', () => {
  it('opens the shift with every room free and the clerk at slot 1', () => {
    const state = createState(level);
    expect(state.rooms).toEqual([null, null, null]);
    expect(state.cursor).toBe(0);
    expect(lowestFreeSlot(state)).toBe(0);
    expect(occupiedCount(state)).toBe(0);
    expect(currentOp(level, state)).toEqual({ kind: 'arrive', guest: 'Al' });
  });

  it('walks the desk for free, wrapping at both ends', () => {
    let state = createState(level);
    const left = applyMove(level, state, { kind: 'left' });
    expect(left.ok && left.free).toBe(true);
    if (left.ok) expect(left.state.cursor).toBe(2);
    for (let step = 0; step < 3; step += 1) state = must(level, state, { kind: 'right' });
    // Three free steps on a three-slot desk land the clerk back where it stood.
    expect(state.cursor).toBe(0);
    expect(state.opAt).toBe(0);
  });

  it('refuses an arrival on a free slot that is not the lowest', () => {
    const state = must(level, createState(level), { kind: 'right' });
    expect(applyMove(level, state, { kind: 'claim' })).toEqual({
      ok: false,
      reason: 'notLowest',
      slot: 0,
    });
  });

  it('never turns a guest away while a room is open', () => {
    expect(applyMove(level, createState(level), { kind: 'reject' })).toEqual({
      ok: false,
      reason: 'roomOpen',
      slot: 0,
    });
  });

  it('refuses an arrival on an occupied slot', () => {
    // Al takes slot 1; the clerk stays there while Bo arrives.
    const state = must(level, createState(level), { kind: 'claim' });
    expect(state.rooms).toEqual(['Al', null, null]);
    expect(applyMove(level, state, { kind: 'claim' })).toEqual({
      ok: false,
      reason: 'occupied',
      slot: 1,
    });
  });

  it('checks a guest out only from the room that holds them', () => {
    let state = must(level, createState(level), { kind: 'claim' });
    state = must(level, state, { kind: 'right' });
    state = must(level, state, { kind: 'claim' });
    // Op is now `leave Al`, but the clerk stands at Bo's room.
    expect(applyMove(level, state, { kind: 'claim' })).toEqual({
      ok: false,
      reason: 'wrongRoom',
      slot: 0,
    });
    expect(applyMove(level, state, { kind: 'reject' })).toEqual({
      ok: false,
      reason: 'noTurnAway',
      slot: 0,
    });
    state = must(level, state, { kind: 'left' });
    const out = applyMove(level, state, { kind: 'claim' });
    expect(out.ok && out.settled).toBe('checkedOut');
    if (out.ok) expect(out.state.rooms).toEqual([null, 'Bo', null]);
  });

  it('reuses the freed low slot before any higher empty, then completes', () => {
    let state = createState(level);
    state = must(level, state, { kind: 'claim' }); // Al -> slot 1
    state = must(level, state, { kind: 'right' });
    state = must(level, state, { kind: 'claim' }); // Bo -> slot 2
    state = must(level, state, { kind: 'left' });
    state = must(level, state, { kind: 'claim' }); // Al leaves, slot 1 opens
    // Cy must take the freed low slot, not the untouched high one.
    expect(lowestFreeSlot(state)).toBe(0);
    const done = applyMove(level, state, { kind: 'claim' });
    expect(done.ok && done.settled).toBe('checkedIn');
    if (!done.ok) return;
    expect(done.state.rooms).toEqual(['Cy', 'Bo', null]);
    expect(guestSlot(done.state, 'Cy')).toBe(0);
    expect(guestsIn(done.state)).toEqual(['Cy', 'Bo']);
    expect(isComplete(done.state)).toBe(true);
    expect(applyMove(level, done.state, { kind: 'claim' })).toEqual({ ok: false, reason: 'done' });
  });

  it('answers full-desk calls: turn-aways and both vacancy verdicts', () => {
    const packed: DeskLevel = {
      ...level,
      slots: 2,
      ops: [
        { kind: 'arrive', guest: 'Al' },
        { kind: 'arrive', guest: 'Bo' },
        { kind: 'vacancy' },
        { kind: 'arrive', guest: 'Cy' },
        { kind: 'leave', guest: 'Al' },
        { kind: 'vacancy' },
      ],
    };
    let state = must(packed, createState(packed), { kind: 'claim' });
    state = must(packed, state, { kind: 'right' });
    state = must(packed, state, { kind: 'claim' });
    // Vacancy on a full desk: claiming yes is a lie, full is the only answer.
    expect(applyMove(packed, state, { kind: 'claim' })).toEqual({ ok: false, reason: 'vacancyNo' });
    const full = applyMove(packed, state, { kind: 'reject' });
    expect(full.ok && full.settled).toBe('vacancyFull');
    if (!full.ok) return;
    state = full.state;
    // Cy arrives at a full desk: no claim anywhere, only a turn-away.
    expect(applyMove(packed, state, { kind: 'claim' })).toEqual({ ok: false, reason: 'deskFull' });
    const away = applyMove(packed, state, { kind: 'reject' });
    expect(away.ok && away.settled).toBe('turnedAway');
    if (!away.ok) return;
    state = must(packed, away.state, { kind: 'left' });
    state = must(packed, state, { kind: 'claim' }); // Al leaves, slot 1 opens
    // Vacancy with a free slot: claiming full is a lie now.
    expect(applyMove(packed, state, { kind: 'reject' })).toEqual({
      ok: false,
      reason: 'vacancyYes',
      slot: 0,
    });
    const open = applyMove(packed, state, { kind: 'claim' });
    expect(open.ok && open.settled).toBe('vacancyOpen');
    if (open.ok) expect(isComplete(open.state)).toBe(true);
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical shift settles at par, one action per call',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(lv.par).toBe(lv.ops.length);
      expect(isComplete(run.state)).toBe(true);
    },
  );

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('fd-01')?.ops).toHaveLength(3);
  });
});
