/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GamesLocaleProvider } from '../locale';
import { ALL_GAMES, getGame } from '../registry';
import { localizedGameMeta } from '../gameMeta';
import type { GameDef } from '../types';
import { GamesGallery } from './GamesGallery';

// The gallery renders before any room exists — a roomless stub proves it never
// reaches for session state.
vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

describe('GamesGallery', () => {
  let root: Root;
  let container: HTMLDivElement;
  let onOpen: ReturnType<typeof vi.fn<(game: GameDef) => void>>;

  beforeEach(() => {
    onOpen = vi.fn<(game: GameDef) => void>();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    localStorage.clear();
    vi.clearAllMocks();
  });

  let search = '';
  function LocationProbe() {
    search = useLocation().search;
    return null;
  }

  const render = (entry = '/games') =>
    act(() => {
      root.render(
        <MemoryRouter initialEntries={[entry]}>
          <GamesLocaleProvider>
            <GamesGallery onOpen={onOpen} onJoinWithCode={vi.fn()} />
          </GamesLocaleProvider>
          <LocationProbe />
        </MemoryRouter>,
      );
    });

  const type = (value: string) =>
    act(async () => {
      const input = container.querySelector<HTMLInputElement>('input');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, value);
      input?.dispatchEvent(new Event('input', { bubbles: true }));
    });

  // The address follows the search box once typing rests.
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 350)));

  it('lists every game without a room or a sign-in', async () => {
    await render();

    for (const game of ALL_GAMES) {
      expect(container.textContent).toContain(localizedGameMeta(game, 'en').title);
    }
  });

  it('hands the picked game to the caller instead of staging it', async () => {
    await render();

    const first = ALL_GAMES[0]!;
    const card = [...container.querySelectorAll('button')].find((b) =>
      b.getAttribute('aria-label')?.endsWith(localizedGameMeta(first, 'en').title),
    );
    expect(card).toBeTruthy();
    await act(async () => card?.click());

    expect(onOpen).toHaveBeenCalledWith(first);
  });

  it('narrows the catalog by search query', async () => {
    await render();

    expect(container.querySelector<HTMLInputElement>('input')).toBeTruthy();
    await type('jigsaw');

    const jigsaw = getGame('jigsaw')!;
    expect(container.querySelectorAll('li')).toHaveLength(1);
    expect(container.textContent).toContain(localizedGameMeta(jigsaw, 'en').title);
    await settle();
    expect(new URLSearchParams(search).get('q')).toBe('jigsaw');
  });

  it('reopens the search and category kept in the link', async () => {
    await render('/games?q=jigsaw&category=board&room=ABCD');

    expect(container.querySelector<HTMLInputElement>('input')?.value).toBe('jigsaw');
    const pressed = [...container.querySelectorAll('button[aria-pressed="true"]')].map(
      (b) => b.textContent,
    );
    expect(pressed).toContain('🧩 Board');
    expect(container.querySelectorAll('li').length).toBeLessThanOrEqual(1);
  });

  it('clears the search and the category together when nothing matches', async () => {
    await render('/games?category=board&room=ABCD');
    await type('no such game here');

    expect(container.textContent).toContain('No games match');
    expect(container.textContent).toContain('Try fewer filters or a different search.');
    const clear = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Clear filters',
    );
    await act(async () => clear?.click());

    expect(container.querySelectorAll('.games-gallery__card')).toHaveLength(ALL_GAMES.length);
    expect(container.querySelector<HTMLInputElement>('input')?.value).toBe('');
    expect(search).toBe('?room=ABCD');
    expect(document.activeElement).toBe(container.querySelector('input'));
  });

  it('clears a matching filter without dropping the invitation code or search focus', async () => {
    await render('/games?category=board&room=ABCD');
    const input = container.querySelector('input');
    expect(input?.getAttribute('aria-keyshortcuts')).toBe('/');
    expect(container.querySelector('.games-gallery__card')).toBeTruthy();
    const clear = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Clear filters',
    );
    await act(async () => clear?.click());
    expect(document.activeElement).toBe(input);
    expect(search).toBe('?room=ABCD');
    expect(container.querySelectorAll('.games-gallery__card')).toHaveLength(ALL_GAMES.length);
  });

  it('names the search box clear button apart from Clear filters', async () => {
    await render();
    await type('jig');

    const clear = container.querySelector<HTMLButtonElement>('button[aria-label="Clear search"]');
    expect(clear).toBeTruthy();
    await act(async () => clear?.click());

    expect(container.querySelector<HTMLInputElement>('input')?.value).toBe('');
  });

  it('keeps every keystroke while the address catches up', async () => {
    await render();
    const input = container.querySelector<HTMLInputElement>('input');
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean | undefined };
    const actEnvironment = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      for (const value of ['j', 'ji']) {
        setter?.call(input, value);
        input?.dispatchEvent(new Event('input', { bubbles: true }));
      }
      expect(input?.value).toBe('ji');
      await new Promise((resolve) => setTimeout(resolve, 350));
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
    }

    expect(input?.value).toBe('ji');
    expect(new URLSearchParams(search).get('q')).toBe('ji');
  });

  const buttonTitled = (title: string) =>
    [...container.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.getAttribute('title') === title,
    );

  const switchLabelled = (label: string) =>
    [...container.querySelectorAll<HTMLButtonElement>('[role="switch"]')].find(
      (b) =>
        document.getElementById(b.getAttribute('aria-labelledby') ?? '')?.textContent === label,
    );

  it('switches between cards and a list of the same games', async () => {
    await render();

    await act(async () => buttonTitled('List')?.click());
    expect(container.querySelectorAll('.games-gallery__row')).toHaveLength(ALL_GAMES.length);
    expect(container.querySelector('.games-gallery__card')).toBeNull();

    await act(async () => buttonTitled('Cards')?.click());
    expect(container.querySelectorAll('.games-gallery__card')).toHaveLength(ALL_GAMES.length);
  });

  it('groups the catalog into a section per category', async () => {
    await render();

    await act(async () => buttonTitled('Display')?.click());
    const group = switchLabelled('Group by category');
    expect(group?.getAttribute('aria-checked')).toBe('false');
    await act(async () => group?.click());

    const headings = [...container.querySelectorAll('section h2')].map((h) => h.textContent);
    expect(headings).toHaveLength(3);
    expect(container.querySelectorAll('li')).toHaveLength(ALL_GAMES.length);

    await act(async () => switchLabelled('Group by category')?.click());
    expect(container.querySelectorAll('section')).toHaveLength(0);
  });
});
