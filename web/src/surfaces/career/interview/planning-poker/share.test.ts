/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { pokerShareUrl, readPokerJoinCode } from './share';

const previous = `${window.location.pathname}${window.location.search}${window.location.hash}`;
afterEach(() => window.history.replaceState({}, '', previous));

describe('poker links', () => {
  it('shares only the poker room code at the interview URL', () => {
    window.history.pushState({}, '', '/interview?guestToken=private&other=value#room');
    const url = new URL(pokerShareUrl('abcd'));
    expect(url.pathname).toBe('/interview');
    expect(url.search).toBe('?poker=ABCD');
    expect(url.hash).toBe('');
  });

  it('reads a join code from the interview URL', () => {
    window.history.pushState({}, '', '/interview?poker=wxyz');
    expect(readPokerJoinCode()).toBe('WXYZ');
  });
});
