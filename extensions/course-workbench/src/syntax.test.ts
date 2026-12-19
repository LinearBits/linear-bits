import { describe, expect, it } from 'vitest';
import { tokenizeCode } from './syntax';

describe('syntax tokenizer', () => {
  it('round-trips Go, Java, and Python snippets losslessly', () => {
    const samples = [
      'view := s[:n:n] // isolate backing array\nfor i, x := range nums {\n\tsum += x\n}',
      'Comparator.comparingInt((int[] s) -> s[0]).thenComparingInt(s -> s[1]);',
      '# O(1) amortized popleft\ndef drain(q):\n\treturn [q.popleft() for _ in range(len(q))]',
    ];
    for (const sample of samples) {
      const rebuilt = tokenizeCode(sample)
        .map((token) => token.text)
        .join('');
      expect(rebuilt).toBe(sample);
    }
  });

  it('classifies keywords, strings, comments, numbers, and calls', () => {
    const tokens = tokenizeCode('func solve(n int) { return "ok" } // 42');
    expect(tokens.some((t) => t.kind === 'keyword' && t.text === 'func')).toBe(true);
    expect(tokens.some((t) => t.kind === 'fn' && t.text === 'solve')).toBe(true);
    expect(tokens.some((t) => t.kind === 'string' && t.text === '"ok"')).toBe(true);
    expect(tokens.some((t) => t.kind === 'comment' && t.text === '// 42')).toBe(true);
  });
});
