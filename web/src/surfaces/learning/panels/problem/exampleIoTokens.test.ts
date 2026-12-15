import { describe, expect, it } from 'vitest';
import { splitIoLines, tokenizeIoValue, type IoToken } from './exampleIoTokens';

function kinds(tokens: readonly IoToken[]) {
  return tokens.filter((t) => t.kind !== 'ws').map((t) => [t.kind, t.text]);
}

describe('tokenizeIoValue', () => {
  it('round-trips the source text', () => {
    const sources = [
      '12 - (4 - 10)',
      '{"employees": [{"id": 1, "name": "Joe"}], "ok": true}',
      'dp[i] = dp[i - 1] + dp[i - 2]',
      '"unterminated',
    ];
    for (const source of sources) {
      expect(
        tokenizeIoValue(source)
          .map((t) => t.text)
          .join(''),
      ).toBe(source);
    }
  });

  it('reads a minus as a sign only where a value can start', () => {
    expect(kinds(tokenizeIoValue('-(3 + 45) + 7'))).toEqual([
      ['op', '-'],
      ['bracket', '('],
      ['num', '3'],
      ['op', '+'],
      ['num', '45'],
      ['bracket', ')'],
      ['op', '+'],
      ['num', '7'],
    ]);
    expect(kinds(tokenizeIoValue('[-1, 4-2]'))).toEqual([
      ['bracket', '['],
      ['num', '-1'],
      ['punct', ','],
      ['num', '4'],
      ['op', '-'],
      ['num', '2'],
      ['bracket', ']'],
    ]);
  });

  it('tells object keys from string values and keys brackets by depth', () => {
    const tokens = tokenizeIoValue('{"a": ["b", null], c: 1.5e3}');
    expect(kinds(tokens)).toEqual([
      ['bracket', '{'],
      ['key', '"a"'],
      ['punct', ':'],
      ['bracket', '['],
      ['str', '"b"'],
      ['punct', ','],
      ['lit', 'null'],
      ['bracket', ']'],
      ['punct', ','],
      ['key', 'c'],
      ['punct', ':'],
      ['num', '1.5e3'],
      ['bracket', '}'],
    ]);
    expect(tokens.filter((t) => t.kind === 'bracket').map((t) => t.depth)).toEqual([0, 1, 1, 0]);
  });
});

describe('splitIoLines', () => {
  it('breaks whitespace tokens at newlines and drops empty fragments', () => {
    const lines = splitIoLines(tokenizeIoValue('{\n  "a": 1\n}'));
    expect(lines.map((line) => line.map((t) => t.text).join(''))).toEqual(['{', '  "a": 1', '}']);
  });
});
