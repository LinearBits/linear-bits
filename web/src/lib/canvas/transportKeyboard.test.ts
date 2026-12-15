import { describe, expect, it } from 'vitest';
import { resolveTransportKeyAction, TRANSPORT_KEYBOARD_HINT } from './transportKeyboard';

describe('resolveTransportKeyAction', () => {
  it('maps playback keys', () => {
    expect(resolveTransportKeyAction('ArrowLeft')).toBe('prev');
    expect(resolveTransportKeyAction('ArrowRight')).toBe('next');
    expect(resolveTransportKeyAction(' ')).toBe('toggle-play');
    expect(resolveTransportKeyAction('Home')).toBe('first');
    expect(resolveTransportKeyAction('End')).toBe('last');
  });

  it('skips Space on button activators to avoid double-toggle', () => {
    expect(resolveTransportKeyAction(' ', { spaceOnActivator: true })).toBe('none');
    expect(resolveTransportKeyAction('ArrowRight', { spaceOnActivator: true })).toBe('next');
  });

  it('ignores unrelated keys', () => {
    expect(resolveTransportKeyAction('j')).toBe('none');
    expect(resolveTransportKeyAction('Escape')).toBe('none');
  });

  it('exposes a keyboard hint string', () => {
    expect(TRANSPORT_KEYBOARD_HINT).toMatch(/Space/);
    expect(TRANSPORT_KEYBOARD_HINT).toMatch(/Home/);
  });
});
