import { describe, expect, it } from 'vitest';
import { matchScore } from './codeDiff';

describe('matchScore', () => {
  it('ignores trailing blank-line trim differences when content matches', () => {
    const ref = 'func main() {\n}\n';
    const draft = 'func main() {\n}';
    expect(matchScore(ref, draft)).toBe(100);
  });

  it('returns 100% for identical sources', () => {
    const code = 'package main\n\nfunc solve() int {\n\treturn 42\n}';
    expect(matchScore(code, code)).toBe(100);
  });

  it('never reads 100 until every line matches', () => {
    const ref = Array.from({ length: 200 }, (_, i) => `line${i}`).join('\n');
    const draft = ref.replace('line199', 'oops');
    expect(matchScore(ref, draft)).toBe(99);
  });

  it('scores partial matches below 100', () => {
    const ref = 'one\ntwo\nthree';
    const draft = 'one\nTWO\nthree';
    expect(matchScore(ref, draft)).toBeLessThan(100);
    expect(matchScore(ref, draft)).toBeGreaterThan(0);
  });

  it('ignores indentation differences by default but flags them when ignoreWhitespace is false', () => {
    const ref = 'func f() {\n\treturn 1\n}';
    const draft = 'func f() {\n  return 1\n}';
    expect(matchScore(ref, draft)).toBe(100);

    expect(matchScore(ref, draft, false)).toBeLessThan(100);
  });

  it('scores 100 when a complete recall omits an interior blank reference line', () => {
    const ref = 'a\nb\n\nc\nd\ne';
    const draft = 'a\nb\nc\nd\ne';
    expect(matchScore(ref, draft)).toBe(100);
    expect(matchScore(ref, draft, false)).toBe(100);
  });
});
