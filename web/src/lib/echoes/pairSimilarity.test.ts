import { describe, expect, it } from 'vitest';
import { compareCode, linkAtLine, similarityVerdict } from './pairSimilarity';

const BINARY_SEARCH = `func search(nums []int, target int) int {
	lo, hi := 0, len(nums)-1
	for lo <= hi {
		mid := lo + (hi-lo)/2
		if nums[mid] == target {
			return mid
		}
		if nums[mid] < target {
			lo = mid + 1
		} else {
			hi = mid - 1
		}
	}
	return -1
}`;

// Same algorithm, every name changed.
const RENAMED = `func findIndex(arr []int, want int) int {
	l, r := 0, len(arr)-1
	for l <= r {
		m := l + (r-l)/2
		if arr[m] == want {
			return m
		}
		if arr[m] < want {
			l = m + 1
		} else {
			r = m - 1
		}
	}
	return -1
}`;

const INSERT_POSITION = `func searchInsert(nums []int, target int) int {
	lo, hi := 0, len(nums)-1
	for lo <= hi {
		mid := lo + (hi-lo)/2
		if nums[mid] < target {
			lo = mid + 1
		} else {
			hi = mid - 1
		}
	}
	return lo
}`;

const TWO_SUM = `func twoSum(nums []int, target int) []int {
	seen := map[int]int{}
	for i, n := range nums {
		if j, ok := seen[target-n]; ok {
			return []int{j, i}
		}
		seen[n] = i
	}
	return nil
}`;

