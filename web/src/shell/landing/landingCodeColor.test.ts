import { describe, expect, it } from 'vitest';
import { highlightLandingCode, type LandingCodeKind } from './landingCodeColor';

function texts(
  code: string,
  lang: 'go' | 'python' | 'java' | 'typescript',
  kind: LandingCodeKind,
): string[] {
  return highlightLandingCode(code, lang)
    .filter((token) => token.kind === kind)
    .map((token) => token.text);
}

describe('highlightLandingCode', () => {
  it('colors the Go two-sum preview and keeps every character', () => {
    const code = `func twoSum(numbers []int, target int) []int {
    l, r := 0, len(numbers)-1
    return nil
}`;
    const tokens = highlightLandingCode(code, 'go');
    expect(tokens.map((token) => token.text).join('')).toBe(code);
    expect(texts(code, 'go', 'kw')).toEqual(['func', 'return', 'nil']);
    expect(texts(code, 'go', 'fn')).toEqual(['twoSum', 'len']);
    expect(texts(code, 'go', 'type')).toEqual(['int', 'int', 'int']);
    expect(texts(code, 'go', 'num')).toEqual(['0', '1']);
    expect(texts(code, 'go', 'op')).toContain(':=');
  });

  it('colors Python keywords, hints, and calls', () => {
    const code = `def two_sum(numbers: list[int], target: int) -> list[int]:
    while l < r:
        if total == target:
            return [l + 1, r + 1]
        elif total < target:
            l += 1
    return []`;
    expect(
      highlightLandingCode(code, 'python')
        .map((token) => token.text)
        .join(''),
    ).toBe(code);
    expect(texts(code, 'python', 'kw')).toEqual(
      expect.arrayContaining(['def', 'while', 'if', 'return', 'elif']),
    );
    expect(texts(code, 'python', 'fn')).toEqual(['two_sum']);
    expect(texts(code, 'python', 'type')).toEqual(['list', 'int', 'int', 'list', 'int']);
    expect(texts(code, 'python', 'op')).toEqual(expect.arrayContaining(['->', '+=', '==']));
  });

  it('colors Java keywords and the method name', () => {
    const code = `public int[] twoSum(int[] numbers, int target) {
    while (l < r) {
        if (sum == target) return new int[]{l + 1, r + 1};
        else r--;
    }
    return new int[]{};
}`;
    expect(
      highlightLandingCode(code, 'java')
        .map((token) => token.text)
        .join(''),
    ).toBe(code);
    expect(texts(code, 'java', 'kw')).toEqual(
      expect.arrayContaining(['public', 'int', 'while', 'if', 'return', 'new', 'else']),
    );
    expect(texts(code, 'java', 'fn')).toEqual(['twoSum']);
    expect(texts(code, 'java', 'num')).toEqual(['1', '1']);
    expect(texts(code, 'java', 'op')).toContain('--');
  });

  it('keeps comments and strings out of the keyword colors', () => {
    const code = `// return nil\n"func"\nr := 1`;
    expect(texts(code, 'go', 'com')).toEqual(['// return nil']);
    expect(texts(code, 'go', 'str')).toEqual(['"func"']);
    expect(texts(code, 'go', 'kw')).toEqual([]);
    expect(texts(code, 'go', 'num')).toEqual(['1']);
  });

  it('colors TypeScript keywords, types, strings, comments, and arrow operators', () => {
    const code = `const seen = new Map<number, number>(); // index map\nif (seen.has(target)) return 'ok';`;
    expect(
      highlightLandingCode(code, 'typescript')
        .map((token) => token.text)
        .join(''),
    ).toBe(code);
    expect(texts(code, 'typescript', 'kw')).toEqual(
      expect.arrayContaining(['const', 'new', 'if', 'return']),
    );
    expect(texts(code, 'typescript', 'type')).toEqual(expect.arrayContaining(['Map', 'number']));
    expect(texts(code, 'typescript', 'fn')).toEqual(['has']);
    expect(texts(code, 'typescript', 'str')).toEqual(["'ok'"]);
    expect(texts(code, 'typescript', 'com')).toEqual(['// index map']);
  });
});
