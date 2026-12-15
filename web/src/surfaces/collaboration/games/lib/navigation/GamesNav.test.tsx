/** @vitest-environment happy-dom */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GamesNavProvider, useGamesNav, type GamesNav } from './GamesNav';
import type { GamesEntry } from './gamesRoute';

describe('GamesNav', () => {
  let root: Root;
  let container: HTMLDivElement;
  let nav: GamesNav;
  let where = '';

  function Probe() {
    nav = useGamesNav();
    const { pathname, search } = useLocation();
    where = `${pathname}${search}`;
    return null;
  }

  const mount = (url: string, entry: GamesEntry) =>
    act(() => {
      root.render(
        <MemoryRouter initialEntries={[url]}>
          <GamesNavProvider entry={entry}>
            <Probe />
          </GamesNavProvider>
        </MemoryRouter>,
      );
    });

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('keeps a live room on the same screen as a query value', () => {
    mount('/games', { screen: 'games' });
    expect(nav.linkedRoom).toBeUndefined();

    act(() => nav.showRoom('abcd'));
    expect(where).toBe('/games?room=ABCD');
    expect(nav.linkedRoom).toBe('ABCD');

    act(() => nav.clearRoom());
    expect(where).toBe('/games');
  });

  it('leaves an invite link alone when its own room goes live', () => {
    mount('/games/room/WXYZ', { screen: 'room', room: 'WXYZ' });
    expect(nav.linkedRoom).toBe('WXYZ');

    act(() => nav.showRoom('WXYZ'));
    expect(where).toBe('/games/room/WXYZ');
  });

  it('opens other arcade screens and drops a stale room from this one', () => {
    mount('/games?room=ABCD', { screen: 'games' });
    expect(nav.linkedRoom).toBe('ABCD');

    act(() => nav.go({ section: 'games' }));
    expect(where).toBe('/games');

    act(() => nav.go({ tool: 'shared-timer' }));
    expect(where).toBe('/games/timer');

    act(() => nav.go({ gameId: 'tic-tac-toe' }));
    expect(where).toBe('/games/play/tic-tac-toe');
  });

  it('builds invite links from the router basename', () => {
    mount('/games', { screen: 'games' });
    expect(nav.roomUrl('abcd')).toBe(`${location.origin}/games/room/ABCD`);
  });
});
