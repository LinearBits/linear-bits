import { describe, expect, it } from 'vitest';
import { cycleIndices, record } from './find-duplicate-number';

function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

function ofType(frames: ReturnType<typeof record>, type: string) {
  return frames.filter((frame) => frame.move.type === type);
}

describe('find duplicate number', () => {
  it('detects the cycle on the classic sample', () => {
    expect([...cycleIndices([1, 3, 4, 2, 2])].sort()).toEqual([2, 4]);
  });

  it('moves slow one hop and fast two hops on every race step', () => {
    const frames = record({ nums: [1, 3, 4, 2, 2] });
    const init = frames[0]!;
    expect(init.move.type).toBe('INIT');
    expect(init.state.slow).toBe(1);
    expect(init.state.fast).toBe(3);
    expect(init.state.fromSlow).toBe(0);
    expect(init.state.viaFast).toBe(1);

    const race = ofType(frames, 'STEP1');
    expect(
      race.map((frame) => [
        frame.state.fromSlow,
        frame.state.slow,
        frame.state.fromFast,
        frame.state.viaFast,
        frame.state.fast,
      ]),
    ).toEqual([
      [1, 3, 3, 2, 4],
      [3, 2, 4, 2, 4],
      [2, 4, 4, 2, 4],
    ]);

    const meet = ofType(frames, 'MEET')[0]!;
    expect(meet.state.meetAt).toBe(4);
    expect(meet.state.slow).toBe(4);
    expect(meet.state.fast).toBe(4);

    const reset = ofType(frames, 'RESET')[0]!;
    expect(reset.state.slow).toBe(0);
    expect(reset.state.fromSlow).toBe(4);
    expect(reset.state.fast).toBe(4);

    const entrance = ofType(frames, 'STEP2');
    expect(last(entrance)?.state.slow).toBe(2);
    expect(last(entrance)?.state.fast).toBe(2);

    const done = last(frames)!;
    expect(done.move.type).toBe('FOUND');
    expect(done.state.phase).toBe('done');
    expect(done.state.result).toBe(2);
  });

  it('finds 3 when the first collision is not the entrance', () => {
    const frames = record({ nums: [3, 1, 3, 4, 2] });
    const meet = ofType(frames, 'MEET')[0]!;
    expect(meet.state.meetAt).toBe(2);
    expect(last(frames)?.state.result).toBe(3);
  });

  it('finds 4 when the duplicate is stored three times', () => {
    const frames = record({ nums: [3, 1, 4, 4, 5, 6, 4] });
    expect(last(frames)?.state.result).toBe(4);
    expect(ofType(frames, 'STEP1').length).toBeGreaterThan(0);
    expect(ofType(frames, 'STEP2').length).toBeGreaterThan(0);
  });
});
