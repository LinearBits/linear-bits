import { describe, expect, it } from 'vitest';
import { roomCodeCuesFor } from './roomCodeCues';

const source = `func twoSum(numbers []int, target int) []int {
  lo, hi := 0, len(numbers)-1
  for lo < hi {
    sum := numbers[lo] + numbers[hi]
    switch {
    case sum == target:
      return []int{lo + 1, hi + 1}
    case sum < target:
      lo++
    default:
      hi--
    }
  }
  return nil
}`;

describe('wooden rod room code cues', () => {
  it('pairs each two-pointer code step with the wooden rod art while preserving the prior room', () => {
    const rodCues = [
      ...roomCodeCuesFor(
        'two-sum-sorted',
        'problem-alternate-wooden-rods-v2-2026-10-25',
        source,
      ).values(),
    ];
    expect(rodCues).toHaveLength(7);
    expect(rodCues.map(({ step }) => step)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(rodCues.map(({ title }) => title)).toEqual([
      'Opposing jaws · sorted rods',
      'Uncrossed jaws · loop',
      'Length channel · sum',
      'Flush join · equality',
      'Brass plates · return',
      'One-unit gap · left moves',
      'Overhang · right moves',
    ]);
    expect(rodCues.every(({ art }) => art.asset.startsWith('two-sum-sorted-wooden-rods-'))).toBe(
      true,
    );

    const priorCues = [
      ...roomCodeCuesFor('two-sum-sorted', 'problem-alternate-visual-cue-edit-1', source).values(),
    ];
    expect(priorCues).toHaveLength(7);
    expect(priorCues[0]?.title).not.toBe(rodCues[0]?.title);
  });
});
