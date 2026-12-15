import { describe, expect, it } from 'vitest';
import { buildPerfLabProgram, perfLabSupports, type PerfLabBuild } from './index';

const TWO_SUM = { nums: [3, 2, 4], target: 6 };

function expectOk(build: PerfLabBuild) {
  if (!build.ok) throw new Error(`expected ok, got: ${build.reason}`);
  return build;
}

function expectReason(build: PerfLabBuild, pattern: RegExp) {
  expect(build.ok).toBe(false);
  if (!build.ok) expect(build.reason).toMatch(pattern);
}

describe('perfLabSupports', () => {
  it('covers the languages with a lab runtime', () => {
    for (const lang of ['java', 'python', 'py', 'javascript', 'js', 'typescript', 'ts']) {
      expect(perfLabSupports(lang), lang).toBe(true);
    }
    for (const lang of ['go', 'golang', 'cpp', 'rust', '']) {
      expect(perfLabSupports(lang), lang).toBe(false);
    }
  });

  it('explains unsupported languages', () => {
    expectReason(buildPerfLabProgram('func f() {}', 'go', {}), /supports Java, Python/);
  });
});

describe('buildPerfLabProgram — Java', () => {
  const TWO_SUM_JAVA = [
    'import java.util.*;',
    'class Solution {',
    '  public int[] twoSum(int[] nums, int target) {',
    '    Map<Integer, Integer> seen = new HashMap<>();',
    '    for (int i = 0; i < nums.length; i++) {',
    '      if (seen.containsKey(target - nums[i])) return new int[]{seen.get(target - nums[i]), i};',
    '      seen.put(nums[i], i);',
    '    }',
    '    return new int[0];',
    '  }',
    '}',
  ].join('\n');

  it('instruments the entry method and keeps the harness call', () => {
    const build = expectOk(buildPerfLabProgram(TWO_SUM_JAVA, 'java', TWO_SUM, 'two-sum'));
    expect(build.entrypoint).toBe('twoSum');
    expect(build.scaled).toEqual(['nums']);
    expect(build.stdin).toBe('');
    expect(build.source).toContain(
      '{ if (__LbPerf.claim()) __LbPerf.run(new __LbPerfCase(nums, target));',
    );
    expect(build.source).toContain('.twoSum(__runnerArg0, __runnerArg1)');
    expect(build.source).toContain('final class __LbPerfCase implements __LbPerf.Case');
    expect(new TextEncoder().encode(build.source).length).toBeLessThan(48_000);
  });

  it('generates inputs for every supported parameter shape', () => {
    const code = [
      'import java.util.*;',
      'class Solution {',
      '  public long mix(List<Integer> a, String s, int[][] grid, char[][] board, long[] ls,',
      '      double[] ds, String[] words, List<String> names, List<List<Integer>> pairs,',
      '      char[] cs, int k, boolean flag) {',
      '    return a.size() + s.length() + grid.length + board.length + ls.length + ds.length',
      '        + words.length + names.size() + pairs.size() + cs.length + k + (flag ? 1 : 0);',
      '  }',
      '}',
    ].join('\n');
    const input = {
      a: [1, 2, 3],
      s: 'abc',
      grid: [
        [1, 2],
        [3, 4],
      ],
      board: [
        ['a', 'b'],
        ['c', 'd'],
      ],
      ls: [5, 6],
      ds: [0.5, 1.5],
      words: ['eat', 'tea'],
      names: ['x', 'y'],
      pairs: [
        [1, 2],
        [3, 4],
        [5, 6],
      ],
      cs: 'hello',
      k: 2,
      flag: true,
    };
    const build = expectOk(buildPerfLabProgram(code, 'java', input));
    expect(build.scaled).toEqual([
      'a',
      's',
      'grid',
      'board',
      'ls',
      'ds',
      'words',
      'names',
      'pairs',
      'cs',
    ]);
  });

  it('treats a static entry method as a plain call', () => {
    const code = TWO_SUM_JAVA.replace('public int[] twoSum', 'public static int[] twoSum');
    const build = expectOk(buildPerfLabProgram(code, 'java', TWO_SUM));
    expect(build.source).toContain('Solution.twoSum(c0[j], v1)');
    expect(build.source).not.toContain('in[j] = new Solution()');
  });

  it('instruments the overload the harness calls when a helper shares its name', () => {
    const code = [
      'class Solution {',
      '  public long total(int[] nums) { return total(nums, 0); }',
      '  private long total(int[] nums, int from) {',
      '    long s = 0;',
      '    for (int i = from; i < nums.length; i++) s += nums[i];',
      '    return s;',
      '  }',
      '}',
    ].join('\n');
    const build = expectOk(buildPerfLabProgram(code, 'java', { nums: [1, 2, 3] }));
    expect(build.source).toContain(
      'public long total(int[] nums) { if (__LbPerf.claim()) __LbPerf.run(new __LbPerfCase(nums));',
    );
    expect(build.source).toContain('private long total(int[] nums, int from) {\n');
  });

  it('bails on same-arity overloads, generics, varargs and unsupported types', () => {
    expectReason(
      buildPerfLabProgram(
        TWO_SUM_JAVA.replace(
          '  public int[] twoSum',
          '  public int[] twoSum(List<Integer> nums, int target) { return null; }\n  public int[] twoSum',
        ),
        'java',
        TWO_SUM,
      ),
      /overloaded or declared more than once/,
    );
    expectReason(
      buildPerfLabProgram(
        'class Solution {\n  public <T> int count(T[] items, int k) { return items.length; }\n}',
        'java',
        { items: [1, 2], k: 1 },
      ),
      /generic methods/,
    );
    expectReason(
      buildPerfLabProgram(
        'class Solution {\n  public int sum(int... nums) { return nums.length; }\n}',
        'java',
        { nums: [1, 2] },
      ),
      /varargs/,
    );
    expectReason(
      buildPerfLabProgram(
        'class Solution {\n  public int size(Map<String, Integer> counts, int[] nums) { return counts.size(); }\n}',
        'java',
        { counts: { a: 1 }, nums: [1] },
      ),
      /type Map<String, Integer>/,
    );
  });

  it('bails on linked lists and trees', () => {
    const code = [
      'class ListNode { int val; ListNode next; ListNode(int v) { val = v; } }',
      'class Solution {',
      '  public ListNode reverseList(ListNode head) {',
      '    ListNode prev = null;',
      '    while (head != null) { ListNode next = head.next; head.next = prev; prev = head; head = next; }',
      '    return prev;',
      '  }',
      '}',
    ].join('\n');
    expectReason(buildPerfLabProgram(code, 'java', { head: [1, 2, 3] }), /linked lists or trees/);
  });

  it('bails when the receiver needs constructor arguments', () => {
    const code = [
      'class Solution {',
      '  private final int base;',
      '  public Solution(int base) { this.base = base; }',
      '  public int shift(int[] nums) { return nums.length + base; }',
      '}',
    ].join('\n');
    expectReason(
      buildPerfLabProgram(code, 'java', { nums: [1, 2] }),
      /top-level class with a no-argument constructor/,
    );
  });

  it('bails on design problems and custom main programs', () => {
    const lru = [
      'class LRUCache {',
      '  public LRUCache(int capacity) {}',
      '  public int get(int key) { return -1; }',
      '  public void put(int key, int value) {}',
      '}',
    ].join('\n');
    expectReason(
      buildPerfLabProgram(lru, 'java', {
        ops: [
          ['LRUCache', 2],
          ['put', 1, 1],
          ['get', 1],
        ],
      }),
      /single function call/,
    );
    const main =
      'public class Main {\n  public static void main(String[] args) { System.out.println(1); }\n}';
    expectReason(buildPerfLabProgram(main, 'java', { nums: [1] }), /single function call/);
  });

  it('bails when no input grows with n', () => {
    const code = 'class Solution {\n  public int climbStairs(int n) { return n; }\n}';
    expectReason(buildPerfLabProgram(code, 'java', { n: 5 }), /nothing to time/);
  });
});

