import { describe, expect, it } from 'vitest';
import type { ToolContext } from '../toolkitStore';
import {
  calibrationSpread,
  initialCalibrationState,
  reclaimCalibration,
  reduceCalibration,
} from './calibrationLogic';

const host: ToolContext = { fromId: 'h', fromName: 'Host', role: 'host', now: 1 };
const ada: ToolContext = { fromId: 'a', fromName: 'Ada', role: 'player', now: 2 };

describe('calibrationLogic', () => {
  it('collects one entry per interviewer and computes the spread', () => {
    let state = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 82, label: 'Leaning Hire', templateId: 'balanced' },
      ada,
    );
    state = reduceCalibration(
      state,
      { type: 'submit', pct: 140, label: 'Strong Hire', templateId: 'balanced' },
      host,
    );
    expect(state.entries.h!.pct).toBe(100);
    expect(calibrationSpread(state)).toEqual({
      count: 2,
      min: 82,
      max: 100,
      avg: 91,
      spread: 18,
      agreement: 'close',
    });
    state = reduceCalibration(state, { type: 'withdraw' }, ada);
    expect(calibrationSpread(state)?.agreement).toBe('aligned');
  });

  it('only the host reveals or clears', () => {
    let state = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 50, label: 'x', templateId: 't' },
      ada,
    );
    expect(reduceCalibration(state, { type: 'setRevealed', revealed: true }, ada).revealed).toBe(
      false,
    );
    state = reduceCalibration(state, { type: 'setRevealed', revealed: true }, host);
    expect(state.revealed).toBe(true);
    expect(reduceCalibration(state, { type: 'clear' }, ada)).toBe(state);
    expect(reduceCalibration(state, { type: 'clear' }, host)).toEqual(initialCalibrationState());
    expect(calibrationSpread(initialCalibrationState())).toBeNull();
  });

  it('freezes entries while the spread is revealed', () => {
    let state = reduceCalibration(
      initialCalibrationState(),
      { type: 'submit', pct: 50, label: 'x', templateId: 't' },
      host,
    );
    state = reduceCalibration(state, { type: 'setRevealed', revealed: true }, host);
    const late = { type: 'submit', pct: 52, label: 'x', templateId: 't' } as const;
    expect(reduceCalibration(state, late, ada)).toBe(state);
    expect(reduceCalibration(state, { type: 'withdraw' }, host)).toBe(state);
    state = reduceCalibration(state, { type: 'setRevealed', revealed: false }, host);
    expect(reduceCalibration(state, late, ada).entries.a?.pct).toBe(52);
  });

  it('a host taking over an unrevealed round holds unknown scores, not zeros', () => {
    // What the room was shown: who submitted, scores blanked.
    const shells = {
      entries: {
        a: { name: 'Ada', pct: 0, label: '', templateId: '', at: 1 },
        b: { name: 'Bo', pct: 0, label: '', templateId: '', at: 1 },
      },
      revealed: false,
    };
    let state = reclaimCalibration(shells);
    expect(Object.values(state.entries).every((entry) => entry.withheld)).toBe(true);
    expect(calibrationSpread(state)).toBeNull();
    // Ada submits again: her score counts, Bo's unknown one does not drag it to 0.
    state = reduceCalibration(
      state,
      { type: 'submit', pct: 80, label: 'Hire', templateId: 'balanced' },
      ada,
    );
    expect(state.entries.a?.withheld).toBeUndefined();
    expect(calibrationSpread(state)).toMatchObject({ count: 1, min: 80, max: 80, avg: 80 });
    // A revealed round reached the room in full and is kept as it is.
    const revealed = { ...shells, revealed: true };
    expect(reclaimCalibration(revealed)).toBe(revealed);
  });
});
