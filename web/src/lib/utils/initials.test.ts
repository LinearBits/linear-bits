import { describe, expect, it } from 'vitest';
import { leadingChars } from './codePoints';
import { initialsOf } from './initials';

describe('initialsOf', () => {
  it('takes first and last initials, or two letters of one name', () => {
    expect(initialsOf('ada lovelace')).toBe('AL');
    expect(initialsOf('Grace Brewster Hopper')).toBe('GH');
    expect(initialsOf('linus')).toBe('LI');
    expect(initialsOf('   ')).toBe('?');
  });

  it('never splits an emoji into a lone surrogate', () => {
    expect(initialsOf('Ahmed 😀')).toBe('A😀');
    expect(initialsOf('🚀 Rocket')).toBe('🚀R');
    expect(initialsOf('😀x')).toBe('😀X');
  });
});

describe('leadingChars', () => {
  it('counts code points, not UTF-16 units', () => {
    expect(leadingChars('😀abc', 1)).toBe('😀');
    expect(leadingChars('ab', 5)).toBe('ab');
  });
});
