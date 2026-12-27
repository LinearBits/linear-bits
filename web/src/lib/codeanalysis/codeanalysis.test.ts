import { describe, expect, it } from 'vitest';
import { analyzeCodeDetails, approachesDiffer, reviewSolution } from './index';
import { growthLabel, parseGrowth } from './growth';
import { analyzeStructure } from './structure';
import { estimateComplexity } from './complexity';

const GO_NESTED = `func twoSum(nums []int, target int) []int {
	for i := 0; i < len(nums); i++ {
		for j := i + 1; j < len(nums); j++ {
			if nums[i]+nums[j] == target {
				return []int{i, j}
			}
		}
	}
	return nil
}`;

const GO_HASH = `func twoSum(nums []int, target int) []int {
	seen := make(map[int]int)
	for i, v := range nums {
		if j, ok := seen[target-v]; ok {
			return []int{j, i}
		}
		seen[v] = i
	}
	return nil
}`;

const PY_LIST_SCAN = `def dedupe(items):
    out = []
    for item in items:
        if item in out:
            continue
        out.append(item)
    return out`;

describe('parseGrowth', () => {
  it.each([
    ['O(1)', 'O(1)'],
    ['O(log n)', 'O(log n)'],
    ['O(n)', 'O(n)'],
    ['O(V + E)', 'O(n)'],
    ['O(n log n)', 'O(n log n)'],
    ['O(E log E)', 'O(n log n)'],
    ['O(n^2)', 'O(n²)'],
    ['O(n²)', 'O(n²)'],
    ['O(m * n)', 'O(n²)'],
    ['O(n^3)', 'O(n^3)'],
    ['O(2^n)', 'O(2ⁿ)'],
    ['O(n!)', 'O(n!)'],
    ['O(V + E log V)', 'O(n log n)'],
    ['O(n + k log k)', 'O(n log n)'],
    ['O(log n + n)', 'O(n)'],
  ])('reads %s', (input, label) => {
    const profile = parseGrowth(input);
    expect(profile).not.toBeNull();
    expect(growthLabel(profile!)).toBe(label);
  });

  it('refuses shapes it cannot compare rather than guessing', () => {
    expect(parseGrowth('O(len(s) * 2^k)')).toBeNull();
    expect(parseGrowth('amortized constant')).toBeNull();
    expect(parseGrowth('')).toBeNull();
    expect(parseGrowth(undefined)).toBeNull();
  });
});

describe('analyzeStructure on Python floor division', () => {
  it('sees a // halving loop instead of stripping it as a comment', () => {
    const code = [
      'def digits(n):',
      '    count = 0',
      '    while n > 0:',
      '        n //= 10',
      '        count += 1',
      '    return count',
    ].join('\n');
    const estimate = estimateComplexity(analyzeStructure(code, 'python'));
    // `//` was blanked as a Go-style comment, so the loop read as O(n).
    expect(growthLabel(estimate.profile!)).toBe('O(log n)');
  });
});

describe('constant-bound loops', () => {
  it('does not call a countdown to zero a fixed sweep', () => {
    const go = [
      'func pairs(nums []int) int {',
      '\tcount := 0',
      '\tfor i := len(nums) - 1; i >= 0; i-- {',
      '\t\tfor j := i - 1; j >= 0; j-- {',
      '\t\t\tif nums[j] > nums[i] {',
      '\t\t\t\tcount++',
      '\t\t\t}',
      '\t\t}',
      '\t}',
      '\treturn count',
      '}',
    ].join('\n');
    // Both loops used to read as constant: the review said O(1).
    expect(growthLabel(estimateComplexity(analyzeStructure(go, 'go')).profile!)).toBe('O(n²)');
  });

  it('still treats a literal upper bound as constant', () => {
    const go = ['func f(s string) {', '\tfor i := 0; i < 26; i++ {', '\t}', '}'].join('\n');
    expect(analyzeStructure(go, 'go').loops[0]?.growth).toBe('constant');
  });
});

