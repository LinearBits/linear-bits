import { describe, expect, it } from 'vitest';
import { record } from './jump-game';

function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

function ofType(frames: ReturnType<typeof record>, type: string) {
  return frames.filter((frame) => frame.move.type === type);
}

describe('jump game', () => {
  it('stretches reach across [2, 3, 1, 1, 4] one index at a time', () => {
    const frames = record({ nums: [2, 3, 1, 1, 4] });
    expect(frames.map((frame) => frame.move.type)).toEqual([
      'INIT',
      'SCAN',
      'EXTEND',
      'SCAN',
      'EXTEND',
      'SCAN',
      'KEEP',
      'SCAN',
      'KEEP',
      'SCAN',
      'EXTEND',
      'DONE',
    ]);

    const scans = ofType(frames, 'SCAN');
    expect(scans.map((frame) => frame.state.i)).toEqual([0, 1, 2, 3, 4]);
    expect(scans[1]!.state.fromI).toBe(0);
    expect(scans[1]!.state.candidate).toBe(4);
    expect(scans[1]!.move.caption).toContain('Index 1 is reachable');

    const stretches = ofType(frames, 'EXTEND');
    expect(stretches.map((frame) => frame.state.reach)).toEqual([2, 4, 8]);
    expect(stretches[1]!.state.prevReach).toBe(2);
    expect(stretches[1]!.state.fromI).toBe(1);
    expect(stretches[1]!.move.caption).toContain('covers the last index 4');

    const kept = ofType(frames, 'KEEP');
    expect(kept.map((frame) => frame.state.candidate)).toEqual([3, 4]);
    expect(kept[0]!.move.caption).toContain('does not beat the current reach 4');

    const done = last(frames)!;
    expect(done.state.result).toBe(true);
    expect(done.state.i).toBe(4);
    expect(done.state.reach).toBe(8);
    expect(done.move.caption).toContain('Return true');
  });

  it('stops in front of the zero on [3, 2, 1, 0, 4]', () => {
    const frames = record({ nums: [3, 2, 1, 0, 4] });
    expect(ofType(frames, 'SCAN').map((frame) => frame.state.i)).toEqual([0, 1, 2, 3]);
    const done = last(frames)!;
    expect(done.state.result).toBe(false);
    expect(done.state.reach).toBe(3);
    expect(done.state.i).toBe(4);
    expect(done.state.fromI).toBe(3);
    expect(done.move.caption).toContain('return false');
    expect(done.move.caption).toContain('a 0 trapped us');
  });

  it('reaches the end from index 1 on [2, 3, 0, 1, 4]', () => {
    const frames = record({ nums: [2, 3, 0, 1, 4] });
    const fromOne = ofType(frames, 'EXTEND').find((frame) => frame.state.i === 1)!;
    expect(fromOne.state.prevReach).toBe(2);
    expect(fromOne.state.reach).toBe(4);
    expect(fromOne.state.candidate).toBe(4);
    expect(last(frames)?.state.result).toBe(true);
  });
});
