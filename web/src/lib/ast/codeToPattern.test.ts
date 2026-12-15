import { describe, it, expect } from 'vitest';
import { GENERATED_PROBLEM_MEMORY_ROOMS } from '@/content/_generated/problemMemoryRoomIndex';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { MEMORY_DISTRICTS } from '@/lib/memory/memoryLanguage';
import { analyzeCodeSnippet } from './codeToPattern';

describe('codeToPattern', () => {
  it('detects nested loops and recommends Two Pointers / Hash Map', () => {
    const code = `
      for (let i = 0; i < nums.length; i++) {
        for (let j = i + 1; j < nums.length; j++) {
          if (nums[i] + nums[j] === target) return [i, j];
        }
      }
    `;
    const result = analyzeCodeSnippet(code);
    expect(result.patternId).toBe('two-pointers-hash');
    expect(result.currentComplexity).toContain('O(N^2)');
    expect(result.optimizedComplexity).toContain('O(N)');
    // Two Sum II's room as drawn: Leo with the rod rack and caliper, on Array Avenue.
    expect(result.recommendedRoom).toBe('Two Sum II room');
    expect(result.recommendedDistrict).toBe('Array Avenue');
    expect(result.tactileInvariant).toMatch(/^Leo, sorted rod rack \+ brass caliper\./);
    expect(result.tactileInvariant).not.toMatch(/counterweight|Hall of Scales/i);
  });

  it('detects unmemoized recursion and recommends Dynamic Programming', () => {
    const code = `
      function climb(n) {
        if (n <= 1) return 1;
        return climb(n - 1) + climb(n - 2);
      }
    `;
    const result = analyzeCodeSnippet(code);
    expect(result.patternId).toBe('dynamic-programming');
    expect(result.currentComplexity).toContain('O(2^N)');
    expect(result.optimizedComplexity).toContain('O(N)');
    expect(result.recommendedDistrict).toBe('Coordinate Square');
  });

  it('detects monotonic stack patterns', () => {
    const code = `
      const stack = [];
      for (let i = 0; i < temps.length; i++) {
        while (stack.length > 0 && temps[stack[stack.length - 1]] < temps[i]) {
          const prev = stack.pop();
          res[prev] = i - prev;
        }
        stack.push(i);
      }
    `;
    const result = analyzeCodeSnippet(code);
    expect(result.patternId).toBe('monotonic-stack');
    expect(result.recommendedDistrict).toBe('Stack Tower');
    expect(result.recommendedRoom).toBe('Monotonic Stack Tower');
  });

  it('links every detected pattern to a problem that has a memory room', () => {
    const snippets = [
      'for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) {} }',
      'function climb(n) { return climb(n - 1) + climb(n - 2); }',
      'while (stack.length > 0 && stack[stack.length - 1] < x) stack.pop();',
      'slow = slow.next; fast = fast.next.next;',
      'while (queue.length) { const node = queue.shift(); }',
      'const seen = new Map();',
    ];
    const results = snippets.map(analyzeCodeSnippet);
    expect(new Set(results.map((result) => result.patternId)).size).toBe(snippets.length);
    for (const result of results) {
      expect(GENERATED_PROBLEM_MEMORY_ROOMS[result.roomSlug], result.patternId).toBeDefined();
      // Memory House doors are problems; a pattern lesson's room opens as the lesson.
      const kind = authoringCatalog.getItem(result.roomSlug)?.kind;
      expect(kind, result.patternId).toBeDefined();
      expect(kind === 'problem', result.patternId).toBe(!result.roomIsLesson);
      // Every district is one of the registry's cast districts.
      expect(
        MEMORY_DISTRICTS.some((d) => d.district === result.recommendedDistrict),
        result.patternId,
      ).toBe(true);
    }
  });

  it('counts decreasing calls per declared function and ignores calls before the declaration', () => {
    const code = 'f(n-3); function f(n) { g(n-2); f(n-1); } function g(n) { g(n-1); }';
    expect(analyzeCodeSnippet(code).patternId).not.toBe('dynamic-programming');
    expect(analyzeCodeSnippet(code + ' f(n-2);').patternId).toBe('dynamic-programming');
  });

  it('stays linear-time on pathological repetitive inputs without ReDoS', () => {
    const evil = 'function fib(n) { fib(n - 1) '.repeat(600);
    const start = performance.now();
    const res = analyzeCodeSnippet(evil);
    expect(performance.now() - start).toBeLessThan(100);
    expect(res.patternId).toBe('dynamic-programming');

    const nonMatching = 'function fib(n) { (a) '.repeat(600);
    const start2 = performance.now();
    analyzeCodeSnippet(nonMatching);
    expect(performance.now() - start2).toBeLessThan(100);
  });
});
