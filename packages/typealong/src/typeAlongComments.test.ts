import { describe, expect, it } from 'vitest';
import { buildCommentMask } from './typeAlongComments';

function marked(source: string, lang?: string): string {
  const mask = buildCommentMask(source, lang);
  return [...source].map((ch, i) => (mask[i] ? '·' : ch)).join('');
}

describe('buildCommentMask', () => {
  it('marks // line comments to end of line', () => {
    expect(marked('x // note\ny')).toBe('x ·······\ny');
  });

  it('marks # only for hash-comment languages', () => {
    expect(marked('x # note', 'python')).toBe('x ······');
    expect(marked('x # note', 'go')).toBe('x # note');
  });

  it('keeps Python floor division typeable instead of treating // as a comment', () => {
    // `mid = (lo + hi) // 2` used to auto-skip everything from the operator on.
    expect(marked('mid = (lo + hi) // 2', 'python')).toBe('mid = (lo + hi) // 2');
    expect(marked('n //= 10  # drop a digit', 'python')).toBe('n //= 10  ··············');
    expect(marked('x = a // 2', 'go')).toBe('x = a ····');
  });

  it('marks multi-line block comments (newlines inside the span included)', () => {
    // Newlines inside /* … */ are masked too, so they render as · here.
    expect(marked('a /*\nb\n*/ c')).toBe('a ······· c');
    const mask = buildCommentMask('a /*\nb\n*/ c');
    expect(mask.filter(Boolean).length).toBe(7); // / * \n b \n * /
  });

  it('leaves comment markers inside strings unmarked', () => {
    expect(marked('"// keep" # x', 'python')).toBe('"// keep" ···');
  });

  it('resolves language aliases before choosing the comment style', () => {
    expect(marked('m = n // 2 # half', 'python3')).toBe('m = n // 2 ······');
    expect(marked('m = n // 2 # half', ' Python ')).toBe('m = n // 2 ······');
  });

  it('does not treat backslash as an escape inside Go raw backtick strings', () => {
    expect(marked('re := `^\\d+\\` // comment\nx := 1', 'go')).toBe(
      're := `^\\d+\\` ··········\nx := 1',
    );
  });

  it('masks Python triple-quoted docstrings while keeping assigned triple-quoted strings typeable', () => {
    expect(
      marked('def f(x):\n    """Compute "sum" # fast."""\n    return x # done', 'python'),
    ).toBe('def f(x):\n    ···························\n    return x ······');
    expect(marked('s = """a "quoted" # literal""" # trailing', 'python')).toBe(
      's = """a "quoted" # literal""" ··········',
    );
  });
});
