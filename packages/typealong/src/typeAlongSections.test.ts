import { describe, expect, it } from 'vitest';
import { sectionize, type CodeSection } from './typeAlongSections';

const BFS = `func bfs(n int, edges [][]int, start int) []int {
	if start < 1 || start > n {
		res := make([]int, n-1)
		for i := range res {
			res[i] = -1
		}
		return res
	}
	adj := make([][]int, n+1)
	for _, e := range edges {
		adj[e[0]] = append(adj[e[0]], e[1])
		adj[e[1]] = append(adj[e[1]], e[0])
	}
	dist := make([]int, n+1)
	for i := range dist {
		dist[i] = -1
	}
	dist[start] = 0
	q := []int{start}
	for len(q) > 0 {
		cur := q[0]
		q = q[1:]
		for _, nb := range adj[cur] {
			if dist[nb] == -1 {
				dist[nb] = dist[cur] + 6
				q = append(q, nb)
			}
		}
	}
	return dist
}`;

function titles(secs: CodeSection[]): string[] {
  return secs.map((s) => s.title);
}

describe('sectionize', () => {
  it('returns nothing for blank / comment-only input', () => {
    expect(sectionize('')).toEqual([]);
    expect(sectionize('   \n\n')).toEqual([]);
  });

  it('tiles every line with no gaps or overlaps', () => {
    const secs = sectionize(BFS);
    expect(secs.length).toBeGreaterThan(3);
    expect(secs[0]!.startLine).toBe(0);
    expect(secs[secs.length - 1]!.endLine).toBe(BFS.split('\n').length - 1);
    for (let i = 1; i < secs.length; i++) {
      expect(secs[i]!.startLine).toBe(secs[i - 1]!.endLine + 1);
      expect(secs[i]!.endLine).toBeGreaterThanOrEqual(secs[i]!.startLine);
    }
  });

  it('recognises the signature, guard, builds, traversal, and return', () => {
    const secs = sectionize(BFS);
    const kinds = secs.map((s) => s.kind);
    expect(kinds[0]).toBe('signature');
    expect(kinds).toContain('guard');
    expect(kinds).toContain('build');
    expect(kinds).toContain('traverse');
    expect(kinds[secs.length - 1]).toBe('return');
  });

  it('names the adjacency-list build section by its role', () => {
    const secs = sectionize(BFS);
    const build = secs.find((s) => /adjacency/i.test(s.title));
    expect(build).toBeTruthy();
    expect(build!.kind).toBe('build');
    // Init + fill loop merge into one section with create/fill steps.
    expect(build!.steps.length).toBeGreaterThanOrEqual(2);
    expect(build!.steps[0]).toMatch(/create/i);
  });

  it('merges the init line with its fill loop and trailing seed', () => {
    const secs = sectionize(BFS);
    const dist = secs.find((s) => /distance/i.test(s.title));
    expect(dist).toBeTruthy();
    // dist := make(...)  +  for range dist  +  dist[start] = 0  → one section.
    expect(dist!.endLine - dist!.startLine).toBeGreaterThanOrEqual(3);
  });

  it('labels the queue-drain graph loop as a breadth-first traversal', () => {
    const secs = sectionize(BFS);
    expect(titles(secs).some((t) => /breadth-first/i.test(t))).toBe(true);
  });

  it('handles unwrapped, script-style source', () => {
    const src = `total := 0
for i := 0; i < n; i++ {
	total += i
}
return total`;
    const secs = sectionize(src);
    expect(secs[0]!.startLine).toBe(0);
    expect(secs[secs.length - 1]!.endLine).toBe(src.split('\n').length - 1);
    expect(secs.some((s) => s.kind === 'loop')).toBe(true);
  });

  it('descends through a class wrapping one method (Java)', () => {
    const src = `class Solution {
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
    const secs = sectionize(src);
    expect(secs[0]!.kind).toBe('signature');
    expect(secs[0]!.endLine).toBe(1);
    expect(secs.length).toBeGreaterThan(2);
    expect(secs.some((s) => s.kind === 'return')).toBe(true);
    expect(secs[secs.length - 1]!.endLine).toBe(src.split('\n').length - 1);
  });

  it('descends through a Python class and names the method, not the class', () => {
    const src = `class Solution:
    def twoSum(self, nums, target):
        seen = {}
        for i, x in enumerate(nums):
            if target - x in seen:
                return [seen[target - x], i]
            seen[x] = i
        return []`;
    const secs = sectionize(src);
    expect(secs[0]!.kind).toBe('signature');
    expect(secs[0]!.endLine).toBe(1);
    expect(secs[0]!.summary).toContain('twoSum');
    expect(secs.filter((s) => s.kind !== 'signature').length).toBeGreaterThan(1);
  });

  it('keeps one section per method when a class holds several', () => {
    const src = `class LRUCache:
    def __init__(self, capacity):
        self.cap = capacity
    def get(self, key):
        return -1`;
    const secs = sectionize(src);
    expect(secs[0]!.endLine).toBe(0);
    expect(secs.filter((s) => s.kind === 'signature').length).toBe(3);
  });

  it('produces a title, summary, and stable range for every section', () => {
    for (const s of sectionize(BFS)) {
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.summary.length).toBeGreaterThan(0);
      expect(s.endLine).toBeGreaterThanOrEqual(s.startLine);
    }
  });
});