describe('halving loops', () => {
  it("does not lend an inner digit loop's halving to the outer pass", () => {
    const code = [
      'def find_numbers(nums):',
      '    even = 0',
      '    for num in nums:',
      '        digits = 0',
      '        while num > 0:',
      '            num //= 10',
      '            digits += 1',
      '        if digits % 2 == 0:',
      '            even += 1',
      '    return even',
    ].join('\n');
    const structure = analyzeStructure(code, 'python');
    expect(structure.loops.map((loop) => loop.growth)).toEqual(['linear', 'log']);
    expect(growthLabel(estimateComplexity(structure).profile!)).not.toBe('O(log n)');
  });

  it('does not lend an inner binary search to the outer loop over queries', () => {
    const code = [
      'func answer(sorted []int, queries []int) int {',
      '\thits := 0',
      '\tfor _, q := range queries {',
      '\t\tlo, hi := 0, len(sorted)-1',
      '\t\tfor lo <= hi {',
      '\t\t\tmid := (lo + hi) / 2',
      '\t\t\tif sorted[mid] < q {',
      '\t\t\t\tlo = mid + 1',
      '\t\t\t} else {',
      '\t\t\t\thi = mid - 1',
      '\t\t\t}',
      '\t\t}',
      '\t\thits += lo',
      '\t}',
      '\treturn hits',
      '}',
    ].join('\n');
    const structure = analyzeStructure(code, 'go');
    expect(structure.loops.map((loop) => loop.growth)).toEqual(['linear', 'log']);
  });

  it('does not call a pass halving because it divides some other value', () => {
    const code = [
      'func half(nums []int) int {',
      '\ttotal := 0',
      '\tfor _, v := range nums {',
      '\t\ttotal += v / 2',
      '\t}',
      '\treturn total',
      '}',
    ].join('\n');
    expect(growthLabel(estimateComplexity(analyzeStructure(code, 'go')).profile!)).toBe('O(n)');
  });
});

describe('analyzeStructure on Go generics', () => {
  it('recognises generic functions, so recursion through them is still seen', () => {
    const code = [
      'func depth[T any](n *Node[T]) int {',
      '\tif n == nil {',
      '\t\treturn 0',
      '\t}',
      '\treturn 1 + depth(n.left)',
      '}',
    ].join('\n');
    const structure = analyzeStructure(code, 'go');
    expect(structure.functions.map((f) => f.name)).toEqual(['depth']);
    expect([...structure.recursiveFunctions]).toEqual(['depth']);
  });
});

