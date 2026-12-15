import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  applyMove,
  createState,
  type OdometerLevel,
  type OdometerState,
} from '../engine/odometer';
import { keyLegend } from './IntroCard';

/** A keypad row whose two wheels do not list the same number of letters. */
const MIXED: OdometerLevel = {
  id: 'test-mixed',
  title: 't',
  objective: 'o',
  lesson: 'l',
  slots: [
    { label: 'digit 6', menu: ['m', 'n', 'o'] },
    { label: 'digit 9', menu: ['w', 'x', 'y', 'z'] },
  ],
  start: 0,
  par: 17,
};

/** The top key the legend's first row advertises, e.g. "1–3" → 3. */
function topKey(level: OdometerLevel, wheel: number): number {
  const label = keyLegend(level, wheel)[0]![0];
  return Number(label.split('–')[1] ?? label);
}

/** A fresh walk with the first candidate set on every wheel before this one. */
function standingOn(level: OdometerLevel, wheel: number): OdometerState {
  let state = createState({ ...level, start: 0 });
  for (let index = 0; index < wheel; index += 1) {
    const result = applyMove(level, state, { kind: 'commit', index: 0 });
    if (!result.ok) throw new Error(`cannot open wheel ${wheel} of ${level.id}`);
    state = result.state;
  }
  return state;
}

describe('key legend', () => {
  it('advertises the open wheel, so every key it names is legal there', () => {
    for (const level of [MIXED, ...LEVELS]) {
      level.slots.forEach((slot, wheel) => {
        const top = topKey(level, wheel);
        expect(top, `${level.id} wheel ${wheel}`).toBe(slot.menu.length);
        // The highest advertised key must not be refused on that wheel: a
        // refused key costs an action, and an extra action costs a star.
        const result = applyMove(level, standingOn(level, wheel), {
          kind: 'commit',
          index: top - 1,
        });
        expect(result.ok, `${level.id} wheel ${wheel} key ${top}`).toBe(true);
      });
    }
  });

  it('names the wheel it is talking about', () => {
    expect(keyLegend(MIXED, 0)[0]![0]).toBe('1–3');
    expect(keyLegend(MIXED, 1)[0]![0]).toBe('1–4');
    expect(keyLegend(MIXED, 1)[0]![1]).toContain('digit 9');
    // A wheel index past the row (the complete state) still names a real wheel.
    expect(keyLegend(MIXED, 9)[0]![0]).toBe('1–4');
  });
});
