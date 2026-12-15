import { describe, expect, it } from 'vitest';
import { analyzeAlgorithm } from './typeAlongConcepts';

const BFS = `func bfs(n int, edges [][]int, start int) []int {
	adj := make([][]int, n+1)
	for _, e := range edges { adj[e[0]] = append(adj[e[0]], e[1]) }
	dist := make([]int, n+1)
	q := []int{start}
	for len(q) > 0 {
		cur := q[0]
		q = q[1:]
		for _, nb := range adj[cur] {
			if dist[nb] == -1 { dist[nb] = dist[cur] + 1; q = append(q, nb) }
		}
	}
	return dist
}`;

const RECURSIVE = `def fib(n):
    if n < 2:
        return n
    return fib(n - 1) + fib(n - 2)`;

describe('analyzeAlgorithm', () => {
  it('names BFS as the dominant pattern and surfaces graph + queue concepts', () => {
    const brief = analyzeAlgorithm(BFS);
    expect(brief.pattern).toBe('Breadth-First Search');
    const ids = brief.concepts.map((c) => c.id);
    expect(ids).toContain('bfs');
    expect(ids).toContain('adjacency-list');
    expect(brief.summary).toBeTruthy();
  });

  it('detects self-recursion structurally', () => {
    const brief = analyzeAlgorithm(RECURSIVE);
    expect(brief.concepts.some((c) => c.id === 'recursion')).toBe(true);
  });

  it('does not call a helper invoked once from another function recursion', () => {
    const goHelper = `func max(a, b int) int {
	if a > b { return a }
	return b
}

func solve(nums []int) int {
	return max(nums[0], nums[1])
}`;
    const pyHelper = `def helper(x):
    return x * 2

def solve(n):
    return helper(n)`;
    expect(analyzeAlgorithm(goHelper).concepts.some((c) => c.id === 'recursion')).toBe(false);
    expect(analyzeAlgorithm(pyHelper).concepts.some((c) => c.id === 'recursion')).toBe(false);
  });

  it('detects recursion in Java methods and Go receiver methods', () => {
    const java = `class Solution {
    public int depth(TreeNode node) {
        if (node == null) return 0;
        return 1 + Math.max(depth(node.left), depth(node.right));
    }
}`;
    const goMethod = `func (s *Solver) dfs(i int) {
	if i > s.n { return }
	s.dfs(i + 1)
}`;
    expect(analyzeAlgorithm(java).concepts.some((c) => c.id === 'recursion')).toBe(true);
    expect(analyzeAlgorithm(goMethod).concepts.some((c) => c.id === 'recursion')).toBe(true);
  });

  it('folds in authored tags with known glyphs', () => {
    const brief = analyzeAlgorithm('x := 1', { tags: ['dynamic-programming', 'array'] });
    const dp = brief.concepts.find((c) => c.id === 'dynamic-programming');
    expect(dp?.glyph).toBe('dp');
    expect(brief.concepts.some((c) => c.id === 'array')).toBe(true);
  });

  it('drops difficulty tags and prettifies unknown ones', () => {
    const brief = analyzeAlgorithm('x := 1', { tags: ['medium', 'bit-manipulation'] });
    expect(brief.concepts.some((c) => c.id === 'medium')).toBe(false);
    const bit = brief.concepts.find((c) => c.id === 'bit-manipulation');
    expect(bit?.name).toBe('Bit Manipulation');
  });

  it('passes through complexity labels', () => {
    const brief = analyzeAlgorithm(BFS, { timeLabel: 'O(V+E)', spaceLabel: 'O(V)' });
    expect(brief.complexity.time).toBe('O(V+E)');
    expect(brief.complexity.space).toBe('O(V)');
  });

  it('never throws and returns an empty-ish brief on trivial input', () => {
    const brief = analyzeAlgorithm('');
    expect(brief.pattern).toBeNull();
    expect(Array.isArray(brief.concepts)).toBe(true);
  });
});
