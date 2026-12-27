import { describe, expect, it } from 'vitest';
import { applySpacingOnly, formatCompleteSource } from './styleFormat';

describe('formatting leaves text and patterns alone', () => {
  it.each([
    ['python', 'x = 1  # O(n-1), a=b', '# O(n-1), a=b'],
    ['js', "s = s.replace(/[^a-z,{]/g,'-')", '/[^a-z,{]/g'],
    [
      'python',
      'def f():\n    """Uses a-b,c\n\n      x=1,y\n    """\n    return 1',
      '"""Uses a-b,c\n\n      x=1,y\n    """',
    ],
    ['js', 'const q=`a-b,c\n\n   x=1`', '`a-b,c\n\n   x=1`'],
    ['go', 'var q=`a-b,c\n\n   x=1`', '`a-b,c\n\n   x=1`'],
    ['java', 'String q="""\n   a-b,c\n\n   """;', '"""\n   a-b,c\n\n   """'],
  ])('%s: %s', (lang, source, kept) => {
    expect(formatCompleteSource(source, lang)).toContain(kept);
    expect(applySpacingOnly(source, lang)).toContain(kept);
  });

  it('keeps the wording of a block comment and spaces the code after it', () => {
    expect(applySpacingOnly('/* a-b\n   c-d,e\n*/\nx:=a-b', 'go')).toBe(
      '/* a-b\n   c-d,e\n*/\nx := a - b',
    );
  });

  it('keeps a sign with the Java value being cast', () => {
    expect(applySpacingOnly('x=(int)-1;', 'java')).toBe('x = (int) -1;');
    expect(applySpacingOnly('x=(a)-1;', 'java')).toBe('x = (a) - 1;');
  });
});
