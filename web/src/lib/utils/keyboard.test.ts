// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { chordHint, isImeComposing, isInteractiveTarget } from './keyboard';

describe('keyboard target guards', () => {
  it('protects native and role-based controls from global studio shortcuts', () => {
    const button = document.createElement('button');
    const roleButton = document.createElement('div');
    roleButton.setAttribute('role', 'button');
    const plain = document.createElement('div');

    expect(isInteractiveTarget(button)).toBe(true);
    expect(isInteractiveTarget(roleButton)).toBe(true);
    expect(isInteractiveTarget(plain)).toBe(false);
  });
});

describe('isImeComposing', () => {
  it('reads composition from React or native events, and Safari keyCode 229', () => {
    expect(isImeComposing({ keyCode: 13, nativeEvent: { isComposing: true } })).toBe(true);
    expect(isImeComposing({ keyCode: 13, isComposing: true })).toBe(true);
    expect(isImeComposing({ keyCode: 229 })).toBe(true);
    expect(isImeComposing({ keyCode: 13, nativeEvent: { isComposing: false } })).toBe(false);
  });
});

describe('chordHint', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('writes Apple glyphs on a Mac and key names elsewhere', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgent: 'Macintosh' });
    expect(chordHint('⌘⇧L')).toBe('⌘⇧L');
    vi.stubGlobal('navigator', { platform: 'Win32', userAgent: 'Windows NT 10.0' });
    expect(chordHint('⌘⇧L')).toBe('Ctrl+Shift+L');
    expect(chordHint('⌘⏎')).toBe('Ctrl+Enter');
    expect(chordHint('⌘↵')).toBe('Ctrl+Enter');
  });
});
