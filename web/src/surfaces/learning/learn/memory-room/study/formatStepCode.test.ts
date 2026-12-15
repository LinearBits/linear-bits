import { describe, expect, it } from 'vitest';
import { composeStepCode, formatStepCode, spaceGoOperators } from './formatStepCode';

describe('formatStepCode', () => {
  it('puts each top-level statement on its own line and keeps literals inline', () => {
    expect(
      formatStepCode(
        'q := [][3]int{{0, 0, k}}; vis[0][0][k] = true; dirs := [4][2]int{{0, 1}, {0, -1}}',
        '  ',
      ),
    ).toBe('q := [][3]int{{0, 0, k}}\nvis[0][0][k] = true\ndirs := [4][2]int{{0, 1}, {0, -1}}');
  });

  it('indents block bodies and keeps for-clause semicolons', () => {
    expect(
      formatStepCode(
        "for j := 0; j < len(buf); j++ { if c == 'a' { continue }; buf[j] = c }; return -1",
        '  ',
      ),
    ).toBe(
      [
        'for j := 0; j < len(buf); j++ {',
        "  if c == 'a' {",
        '    continue',
        '  }',
        '  buf[j] = c',
        '}',
        'return -1',
      ].join('\n'),
    );
  });

  it('leaves semicolons inside strings and parentheses alone', () => {
    expect(
      formatStepCode('s := "a; b"; sort.Slice(x, func(i, j int) bool { return i < j })', '  '),
    ).toBe('s := "a; b"\nsort.Slice(x, func(i, j int) bool { return i < j })');
  });

  it('keeps else on the closing brace line', () => {
    expect(formatStepCode('if ok { a++ } else { b++ }', '  ')).toBe(
      'if ok {\n  a++\n} else {\n  b++\n}',
    );
  });

  it('spaces comparison, assignment and logical operators and commas the way gofmt does', () => {
    expect(formatStepCode('if sum==target { return []int{left+1,right+1} }', '  ')).toBe(
      'if sum == target {\n  return []int{left+1, right+1}\n}',
    );
    expect(formatStepCode('for i:=0;i<n;i++ { a[i]+=b[i] }', '  ')).toBe(
      'for i := 0; i < n; i++ {\n  a[i] += b[i]\n}',
    );
  });
});

describe('spaceGoOperators', () => {
  it('leaves literals, channel ops, shifts and increments alone', () => {
    expect(spaceGoOperators('s:="a==b,c"')).toBe('s := "a==b,c"');
    expect(spaceGoOperators('v:=<-ch')).toBe('v := <-ch');
    expect(spaceGoOperators('x<<=1')).toBe('x <<= 1');
    expect(spaceGoOperators('mask:=1<<k')).toBe('mask := 1<<k');
    expect(spaceGoOperators('i++')).toBe('i++');
    expect(spaceGoOperators("ok:=c!='a'&&c>='0'")).toBe("ok := c != 'a' && c >= '0'");
  });
});

describe('composeStepCode', () => {
  const twoSumSorted = [
    'left, right := 0, len(nums)-1; for left < right { sum := nums[left] + nums[right]',
    'if sum > target { right-- }',
    'if sum == target { return []int{left + 1, right + 1} }; if sum < target { left++ } }; return nil',
  ];

  it('lays out steps that slice one program so every brace closes its own block', () => {
    expect(composeStepCode(twoSumSorted, '  ')).toEqual([
      'left, right := 0, len(nums)-1\nfor left < right {\n  sum := nums[left] + nums[right]',
      'if sum > target {\n  right--\n}',
      [
        '  if sum == target {',
        '    return []int{left + 1, right + 1}',
        '  }',
        '  if sum < target {',
        '    left++',
        '  }',
        '}',
        'return nil',
      ].join('\n'),
    ]);
    // One at a time, the loop's closing brace had no block and was glued on.
    expect(formatStepCode(twoSumSorted[2]!, '  ')).toContain('} }');
    const lines = composeStepCode(twoSumSorted, '  ').join('\n').split('\n');
    expect(lines.filter((line) => /\} *\}/.test(line))).toEqual([]);
  });

  it('closes a block the last sliced step leaves open', () => {
    expect(
      composeStepCode(
        ['for i := 0; i < n; i++ { for j := 0; j < n; j++ {', 'x++ } }; if ok {'],
        '  ',
      ),
    ).toEqual([
      'for i := 0; i < n; i++ {\n  for j := 0; j < n; j++ {',
      '    x++\n  }\n}\nif ok {\n}',
    ]);
  });

  it('keeps standalone steps as written and passes prose through', () => {
    expect(
      composeStepCode(
        [
          'dp := make([]int, n+1)',
          null,
          'for i := range w { for c := cap; c >= w[i]; c-- {',
          'return dp[cap]',
        ],
        '  ',
      ),
    ).toEqual([
      'dp := make([]int, n+1)',
      null,
      'for i := range w {\n  for c := cap; c >= w[i]; c-- {',
      'return dp[cap]',
    ]);
  });
});
