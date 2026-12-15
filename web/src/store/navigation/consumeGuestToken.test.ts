// @vitest-environment happy-dom

import { describe, expect, it } from 'vitest';
import { consumeGuestTokenFromUrl } from './shareState';

describe('consumeGuestTokenFromUrl', () => {
  it('strips a legacy query invite token from the address bar', () => {
    window.history.replaceState(
      null,
      '',
      '/interview?room=ABC&sessionKind=interview&guestToken=tok_live',
    );
    expect(consumeGuestTokenFromUrl()).toBe('tok_live');
    expect(window.location.search).not.toContain('guestToken');
    expect(window.location.search).toContain('room=ABC');
    expect(window.location.hash).toBe('');
  });

  it('strips a hash invite token and keeps the rest of the hash', () => {
    window.history.replaceState(null, '', '/interview?room=ABC#guestToken=tok_hash&x=1');
    expect(consumeGuestTokenFromUrl()).toBe('tok_hash');
    expect(window.location.hash).toBe('#x=1');
    expect(window.location.search).toBe('?room=ABC');
  });
});
