import { describe, expect, it } from 'vitest';
import { twoSumMemoryNotes } from './twoSumMemoryNotes';

const cues = (source: string, itemId = 'prep-arrays-two-sum') =>
  [...twoSumMemoryNotes(itemId, source)]
    .sort(([a], [b]) => a - b)
    .map(([line, note]) => [line, note.cue]);

describe('Two Sum memory notes', () => {
  it('maps the one-pass code to the cabinet, scan, complement, return, and store cues', () => {
    const go = `func twoSum(nums []int, target int) []int {
\tseen := map[int]int{}
\tfor i, v := range nums {
\t\tif j, ok := seen[target-v]; ok {
\t\t\treturn []int{j, i}
\t\t}
\t\tseen[v] = i
\t}
\treturn nil
}`;
    expect(cues(go)).toEqual([
      [1, 'cabinet'],
      [2, 'aisle'],
      [3, 'lookup'],
      [4, 'answer'],
      [6, 'hang'],
    ]);

    const python = `seen = {}
for i, v in enumerate(nums):
    if target - v in seen:
        return [seen[target - v], i]
    seen[v] = i`;
    expect(cues(python)).toEqual([
      [0, 'cabinet'],
      [1, 'aisle'],
      [2, 'lookup'],
      [3, 'answer'],
      [4, 'hang'],
    ]);
  });

  it('keeps the brute-force outer and inner trials separate from the hash-map cue', () => {
    const brute = `func twoSum(nums []int, target int) []int {
\tfor left := 0; left < len(nums); left++ {
\t\tfor right := left + 1; right < len(nums); right++ {
\t\t\tif nums[left]+nums[right] == target {
\t\t\t\treturn []int{left, right}
\t\t\t}
\t\t}
\t}
\treturn nil
}`;
    expect(cues(brute)).toEqual([
      [1, 'outer-trial'],
      [2, 'inner-trial'],
      [3, 'pair-test'],
      [4, 'trial-answer'],
    ]);
    expect(cues(brute, 'another-problem')).toEqual([]);
  });

  it('uses the Java lookup line and its condition without inventing an inner pass', () => {
    const java = `Map<Long, Integer> seen = new HashMap<>();
for (int i = 0; i < nums.length; i++) {
    Integer j = seen.get(target - v);
    if (j != null) {
        return new long[]{j, i};
    }
    seen.put(v, i);
}`;
    expect(cues(java)).toEqual([
      [0, 'cabinet'],
      [1, 'aisle'],
      [2, 'lookup'],
      [3, 'hook-answer'],
      [4, 'answer'],
      [6, 'hang'],
    ]);
  });
});
