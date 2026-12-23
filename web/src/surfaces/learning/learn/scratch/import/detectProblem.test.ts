import { beforeAll, describe, it, expect } from 'vitest';
import { detectProblem, preloadPublishedStatementMetadata } from './detectProblem';

describe('detectProblem', () => {
  let statements: Awaited<ReturnType<typeof preloadPublishedStatementMetadata>>;
  beforeAll(async () => {
    statements = await preloadPublishedStatementMetadata();
  });

  it('detects Two Sum from function name and parameter signatures', () => {
    const code = `
function twoSum(nums: number[], target: number): number[] {
  const map = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const diff = target - nums[i];
    if (map.has(diff)) return [map.get(diff)!, i];
    map.set(nums[i], i);
  }
  return [];
}
`;
    const result = detectProblem(code);
    expect(result.primaryMatch).not.toBeNull();
    expect(result.primaryMatch?.id).toBe('prep-arrays-two-sum');
    expect(result.primaryMatch?.confidence).toBeGreaterThanOrEqual(85);
    expect(result.detectedMethodName).toBe('twoSum');
  });

  it('keeps the sorted Two Sum II for a two-pointer numbers signature', () => {
    const code = `
def twoSumSorted(numbers, target):
    left, right = 0, len(numbers) - 1
    while left < right:
        total = numbers[left] + numbers[right]
        if total == target:
            return [left + 1, right + 1]
        if total < target:
            left += 1
        else:
            right -= 1
`;
    expect(detectProblem(code).primaryMatch?.id).toBe('two-sum-sorted');
  });

  it('detects problem from a problem-page URL in comments with high confidence', () => {
    const code = `
// https://example.com/problems/trapping-rain-water/
class Solution {
    public int trap(int[] height) {
        return 0;
    }
}
`;
    const result = detectProblem(code);
    expect(result.primaryMatch?.id).toBe('trapping-rain-water');
    expect(result.primaryMatch?.confidence).toBeGreaterThanOrEqual(95);
    expect(result.primaryMatch?.source).toBe('url');
  });

  it('matches a published catalog title without bundling its problem brief', () => {
    const code = '// https://code.example.org/problems/find-year-with-most-population/';
    const result = detectProblem(code, statements);
    expect(result.primaryMatch?.id).toBe('prep-hash-maps-find-year-with-most-population');
    expect(result.primaryMatch?.title).toBe('Find Year With Most Population');
    expect(result.primaryMatch?.summary).toBe('Published catalog problem');
  });

  it('detects LRUCache design class', () => {
    const code = `
class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.cache = new Map();
  }
  get(key) {
    if (!this.cache.has(key)) return -1;
    const val = this.cache.get(key);
    this.cache.delete(key);
    this.cache.set(key, val);
    return val;
  }
  put(key, value) {
    if (this.cache.has(key)) this.cache.delete(key);
    this.cache.set(key, value);
    if (this.cache.size > this.capacity) {
      this.cache.delete(this.cache.keys().next().value);
    }
  }
}
`;
    const result = detectProblem(code);
    expect(result.primaryMatch?.id).toBe('lru-cache-core');
    expect(result.isDesignClass).toBe(true);
    expect(result.detectedClassName).toBe('LRUCache');
  });

  it('detects Course Schedule from canFinish Python signature', () => {
    const code = `
class Solution:
    def canFinish(self, numCourses: int, prerequisites: list[list[int]]) -> bool:
        return True
`;
    const result = detectProblem(code);
    expect(result.primaryMatch?.id).toBe('topological-sort');
    expect(result.primaryMatch?.title).toBe('Course Schedule');
  });

  it('detects Valid Palindrome from comment header', () => {
    const code = `
// 125. Valid Palindrome
function isPalindrome(s: string): boolean {
  const clean = s.toLowerCase().replace(/[^a-z0-9]/g, '');
  return clean === clean.split('').reverse().join('');
}
`;
    const result = detectProblem(code);
    expect(result.primaryMatch?.id).toBe('valid-palindrome-core');
    expect(result.primaryMatch?.title).toBe('Valid Palindrome');
  });

  it('names a function expression by its binding, not the keyword', () => {
    const result = detectProblem(
      'const twoSum = function (nums, target) {\n  try { run(); } catch (err) {}\n  return [];\n};',
    );
    expect(result.detectedMethodName).toBe('twoSum');
    expect(result.rawParams).toEqual(['nums', 'target']);
    expect(result.primaryMatch?.id).toBe('prep-arrays-two-sum');
  });

  it('does not match a catalog problem from a one-letter helper name', () => {
    for (const name of ['f', 'a', 'dfs']) {
      const result = detectProblem(`function ${name}(x) {\n  return x;\n}`);
      expect(result.primaryMatch).toBeNull();
    }
  });

  it('handles empty code safely', () => {
    const result = detectProblem('');
    expect(result.primaryMatch).toBeNull();
    expect(result.rankedMatches).toEqual([]);
  });
});

describe('paramNames', () => {
  it('keeps bare names from Java, TS, and generic parameter lists', async () => {
    const { paramNames } = await import('./detectProblem');
    expect(paramNames('int[] nums, int target')).toEqual(['nums', 'target']);
    expect(paramNames('final Map<String, Integer> counts, String... words')).toEqual([
      'counts',
      'words',
    ]);
    expect(paramNames('nums: number[], target = 3')).toEqual(['nums', 'target']);
  });
});
