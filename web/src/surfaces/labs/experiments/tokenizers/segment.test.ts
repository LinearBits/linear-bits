import { describe, expect, it } from 'vitest';
import { simulateTokenizer } from './segment';
import { DEFAULT_PARAMS } from './tokenizers';

const texts = (pattern: string, input: string) =>
  simulateTokenizer('pattern', input, { ...DEFAULT_PARAMS, pattern }).tokens.map((t) => [
    t.text,
    t.start,
    t.end,
  ]);

describe('pattern tokenizer', () => {
  it('splits on the delimiter and never emits a capture group as a token', () => {
    expect(texts('\\s*(,)\\s*', 'red , green,blue')).toEqual([
      ['red', 0, 3],
      ['green', 6, 11],
      ['blue', 12, 16],
    ]);
  });

  it('matches String#split for an empty-width delimiter', () => {
    expect(texts('', 'abc').map(([text]) => text)).toEqual('abc'.split(''));
  });

  it('rejects ReDoS patterns, backreferences, and overly long inputs without hanging (F047)', () => {
    const evilInput = `${'a'.repeat(40)}!`;
    for (const pattern of [
      '(a+)+',
      '(.+)*',
      '(a|aa)+',
      '((a+))+',
      '(a{1,5})+',
      'a{100}',
      '(a)\\1',
    ]) {
      const result = simulateTokenizer('pattern', evilInput, { ...DEFAULT_PARAMS, pattern });
      expect(result.tokens).toEqual([]);
      expect(result.error, `expected error for pattern ${pattern}`).toBeTruthy();
    }

    const tooLongPattern = simulateTokenizer('pattern', 'a,b', {
      ...DEFAULT_PARAMS,
      pattern: 'a'.repeat(205),
    });
    expect(tooLongPattern.error).toMatch(/too long/i);

    const tooLongInput = simulateTokenizer('pattern', 'a,'.repeat(2500), {
      ...DEFAULT_PARAMS,
      pattern: ',',
    });
    expect(tooLongInput.error).toMatch(/too long/i);
  });
});

describe('path hierarchy tokenizer', () => {
  const spans = (input: string, reverse: boolean) =>
    simulateTokenizer('path-hierarchy', input, {
      ...DEFAULT_PARAMS,
      delimiter: '/',
      reverse,
    }).tokens.map((t) => [t.text, input.slice(t.start, t.end)]);

  it('highlights the whole source span when a segment is empty', () => {
    expect(spans('a//b', false)).toEqual([
      ['a', 'a'],
      ['a/b', 'a//b'],
    ]);
    expect(spans('a//b', true)).toEqual([
      ['a/b', 'a//b'],
      ['b', 'b'],
    ]);
  });
});

describe('subword tokenizers', () => {
  const tokens = (id: 'bpe' | 'wordpiece' | 'sentencepiece-unigram', input: string) =>
    simulateTokenizer(id, input, DEFAULT_PARAMS).tokens;

  it('keeps an emoji whole instead of splitting it into lone surrogates', () => {
    expect(tokens('bpe', '🙂').map((t) => [t.text, t.start, t.end])).toEqual([['🙂', 0, 2]]);
  });

  it('reports spans in the original input when lowercasing changes its length', () => {
    const input = 'İstanbul token';
    for (const id of ['bpe', 'wordpiece', 'sentencepiece-unigram'] as const) {
      const spans = tokens(id, input);
      expect(spans.at(-1)?.end).toBe(input.length);
      for (const t of spans) expect(t.start <= t.end && t.end <= input.length).toBe(true);
    }
  });
});
