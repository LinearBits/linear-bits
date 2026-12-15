// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import { isImeComposing, isInteractiveTarget } from './keyboard';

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
