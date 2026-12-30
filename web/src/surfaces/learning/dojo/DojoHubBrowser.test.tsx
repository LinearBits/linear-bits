/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { dojoGamesForViewport } from '@/content/dojo/dojoRegistry';
import { DOJO_REALMS, GAME_REALM } from './browse';
import { writeLastItemId } from '@/store/workspace/lastItemId';
import { DojoDeviceLeaderboard } from './DojoDeviceLeaderboard';
import { DojoHubBrowser } from './DojoHubBrowser';

const mocks = vi.hoisted(() => ({
  enterDojo: vi.fn(),
  mobile: false,
  auth: null as { userId: string | null; isAnonymous: boolean; loading: boolean } | null,
  access: { canMark: false, canSave: true, savesToAccount: false, pending: false },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mocks.access,
}));

vi.mock('./useDojoMobileViewport', () => ({
  useDojoMobileViewport: () => mocks.mobile,
}));

vi.mock('@/store/dojo/dojoShell', () => ({
  useDojoShell: () => ({ enterDojo: mocks.enterDojo }),
}));

vi.mock('./useDojoHubStats', () => ({
  useDojoHubStats: () => ({ byGame: {} }),
}));

function realmRadios() {
  return within(screen.getByRole('radiogroup', { name: 'Realm' })).getAllByRole('radio');
}

