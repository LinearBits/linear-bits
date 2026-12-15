import { describe, expect, it } from 'vitest';
import {
  LEVELS,
  LEVEL_IDS,
  applyMove,
  chainOrder,
  createState,
  isComplete,
  nextPointers,
  simulateCanonical,
  type ChainLevel,
  type ChainMove,
} from './chain';

const getLevel = (id: string) => LEVELS.find((level) => level.id === id);

const reverseLevel: ChainLevel = {
  id: 'test-reverse',
  title: 't',
  objective: 'o',
  lesson: 'l',
  mode: 'reverse',
  values: [1, 2, 3],
  par: 12,
};

const cycleLevel: ChainLevel = {
  ...reverseLevel,
  id: 'test-cycle',
  mode: 'cycle',
  values: [1, 2, 3, 4],
  cycleAt: 1,
  par: 99,
};

describe('chain engine', () => {
  it('links a straight list and a looped one', () => {
    expect(nextPointers(reverseLevel)).toEqual([1, 2, null]);
    expect(nextPointers(cycleLevel)).toEqual([1, 2, 3, 1]);
  });

  it('holds the reversal to its four-step order', () => {
    const state = createState(reverseLevel);
    expect(applyMove(reverseLevel, state, 'rewire')).toEqual({
      ok: false,
      reason: 'wrongPhase',
      phase: 'save',
    });
    const saved = applyMove(reverseLevel, state, 'save');
    expect(saved.ok).toBe(true);
    if (!saved.ok || saved.state.mode !== 'reverse') return;
    expect(saved.state.saved).toBe(1);
    expect(saved.state.phase).toBe('rewire');
  });

  it('rejects cycle moves in reverse mode and vice versa', () => {
    expect(applyMove(reverseLevel, createState(reverseLevel), 'slow')).toEqual({
      ok: false,
      reason: 'wrongMode',
    });
    expect(applyMove(cycleLevel, createState(cycleLevel), 'save')).toEqual({
      ok: false,
      reason: 'wrongMode',
    });
  });

  it('refuses a cycle verdict before the pointers meet', () => {
    expect(applyMove(cycleLevel, createState(cycleLevel), 'declareCycle')).toEqual({
      ok: false,
      reason: 'notMet',
    });
    expect(applyMove(cycleLevel, createState(cycleLevel), 'declareNone')).toEqual({
      ok: false,
      reason: 'stillRunning',
    });
  });

  it('reverses the whole list through the canonical loop', () => {
    const run = simulateCanonical(reverseLevel);
    expect(isComplete(run.state)).toBe(true);
    expect(run.actions).toBe(reverseLevel.values.length * 4);
    expect(chainOrder(reverseLevel, run.state).map((index) => reverseLevel.values[index])).toEqual([
      3, 2, 1,
    ]);
  });

  it('catches a cycle and proves a straight list ends', () => {
    const looped = simulateCanonical(cycleLevel);
    expect(looped.state.mode === 'cycle' && looped.state.verdict).toBe('cycle');
    const straight = simulateCanonical({ ...cycleLevel, cycleAt: null });
    expect(straight.state.mode === 'cycle' && straight.state.verdict).toBe('none');
  });

  it.each(LEVELS.map((lv) => [lv.id, lv] as const))(
    '%s: the canonical run settles at par',
    (_id, lv) => {
      const run = simulateCanonical(lv);
      expect(run.actions).toBe(lv.par);
      expect(isComplete(run.state)).toBe(true);
      if (lv.mode === 'reverse') {
        expect(chainOrder(lv, run.state).map((index) => lv.values[index])).toEqual(
          [...lv.values].reverse(),
        );
      } else {
        expect(run.state.mode === 'cycle' && run.state.verdict).toBe(
          lv.cycleAt == null ? 'none' : 'cycle',
        );
      }
    },
  );

  it('never accepts a move once the level is decided', () => {
    const run = simulateCanonical(reverseLevel);
    for (const move of ['save', 'rewire', 'movePrev', 'moveCurr'] as ChainMove[]) {
      expect(applyMove(reverseLevel, run.state, move)).toEqual({ ok: false, reason: 'decided' });
    }
  });

  it('exposes level ids and neighbours', () => {
    expect(LEVEL_IDS).toEqual(LEVELS.map((lv) => lv.id));
    expect(getLevel('ch-01')?.mode).toBe('reverse');
  });
});