describe('compareCode', () => {
  it('links a renamed copy line for line and scores it near 1', () => {
    const result = compareCode({ text: BINARY_SEARCH, lang: 'go' }, { text: RENAMED, lang: 'go' });
    expect(result.score).toBeGreaterThan(0.95);
    expect(result.links).toHaveLength(1);
    expect(result.links[0]!.strength).toBe('same');
    expect(result.links[0]!.left).toEqual({ start: 0, end: 13 });
    expect(result.left.linked).toBe(result.left.lines);
  });

  it('merges a shared block around a small edit into one close link', () => {
    const result = compareCode(
      { text: BINARY_SEARCH, lang: 'go' },
      { text: INSERT_POSITION, lang: 'go' },
    );
    const loop = linkAtLine(result.links, 'left', 3);
    expect(loop).toBeDefined();
    // The equality check exists only on the left; the rest of the loop is shared.
    expect(loop!.left.start).toBeLessThanOrEqual(1);
    expect(loop!.left.end).toBeGreaterThanOrEqual(10);
    expect(loop!.strength).toBe('close');
    // The left-only line is the equality check; `nums[mid] < target` pairs exactly.
    expect(loop!.gaps.left).toEqual([4]);
    expect(loop!.pairs).toContainEqual([7, 4]);
    expect(loop!.label).toMatch(/binary/i);
    expect(result.score).toBeGreaterThan(0.5);
    expect(result.score).toBeLessThan(1);
  });

  it('does not count a shared helper node type as shared solution code', () => {
    const node = [
      'class Solution {',
      '    static class TreeNode {',
      '        long val;',
      '        TreeNode left, right;',
      '        TreeNode(long val) { this.val = val; }',
      '        TreeNode(long val, TreeNode left, TreeNode right) {',
      '            this.val = val;',
      '            this.left = left;',
      '            this.right = right;',
      '        }',
      '    }',
    ];
    const depth = [
      ...node,
      '    int depth(TreeNode root) {',
      '        if (root == null) return 0;',
      '        return 1 + Math.max(depth(root.left), depth(root.right));',
      '    }',
      '}',
    ].join('\n');
    const count = [
      ...node,
      '    Map<Long, Integer> seen = new HashMap<>();',
      '    void tally(TreeNode root) {',
      '        Deque<TreeNode> queue = new ArrayDeque<>();',
      '        queue.add(root);',
      '        while (!queue.isEmpty()) seen.merge(queue.poll().val, 1, Integer::sum);',
      '    }',
      '}',
    ].join('\n');
    const python = (body: string) =>
      `class TreeNode:\n    def __init__(self, val, left=None, right=None):\n        self.val = val\n        self.left = left\n        self.right = right\n\n${body}`;
    expect(compareCode({ text: depth, lang: 'java' }, { text: count, lang: 'java' }).score).toBe(0);
    expect(
      compareCode(
        { text: python('def depth(root):\n    return 0 if root is None else 1'), lang: 'python' },
        {
          text: python('def tally(root, seen):\n    seen[root.val] = seen.get(root.val, 0) + 1'),
          lang: 'python',
        },
      ).score,
    ).toBe(0);
  });

  it('keeps unrelated solutions apart', () => {
    const result = compareCode({ text: BINARY_SEARCH, lang: 'go' }, { text: TWO_SUM, lang: 'go' });
    expect(result.score).toBeLessThan(0.25);
    expect(similarityVerdict(result.score)).not.toBe('Near twins');
  });

  it('links a block that moved', () => {
    const helper = `func swap(a []int, i, j int) {
	a[i], a[j] = a[j], a[i]
}`;
    const body = `func sortColors(nums []int) {
	lo, mid, hi := 0, 0, len(nums)-1
	for mid <= hi {
		mid++
	}
}`;
    const result = compareCode(
      { text: `${helper}\n\n${body}`, lang: 'go' },
      { text: `${body}\n\n${helper}`, lang: 'go' },
    );
    const swap = linkAtLine(result.links, 'left', 1);
    expect(swap).toBeDefined();
    expect(swap!.right.start).toBeGreaterThan(5);
    expect(result.links.length).toBeGreaterThanOrEqual(2);
  });

  it('places a repeated signature beside the code it belongs to', () => {
    const helper = `func capped(a []int, x int) int {
  return x
}`;
    const result = compareCode(
      { text: BINARY_SEARCH, lang: 'go' },
      { text: `${helper}\n\n${RENAMED.replace('findIndex', 'locate')}`, lang: 'go' },
    );
    const signature = linkAtLine(result.links, 'left', 0);
    // Line 4 is `func locate(...)`, not the helper's identical shape on line 0.
    expect(signature?.right.start).toBe(4);
  });

  it('calls an identical short statement the same shape, not the same idea', () => {
    const a = `if nums[mid] < target {\n  lo = mid + 1\n}`;
    const b = `while x > 0 {\n  lo = mid + 1\n}`;
    const result = compareCode({ text: a, lang: 'go' }, { text: b, lang: 'go' });
    const bound = result.links.find((link) => link.concept === 'binary-search-bound');
    expect(bound?.strength).toBe('same');
    expect(bound?.pairs).toEqual([[1, 1]]);
  });

  it('names a part by what its lines are, not by the section around them', () => {
    const loop = (v: string, n: string) =>
      `for ${v} := 0; ${v} < ${n}; ${v}++ {\n  visit(grid, ${v}, ${n})\n}`;
    const loops = compareCode(
      { text: loop('r', 'n'), lang: 'go' },
      { text: loop('c', 'm'), lang: 'go' },
    );
    expect(loops.links[0]?.label).toBe('Loop');

    const whole = compareCode({ text: BINARY_SEARCH, lang: 'go' }, { text: RENAMED, lang: 'go' });
    expect(whole.links[0]?.label).toBe('Whole function');
  });

  it('links the same concept written two ways as an idea', () => {
    const a = `mid := lo + (hi-lo)/2\nreturn mid`;
    const b = `m := (l + r) >> 1\nreturn m`;
    const result = compareCode({ text: a, lang: 'go' }, { text: b, lang: 'go' });
    const idea = result.links.find((link) => link.strength === 'idea');
    expect(idea?.concept).toBe('binary-search-mid');
    expect(idea?.left).toEqual({ start: 0, end: 0 });
    expect(idea?.right).toEqual({ start: 0, end: 0 });
  });

  it('ignores imports, braces and comments', () => {
    const a = `import java.util.*;\n// note\n}\n}`;
    const result = compareCode({ text: a, lang: 'java' }, { text: a, lang: 'java' });
    expect(result.links).toEqual([]);
    expect(result.score).toBe(0);
    expect(result.left.lines).toBe(0);
  });

  it('handles empty input', () => {
    expect(compareCode({ text: '' }, { text: BINARY_SEARCH }).score).toBe(0);
  });

  it('numbers links in reading order of the left side', () => {
    const result = compareCode(
      { text: BINARY_SEARCH, lang: 'go' },
      { text: INSERT_POSITION, lang: 'go' },
    );
    const starts = result.links.map((link) => link.left.start);
    expect(starts).toEqual([...starts].sort((x, y) => x - y));
    expect(result.links.map((link) => link.id)).toEqual(
      result.links.map((_, index) => `link-${index + 1}`),
    );
  });
});

