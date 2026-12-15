import { describe, expect, it } from 'vitest';
import { record } from './find-majority-element';

function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

function ofType(frames: ReturnType<typeof record>, type: string) {
  return frames.filter((frame) => frame.move.type === type);
}

describe('find majority element', () => {
  it('cancels [2, 2, 1, 1, 1, 2, 2] one value at a time and keeps 2', () => {
    const frames = record({ nums: [2, 2, 1, 1, 1, 2, 2] });
    expect(frames.map((frame) => frame.move.type)).toEqual([
      'INIT',
      'PICK',
      'VOTE_UP',
      'VOTE_UP',
      'VOTE_DOWN',
      'VOTE_DOWN',
      'PICK',
      'VOTE_UP',
      'VOTE_DOWN',
      'PICK',
      'VOTE_UP',
      'DONE',
    ]);

    const firstPick = ofType(frames, 'PICK')[0]!;
    expect(firstPick.state.cand).toBe(2);
    expect(firstPick.state.count).toBe(0);
    expect(firstPick.state.fromI).toBeNull();

    const supported = ofType(frames, 'VOTE_UP')[1]!;
    expect(supported.state.i).toBe(1);
    expect(supported.state.fromI).toBe(0);
    expect(supported.state.count).toBe(2);

    const cancelled = ofType(frames, 'VOTE_DOWN')[1]!;
    expect(cancelled.state.count).toBe(0);
    expect(cancelled.state.cand).toBe(2);
    expect(cancelled.move.caption).toContain('count = 0');

    const adopted = ofType(frames, 'PICK')[1]!;
    expect(adopted.state.cand).toBe(1);
    expect(adopted.state.i).toBe(4);
    expect(adopted.move.caption).toContain('Adopt nums[4] = 1');

    const done = last(frames)!;
    expect(done.state.result).toBe(2);
    expect(done.state.cand).toBe(2);
    expect(done.move.caption).toMatch(/2 is the last one standing/);
  });

  it('finds 3 when the opening pair is later replaced', () => {
    const frames = record({ nums: [3, 3, 4, 2, 3, 3, 3] });
    expect(last(frames)?.state.result).toBe(3);
    expect(ofType(frames, 'VOTE_DOWN').length).toBeGreaterThan(0);
    expect(ofType(frames, 'PICK').length).toBeGreaterThan(1);
  });

  it('changes candidate from 1 to 2 to 5', () => {
    const frames = record({ nums: [1, 1, 5, 5, 2, 5, 5, 5, 3] });
    expect(ofType(frames, 'PICK').map((frame) => frame.state.cand)).toEqual([1, 2, 5]);
    expect(last(frames)?.state.result).toBe(5);
    expect(last(frames)?.state.count).toBe(1);
  });
});
