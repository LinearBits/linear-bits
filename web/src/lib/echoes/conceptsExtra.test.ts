import { describe, expect, it } from 'vitest';
import { matchConcepts } from './concepts';
import { extractBlocks } from './extract';

describe('concept matchers — expanded coverage', () => {
  it('names the new high-value concepts', () => {
    expect(matchConcepts('sort.Slice(edges, func(i, j int) bool { return true })')).toContain(
      'sort-call',
    );
    expect(matchConcepts('type ListNode struct {')).toContain('node-struct');
    expect(matchConcepts('m, n := len(grid), len(grid[0])')).toContain('grid-dims');
    expect(matchConcepts('lo = mid + 1')).toContain('binary-search-bound');
    expect(matchConcepts('dp[a] = dp[a-c] + 1')).toContain('dp-transition');
    expect(matchConcepts('fast = fast.Next.Next')).toContain('fast-slow-pointer');
    expect(matchConcepts('best = max(best, cur)')).toContain('running-best');
    expect(matchConcepts('parent[x] = find(parent[x])')).toContain('union-find');
    expect(matchConcepts('dummy := &ListNode{}')).toContain('dummy-node');
  });

  it('two pointers requires a convergence header (no insertion-sort false positive)', () => {
    const insertion = 'for i := 1; i < n; i++ {\n\tfor j := i; j > 0; j-- {\n\t}\n}';
    expect(matchConcepts(insertion)).not.toContain('two-pointer-move');
    const real = 'for lo < hi {\n\tlo++\n\thi--\n}';
    expect(matchConcepts(real)).toContain('two-pointer-move');
  });

  it('names corpus micro-patterns added for the library expansion', () => {
    expect(matchConcepts('if v, ok := memo[k]; ok {\n\treturn v\n}')).toContain('memo-hit');
    expect(matchConcepts('if key in memo:\n\treturn memo[key]')).toContain('memo-hit');
    expect(matchConcepts('dirs := [4][2]int{{0, 1}, {0, -1}, {1, 0}, {-1, 0}}')).toContain(
      'grid-dirs',
    );
    expect(matchConcepts('if r < 0 || r >= m || c < 0 || c >= n {\n\treturn\n}')).toContain(
      'in-bounds',
    );
    expect(matchConcepts('lo, hi := 0, len(nums)-1')).toContain('binary-search-init');
    expect(matchConcepts('cur = cur.Next')).toContain('list-advance');
    expect(matchConcepts('cur.Next = prev')).toContain('reverse-links');
    expect(
      matchConcepts('row := make([]int, len(path))\ncopy(row, path)\n*res = append(*res, row)'),
    ).toContain('path-snapshot');
    expect(matchConcepts('queens[row] = -1 // backtrack')).toContain('backtrack-undo');
    expect(matchConcepts('for len(stack) > 0 && stack[len(stack)-1] > v {')).toContain(
      'mono-stack',
    );
    expect(matchConcepts('carry = sum / 10\ndigit := sum % 10')).toContain('carry-digit');
    expect(matchConcepts('xorAll ^= v')).toContain('xor-fold');
    expect(matchConcepts("cur = cur.children[ch-'a']")).toContain('trie-descend');
    expect(matchConcepts("grid[r][c] = '0'")).toContain('flood-mark');
    expect(matchConcepts("board[r][c] = '#'")).toContain('flood-mark');
  });

  it('recognises sliding-window forms used in the corpus', () => {
    const fixedK = [
      'sum := 0',
      'for i := 0; i < k; i++ { sum += values[i] }',
      'for right := k; right < len(values); right++ {',
      '  sum += values[right] - values[right-k]',
      '}',
    ].join('\n');
    expect(matchConcepts(fixedK)).toContain('window-slide');

    const expandShrink = [
      'best, left := 0, 0',
      'for right := 0; right < len(s); right++ {',
      '  if i, ok := seen[c]; ok && i >= left {',
      '    left = i + 1',
      '  }',
      '}',
    ].join('\n');
    expect(matchConcepts(expandShrink)).toContain('window-slide');

    const freqWindow = [
      'for r := 0; r < len(s); r++ {',
      '  freq[s[r]]--',
      '  for need == 0 {',
      '    freq[s[l]]++',
      '    l++',
      '  }',
      '}',
    ].join('\n');
    expect(matchConcepts(freqWindow)).toContain('window-slide');
  });

  it('does not treat a bare += as a sliding window', () => {
    expect(matchConcepts('total += nums[i]')).not.toContain('window-slide');
    expect(matchConcepts('sum += 1')).not.toContain('window-slide');
  });
});

describe('extraction — boilerplate is excluded', () => {
  it('drops import/package sections and never blocks on them', () => {
    const code = [
      'import java.util.*;',
      'import java.util.ArrayList;',
      '',
      'int solve(int[] a) {',
      '  int n = a.length;',
      '  return n;',
      '}',
    ].join('\n');
    const blocks = extractBlocks({
      problemId: 'p',
      title: 'P',
      difficulty: 'Easy',
      lang: 'java',
      code,
    });
    expect(blocks.every((b) => !/^import\b/.test(b.snippet))).toBe(true);
  });
});