describe('compareCode review regressions', () => {
  it('never calls two different shapes a perfect match', () => {
    const result = compareCode(
      { text: 'total = total + a - b', lang: 'go' },
      { text: 'total = total - a + b', lang: 'go' },
    );
    expect(result.links.every((link) => link.strength !== 'same')).toBe(true);
    expect(result.score).toBeLessThan(1);
  });

  it('skips block comments and docstrings', () => {
    const java = `/**
 * Returns the index of the target in the sorted array, or minus one.
 */
int search(int[] nums, int target) {`;
    expect(compareCode({ text: java, lang: 'java' }, { text: java, lang: 'java' }).left.lines).toBe(
      1,
    );

    const py = (name: string, prose: string, body: string) =>
      `def ${name}(x):\n    """Docs.\n    ${prose}\n    """\n    return ${body}`;
    const result = compareCode(
      { text: py('f', 'Uses a heap to pick the smallest value', 'x'), lang: 'python' },
      { text: py('g', 'Walks the grid and counts all islands', 'len(x.split())'), lang: 'python' },
    );
    // The prose rows are neither compared nor counted.
    expect(result.links.some((link) => link.left.start === 2)).toBe(false);
    expect(result.left.lines).toBe(1);
  });

  it('does not read a raise or throw as a function signature', () => {
    const body = (params: string, msg: string) => `def solve(${params}):
    total = compute(value)
    if total < 0:
        raise ValueError("${msg}")
    return math.sqrt(total)`;
    const result = compareCode(
      { text: body('value, scale, offset, label', 'negative'), lang: 'python' },
      { text: body('value', 'below zero'), lang: 'python' },
    );
    expect(result.links.map((link) => link.label)).toEqual(['Branch + return']);
  });

  it('stays fast when one statement repeats many times', () => {
    const side = (other: string) =>
      Array.from({ length: 300 }, (_, k) => `result.add(foo(a, b, c));\n${other}${k} := ${k}`).join(
        '\n',
      );
    const started = performance.now();
    compareCode({ text: side('x'), lang: 'java' }, { text: side('y'), lang: 'java' });
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it('does not backtrack on long runs of spaces', () => {
    const started = performance.now();
    compareCode(
      { text: `public${' '.repeat(2000)}public x(`, lang: 'java' },
      { text: `int a${' '.repeat(2000)}b c`, lang: 'java' },
    );
    expect(performance.now() - started).toBeLessThan(1500);
  });

  it('returns identical results for repeat comparisons and differentiates changed inputs', () => {
    const first = compareCode(
      { text: BINARY_SEARCH, lang: 'go' },
      { text: INSERT_POSITION, lang: 'go' },
    );
    const second = compareCode(
      { text: BINARY_SEARCH, lang: 'go' },
      { text: INSERT_POSITION, lang: 'go' },
    );
    expect(second).toStrictEqual(first);
    const third = compareCode({ text: BINARY_SEARCH, lang: 'go' }, { text: TWO_SUM, lang: 'go' });
    expect(third.score).not.toBe(first.score);
  });
});
