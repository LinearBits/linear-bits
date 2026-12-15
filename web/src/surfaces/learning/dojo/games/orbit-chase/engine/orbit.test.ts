import { describe, expect, it } from 'vitest';
import { LEVELS, LEVEL_IDS, createState, advanceOrbit, isDone, type OrbitLevel } from './orbit';

describe('orbit engine', () => {
  it('has 5 distinct level IDs matching LEVEL_IDS', () => {
    expect(LEVELS.length).toBe(5);
    expect(LEVELS.map((l) => l.id)).toEqual([...LEVEL_IDS]);
  });

  it('runs Level 1 through Phase 1 rendezvous and Phase 2 locate to par', () => {
    const level = LEVELS[0]!;
    let state = createState(level);

    // Step 1: rendezvous
    let res = advanceOrbit(state, level);
    expect(res.ok).toBe(true);
    expect(res.nextState.slow).toBe(1);
    expect(res.nextState.fast).toBe(2);
    state = res.nextState;

    // Step 2
    res = advanceOrbit(state, level);
    expect(res.ok).toBe(true);
    expect(res.nextState.slow).toBe(2);
    expect(res.nextState.fast).toBe(1);
    state = res.nextState;

    // Step 3: Rendezvous reached!
    res = advanceOrbit(state, level);
    expect(res.ok).toBe(true);
    expect(res.phaseChanged).toBe(true);
    expect(res.nextState.phase).toBe('locate');
    expect(res.nextState.rendezvousNode).toBe(3);
    expect(res.nextState.slow).toBe(0); // slow reset to head
    expect(res.nextState.fast).toBe(3);
    state = res.nextState;

    // Step 4: Locate entrance at 1!
    res = advanceOrbit(state, level);
    expect(res.ok).toBe(true);
    expect(res.phaseChanged).toBe(true);
    expect(res.nextState.phase).toBe('done');
    expect(res.nextState.cycleEntrance).toBe(level.cycleStart);
    expect(isDone(res.nextState)).toBe(true);
    expect(res.nextState.stepCount).toBe(level.par);
  });

  it('locates the entrance at the head when the cycle has no stem', () => {
    const level: OrbitLevel = {
      ...LEVELS[0]!,
      id: 'oc-stem-0',
      nodes: [
        { id: 0, label: 'Head (0)', next: 1 },
        { id: 1, label: 'Node 1', next: 2 },
        { id: 2, label: 'Node 2', next: 0 },
      ],
      cycleStart: 0,
    };
    let state = createState(level);
    let res = advanceOrbit(state, level);
    while (res.nextState.phase === 'rendezvous') res = advanceOrbit(res.nextState, level);
    expect(res.nextState.phase).toBe('locate');
    expect(res.nextState.rendezvousNode).toBe(0);
    state = res.nextState;

    res = advanceOrbit(state, level);
    expect(res.phaseChanged).toBe(true);
    expect(res.nextState.done).toBe(true);
    expect(res.nextState.cycleEntrance).toBe(0);
    expect(res.nextState.stepCount).toBe(state.stepCount + 1);
  });

  it('runs all 5 levels to exact par', () => {
    for (const level of LEVELS) {
      let state = createState(level);
      while (!state.done) {
        const res = advanceOrbit(state, level);
        expect(res.ok).toBe(true);
        state = res.nextState;
      }
      expect(state.cycleEntrance).toBe(level.cycleStart);
      expect(state.stepCount, level.id).toBe(level.par);
    }
  });
});
