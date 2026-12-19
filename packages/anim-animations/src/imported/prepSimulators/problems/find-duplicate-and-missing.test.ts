import { describe, expect, it } from 'vitest';
import { actualChipRole, expectedChipRole, record } from './find-duplicate-and-missing';

function last<T>(items: readonly T[]): T | undefined {
  return items[items.length - 1];
}

function ofType(frames: ReturnType<typeof record>, type: string) {
  return frames.filter((frame) => frame.move.type === type);
}

describe('find duplicate and missing', () => {
  it('walks every loop for [1, 2, 2, 4] and lands on dup 2, miss 3', () => {
    const frames = record({ nums: [1, 2, 2, 4] });
    const range = ofType(frames, 'XOR_RANGE');
    const nums = ofType(frames, 'XOR_NUMS');
    const bucketRange = ofType(frames, 'BUCKET_RANGE');
    const bucketNums = ofType(frames, 'BUCKET_NUMS');
    const scan = ofType(frames, 'SCAN');

    expect(range).toHaveLength(4);
    expect(nums).toHaveLength(4);
    expect(bucketRange).toHaveLength(4);
    expect(bucketNums).toHaveLength(4);
    expect(scan).toHaveLength(4);
    expect(range.map((frame) => frame.state.xorAll)).toEqual([1, 3, 0, 4]);
    expect(expectedChipRole(range[0]!.state, 1)).toBe('seek');
    expect(expectedChipRole(range[0]!.state, 2)).toBe('plain');

    expect(nums[0]!.state.hole).toBeNull();
    expect(expectedChipRole(nums[0]!.state, 1)).toBe('gone');
    expect(actualChipRole(nums[0]!.state, 0)).toBe('seek');
    expect(actualChipRole(nums[1]!.state, 1)).toBe('seek');
    expect(actualChipRole(nums[2]!.state, 2)).toBe('seek');

    const cancel = nums[3]!;
    expect(cancel.move.caption).toContain('2 XOR 3 = 1');
    expect(cancel.state.extra).toBe(2);
    expect(cancel.state.hole).toBe(3);
    expect(cancel.state.xorAll).toBe(1);
    expect(expectedChipRole(cancel.state, 1)).toBe('gone');
    expect(expectedChipRole(cancel.state, 2)).toBe('gone');
    expect(expectedChipRole(cancel.state, 3)).toBe('hole');
    expect(expectedChipRole(cancel.state, 4)).toBe('gone');
    expect(actualChipRole(cancel.state, 0)).toBe('gone');
    expect(actualChipRole(cancel.state, 1)).toBe('gone');
    expect(actualChipRole(cancel.state, 2)).toBe('extra');
    expect(actualChipRole(cancel.state, 3)).toBe('seek');

    const bit = ofType(frames, 'RIGHT_BIT')[0]!;
    expect(bit.move.caption).toContain('2 is even and 3 is odd');

    expect(
      bucketRange.some(
        (frame) =>
          frame.move.caption.includes('bucket X') && !frame.move.caption.includes('bucket Y'),
      ),
    ).toBe(true);
    expect(
      bucketRange.some(
        (frame) =>
          frame.move.caption.includes('bucket Y') && !frame.move.caption.includes('bucket X'),
      ),
    ).toBe(true);
    expect(bucketRange[0]!.state.x).toBe(1);
    expect(bucketRange[0]!.state.routedExpect).toBe(1);
    expect(last(bucketNums)!.state.x).toBe(3);
    expect(last(bucketNums)!.state.y).toBe(2);

    const decide = ofType(frames, 'DECIDE')[0]!;
    expect(decide.move.caption).toContain('never occurs');
    expect(decide.move.caption).not.toContain('occurs in the array');

    const done = last(frames)!;
    expect(done.move.type).toBe('DONE');
    expect(done.move.caption).toMatch(/^Answer: 2 is the duplicate and 3 is the missing value/);
    expect(done.state.dup).toBe(2);
    expect(done.state.missing).toBe(3);
    expect(actualChipRole(done.state, 1)).toBe('dup');
    expect(actualChipRole(done.state, 2)).toBe('dup');
    expect(expectedChipRole(done.state, 3)).toBe('miss');
  });

  it('finds dup 4 and miss 3 when the duplicate is the clear-bit bucket', () => {
    const frames = record({ nums: [1, 2, 4, 4, 5] });
    expect(ofType(frames, 'XOR_RANGE')).toHaveLength(5);
    expect(ofType(frames, 'XOR_NUMS')).toHaveLength(5);
    expect(ofType(frames, 'SCAN')).toHaveLength(5);
    const cancel = last(ofType(frames, 'XOR_NUMS'))!;
    expect(cancel.move.caption).toContain('4 XOR 3 = 7');
    const done = last(frames)!;
    expect(done.state.dup).toBe(4);
    expect(done.state.missing).toBe(3);
    expect(done.state.x).toBe(3);
    expect(done.state.y).toBe(4);
    expect(ofType(frames, 'DECIDE')[0]?.move.caption).toContain('never occurs');
  });

  it('stops the scan when the unsorted array already holds the set-bit value', () => {
    const frames = record({ nums: [3, 5, 1, 3, 2] });
    const scan = ofType(frames, 'SCAN');
    expect(ofType(frames, 'XOR_RANGE')).toHaveLength(5);
    expect(scan).toHaveLength(1);
    expect(scan[0]!.state.phase).toBe('decide');
    expect(scan[0]!.state.dup).toBeNull();
    expect(actualChipRole(scan[0]!.state, 0)).toBe('seek');
    const decide = ofType(frames, 'DECIDE')[0]!;
    expect(decide.move.caption).toContain('occurs in the array');
    expect(decide.move.caption).not.toContain('never occurs');
    const done = last(frames)!;
    expect(done.state.dup).toBe(3);
    expect(done.state.missing).toBe(4);
    expect(done.state.xorAll).toBe(7);
    expect(done.move.caption).toMatch(/^Answer: 3 is the duplicate and 4 is the missing value/);
  });
});