describe('buildPerfLabProgram — Python', () => {
  const TWO_SUM_PY = [
    'class Solution:',
    '    def twoSum(self, nums: List[int], target: int) -> List[int]:',
    '        """Hash the complements."""',
    '        seen = {}',
    '        for i, v in enumerate(nums):',
    '            if target - v in seen:',
    '                return [seen[target - v], i]',
    '            seen[v] = i',
    '        return []',
    '',
  ].join('\n');

  it('inserts one prologue line at the body indentation, after the docstring', () => {
    const build = expectOk(buildPerfLabProgram(TWO_SUM_PY, 'python', TWO_SUM));
    expect(build.entrypoint).toBe('Solution.twoSum');
    expect(build.scaled).toEqual(['nums']);
    expect(build.source).toContain(
      '        """Hash the complements."""\n        if not globals().get(\'_lbperf_state\', (True,))[0]: _lbperf_state[0] = True; _lbperf_lab(lambda: type(self)(), lambda _lbperf_i, _lbperf_a: _lbperf_i.twoSum(*_lbperf_a), [nums, target])\n        seen = {}',
    );
    expect(build.source).toContain('__runner_result = Solution().twoSum(*__runner_values)');
    expect(new TextEncoder().encode(build.source).length).toBeLessThan(60_000);
  });

  it('calls a module-level function by name', () => {
    const code =
      'def max_sub(nums, k=0):\n    best = 0\n    for x in nums:\n        best = max(best, x)\n    return best\n';
    const build = expectOk(buildPerfLabProgram(code, 'python', { nums: [1, -2, 3] }));
    expect(build.entrypoint).toBe('max_sub');
    expect(build.source).toContain(
      '_lbperf_lab(None, lambda _lbperf_i, _lbperf_a: max_sub(*_lbperf_a), [nums, k])',
    );
  });

  it('bails on shapes it cannot time safely', () => {
    expectReason(
      buildPerfLabProgram('def total(nums): return sum(nums)\n', 'python', { nums: [1] }),
      /indented body on its own lines/,
    );
    expectReason(
      buildPerfLabProgram('def total(*nums):\n    return sum(nums)\n', 'python', { nums: [1] }),
      /\*args/,
    );
    expectReason(
      buildPerfLabProgram(
        'import functools\n@functools.lru_cache(None)\ndef total(nums):\n    return sum(nums)\n',
        'python',
        { nums: [1] },
      ),
      /decorated/,
    );
    expectReason(
      buildPerfLabProgram('async def total(nums):\n    return sum(nums)\n', 'python', {
        nums: [1],
      }),
      /async/,
    );
    expectReason(
      buildPerfLabProgram(
        'def running(nums):\n    total = 0\n    for x in nums:\n        total += x\n        yield total\n',
        'python',
        { nums: [1, 2] },
      ),
      /generator functions/,
    );
    // A yield inside a nested helper leaves the entry an ordinary function.
    expectOk(
      buildPerfLabProgram(
        'def total(nums):\n    def each():\n        yield from nums\n    return sum(each())\n',
        'python',
        { nums: [1, 2] },
      ),
    );
  });

  it('bails on linked lists and trees', () => {
    const code = [
      'class ListNode:',
      '    def __init__(self, val=0, next=None):',
      '        self.val = val',
      '        self.next = next',
      'class Solution:',
      '    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:',
      '        prev = None',
      '        while head:',
      '            head.next, prev, head = prev, head, head.next',
      '        return prev',
      '',
    ].join('\n');
    expectReason(buildPerfLabProgram(code, 'python', { head: [1, 2, 3] }), /linked lists or trees/);
  });

  it('bails on a custom __main__ program and on inputs that do not grow', () => {
    expectReason(
      buildPerfLabProgram(
        'def f(nums):\n    return nums\nif __name__ == "__main__":\n    print(f([1]))\n',
        'python',
        { nums: [1] },
      ),
      /single function call/,
    );
    expectReason(
      buildPerfLabProgram('def climb(n):\n    return n\n', 'python', { n: 5 }),
      /nothing to time/,
    );
  });
});

