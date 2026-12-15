import { describe, expect, it } from 'vitest';
import { tokenizeLine, type SynType } from './typeAlongSyntax';

/** The token class at a given character index. */
function at(text: string, index: number, lang?: string): SynType {
  return tokenizeLine(text, lang)[index]!;
}
/** The distinct token class covering a word starting at `index` (word must be uniform). */
function wordType(text: string, index: number, len: number, lang?: string): SynType {
  const toks = tokenizeLine(text, lang);
  const slice = toks.slice(index, index + len);
  return slice.every((t) => t === slice[0]) ? slice[0]! : ('plain' as SynType);
}

describe('typeAlongSyntax.tokenizeLine', () => {
  it('colours declaration keywords and flow-control keywords differently', () => {
    expect(wordType('func f()', 0, 4)).toBe('kw'); // func
    expect(wordType('return x', 0, 6)).toBe('ctrl'); // return
    expect(wordType('if x {', 0, 2)).toBe('ctrl'); // if
  });

  it('keeps $ and _ inside identifiers and reads digit runs as numbers', () => {
    expect(wordType('$total_1 = 0', 0, 8)).toBe('var');
    expect(wordType('n := 100', 5, 3)).toBe('num');
    expect(wordType('n := 1e-3', 5, 4)).toBe('num');
  });

  it('colours primitive types and boolean/null literals', () => {
    expect(wordType('int n', 0, 3)).toBe('type');
    expect(wordType('var s string', 6, 6)).toBe('type'); // "string" starts at index 6
    expect(wordType('x := true', 6, 4)).toBe('num'); // true → literal (number hue)
  });

  it('marks an identifier before "(" as a function, else a variable', () => {
    expect(wordType('binarySearch(a)', 0, 12)).toBe('fn');
    expect(wordType('total = 0', 0, 5)).toBe('var');
    expect(wordType('Result r', 0, 6)).toBe('type'); // Capitalized → type
  });

  it('treats skippable glyphs between a name and "(" like whitespace for fn colour', () => {
    expect(wordType('push (x)', 0, 4)).toBe('fn');
    expect(wordType('push→(x)', 0, 4)).toBe('fn');
    expect(wordType('push\u2014(x)', 0, 4)).toBe('fn');
  });

  it('colours whole strings including quotes', () => {
    const toks = tokenizeLine('s := "a b c"');
    expect(toks[5]).toBe('str'); // opening quote
    expect(toks[10]).toBe('str'); // inside
    expect(toks[11]).toBe('str'); // closing quote
  });

  it('colours line comments to end of line', () => {
    const toks = tokenizeLine('x = 1 // set x');
    expect(toks[6]).toBe('comment');
    expect(toks[toks.length - 1]).toBe('comment');
    expect(toks[0]).toBe('var'); // x before the comment is untouched
  });

  it('colours numbers', () => {
    expect(wordType('n = 42', 4, 2)).toBe('num');
  });

  it('does not let a number swallow a member-access dot', () => {
    // "5.toString" — '5' is a number, '.' is an operator, not part of the number
    const toks = tokenizeLine('5.toString()');
    expect(toks[0]).toBe('num');
    expect(toks[1]).toBe('op');
    expect(toks[2]).toBe('fn'); // toString(
  });

  it('keeps a real fraction and a signed exponent inside one number', () => {
    expect(tokenizeLine('1.5').every((t) => t === 'num')).toBe(true);
    // 1e-10 must be one number — the '-' at index 2 stays 'num', not 'op'
    expect(tokenizeLine('1e-10').every((t) => t === 'num')).toBe(true);
    expect(tokenizeLine('0xff').every((t) => t === 'num')).toBe(true);
  });

  it('does not eat trailing letters after a decimal (10xff)', () => {
    const toks = tokenizeLine('10xff');
    expect(toks[0]).toBe('num'); // '1'
    expect(toks[1]).toBe('num'); // '0'
    expect(toks[2]).toBe('var'); // 'x' begins an identifier, not the number
  });

  it('treats "#" as a comment only in hash-comment languages', () => {
    expect(at('# note', 0, 'python')).toBe('comment');
    expect(at('# note', 0, 'go')).not.toBe('comment');
  });

  it('does not colour Python floor division as a comment', () => {
    const types = tokenizeLine('mid = (lo + hi) // 2', 'python');
    expect(types.includes('comment')).toBe(false);
    expect(
      tokenizeLine('x // note', 'go')
        .slice(2)
        .every((t) => t === 'comment'),
    ).toBe(true);
  });
});
