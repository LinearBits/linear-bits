/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { FREE_PROBLEMS_PROMISE } from '@/lib/seo/site';
import {
  PUBLIC_PROBLEMS_HUB_H1,
  PUBLIC_PROBLEMS_HUB_TOUR,
  publicMemoryRoomPath,
} from './publicProblemsSeo';
import { PublicProblemsPage, readPublicProblemItemId } from './PublicProblemsPage';
import { PUBLIC_PROBLEM_PREVIEWS } from '@/content/publicProblemPreviews';
import { MEMORY_GALLERY_TOUR_ITEM_IDS } from '@/content/publicProblemPreviewContract';
import { parseMemoryRoomsHash, writeMemoryRoomsHash } from '@/lib/navigation/memoryRoomsRoute';
import { buildCatalog } from '@/content/catalog';
import * as catalogStore from '@/content/catalogStore';
import { buildFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { siteStatsFromCatalog } from '@/shell/config/siteStats';

const track = vi.hoisted(() => vi.fn());
const pullPublicProblemPreviews = vi.hoisted(() => vi.fn());
const authState = vi.hoisted(() => ({
  value: null as null | { loading: boolean; profile: { id: string } | null; isAnonymous: boolean },
}));
vi.mock('@/lib/analytics/track', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analytics/track')>();
  return { ...actual, track };
});
vi.mock('@/platform/api/contentApi', () => ({ pullPublicProblemPreviews }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => authState.value }));
const billingHold = vi.hoisted(() => ({ unread: false }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      billingHold.unread ? { me: null, meError: false } : actual.useOptionalEntitlements(),
  };
});
// The real panel needs the workspace provider; its own head is tested there.
vi.mock('@/shell/NotFoundPanel', () => ({
  NotFoundPanel: ({ message }: { message: string }) => <p>{message}</p>,
}));
const workspaceNav = vi.hoisted(() => ({
  value: null as null | {
    enterMemoryRooms: (id: string, opts?: { replace?: boolean }) => void;
    navigateToAppUrl?: (url: string) => void;
  },
}));
// The walk itself is tested in memory-rooms/; here it reports the door it read.
vi.mock('@/shell/prefetchRoomChunks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shell/prefetchRoomChunks')>()),
  prefetchMemoryRoomsPage: () =>
    Promise.resolve({
      MemoryRoomsSurface: () => (
        <div data-testid="room-surface">
          {parseMemoryRoomsHash(location.hash, location.pathname)?.problemId ?? 'foyer'}
        </div>
      ),
    }),
  prefetchCatalogProvider: () =>
    Promise.resolve({
      CatalogProvider: ({ children }: { children?: import('react').ReactNode }) => <>{children}</>,
    }),
}));
vi.mock('@/store/workspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace')>()),
  useOptionalWorkspaceNavigation: () => workspaceNav.value,
}));
const offFlags = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return {
    ...actual,
    useFeatureFlag: (key: Parameters<typeof actual.useFeatureFlag>[0]) =>
      !offFlags.has(key) && actual.useFeatureFlag(key),
  };
});
beforeEach(() => {
  offFlags.clear();
  workspaceNav.value = null;
  track.mockReset();
  pullPublicProblemPreviews.mockReset();
  pullPublicProblemPreviews.mockResolvedValue({ ok: false, status: 0, error: 'offline' });
  authState.value = null;
  billingHold.unread = false;
  history.replaceState(null, '', '/learn/problems/two-sum-sorted');
});

function servePublicPreviewsWithLocks(...lockedIds: string[]) {
  const byId = new Map(PUBLIC_PROBLEM_PREVIEWS.map((preview) => [preview.itemId, preview]));
  pullPublicProblemPreviews.mockResolvedValue({
    ok: true,
    data: {
      version: 'v1',
      items: PUBLIC_PROBLEM_PREVIEWS.map((preview) => {
        const room = lockedIds.includes(preview.itemId) ? null : preview.room;
        return {
          version: 'v1',
          itemId: preview.itemId,
          title: preview.title,
          summary: preview.summary,
          difficulty: preview.difficulty.toLowerCase(),
          pattern: preview.pattern,
          course: { id: preview.analyticsPattern, title: preview.pattern },
          locked: room === null,
          room: room
            ? { imageUrl: room.imageUrl, caption: room.caption, cue: room.cue }
            : { imageUrl: '', caption: '', cue: '' },
          recall: {
            prompt: preview.recall.prompt,
            answer: preview.pattern,
            feedback: `The pattern is ${preview.pattern}.`,
          },
          relatedProblems: preview.relatedItemIds.map((itemId) => ({
            itemId,
            title: byId.get(itemId)!.title,
          })),
        };
      }),
    },
  });
}