describe('buildPerfLabProgram — JavaScript and TypeScript', () => {
  it('instruments a function declaration', () => {
    const code = 'function twoSum(nums, target) {\n  return [0, 1];\n}';
    const build = expectOk(buildPerfLabProgram(code, 'javascript', TWO_SUM));
    expect(build.entrypoint).toBe('twoSum');
    expect(build.source).toContain(
      "function twoSum(nums, target) { if (typeof __lbPerfLab === 'object' && __lbPerfLab && !__lbPerfLab.on) { __lbPerfLab.on = true; __lbPerfLab.run(null, function (__lbI, __lbA) { return twoSum.apply(null, __lbA); }, [nums, target]); }",
    );
  });

  it('instruments const-bound function expressions and block arrows', () => {
    for (const code of [
      'var twoSum = function(nums, target) {\n  return [0, 1];\n};',
      'const twoSum = (nums, target) => {\n  return [0, 1];\n};',
    ]) {
      const build = expectOk(buildPerfLabProgram(code, 'javascript', TWO_SUM));
      expect(build.source).toContain('__lbPerfLab.run(null');
    }
  });

  it('instruments a class method with a fresh receiver per call', () => {
    const code = [
      'class Solution {',
      '  maxArea(height) {',
      '    return height.length;',
      '  }',
      '}',
    ].join('\n');
    const build = expectOk(buildPerfLabProgram(code, 'javascript', { height: [1, 8, 6] }));
    expect(build.entrypoint).toBe('Solution.maxArea');
    expect(build.source).toContain(
      '__lbPerfLab.run(function () { return new Solution(); }, function (__lbI, __lbA) { return __lbI.maxArea.apply(__lbI, __lbA); }, [height]);',
    );
  });

  it('annotates the TypeScript runtime and casts calls through any', () => {
    const code = [
      'function lengthOfLongestSubstring(s: string): number {',
      '  return s.length;',
      '}',
    ].join('\n');
    const build = expectOk(buildPerfLabProgram(code, 'typescript', { s: 'abcabcbb' }));
    expect(build.scaled).toEqual(['s']);
    expect(build.source).toContain('var __lbPerfLab: any = {');
    expect(build.source).toContain('(lengthOfLongestSubstring as any).apply(null, __lbA)');
    expect(build.source).toContain('function (__lbI: any, __lbA: any)');
  });

  it('bails on expression arrows, async functions and destructured parameters', () => {
    expectReason(
      buildPerfLabProgram('const twoSum = (nums, target) => [0, 1];', 'javascript', TWO_SUM),
      /block body/,
    );
    expectReason(
      buildPerfLabProgram(
        'async function twoSum(nums, target) {\n  return [0, 1];\n}',
        'javascript',
        TWO_SUM,
      ),
      /async or generator/,
    );
    expectReason(
      buildPerfLabProgram(
        'function twoSum({ nums, target }) {\n  return [0, 1];\n}',
        'javascript',
        TWO_SUM,
      ),
      /rest or destructured/,
    );
  });

  it('bails when no input grows with n', () => {
    expectReason(
      buildPerfLabProgram('function fib(n) {\n  return n;\n}', 'javascript', { n: 10 }),
      /nothing to time/,
    );
  });
});

