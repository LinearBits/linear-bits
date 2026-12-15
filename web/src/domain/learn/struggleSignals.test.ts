import { describe, expect, it } from 'vitest';
import {
  detectStruggle,
  FAILURE_HARD_THRESHOLD,
  FAILURE_NUDGE_THRESHOLD,
  IDLE_NUDGE_MS,
  MAX_HINT_LEVEL,
  NO_STRUGGLE,
  type StruggleInput,
} from './struggleSignals';

const base: StruggleInput = {
  hintLevelReached: 0,
  consecutiveFailures: 0,
  idleMs: 0,
  timeOnTaskMs: 0,
};

describe('detectStruggle', () => {
  it('reports no struggle for a fresh, active attempt', () => {
    expect(detectStruggle(base)).toEqual(NO_STRUGGLE);
  });

  it('offers a hint after two consecutive failures', () => {
    const signal = detectStruggle({ ...base, consecutiveFailures: FAILURE_NUDGE_THRESHOLD });
    expect(signal.struggling).toBe(true);
    expect(signal.intervention).toBe('offer_hint');
    expect(signal.severity).toBe('low');
  });

  it('escalates to high severity after many failures', () => {
    const signal = detectStruggle({ ...base, consecutiveFailures: FAILURE_HARD_THRESHOLD });
    expect(signal.intervention).toBe('offer_hint');
    expect(signal.severity).toBe('high');
  });

  it('suggests a prerequisite once hints are exhausted and failures persist', () => {
    const signal = detectStruggle({
      ...base,
      hintLevelReached: MAX_HINT_LEVEL,
      consecutiveFailures: FAILURE_HARD_THRESHOLD,
    });
    expect(signal.intervention).toBe('suggest_prerequisite');
    expect(signal.severity).toBe('high');
  });

  it('nudges on long idle even with no failures', () => {
    const signal = detectStruggle({ ...base, idleMs: IDLE_NUDGE_MS });
    expect(signal.struggling).toBe(true);
    expect(signal.intervention).toBe('offer_hint');
  });

  it('prioritizes failures over idle', () => {
    const signal = detectStruggle({
      ...base,
      consecutiveFailures: FAILURE_HARD_THRESHOLD,
      idleMs: IDLE_NUDGE_MS,
    });
    expect(signal.severity).toBe('high');
  });

  it('clamps malformed hint levels and negative inputs', () => {
    const signal = detectStruggle({
      hintLevelReached: Number.NaN,
      consecutiveFailures: -5,
      idleMs: -1000,
      timeOnTaskMs: -1,
    });
    expect(signal).toEqual(NO_STRUGGLE);
  });

  it('treats an over-max hint level as fully exhausted', () => {
    const signal = detectStruggle({
      ...base,
      hintLevelReached: 99,
      consecutiveFailures: FAILURE_NUDGE_THRESHOLD,
    });
    expect(signal.intervention).toBe('suggest_prerequisite');
  });
});