describe('estimateComplexity', () => {
  it('reads nested Go loops as quadratic', () => {
    const estimate = estimateComplexity(analyzeStructure(GO_NESTED, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(n²)');
    expect(estimate.confidence).toBe('moderate');
  });

  it('reads a single hash-map pass as linear', () => {
    const estimate = estimateComplexity(analyzeStructure(GO_HASH, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(n)');
  });

  it('does not count a fixed alphabet sweep as an input-sized loop', () => {
    const code = `func anagram(a, b string) bool {
	count := [26]int{}
	for i := 0; i < len(a); i++ {
		count[a[i]-'a']++
	}
	for i := 0; i < 26; i++ {
		if count[i] != 0 {
			return false
		}
	}
	return true
}`;
    const estimate = estimateComplexity(analyzeStructure(code, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(n)');
  });

  it('reads a binary search as logarithmic, not linear', () => {
    const code = `func search(nums []int, target int) int {
	lo, hi := 0, len(nums)-1
	for lo <= hi {
		mid := (lo + hi) / 2
		if nums[mid] == target {
			return mid
		} else if nums[mid] < target {
			lo = mid + 1
		} else {
			hi = mid - 1
		}
	}
	return -1
}`;
    const estimate = estimateComplexity(analyzeStructure(code, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(log n)');
  });

  it('charges a sort as n log n', () => {
    const code = `func f(nums []int) int {
	sort.Ints(nums)
	return nums[0]
}`;
    const estimate = estimateComplexity(analyzeStructure(code, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(n log n)');
  });

  it('multiplies a helper call by the loop that contains it', () => {
    const code = `func total(rows [][]int) int {
	sum := 0
	for _, row := range rows {
		sum += rowSum(row)
	}
	return sum
}

func rowSum(row []int) int {
	acc := 0
	for _, v := range row {
		acc += v
	}
	return acc
}`;
    const estimate = estimateComplexity(analyzeStructure(code, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(n²)');
  });

  it('refuses to estimate a recursive solution', () => {
    const code = `def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)`;
    const estimate = estimateComplexity(analyzeStructure(code, 'python'));
    expect(estimate.profile).toBeNull();
    expect(estimate.blockedBy).toBe('recursion');
  });

  it('refuses to estimate an unrecognised language', () => {
    const estimate = estimateComplexity(analyzeStructure('const x = 1;', 'rust'));
    expect(estimate.blockedBy).toBe('unknown-language');
  });

  it('ignores loops that live only inside comments or strings', () => {
    const code = `func f(xs []int) int {
	// for i := 0; i < len(xs); i++ { for j := range xs {} }
	msg := "for j := range xs"
	_ = msg
	for _, x := range xs {
		_ = x
	}
	return 0
}`;
    const estimate = estimateComplexity(analyzeStructure(code, 'go'));
    expect(growthLabel(estimate.profile!)).toBe('O(n)');
  });
});

describe('reviewSolution', () => {
  it('flags the nested scan against a linear target and names the gap', () => {
    const review = reviewSolution({
      code: GO_NESTED,
      language: 'go',
      targetTime: 'O(n)',
      reference: GO_HASH,
      referenceApproachLabel: 'Hash map',
    });
    expect(review.target?.verdict).toBe('above');
    const above = review.observations.find((entry) => entry.id === 'above-target');
    expect(above?.detail).toContain('static estimate');
    expect(above?.title).toContain('O(n²)');
    expect(review.approach.kind).toBe('brute-force');
    expect(review.referenceApproach?.kind).toBe('hash-lookup');
    expect(approachesDiffer(review.approach, review.referenceApproach)).toBe(true);
  });

  it('confirms a solution that meets the published bound', () => {
    const review = reviewSolution({ code: GO_HASH, language: 'go', targetTime: 'O(n)' });
    expect(review.target?.verdict).toBe('matches');
    expect(review.observations.map((entry) => entry.id)).toContain('meets-target');
  });

  it('names a linear membership test inside a loop with its line', () => {
    const review = reviewSolution({ code: PY_LIST_SCAN, language: 'python' });
    const hit = review.observations.find((entry) => entry.id === 'membership-scan-in-loop');
    expect(hit).toBeDefined();
    expect(hit?.line).toBe(4);
    expect(hit?.detail).toContain('out');
  });

  it('does not mistake a nested loop over a list for a membership test', () => {
    const code = `def pairs(nums):
    result = []
    for a in nums:
        for b in result:
            print(a, b)
        result.append(a)
    return result`;
    const review = reviewSolution({ code, language: 'python' });
    // \`for b in result:\` is iteration; "use a hash set" was the wrong advice.
    expect(review.observations.map((entry) => entry.id)).not.toContain('membership-scan-in-loop');
  });

  it('does not flag a membership test against a set', () => {
    const code = `def dedupe(items):
    out = []
    seen = set()
    for item in items:
        if item in seen:
            continue
        seen.add(item)
        out.append(item)
    return out`;
    const review = reviewSolution({ code, language: 'python' });
    expect(review.observations.map((entry) => entry.id)).not.toContain('membership-scan-in-loop');
  });

  it('flags a sort inside a loop', () => {
    const code = `def f(rows):
    out = []
    for row in rows:
        out.append(sorted(row)[0])
    return out`;
    const review = reviewSolution({ code, language: 'python' });
    expect(review.observations.map((entry) => entry.id)).toContain('sort-in-loop');
  });

  it('flags string concatenation inside a loop', () => {
    const code = `func join(parts []string) string {
	out := ""
	for _, p := range parts {
		out += string(p[0])
	}
	return out
}`;
    const review = reviewSolution({ code, language: 'go' });
    expect(review.observations.map((entry) => entry.id)).toContain('string-concat-in-loop');
  });

  it('says nothing when there is nothing grounded to say', () => {
    const review = reviewSolution({ code: '', language: 'go' });
    expect(review.observations).toHaveLength(0);
    expect(review.empty).toBe(true);
  });

  it('stays silent about the target when the published string is unparseable', () => {
    const review = reviewSolution({
      code: GO_NESTED,
      language: 'go',
      targetTime: 'depends on the branching factor',
    });
    expect(review.target).toBeNull();
    expect(review.observations.map((entry) => entry.id)).not.toContain('above-target');
  });

  it('never claims the learner beat the published bound', () => {
    const review = reviewSolution({ code: GO_HASH, language: 'go', targetTime: 'O(n log n)' });
    expect(review.target?.verdict).toBe('below');
    expect(review.observations.map((entry) => entry.id)).not.toContain('above-target');
    expect(review.observations.map((entry) => entry.id)).not.toContain('meets-target');
  });

  it('declines to score a BFS whose inner loop walks an adjacency list', () => {
    const code = `func bfs(adj [][]int, start int) int {
	seen := make([]bool, len(adj))
	queue := []int{start}
	count := 0
	for len(queue) > 0 {
		u := queue[0]
		queue = queue[1:]
		count++
		for _, v := range adj[u] {
			if !seen[v] {
				seen[v] = true
				queue = append(queue, v)
			}
		}
	}
	return count
}`;
    const review = reviewSolution({ code, language: 'go', targetTime: 'O(V+E)' });
    expect(review.complexity.blockedBy).toBe('amortized-inner-loop');
    expect(review.observations.map((entry) => entry.id)).not.toContain('above-target');
  });

  it('declines to score a monotonic stack whose inner loop only pops', () => {
    const code = `def largest(heights):
    stack = []
    best = 0
    for i in range(len(heights)):
        while stack and heights[stack[-1]] > heights[i]:
            h = heights[stack.pop()]
            best = max(best, h)
        stack.append(i)
    return best`;
    const review = reviewSolution({ code, language: 'python', targetTime: 'O(n)' });
    expect(review.complexity.blockedBy).toBe('amortized-inner-loop');
    expect(review.observations.map((entry) => entry.id)).not.toContain('above-target');
  });

  it('reads a digit walk as logarithmic rather than linear', () => {
    const code = `func digits(n int) int {
	count := 0
	for n > 0 {
		n /= 10
		count++
	}
	return count
}`;
    const review = reviewSolution({ code, language: 'go', targetTime: 'O(log n)' });
    expect(review.complexity.label).toBe('O(log n)');
  });

  it('will not call nested loops over different collections too slow', () => {
    const code = `func pairs(rows []int, cols []int) int {
	total := 0
	for _, r := range rows {
		for _, c := range cols {
			total += r * c
		}
	}
	return total
}`;
    const review = reviewSolution({ code, language: 'go', targetTime: 'O(n)' });
    expect(review.complexity.label).toBe('O(n²)');
    expect(review.observations.map((entry) => entry.id)).not.toContain('above-target');
  });

  it('skips the comparison when the published bound is constant', () => {
    const review = reviewSolution({ code: GO_HASH, language: 'go', targetTime: 'O(1)' });
    expect(review.observations).toHaveLength(0);
  });

  it('skips the comparison when the published bound covers several operations', () => {
    const review = reviewSolution({
      code: GO_NESTED,
      language: 'go',
      targetTime: 'O(1) add · O(n) query',
    });
    expect(review.target).toBeNull();
  });

  it('reports no complexity for recursion but still classifies the approach', () => {
    const code = `def solve(board, row, memo):
    if row == len(board):
        return 1
    total = 0
    for col in range(len(board)):
        total += solve(board, row + 1, memo)
    return total`;
    const review = reviewSolution({ code, language: 'python' });
    expect(review.complexity.profile).toBeNull();
    expect(review.approach.kind).toBe('memoized');
  });
});

describe('analyzeCodeDetails', () => {
  it('extracts declared functions, stdlib/builtin calls, structures, and runtime drivers in Go', () => {
    const code = `package main

import (
	"fmt"
	"sort"
)

func twoSum(nums []int, target int) []int {
	seen := make(map[int]int)
	for i, x := range nums {
		if j, ok := seen[target-x]; ok {
			return []int{j, i}
		}
		seen[x] = i
	}
	return nil
}

func main() {
	nums := []int{7, 2, 11, 15}
	sort.Ints(nums)
	fmt.Println(twoSum(nums, 9))
}`;
    const details = analyzeCodeDetails(code, 'go');
    expect(details.empty).toBe(false);
    expect(details.declaredFunctions.map((fn) => `${fn.name}:L${fn.line}`)).toEqual([
      'twoSum:L8',
      'main:L19',
    ]);
    expect(details.calledMethods.map((m) => m.label)).toEqual([
      'make()',
      'sort.Ints()',
      'fmt.Println()',
      'twoSum()',
    ]);
    expect(details.structures).toEqual(['array / list', 'hash map']);
    expect(details.drivers.loops).toBe(1);
    expect(details.drivers.sorts).toBe(true);
    expect(details.drivers.chips).toEqual(['1 loop', 'sorting']);
    expect(details.timeComplexity.label).toBe('O(n log n)');
    expect(details.spaceComplexity).toBe('O(n)');
  });

  it('extracts Java class/methods, receiver calls, and skips constructor invocations after new', () => {
    const code = `class Solution {
    public int[] twoSum(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int need = target - nums[i];
            if (seen.containsKey(need)) {
                return new int[] { seen.get(need), i };
            }
            seen.put(nums[i], i);
        }
        return new int[0];
    }
}`;
    const details = analyzeCodeDetails(code, 'java');
    expect(details.declaredFunctions.map((fn) => `${fn.detail}.${fn.name}:L${fn.line}`)).toEqual([
      'Solution.twoSum:L2',
    ]);
    expect(details.calledMethods.map((m) => m.label)).toEqual([
      '.containsKey()',
      '.get()',
      '.put()',
    ]);
    expect(details.structures).toEqual(['hash map']);
    expect(details.timeComplexity.label).toBe('O(n)');
    expect(details.spaceComplexity).toBe('O(n)');
  });

  it('marks recursive functions and reports recursion in drivers', () => {
    const code = `def dfs(node, visited):
    if not node or node in visited:
        return
    visited.add(node)
    for nxt in node.neighbors:
        dfs(nxt, visited)`;
    const details = analyzeCodeDetails(code, 'python');
    expect(details.declaredFunctions).toEqual([
      { name: 'dfs', kind: 'func', line: 1, recursive: true },
    ]);
    expect(details.calledMethods.map((m) => m.label)).toEqual(['.add()', 'dfs()']);
    expect(details.drivers.recursion).toBe(true);
    expect(details.drivers.chips).toContain('recursion (dfs)');
    expect(details.spaceComplexity).toBe('O(h)');
  });

  it('recognizes Go recursive closure helpers (dfs = func) and upgrades unclassified recursion', () => {
    const code = `func climb(n int) int {
	var step func(int) int
	step = func(k int) int {
		if k <= 1 {
			return 1
		}
		return step(k-1) + step(k-2)
	}
	return step(n)
}`;
    const details = analyzeCodeDetails(code, 'go');
    expect(details.declaredFunctions).toEqual([
      { name: 'climb', kind: 'func', line: 1, recursive: false },
      { name: 'step', kind: 'func', line: 3, recursive: true },
    ]);
    expect(details.approach.kind).toBe('traversal');
    expect(details.approach.label).toBe('Recursive');
    expect(details.timeComplexity.blockedBy).toBe('recursion');
    expect(details.spaceComplexity).toBe('O(h)');
    expect(details.drivers.chips).toContain('recursion (step)');
  });

  it('does not read a driver call after the last function as recursion', () => {
    const python = analyzeCodeDetails(
      `def two_sum(nums, target):
    seen = {}
    for i, x in enumerate(nums):
        seen[x] = i
    return []

print(two_sum([2, 7], 9))`,
      'python',
    );
    expect(python.declaredFunctions).toEqual([
      { name: 'two_sum', kind: 'func', line: 1, recursive: false },
    ]);
    expect(python.drivers.recursion).toBe(false);

    const js = analyzeCodeDetails(
      `function sum(xs) {
  let total = 0;
  for (const x of xs) total += x;
  return total;
}
console.log(sum([1, 2, 3]));`,
      'javascript',
    );
    expect(js.declaredFunctions.map((fn) => fn.recursive)).toEqual([false]);
    expect(js.drivers.chips.some((chip) => chip.startsWith('recursion'))).toBe(false);
  });

  it('still finds recursion behind a multi-line signature or an Allman brace', () => {
    const python = analyzeCodeDetails(
      `def walk(
    node,
    depth,
):
    return walk(node.left, depth + 1)

print(walk(root, 0))`,
      'python',
    );
    expect(python.declaredFunctions.map((fn) => fn.recursive)).toEqual([true]);

    const java = analyzeCodeDetails(
      `class Solution {
    int count(int n, int k)
    {
        return n == 0 ? k : count(n - 1, k + 1);
    }
}`,
      'java',
    );
    expect(java.declaredFunctions.find((fn) => fn.name === 'count')?.recursive).toBe(true);
  });
});

describe('work and storage that hide on one line', () => {
  const read = (language: string, code: string) => {
    const result = analyzeCodeDetails(code, language);
    return [result.timeComplexity.label, result.spaceComplexity];
  };

  it.each([
    ['python', 'def f(xs):\n    return [x * 2 for x in xs]', 'O(n)', 'O(n)'],
    ['python', 'def f(n):\n    dp = [0] * (n + 1)\n    return dp', 'O(1)', 'O(n)'],
    ['python', 'def f(s):\n    count = [0] * 26\n    return count', 'O(1)', 'O(1)'],
    ['python', 'def f(nums, i, k):\n    x = nums[i] * k\n    return x', 'O(1)', 'O(1)'],
    ['python', 'def f(n, m):\n    g = [[0] * m] * n\n    return g', 'O(1)', 'O(n)'],
    ['python', 'def f(xs):\n    return sum(x * x for x in xs)', 'O(n)', 'O(1)'],
    ['java', 'class S {\n  int[] f(int n) {\n    return new int[n];\n  }\n}', 'O(1)', 'O(n)'],
    ['java', 'class S {\n  int[] f(int n) {\n    return new int[26];\n  }\n}', 'O(1)', 'O(1)'],
    ['javascript', 'function f(n) {\n  return new Array(n).fill(0);\n}', 'O(1)', 'O(n)'],
    ['javascript', 'function f(xs) {\n  return xs.reduce((a, b) => a + b, 0);\n}', 'O(n)', 'O(1)'],
    [
      'javascript',
      'function f(xs) {\n  xs.forEach((x) => {\n    xs.forEach((y) => {\n      use(x, y);\n    });\n  });\n}',
      'O(n²)',
      'O(1)',
    ],
  ])('%s: %s', (language, code, time, space) => {
    expect(read(language, code)).toEqual([time, space]);
  });

  it.each([
    ['python', 'def f(xs):\n    xs.sort(key=lambda x: x[0])\n    return xs'],
    ['go', 'func f(xs []int) {\n\tslices.Sort(xs)\n}'],
    ['java', 'class S {\n  void f(List<Integer> xs) {\n    xs.sort(null);\n  }\n}'],
  ])('charges a %s sort that takes an argument', (language, code) => {
    expect(read(language, code)[0]).toBe('O(n log n)');
  });
});
