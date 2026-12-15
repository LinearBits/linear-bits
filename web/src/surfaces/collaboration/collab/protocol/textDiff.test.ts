import { describe, expect, it } from 'vitest';
import { mergePreSyncText, mergeTextEdits, textSpanChange } from './textDiff';

function apply(current: string, next: string): string {
  const change = textSpanChange(current, next);
  if (!change) return current;
  return current.slice(0, change.from) + change.insert + current.slice(change.to);
}

describe('mergePreSyncText', () => {
  it('keeps keystrokes that extend the room and lets the room win when they diverge', () => {
    expect(mergePreSyncText('starter', 'starter\nmore')).toBe('starter\nmore');
    expect(mergePreSyncText('starter line', 'my own solution')).toBe('starter line');
    expect(mergePreSyncText('starter and more', 'starter')).toBe('starter and more');
  });

  it('replays an edit made inside shared text onto the room copy', () => {
    const base = 'def f():\n    pass\n';
    expect(mergePreSyncText(base, 'def f():\n    return 1\n', base)).toBe(
      'def f():\n    return 1\n',
    );
    // A deletion is an edit too, not text the room already "includes".
    expect(mergePreSyncText('a\nb\nc', 'a\nc', 'a\nb\nc')).toBe('a\nc');
    // Nothing typed on top of the base: the room's own edits stand.
    expect(mergePreSyncText('a\nb!', 'a\nb', 'a\nb')).toBe('a\nb!');
  });
});

describe('textSpanChange', () => {
  it('is null for equal strings', () => {
    expect(textSpanChange('abc', 'abc')).toBeNull();
  });

  it('narrows an insert, delete and replace to the changed span', () => {
    expect(textSpanChange('hello world', 'hello, world')).toEqual({ from: 5, to: 5, insert: ',' });
    expect(textSpanChange('hello world', 'hello')).toEqual({ from: 5, to: 11, insert: '' });
    expect(textSpanChange('let x = 1;', 'let y = 1;')).toEqual({ from: 4, to: 5, insert: 'y' });
  });

  it('never splits a surrogate pair', () => {
    // Same high surrogate, different low one; then the reverse.
    for (const [a, b] of [
      ['x\u{1F600}y', 'x\u{1F601}y'],
      ['x\u{1F600}y', 'x\u{2F600}y'],
    ] as const) {
      const change = textSpanChange(a, b)!;
      expect(change.insert).toBe(b.slice(1, -1));
      expect(apply(a, b)).toBe(b);
    }
  });
});

describe('mergeTextEdits', () => {
  it('applies an edit made before, after or beside a peer edit', () => {
    expect(mergeTextEdits('abc', 'abcd', 'aXbc')).toBe('aXbcd');
    expect(mergeTextEdits('abc', 'Yabc', 'abXc')).toBe('YabXc');
    expect(mergeTextEdits('hello world', 'hello world!', 'hi world')).toBe('hi world!');
  });

  it('returns the side that did not change', () => {
    expect(mergeTextEdits('abc', 'abc', 'aXbc')).toBe('aXbc');
    expect(mergeTextEdits('abc', 'abcd', 'abc')).toBe('abcd');
    expect(mergeTextEdits('abc', 'abcd', 'abcd')).toBe('abcd');
  });

  it('keeps both inserts made at the same place', () => {
    expect(mergeTextEdits('ab', 'aMb', 'aTb')).toBe('aMTb');
  });

  it('lets the local edit win where the two overlap', () => {
    expect(mergeTextEdits('one two three', 'one 2 three', 'one tw0 three')).toBe('one 2 three');
  });
});
