import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_IDS, createState, applyNeedleMove, computeHash, isDone } from './needle';

describe('needle engine', () => {
  it('has 5 distinct level IDs matching LEVEL_IDS', () => {
    expect(LEVELS.length).toBe(5);
    expect(LEVELS.map((l) => l.id)).toEqual([...LEVEL_IDS]);
  });

  it('correctly computes rolling hash matches', () => {
    const level = LEVELS[0]!; // text '31415926', pattern '26'
    let state = createState(level);

    // Initial window '31'
    expect(state.windowIndex).toBe(0);
    expect(state.patternHash).toBe(computeHash('26'));
    expect(state.windowHash).toBe(computeHash('31'));

    // Trying to verify mismatch hash should be rejected
    const badVerify = applyNeedleMove(state, level, 'verify');
    expect(badVerify.ok).toBe(false);

    // Slide 6 times to reach index 6 ('26')
    for (let i = 0; i < 6; i++) {
      const slideRes = applyNeedleMove(state, level, 'slide');
      expect(slideRes.ok).toBe(true);
      state = slideRes.nextState;
      const expectedSlice = level.text.slice(state.windowIndex, state.windowIndex + 2);
      expect(state.windowHash).toBe(computeHash(expectedSlice));
    }

    expect(state.windowIndex).toBe(6);
    expect(state.windowHash).toBe(state.patternHash);

    // Verify match!
    const verifyRes = applyNeedleMove(state, level, 'verify');
    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.isMatch).toBe(true);
    expect(isDone(verifyRes.nextState)).toBe(true);
  });

  it('refuses to slide past a hash match until it is verified', () => {
    const level = LEVELS[1]!; // 'ABRACADABRA', pattern 'CAD' at index 4
    let state = createState(level);
    while (state.windowHash !== state.patternHash) {
      state = applyNeedleMove(state, level, 'slide').nextState;
    }
    const skip = applyNeedleMove(state, level, 'slide');
    expect(skip.ok).toBe(false);
    expect(skip.nextState).toBe(state);
    expect(applyNeedleMove(state, level, 'verify').ok).toBe(true);
  });

  it('makes level 3 reject a modulo collision before finding the needle', () => {
    const level = LEVELS[2]!;
    let state = createState(level);
    expect(level.text.slice(0, level.pattern.length)).not.toBe(level.pattern);
    expect(state.windowHash).toBe(state.patternHash);
    expect(computeHash('98')).toBe(1);
    expect(computeHash('01')).toBe(1);
    expect(applyNeedleMove(state, level, 'slide').ok).toBe(false);

    const collision = applyNeedleMove(state, level, 'verify');
    expect(collision.ok).toBe(true);
    expect(collision.isCollision).toBe(true);
    expect(isDone(collision.nextState)).toBe(false);
    state = collision.nextState;

    for (let i = 0; i < 2; i++) {
      const slide = applyNeedleMove(state, level, 'slide');
      expect(slide.ok).toBe(true);
      state = slide.nextState;
    }

    expect(state.windowIndex).toBe(2);
    expect(level.text.slice(state.windowIndex, state.windowIndex + level.pattern.length)).toBe(
      level.pattern,
    );
    expect(state.windowHash).toBe(state.patternHash);
    const match = applyNeedleMove(state, level, 'verify');
    expect(match.isMatch).toBe(true);
    expect(isDone(match.nextState)).toBe(true);
    expect(level.par).toBe(4);
  });

  it('solves all 5 levels to exact par', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      let actions = 0;
      while (!state.done) {
        if (state.windowHash === state.patternHash) {
          const res = applyNeedleMove(state, level, 'verify');
          expect(res.ok).toBe(true);
          actions++;
          state = res.nextState;
          if (res.isCollision) {
            // If collision, continue sliding
            const slideRes = applyNeedleMove(state, level, 'slide');
            actions++;
            state = slideRes.nextState;
          }
        } else {
          const res = applyNeedleMove(state, level, 'slide');
          expect(res.ok).toBe(true);
          actions++;
          state = res.nextState;
        }
      }
      expect(actions, level.id).toBe(level.par);
    }
  });
});