describe('Dojo device leaderboard', () => {
  afterEach(() => {
    cleanup();
    localStorage.removeItem('lb:dojo-lb-open');
  });

  it('starts collapsed and remembers opening the ranked list', () => {
    const game = dojoGamesForViewport(false)[0]!;
    const byGame = {
      [game.id]: { completed: 1, total: 2, stars: 2, maxStars: 4, mastered: false },
    };
    const onPlay = vi.fn();
    const leaderboard = <DojoDeviceLeaderboard byGame={byGame} games={[game]} onPlay={onPlay} />;
    const firstRender = render(leaderboard);
    const heading = screen.getByRole('heading', { name: /This device/ });
    const toggle = within(heading).getByRole('button');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('list')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(screen.getByRole('list')).getByText(game.title)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Play ${game.title}` }));
    expect(onPlay).toHaveBeenCalledExactlyOnceWith(game.id);

    firstRender.unmount();
    render(leaderboard);
    expect(screen.getByRole('button', { name: /This device/ }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });
});

describe('DojoHubBrowser filter radio groups', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    mocks.mobile = false;
    localStorage.removeItem('lb:dojo-layout');
  });

  it('keeps the layout on return and sorts without changing the recommendation', () => {
    const view = render(<DojoHubBrowser />);
    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    view.unmount();
    render(<DojoHubBrowser />);
    expect(screen.getByRole('button', { name: 'List' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(screen.getByRole('combobox', { name: 'Sort dojos' }), {
      target: { value: 'title' },
    });
    const titles = screen
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'));
    expect(titles).toEqual([...titles].sort((a, b) => a!.localeCompare(b!)));
    fireEvent.change(screen.getAllByRole('searchbox')[0]!, { target: { value: 'Pincer' } });
    expect(screen.getByRole('heading', { level: 2, name: 'Pincer' })).toBeTruthy();
  });

  it('uses roving tabindex — only the checked radio is tabbable', () => {
    render(<DojoHubBrowser />);

    expect(document.querySelector('[data-dojo-catalog-state="ready"]')).toBeTruthy();
    const [all, ...rest] = realmRadios();
    expect(all!.getAttribute('aria-checked')).toBe('true');
    expect(all!.tabIndex).toBe(0);
    for (const radio of rest) {
      expect(radio.getAttribute('aria-checked')).toBe('false');
      expect(radio.tabIndex).toBe(-1);
    }
  });

  it('moves selection and focus with arrow keys, wrapping at the edges', () => {
    render(<DojoHubBrowser />);

    const radios = realmRadios();
    const first = radios[0]!;
    const second = radios[1]!;
    const last = radios[radios.length - 1]!;

    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(second.getAttribute('aria-checked')).toBe('true');
    expect(second.tabIndex).toBe(0);
    expect(first.tabIndex).toBe(-1);
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(second, { key: 'ArrowLeft' });
    expect(first.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(first, { key: 'ArrowUp' });
    expect(last.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(last, { key: 'ArrowRight' });
    expect(first.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(first);
  });

  it('supports Home and End', () => {
    render(<DojoHubBrowser />);

    const radios = realmRadios();
    const first = radios[0]!;
    const last = radios[radios.length - 1]!;

    fireEvent.keyDown(first, { key: 'End' });
    expect(last.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(last, { key: 'Home' });
    expect(first.getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(first);
  });

  it('applies the filter when a realm is selected by keyboard', () => {
    render(<DojoHubBrowser />);

    fireEvent.keyDown(realmRadios()[0]!, { key: 'ArrowDown' });
    const catalog = dojoGamesForViewport(false);
    const realmId = DOJO_REALMS[0]!.id;
    const inRealm = catalog.filter((game) => GAME_REALM[game.id] === realmId);
    // The denominator stays the whole catalog, so a filter that matches every
    // game reads "N of N dojos" rather than shrinking with the selection.
    expect(screen.getByText(`${inRealm.length} of ${catalog.length} dojos`)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Clear filters/ })).toBeTruthy();
  });

  it('counts the whole catalog across the realm chips', () => {
    render(<DojoHubBrowser />);

    const catalog = dojoGamesForViewport(false);
    const [all, ...realms] = realmRadios();
    expect(all!.textContent).toContain(String(catalog.length));
    const perRealm = realms.map((radio) => Number(radio.textContent!.match(/\d+$/)![0]));
    expect(perRealm.reduce((sum, count) => sum + count, 0)).toBe(catalog.length);
  });

  it('keeps the status group independent and clickable', () => {
    render(<DojoHubBrowser />);

    const statusGroup = screen.getByRole('radiogroup', { name: 'Status' });
    const mastered = within(statusGroup).getByRole('radio', { name: /Mastered/ });
    fireEvent.click(mastered);
    expect(mastered.getAttribute('aria-checked')).toBe('true');
    expect(mastered.tabIndex).toBe(0);

    const [allRealms] = realmRadios();
    expect(allRealms!.getAttribute('aria-checked')).toBe('true');
    expect(allRealms!.tabIndex).toBe(0);
  });

  it('keeps the filtered catalog and launch target while switching layouts', () => {
    mocks.mobile = true;
    render(<DojoHubBrowser />);
    const search = screen.getAllByRole('searchbox', { name: 'Search dojos' }).at(-1)!;
    fireEvent.change(search, { target: { value: 'Pincer' } });
    const toggle = screen.getByRole('button', { name: 'List' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    const game = screen.getByRole('button', { name: 'Open Pincer' });
    expect(game.closest('[data-layout]')?.getAttribute('data-layout')).toBe('list');
    expect(screen.queryByRole('button', { name: 'Open Vim Dojo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeTruthy();
    fireEvent.click(game);
    expect(mocks.enterDojo).toHaveBeenCalledExactlyOnceWith(
      dojoGamesForViewport(true).find((item) => item.title === 'Pincer')!.id,
    );
  });

  it('shows only phone-ready games on mobile', () => {
    mocks.mobile = true;
    render(<DojoHubBrowser />);

    expect(screen.queryByRole('button', { name: 'Open Vim Dojo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Open Pincer' })).toBeTruthy();
    expect(screen.queryByRole('option', { name: 'Warm-up' })).toBeNull();
    const note = screen.getByRole('note');
    const details = note.querySelector('details');
    expect(details?.open).toBe(false);
    const summary = within(note).getByText('Saved on this device').closest('summary');
    expect(summary).toBeTruthy();
    expect(note.textContent).toContain('JSON backup');
  });

  it('resets the visible realm when resizing removes the only game in it', () => {
    const { rerender } = render(<DojoHubBrowser />);
    fireEvent.click(screen.getByRole('radio', { name: /Warm-up/ }));
    expect(screen.queryByRole('button', { name: 'Open Bisect' })).toBeNull();
    mocks.mobile = true;
    rerender(<DojoHubBrowser />);
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Filter by realm' }).value).toBe(
      'all',
    );
    expect(screen.getByRole('button', { name: 'Open Bisect' })).toBeTruthy();
  });
});

describe('DojoHubBrowser sync note', () => {
  afterEach(() => {
    cleanup();
    mocks.auth = null;
    mocks.access = { canMark: false, canSave: true, savesToAccount: false, pending: false };
  });

  it('says a Free account keeps Dojo progress on this device', () => {
    mocks.auth = { userId: 'learner-1', isAnonymous: false, loading: false };
    render(<DojoHubBrowser />);

    const note = screen.getByRole('note');
    expect(note.querySelector('details')?.open).toBe(true);
    expect(within(note).getByText('Saved on this device')).toBeTruthy();
    expect(note.textContent).toContain('Pro syncs it to your LinearBits account');
    expect(note.textContent).not.toContain('Synced to');
  });

  it('says a Pro account syncs Dojo progress to the account', () => {
    mocks.auth = { userId: 'learner-1', isAnonymous: false, loading: false };
    mocks.access = { canMark: true, canSave: true, savesToAccount: true, pending: false };
    render(<DojoHubBrowser />);

    const note = screen.getByRole('note');
    expect(within(note).getByText('Synced to your LinearBits account')).toBeTruthy();
    expect(note.textContent).not.toContain('Saved on this device');
  });

  it('does not say a Pro account on "keep on this device" syncs', () => {
    mocks.auth = { userId: 'learner-1', isAnonymous: false, loading: false };
    mocks.access = { canMark: true, canSave: true, savesToAccount: false, pending: false };
    render(<DojoHubBrowser />);

    const note = screen.getByRole('note');
    expect(within(note).getByText('Kept on this device')).toBeTruthy();
    expect(note.textContent).not.toContain('Synced to');
    // A subscriber who chose this device is never sold Pro again.
    expect(note.textContent).not.toMatch(/on Free|Pro syncs/);
  });

  it('does not tell a guest their progress syncs', () => {
    mocks.access = { canMark: true, canSave: true, savesToAccount: true, pending: false };
    render(<DojoHubBrowser />);

    expect(within(screen.getByRole('note')).getByText('Saved on this device')).toBeTruthy();
  });
});

describe('DojoHubBrowser up next', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('never leads a guest with no history on the warm-up drill', () => {
    render(<DojoHubBrowser />);

    expect(screen.queryByRole('heading', { level: 2, name: 'Vim Dojo' })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Bisect' })).toBeTruthy();
  });

  it("recommends the learner's current pattern first", () => {
    writeLastItemId('two-sum-sorted');
    render(<DojoHubBrowser />);

    expect(screen.getByRole('heading', { level: 2, name: 'Pincer' })).toBeTruthy();
  });

  it('keeps internal process words out of the review note', () => {
    render(<DojoHubBrowser />);

    const note = screen.getByRole('note').textContent ?? '';
    expect(note).not.toMatch(/SRS|owns the/);
    expect(note).not.toMatch(/\S—/);
  });
});
