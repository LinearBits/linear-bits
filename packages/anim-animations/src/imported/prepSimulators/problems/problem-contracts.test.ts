import { describe, expect, it } from 'vitest';
import { simulator as palindromeSimulator } from './check-palindrome-in-stream';
import { simulator as dictionarySimulator } from './dictionary-and-spell';
import { simulator as sorSimulator } from './sequentially-ordinal-rank-tracker';

describe('prep simulator problem contracts', () => {
  it('recognizes mirrored stream palindromes', () => {
    const palindromeFrames = palindromeSimulator.record({ chars: 'abccba' });
    const nonPalindromeFrames = palindromeSimulator.record({ chars: 'abc' });

    expect(palindromeFrames[palindromeFrames.length - 1]?.state.result).toBe(true);
    expect(nonPalindromeFrames[nonPalindromeFrames.length - 1]?.state.result).toBe(false);
    expect(palindromeSimulator.verdict?.(palindromeFrames)).toEqual({
      ok: true,
      label: 'true',
    });
    expect(palindromeSimulator.verdict?.(nonPalindromeFrames)).toMatchObject({ label: 'false' });
  });

  it('ranks locations by score descending and name ascending', () => {
    const frames = sorSimulator.record({
      ops: [
        { kind: 'add', name: 'bradford', score: 2 },
        { kind: 'add', name: 'branta', score: 3 },
        { kind: 'add', name: 'alameda', score: 3 },
        { kind: 'get' },
        { kind: 'get' },
      ],
    });

    expect(
      frames.filter((frame) => frame.move.type === 'GET').map((frame) => frame.state.result),
    ).toEqual(['alameda', 'branta']);
  });

  it('returns deterministic lexicographic dictionary suggestions', () => {
    const suggest = (words: string[]) => {
      const frames = dictionarySimulator.record({
        words,
        ops: [{ kind: 'suggest', prefix: 'ca', limit: 3 }],
      });
      return frames.find((frame) => frame.move.type === 'SUGGEST')?.state.suggestions;
    };

    expect(suggest(['cat', 'cats', 'car', 'card'])).toEqual(['car', 'card', 'cat']);
    expect(suggest(['card', 'car', 'cats', 'cat'])).toEqual(['car', 'card', 'cat']);
  });
});