describe('buildPerfLabProgram — inputs tied to a node count', () => {
  const COURSE = { numCourses: 2, prerequisites: [[1, 0]] };

  it('bails on edge lists that point into a fixed node count', () => {
    expectReason(
      buildPerfLabProgram(
        [
          'class Solution {',
          '  public boolean canFinish(int numCourses, int[][] prerequisites) {',
          '    int[] indegree = new int[numCourses];',
          '    for (int[] p : prerequisites) indegree[p[0]]++;',
          '    return indegree.length > 0;',
          '  }',
          '}',
        ].join('\n'),
        'java',
        COURSE,
      ),
      /fixed node count/,
    );
    expectReason(
      buildPerfLabProgram(
        'class Solution:\n    def canFinish(self, numCourses: int, prerequisites: List[List[int]]) -> bool:\n        return numCourses > 0\n',
        'python',
        COURSE,
      ),
      /fixed node count/,
    );
    expectReason(
      buildPerfLabProgram(
        'function networkDelayTime(times, n, k) {\n  return times.length + n + k;\n}',
        'javascript',
        {
          times: [
            [2, 1, 1],
            [2, 3, 1],
            [3, 4, 1],
          ],
          n: 4,
          k: 2,
        },
      ),
      /fixed node count/,
    );
    expectReason(
      buildPerfLabProgram(
        'def findCheapestPrice(n, flights, src, dst, k):\n    return len(flights)\n',
        'python',
        {
          n: 4,
          flights: [
            [0, 1, 100],
            [1, 2, 100],
            [2, 0, 100],
            [1, 3, 600],
            [2, 3, 200],
          ],
          src: 0,
          dst: 3,
          k: 1,
        },
      ),
      /fixed node count/,
    );
  });

  it('bails when any integer bounds a real edge list, whatever its name', () => {
    expectReason(
      buildPerfLabProgram(
        [
          'class Solution {',
          '  public boolean canFinish(int nc, int[][] prereqs) {',
          '    int[] indegree = new int[nc];',
          '    for (int[] p : prereqs) indegree[p[0]]++;',
          '    return indegree.length > 0;',
          '  }',
          '}',
        ].join('\n'),
        'java',
        { numCourses: 2, prerequisites: [[1, 0]] },
      ),
      /fixed node count/,
    );
  });

  it('keeps growing cells, measurements and matrices beside an unrelated integer', () => {
    // Maximum Units: [2, 2] joins a value to itself, so the rows are not edges.
    expectOk(
      buildPerfLabProgram(
        'def maximumUnits(boxTypes, truckSize):\n    return truckSize\n',
        'python',
        {
          boxTypes: [
            [1, 3],
            [2, 2],
            [3, 1],
          ],
          truckSize: 4,
        },
      ),
    );
    // Reshape the Matrix: c = 4 does not exceed every value.
    expectOk(
      buildPerfLabProgram('function matrixReshape(mat, r, c) {\n  return mat;\n}', 'javascript', {
        mat: [
          [1, 2],
          [3, 4],
        ],
        r: 1,
        c: 4,
      }),
    );
  });

  it('still grows grids beside scalars that are not node counts', () => {
    const build = expectOk(
      buildPerfLabProgram('def floodFill(image, sr, sc, color):\n    return image\n', 'python', {
        image: [
          [1, 1, 1],
          [1, 1, 0],
          [1, 0, 1],
        ],
        sr: 1,
        sc: 1,
        color: 2,
      }),
    );
    expect(build.scaled).toEqual(['image']);
    // Values above the count are not node ids.
    expectOk(
      buildPerfLabProgram('function f(n, pairs) {\n  return n;\n}', 'javascript', {
        n: 2,
        pairs: [
          [1, 5],
          [7, 9],
        ],
      }),
    );
  });
});

describe('buildPerfLabProgram — markers and clocks', () => {
  const code = 'function twoSum(nums, target) {\n  return [0, 1];\n}';

  it('tags every marker with a fresh per-build token', () => {
    const tokens = [1, 2].map(() => {
      const build = expectOk(buildPerfLabProgram(code, 'javascript', TWO_SUM));
      const found = [...build.source.matchAll(/__LBPERF_([0-9a-f]{16})(?:_END)?__/g)];
      expect(found).toHaveLength(2);
      expect(found[0]![1]).toBe(found[1]![1]);
      return found[0]![1];
    });
    expect(tokens[0]).not.toBe(tokens[1]);
  });

  it('needs 20 ms batches under the coarse browser clock, 1 ms elsewhere', () => {
    const js = expectOk(buildPerfLabProgram(code, 'javascript', TWO_SUM));
    expect(js.source).toContain('dt >= 20000000 &&');
    const typed = expectOk(
      buildPerfLabProgram(
        code.replace('(nums, target)', '(nums: number[], target: number)'),
        'typescript',
        TWO_SUM,
      ),
    );
    expect(typed.source).toContain('dt >= 1000000 &&');
  });
});
