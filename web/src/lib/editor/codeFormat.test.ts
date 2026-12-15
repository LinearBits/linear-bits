import { beforeAll, describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import {
  alignLineTexts,
  formatEditorText,
  indentExtensionsForLang,
  splitForAlign,
} from './codeFormat';
import { languageExtension, loadLanguageExtension } from './languageExtension';

beforeAll(async () => {
  await loadLanguageExtension('go');
  await loadLanguageExtension('python');
});

describe('formatEditorText', () => {
  it('re-indents with language-aware rules', () => {
    const state = EditorState.create({
      doc: 'func main() {\nreturn 1\n}',
      extensions: [...indentExtensionsForLang('go'), languageExtension('go')!],
    });
    const formatted = formatEditorText(state, 'go');
    expect(formatted).toContain('\treturn 1');
  });

  it('infers Python from the document grammar rather than its indent unit', () => {
    // `formatDocument` (Mod-Shift-f) passes no language, so the language has to come from
    // the editor's own grammar. Inferring it from the indent unit answered 'javascript' for
    // every non-Go document, and brace formatting flattens Python to column 0.
    const state = EditorState.create({
      doc: 'def solve(nums):\n    total = 0\n    for n in nums:\n        total += n\n    return total\n',
      extensions: [...indentExtensionsForLang('python'), languageExtension('python')!],
    });

    const formatted = formatEditorText(state);
    const lines = formatted.split('\n');
    const indentOf = (line: string) => /^\s*/.exec(line)?.[0].length ?? 0;

    // Brace formatting has no braces to count in Python, so it re-emitted every line at
    // depth 0 and destroyed the block structure. Python rules keep the nesting.
    expect(lines[0]).toBe('def solve(nums):');
    expect(indentOf(lines[1]!)).toBeGreaterThan(0);
    expect(indentOf(lines[3]!)).toBeGreaterThan(indentOf(lines[2]!));
    expect(lines[3]!.trim()).toBe('total += n');
    expect(indentOf(lines[4]!)).toBe(indentOf(lines[1]!));
  });
});

describe('splitForAlign', () => {
  it('splits := assignments', () => {
    expect(splitForAlign('x := 1', '=')).toEqual(['x ', ':=', ' 1']);
  });

  it('splits spaced = assignments', () => {
    expect(splitForAlign('count = len(a)', '=')).toEqual(['count', ' = ', 'len(a)']);
  });

  it('rejects == comparisons', () => {
    expect(splitForAlign('a == b', '=')).toBeNull();
  });

  it('keeps a tight = and compound operators whole', () => {
    expect(splitForAlign('a=1', '=')).toEqual(['a', '=', '1']);
    expect(splitForAlign('x += 1', '=')).toEqual(['x ', '+=', ' 1']);
    expect(splitForAlign('x //= 2', '=')).toEqual(['x ', '//=', ' 2']);
    expect(splitForAlign('mask >>= 1', '=')).toEqual(['mask ', '>>=', ' 1']);
    expect(splitForAlign('a <= b', '=')).toBeNull();
  });

  it('never deletes the operator when aligning', () => {
    // "Align =" used to turn these into "a 1" / "bb2" and "x +   1".
    expect(alignLineTexts(['a=1', 'bb=2'])).toEqual(['a =1', 'bb=2']);
    expect(alignLineTexts(['total = 0', 'x += 1'])).toEqual(['total = 0', 'x    += 1']);
  });

  it('ignores delimiters inside string literals and comments', () => {
    expect(splitForAlign('print("a = b")', '=')).toBeNull();
    expect(splitForAlign('// a = b', '=')).toBeNull();
    expect(splitForAlign('msg = "k = v"', '=')).toEqual(['msg', ' = ', '"k = v"']);
    expect(splitForAlign('{"a:b": 1}', ':')).toEqual(['{"a:b"', ':', ' 1}']);
    expect(alignLineTexts(['longName = 1', 'print("a = b")'])).toBeNull();
    expect(alignLineTexts(['s = "x = y"', 'longer = 2'])).toEqual([
      's      = "x = y"',
      'longer = 2',
    ]);
  });
});

describe('alignLineTexts', () => {
  it('pads prefixes so delimiters line up', () => {
    expect(alignLineTexts(['a := 1', 'bb := 2', 'ccc := 3'])).toEqual([
      'a   := 1',
      'bb  := 2',
      'ccc := 3',
    ]);
  });

  it('aligns spaced equals', () => {
    expect(alignLineTexts(['x = 1', 'yy = 2'])).toEqual(['x  = 1', 'yy = 2']);
  });

  it('returns null when a line has no delimiter', () => {
    expect(alignLineTexts(['a = 1', 'no assign here'])).toBeNull();
  });
});
