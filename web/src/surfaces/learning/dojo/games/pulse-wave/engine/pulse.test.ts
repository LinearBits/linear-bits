import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_IDS, createState, applyMove, isDone } from './pulse';

describe('pulse engine', () => {
  it('has 5 distinct level IDs matching LEVEL_IDS', () => {
    expect(LEVELS.length).toBe(5);
    expect(LEVELS.map((l) => l.id)).toEqual([...LEVEL_IDS]);
  });

  it('correctly initializes state for level 1', () => {
    const level = LEVELS[0]!;
    const state = createState(level);
    expect(state.index).toBe(0);
    expect(state.currentSum).toBe(2);
    expect(state.bestSum).toBe(2);
    expect(state.done).toBe(false);
  });

  it('enforces Kadane invariant on extend vs reset', () => {
    const level = LEVELS[0]!; // [2, 3, -1, 4]
    const s0 = createState(level);

    // Prev sum is 2 (> 0). Resetting is invalid.
    const resBad = applyMove(s0, level, 'reset');
    expect(resBad.ok).toBe(false);
    expect(resBad.reason).toContain('strictly better');

    // Extending is valid: 2 + 3 = 5
    const res1 = applyMove(s0, level, 'extend');
    expect(res1.ok).toBe(true);
    expect(res1.nextState.currentSum).toBe(5);
    expect(res1.nextState.bestSum).toBe(5);
    expect(res1.isNewBest).toBe(true);
  });

  it('solves classic level 3 perfectly with Kadane moves', () => {
    const level = LEVELS[2]!; // [-2, 1, -3, 4, -1, 2, 1, -5, 4]
    let state = createState(level); // index 0, val -2, sum -2

    // index 1: val 1. prevSum is -2 (< 0). Must reset!
    const step1 = applyMove(state, level, 'reset');
    expect(step1.ok).toBe(true);
    state = step1.nextState;
    expect(state.currentSum).toBe(1);

    // index 2: val -3. prevSum is 1 (> 0). Must extend!
    const step2 = applyMove(state, level, 'extend');
    expect(step2.ok).toBe(true);
    state = step2.nextState;
    expect(state.currentSum).toBe(-2);

    // index 3: val 4. prevSum is -2. Must reset!
    const step3 = applyMove(state, level, 'reset');
    expect(step3.ok).toBe(true);
    state = step3.nextState;
    expect(state.currentSum).toBe(4);
    expect(state.bestSum).toBe(4);

    // index 4: val -1. prevSum is 4. Must extend!
    const step4 = applyMove(state, level, 'extend');
    expect(step4.ok).toBe(true);
    state = step4.nextState;
    expect(state.currentSum).toBe(3);

    // index 5: val 2. prevSum is 3. Must extend!
    const step5 = applyMove(state, level, 'extend');
    expect(step5.ok).toBe(true);
    state = step5.nextState;
    expect(state.currentSum).toBe(5);

    // index 6: val 1. prevSum is 5. Must extend!
    const step6 = applyMove(state, level, 'extend');
    expect(step6.ok).toBe(true);
    state = step6.nextState;
    expect(state.currentSum).toBe(6);
    expect(state.bestSum).toBe(6);

    // index 7: val -5. prevSum is 6. Must extend!
    const step7 = applyMove(state, level, 'extend');
    expect(step7.ok).toBe(true);
    state = step7.nextState;
    expect(state.currentSum).toBe(1);

    // index 8: val 4. prevSum is 1. Must extend!
    const step8 = applyMove(state, level, 'extend');
    expect(step8.ok).toBe(true);
    state = step8.nextState;
    expect(state.currentSum).toBe(5);
    expect(state.bestSum).toBe(6);
    expect(isDone(state, level)).toBe(true);
  });
});