describe('PublicProblemsPage', () => {
  it('parses only the hub and one item-id segment', () => {
    expect(readPublicProblemItemId('/learn/problems')).toBeNull();
    expect(readPublicProblemItemId('/learn/problems/two-sum-sorted')).toBe('two-sum-sorted');
    expect(readPublicProblemItemId('/learn/problems/two-sum-sorted/')).toBe('two-sum-sorted');
    expect(readPublicProblemItemId('/learn/problems//two-sum-sorted')).toBeUndefined();
    expect(readPublicProblemItemId('/learn/problems/%20')).toBeUndefined();
    expect(readPublicProblemItemId('/learn/problems/a/b')).toBeUndefined();
    // A public slug names its item id; the id it replaced still parses as itself.
    expect(readPublicProblemItemId('/learn/problems/integer-power')).toBe('prep-math-power-x-of-y');
    expect(readPublicProblemItemId('/learn/problems/prep-math-power-x-of-y')).toBe(
      'prep-math-power-x-of-y',
    );
  });

  it('states the live free count and counts the tour as a tour', () => {
    history.replaceState(null, '', '/learn/problems');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    const { freeCount, problemCount } = siteStatsFromCatalog(catalogStore.getLiveCatalog());
    expect(
      screen.getByText(buildFreeTierCopy(freeCount, null, null, problemCount).heroLede),
    ).toBeTruthy();
    const glance = document.querySelector('[aria-label="Tour at a glance"] dd');
    const open = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => !preview.locked).length;
    expect(open).toBe(8);
    expect(open + PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.locked).length).toBe(
      MEMORY_GALLERY_TOUR_ITEM_IDS.length,
    );
    expect(glance?.textContent?.replace(/\s+/g, ' ')).toBe(
      `${PUBLIC_PROBLEM_PREVIEWS.length} · ${open}`,
    );
    // The hash-map Two Sum is one of the 8 open Easy tour stops.
    expect(screen.getByRole('link', { name: 'Two Sum room' })).toBeTruthy();
  });

  it('opens the hub with the memory-palace pitch crawlers also see', () => {
    history.replaceState(null, '', '/learn/problems');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PUBLIC_PROBLEMS_HUB_H1);
    expect(screen.getByText(PUBLIC_PROBLEMS_HUB_TOUR)).toBeTruthy();
    expect(screen.getByText(FREE_PROBLEMS_PROMISE)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Read the Memory language/ })).toBeTruthy();
    const page = screen.getByTestId('public-problems-page');
    expect(page.className.split(/\s+/)).toContain('public-problems-page');
    const cards = document.querySelectorAll('.public-gallery__card');
    expect(cards.length).toBeGreaterThan(10);
    expect(cards[0]?.querySelector('.public-gallery__numeral')?.textContent).toBe('01');
    expect(cards[0]?.querySelector('img')?.getAttribute('loading')).toBe('eager');
    expect(cards[0]?.querySelector('img')?.getAttribute('fetchpriority')).toBe('high');
    expect(cards[1]?.querySelector('img')?.getAttribute('loading')).toBe('eager');
    expect(cards[2]?.querySelector('img')?.getAttribute('loading')).toBe('lazy');
    const lockedCount = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.locked).length;
    const openCount = PUBLIC_PROBLEM_PREVIEWS.length - lockedCount;
    expect(screen.getAllByTestId('public-locked-plate')).toHaveLength(lockedCount);
    expect(document.querySelectorAll('.public-gallery__plate img')).toHaveLength(openCount);
    // Each card opens its room at the problem's own URL, not a `#p/` fragment.
    expect(document.querySelector('a.public-gallery__link')?.getAttribute('href')).toMatch(
      /^\/learn\/problems\/[^#]+$/,
    );
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('draws the teaser for a room the live API says is locked', async () => {
    const walled = PUBLIC_PROBLEM_PREVIEWS.find((preview) => !preview.locked && preview.room)!;
    const lockedCount = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.locked).length;
    servePublicPreviewsWithLocks(walled.itemId);
    history.replaceState(null, '', '/learn/problems');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    let plates: HTMLElement[] = [];
    await waitFor(() => {
      plates = screen.getAllByTestId('public-locked-plate');
      expect(plates).toHaveLength(lockedCount + 1);
    });
    expect(plates[0]?.textContent).toContain('This room is part of Pro');
    const card = screen.getByRole('link', { name: `${walled.title} room` });
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).not.toContain(walled.room!.cue);
  });

  it('drops the Memory language link while memory_language is off', () => {
    offFlags.add('memory_language');
    history.replaceState(null, '', '/learn/problems');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(PUBLIC_PROBLEMS_HUB_H1);
    expect(screen.queryByRole('link', { name: /Read the Memory language/ })).toBeNull();
  });

  it('filters the gallery by difficulty and search, and switches to the list view', () => {
    history.replaceState(null, '', '/learn/problems');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    const total = document.querySelectorAll('.public-gallery__card').length;

    fireEvent.click(screen.getByRole('radio', { name: /^Hard/ }));
    const hard = document.querySelectorAll('.public-gallery__card');
    expect(hard.length).toBeGreaterThan(0);
    expect(hard.length).toBeLessThan(total);
    expect(screen.getByRole('status').textContent).toBe(`${hard.length} of ${total} rooms`);

    fireEvent.click(screen.getByRole('radio', { name: 'All' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search problems' }), {
      target: { value: 'palindrome' },
    });
    expect(document.querySelectorAll('.public-gallery__card')).toHaveLength(1);
    const palindrome = PUBLIC_PROBLEM_PREVIEWS.find(
      (preview) => preview.itemId === 'valid-palindrome-core',
    )!;
    expect(screen.getByText(palindrome.title)).toBeTruthy();
    // Second open card: Valid Palindrome is right after Two Sum in gallery order.
    expect(document.querySelector('.public-gallery__numeral')?.textContent).toBe('02');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search problems' }), {
      target: { value: 'zzzz-no-such-room' },
    });
    expect(screen.getByText('No room matches that.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(document.querySelectorAll('.public-gallery__card')).toHaveLength(total);

    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.getByRole('table')).toBeTruthy();
    expect(document.querySelector('a.public-problem-row__title')?.getAttribute('href')).toMatch(
      /^\/learn\/problems\/[^#]+$/,
    );
    expect(localStorage.getItem('linear-pad.public-problems.view.v1')).toBe('list');
    localStorage.removeItem('linear-pad.public-problems.view.v1');
  });

  it('clears the search with Escape and brings the rooms back', () => {
    history.replaceState(null, '', '/learn/problems');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    fireEvent.click(screen.getByRole('radio', { name: /Gallery/i }));
    const total = document.querySelectorAll('.public-gallery__card').length;
    const search = screen.getByRole('searchbox', { name: 'Search problems' });
    fireEvent.change(search, { target: { value: 'palindrome' } });
    expect(document.querySelectorAll('.public-gallery__card')).toHaveLength(1);

    fireEvent.keyDown(search, { key: 'Escape' });
    expect((search as HTMLInputElement).value).toBe('');
    expect(document.querySelectorAll('.public-gallery__card')).toHaveLength(total);
  });

  it('keeps the gallery free while the plan has not loaded', () => {
    history.replaceState(null, '', '/learn/problems');
    authState.value = { loading: false, profile: { id: 'learner-1' }, isAnonymous: false };
    billingHold.unread = true;
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    expect(screen.getByText(FREE_PROBLEMS_PROMISE)).toBeTruthy();
    expect(screen.queryByText('Checking your plan…')).toBeNull();
    expect(screen.queryByText(/token opens|learn tokens/)).toBeNull();
  });

  it('keeps the studio handoff free while the plan has not loaded', async () => {
    history.replaceState(null, '', '/learn/problems/max-subarray-sum-k');
    authState.value = { loading: false, profile: { id: 'member-1' }, isAnonymous: false };
    billingHold.unread = true;
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    const handoff = await screen.findByRole('region', { name: 'Rebuild it in the studio' });
    expect(within(handoff).getByText(FREE_PROBLEMS_PROMISE)).toBeTruthy();
    expect(within(handoff).queryByText(/token opens/)).toBeNull();
    const open = within(handoff).getByRole('link', { name: 'Open the problem' });
    expect(open.getAttribute('href')).not.toContain('auth=signup');
    expect(screen.getAllByText('Output:').length).toBeGreaterThan(0);
  });

  it('renders a curated pattern’s room at its own URL, with its own head', async () => {
    const enterMemoryRooms = vi.fn();
    workspaceNav.value = { enterMemoryRooms };
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    expect((await screen.findByTestId('room-surface')).textContent).toBe('two-sum-sorted');
    expect(`${location.pathname}${location.hash}`).toBe('/learn/problems/two-sum-sorted');
    expect(enterMemoryRooms).not.toHaveBeenCalled();
    const preview = PUBLIC_PROBLEM_PREVIEWS.find((p) => p.itemId === 'two-sum-sorted')!;
    await waitFor(() => expect(document.title).toBe(`${preview.title} · LinearBits`));
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toMatch(
      /\/learn\/problems\/two-sum-sorted$/,
    );
  });

  it('walks curated rooms on their paths and hands a comparison to the Memory House', async () => {
    const navigateToAppUrl = vi.fn();
    workspaceNav.value = { enterMemoryRooms: vi.fn(), navigateToAppUrl };
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    await screen.findByTestId('room-surface');

    act(() => writeMemoryRoomsHash({ problemId: 'subsets', view: 'room' }, { replace: false }));
    expect(location.pathname).toBe('/learn/problems/subsets');
    expect(navigateToAppUrl).not.toHaveBeenCalled();

    act(() =>
      writeMemoryRoomsHash(
        { problemId: 'subsets', compareId: 'binary-search', view: 'room' },
        { replace: false },
      ),
    );
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/memory-rooms#p/subsets/vs/binary-search');
  });

  it('sends a curated room to the Memory House route while memory_rooms is off', async () => {
    offFlags.add('memory_rooms');
    const enterMemoryRooms = vi.fn();
    workspaceNav.value = { enterMemoryRooms };
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    await waitFor(() =>
      expect(enterMemoryRooms).toHaveBeenCalledWith('two-sum-sorted', { replace: true }),
    );
    expect(screen.queryByTestId('room-surface')).toBeNull();
  });

  it('sends a signed-in learner to the same memory room', async () => {
    authState.value = { loading: false, profile: { id: 'member-1' }, isAnonymous: false };
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    await waitFor(() =>
      expect(`${location.pathname}${location.hash}`).toBe(publicMemoryRoomPath('two-sum-sorted')),
    );
    expect(track).not.toHaveBeenCalledWith('coding_signin_gate_view', expect.anything());
  });

  it('renders a statement page for a problem without a public room', async () => {
    history.replaceState(null, '', '/learn/problems/insertion-sort');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Insertion Sort');
    expect(screen.getByText(/sort it in place into non-decreasing order/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Examples' })).toBeTruthy();
    expect(screen.getAllByText('After the call:')).toHaveLength(2);
    expect(screen.queryByText('Output:')).toBeNull();
    const open = screen.getByRole('link', { name: 'Open the problem' });
    expect(open.getAttribute('href')).toContain('item=insertion-sort');
    expect(open.getAttribute('href')).not.toContain('auth=signup');
    expect(document.querySelector('.public-problem-room')).toBeNull();
    await waitFor(() =>
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toMatch(
        /\/learn\/problems\/insertion-sort$/,
      ),
    );
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'index,follow',
    );
  });

  it('leaves the head alone while published data loads, then 404s an unknown id', async () => {
    history.replaceState(null, '', '/learn/problems/not-a-problem');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('public-problems-page').getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();

    expect(await screen.findByText('This public problem does not exist.')).toBeTruthy();
  });

  it('redirects a published legacy statement to its canonical bookmark', async () => {
    history.replaceState(null, '', '/learn/problems/imp-7-is-graph-bipartite');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    await waitFor(() => expect(location.pathname).toBe('/learn/problems/is-bipartite'));
  });

  it('redirects a legacy room bookmark to its curated preview', async () => {
    history.replaceState(null, '', '/learn/problems/imp-26-subsets');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    // The alias lands on the canonical problem path, which renders the room.
    await waitFor(() =>
      expect(`${location.pathname}${location.hash}`).toBe('/learn/problems/subsets'),
    );
    expect((await screen.findByTestId('room-surface')).textContent).toBe('subsets');
    expect(document.querySelector('.public-problem-room')).toBeNull();
  });

  it('moves an old item-id URL to the problem’s slug, keeping its query', async () => {
    history.replaceState(null, '', '/learn/problems/prep-math-power-x-of-y?ref=mail');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    await waitFor(() =>
      expect(`${location.pathname}${location.search}`).toBe(
        '/learn/problems/integer-power?ref=mail',
      ),
    );
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Integer Power');
    await waitFor(() =>
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toMatch(
        /\/learn\/problems\/integer-power$/,
      ),
    );
  });

  it('walks a re-slugged tour room on its slug path', async () => {
    history.replaceState(null, '', '/learn/problems/three-sum-core');
    workspaceNav.value = { enterMemoryRooms: vi.fn(), navigateToAppUrl: vi.fn() };
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    await waitFor(() => expect(location.pathname).toBe('/learn/problems/3sum'));
    expect((await screen.findByTestId('room-surface')).textContent).toBe('three-sum-core');

    act(() => writeMemoryRoomsHash({ problemId: 'subsets', view: 'room' }, { replace: false }));
    expect(location.pathname).toBe('/learn/problems/subsets');
    act(() =>
      writeMemoryRoomsHash({ problemId: 'three-sum-core', view: 'room' }, { replace: false }),
    );
    expect(location.pathname).toBe('/learn/problems/3sum');
  });

  it('opens a statement after in-app navigation away from a pattern URL', async () => {
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );
    await screen.findByTestId('room-surface');

    act(() => {
      history.pushState(null, '', '/learn/problems/insertion-sort');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe('Insertion Sort');
    expect(screen.getByRole('heading', { name: 'Examples' })).toBeTruthy();
  });

  it('hides the room and puts the paid problem last when the catalog carries a custom lock', () => {
    const walled = PUBLIC_PROBLEM_PREVIEWS.find((preview) => !preview.locked && preview.room)!;
    const lockedCount = PUBLIC_PROBLEM_PREVIEWS.filter((preview) => preview.locked).length;
    const catalog = buildCatalog([
      {
        id: 'test-course',
        title: 'Test Course',
        topics: [
          {
            id: 'test-topic',
            title: 'Test Topic',
            items: [{ id: walled.itemId, kind: 'problem', title: walled.title, accessTier: 'pro' }],
          },
        ],
      },
    ]);
    const catalogHook = vi.spyOn(catalogStore, 'useLiveCatalog').mockReturnValue(catalog);
    try {
      history.replaceState(null, '', '/learn/problems');
      render(
        <AppHeaderProvider>
          <PublicProblemsPage />
        </AppHeaderProvider>,
      );

      fireEvent.click(screen.getByRole('radio', { name: /Gallery/i }));
      expect(screen.getAllByTestId('public-pro-badge')).toHaveLength(lockedCount + 1);
      const card = screen.getByRole('link', { name: `${walled.title} room` });
      expect(card.querySelector('[data-testid="public-pro-badge"]')).toBeTruthy();
      expect(card.querySelector('img')).toBeNull();
      expect(card.textContent).not.toContain(walled.room!.cue);
      const galleryLinks = Array.from(document.querySelectorAll('a.public-gallery__link'));
      expect(galleryLinks).toHaveLength(PUBLIC_PROBLEM_PREVIEWS.length);
      expect(galleryLinks.indexOf(card)).toBeGreaterThanOrEqual(
        PUBLIC_PROBLEM_PREVIEWS.length - (lockedCount + 1),
      );

      fireEvent.click(screen.getByRole('radio', { name: /List/i }));
      const tableRows = Array.from(screen.getByRole('table').querySelectorAll('tbody tr'));
      const walledRow = screen
        .getAllByTestId('public-table-pro-badge')
        .map((badge) => badge.closest('tr'))
        .find((row) => row?.querySelector('a')?.textContent === walled.title);
      expect(walledRow).toBeTruthy();
      expect(tableRows.indexOf(walledRow!)).toBeGreaterThanOrEqual(
        PUBLIC_PROBLEM_PREVIEWS.length - (lockedCount + 1),
      );
    } finally {
      catalogHook.mockRestore();
    }
  });

  it('offers other free rooms beside a statement whose chapter room the API locks', async () => {
    servePublicPreviewsWithLocks('department-salaries-core');
    history.replaceState(null, '', '/learn/problems/prep-database-customers-without-orders');
    render(
      <AppHeaderProvider>
        <PublicProblemsPage />
      </AppHeaderProvider>,
    );

    const aside = (await screen.findByRole('heading', { name: 'Walk a free room' })).closest(
      'aside',
    )!;
    await waitFor(() => {
      const hrefs = within(aside)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
      expect(hrefs).toHaveLength(3);
      expect(hrefs).not.toContain(publicMemoryRoomPath('department-salaries-core'));
    });
  });
});
