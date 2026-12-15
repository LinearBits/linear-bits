import { describe, expect, it } from 'vitest';
import { strictRecallDraft } from './strictRecall';

const reference = `package main

func solve(n int) int {
\treturn n + 1
}
`;

describe('strictRecallDraft', () => {
  it('passes through an empty draft unchanged', () => {
    expect(strictRecallDraft(reference, '')).toBe('');
  });

  it('accepts a matching prefix on the current line', () => {
    const refLines = reference.split('\n');
    const partial = refLines.slice(0, 3).join('\n') + '\n\tretur';
    expect(strictRecallDraft(reference, partial)).toBe(partial);
  });

  it('clears the attempt on wrong char on current line', () => {
    const refLines = reference.split('\n');
    const bad = refLines.slice(0, 3).join('\n') + '\n\treturx';
    expect(strictRecallDraft(reference, bad)).toBe('');
  });

  it('clears the attempt on wrong completed line', () => {
    const draft = `package main

func solve(n int) int {
\treturn n + 2
}
`;
    expect(strictRecallDraft(reference, draft)).toBe('');
  });

  it('clears the attempt when draft has extra lines beyond reference', () => {
    const draft = `${reference}extra line\n`;
    expect(strictRecallDraft(reference, draft)).toBe('');
  });

  it('passes through a full match', () => {
    expect(strictRecallDraft(reference, reference)).toBe(reference);
  });

  it('keeps the attempt when the learner skips a blank reference line the hint skips', () => {
    const twoFuncs = `func a() {
}

func b() {
}
`;
    const draft = 'func a() {\n}\nfunc b';
    expect(strictRecallDraft(twoFuncs, draft)).toBe(draft);
  });

  it('keeps the attempt when the learner adds a blank line the reference lacks', () => {
    const draft = 'package main\n\n\nfunc solve(n int) int {';
    expect(strictRecallDraft(reference, draft)).toBe(draft);
  });

  it('resets on wrong indentation only when whitespace is significant', () => {
    const draft = 'package main\n\nfunc solve(n int) int {\n  return n + 1\n';
    expect(strictRecallDraft(reference, draft)).toBe(draft);
    expect(strictRecallDraft(reference, draft, '', false)).toBe('');
    const indented = 'package main\n\nfunc solve(n int) int {\n\tretur';
    expect(strictRecallDraft(reference, indented, '', false)).toBe(indented);
  });

  it('keeps the attempt when CodeMirror auto-pairs closing brackets or quotes on the active line', () => {
    expect(strictRecallDraft(reference, 'package main\n\nfunc solve()')).toBe(
      'package main\n\nfunc solve()',
    );
    expect(strictRecallDraft('s := fmt.Sprintf("hi")', 's := fmt.Sprintf("")')).toBe(
      's := fmt.Sprintf("")',
    );
    expect(strictRecallDraft(reference, 'package main\n\nfunc solve(x)')).toBe('');
    expect(strictRecallDraft(reference, 'package main\n\nfunc solve]')).toBe('');
  });
});
