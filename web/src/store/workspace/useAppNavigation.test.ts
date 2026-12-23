/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi, afterEach } from 'vitest';
import { getItemsForCategory } from '@/content/browse';
import { buildCatalog } from '@/content/catalog';
import { FREE_PROBLEMS_PER_TOPIC } from '@/content/catalogLock';
import { setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog as catalog } from '@/content/staticCatalog';
import type { Item } from '@/content/types';
import { readShareFromUrl } from '@/store/navigation/shareState';
import { publishExtensionFlagConfig } from '@/lib/extensions/siteFlags';

import {
  catalogItemAccessVerdict,
  catalogItemLockVerdict,
  isCatalogItemLocked,
  isHardPlanWall,
  redirectLegacyVimPathname,
  resolveBackToBrowseTarget,
  resolveRouteFromLocation,
  runLegacyAppRedirects,
} from './useAppNavigation';

beforeEach(() => {
  setLiveCatalog(catalog, 'static');
});

function stubLocation(pathname: string, hash = '', search = '') {
  const assign = vi.fn();
  vi.stubGlobal('location', {
    pathname,
    hash,
    protocol: 'http:',
    hostname: 'localhost',
    search,
    assign,
  } as unknown as Location);
  return assign;
}

describe('runLegacyAppRedirects', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    publishExtensionFlagConfig({ featureFlags: {} }, true);
  });

  function stubErpLocation(pathname: string, hash = '') {
    const replace = vi.fn();
    const assign = vi.fn();
    vi.stubGlobal('location', {
      pathname,
      hash,
      search: '',
      protocol: 'https:',
      hostname: 'linearbits.com',
      origin: 'https://linearbits.com',
      href: `https://linearbits.com${pathname}${hash}`,
      replace,
      assign,
    } as unknown as Location);
    return { replace, assign };
  }

  it('sends a legacy /games#room/CODE bookmark to the arcade room', () => {
    const { replace, assign } = stubErpLocation('/games', '#room/AB%20C');
    expect(runLegacyAppRedirects(null)).toBe(true);
    expect(replace).toHaveBeenCalledWith('https://linearbits.com/games/room/AB%20C');
    expect(assign).not.toHaveBeenCalled();
  });

  it('sends legacy /puzzle to the arcade and leaves /games to its own route', () => {
    const games = stubErpLocation('/games');
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(games.replace).not.toHaveBeenCalled();
    const room = stubErpLocation('/games/room/ABCD');
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(room.replace).not.toHaveBeenCalled();
    const puzzle = stubErpLocation('/puzzle', '#room/IGNORED');
    expect(runLegacyAppRedirects(null)).toBe(true);
    expect(puzzle.replace).toHaveBeenCalledWith('https://linearbits.com/games');
  });

  // games.linearbits.com is NXDOMAIN; a stale VITE_GAMES_URL naming it must
  // not send the bookmark there. The arcade is the dojo hub in this app.
  it('keeps /games and its hash in-app on the dojo hub while games are off', () => {
    vi.stubEnv('VITE_GAMES_URL', 'https://games.linearbits.com');
    publishExtensionFlagConfig({ featureFlags: { games: false } }, true);
    const assign = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/games',
      hash: '#room/ABC',
      search: '',
      protocol: 'https:',
      hostname: 'linearbits.com',
      origin: 'https://linearbits.com',
      href: 'https://linearbits.com/games#room/ABC',
      assign,
    } as unknown as Location);
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn/dojo#room/ABC');
  });

  it('extracts room IDs from /games/room/:id pathnames while games are off', () => {
    vi.stubEnv('VITE_GAMES_URL', 'https://games.linearbits.com');
    publishExtensionFlagConfig({ featureFlags: { games: false } }, true);
    const replace = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', {
      pathname: '/games/room/ROOM%2042',
      hash: '',
      search: '',
      protocol: 'https:',
      hostname: 'linearbits.com',
      origin: 'https://linearbits.com',
      href: 'https://linearbits.com/games/room/ROOM%2042',
      assign: vi.fn(),
      replace,
    } as unknown as Location);
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(replace).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn/dojo#room/ROOM%2042');
  });

  it('does not redirect /dojo via the split-app path (handled in-app now)', () => {
    const assign = stubLocation('/dojo', '#g/sliding-window');
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not redirect /vim via the split-app path (handled in-app now)', () => {
    const assign = stubLocation('/vim', '#level/1');
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  // The console is a route in this app now. A redirect here would fire on every
  // navigation inside it and throw the operator back out to the learner app.
  it('does not redirect /admin — the console is in-app', () => {
    const assign = stubLocation('/admin');
    expect(runLegacyAppRedirects({ is_admin: true } as never)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not redirect a deep console path either', () => {
    const assign = stubLocation('/admin/billing-catalog');
    expect(runLegacyAppRedirects({ admin_role: 'editor' } as never)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  // A build with no VITE_GAMES_URL on a non-linearbits, non-dev host falls back
  // to the current origin: assigning it would reload into this same redirect.
  it('does not redirect when the games app URL resolves to this origin', () => {
    vi.stubEnv('VITE_GAMES_URL', '');
    const assign = vi.fn();
    vi.stubGlobal('location', {
      pathname: '/games',
      hash: '',
      protocol: 'https:',
      hostname: 'linear-pad.up.railway.app',
      origin: 'https://linear-pad.up.railway.app',
      href: 'https://linear-pad.up.railway.app/games',
      search: '',
      assign,
    } as unknown as Location);
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not redirect unrelated pathnames', () => {
    const assign = stubLocation('/learn');
    expect(runLegacyAppRedirects(null)).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('redirectLegacyVimPathname', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('remaps legacy /vim#level/{id} to nested /learn/dojo#g/vim/{id}', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', { pathname: '/vim', hash: '#level/1', search: '?theme=dark' });
    expect(redirectLegacyVimPathname()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn/dojo?theme=dark#g/vim/1');
  });

  it('remaps bare /vim (no level) to the vim hub entry', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', { pathname: '/vim', hash: '', search: '' });
    expect(redirectLegacyVimPathname()).toBe(true);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/learn/dojo#g/vim');
  });

  it('does not redirect unrelated pathnames', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('history', { replaceState });
    vi.stubGlobal('location', { pathname: '/learn', hash: '', search: '' });
    expect(redirectLegacyVimPathname()).toBe(false);
    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe('resolveBackToBrowseTarget', () => {
  const sample = getItemsForCategory('arrays', catalog)[0]!;

  it('keeps existing browse context when already set', () => {
    expect(resolveBackToBrowseTarget(sample.id, 'data-structures', 'arrays')).toEqual({
      trackId: 'data-structures',
      categoryId: 'arrays',
    });
  });

  it('drops a category that does not belong to the active track', () => {
    expect(resolveBackToBrowseTarget(sample.id, 'data-structures', 'sorting')).toEqual({
      trackId: 'data-structures',
      categoryId: null,
    });
  });

  it('does not preserve a category without its owning track', () => {
    expect(resolveBackToBrowseTarget('not-in-catalog', null, 'arrays')).toEqual({
      trackId: null,
      categoryId: null,
    });
  });

  it('ignores non-string browse state from runtime storage', () => {
    expect(resolveBackToBrowseTarget('not-in-catalog', 42 as never, {} as never)).toEqual({
      trackId: null,
      categoryId: null,
    });
  });

  it('derives browse context from the active item when browse state is empty', () => {
    const target = resolveBackToBrowseTarget(sample.id, null, null);
    expect(target.categoryId).toBe('arrays');
    expect(target.trackId).toBeDefined();
  });

  it('returns to the Library root when a problem was opened from that view', () => {
    expect(
      resolveBackToBrowseTarget(sample.id, null, null, { trackId: null, categoryId: null }),
    ).toEqual({ trackId: null, categoryId: null });
  });

  it('falls back to the Library root when the item has no browse path', () => {
    expect(resolveBackToBrowseTarget('not-in-catalog', null, null)).toEqual({
      trackId: null,
      categoryId: null,
    });
  });

  it('derives a Library category for an API-published Pattern Quest', () => {
    const published = buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays',
        topics: [
          {
            id: 'arrays-pattern-quest-topic',
            title: 'Pattern Quest',
            items: [{ id: 'arrays-pattern-quest', kind: 'quiz', title: 'Arrays Pattern Quest' }],
          },
        ],
      },
    ]);
    setLiveCatalog(published, 'api');
    try {
      expect(resolveBackToBrowseTarget('arrays-pattern-quest', null, null)).toEqual({
        trackId: 'data-structures',
        categoryId: 'arrays',
      });
    } finally {
      setLiveCatalog(catalog, 'static');
    }
  });
});

describe('resolveRouteFromLocation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the app root on home and exposes unknown paths as not found', () => {
    stubLocation('/');
    expect(resolveRouteFromLocation(null)).toBe('home');

    stubLocation('/missing-page');
    expect(resolveRouteFromLocation(null)).toBe('not-found');
  });

  it('keeps an experiments deep link intact until the route feature guard evaluates it', () => {
    stubLocation('/experiments/memory-hub');
    expect(resolveRouteFromLocation(null)).toBe('experiments');
  });

  it('still prioritizes valid shared workspace targets on studio paths', () => {
    stubLocation('/learn/studio');
    expect(resolveRouteFromLocation({ item: catalog.firstItemId })).toBe('workspace');

    stubLocation('/workspace');
    expect(resolveRouteFromLocation({ item: catalog.firstItemId })).toBe('workspace');
  });

  it('honors legacy share links on the bare app root', () => {
    stubLocation('/');
    expect(resolveRouteFromLocation({ item: catalog.firstItemId })).toBe('workspace');
    expect(resolveRouteFromLocation({ focus: 'canvas' })).toBe('workspace');
  });

  it('lets the pathname win over share keys on non-workspace pages', () => {
    stubLocation('/pricing');
    expect(resolveRouteFromLocation({ item: catalog.firstItemId })).toBe('pricing');
    expect(resolveRouteFromLocation({ trackId: 'data-structures' })).toBe('pricing');
    expect(resolveRouteFromLocation({ focus: 'canvas' })).toBe('pricing');

    stubLocation('/learn');
    expect(resolveRouteFromLocation({ item: catalog.firstItemId })).toBe('learn');

    stubLocation('/missing-page');
    expect(resolveRouteFromLocation({ item: catalog.firstItemId })).toBe('not-found');
  });

  // WorkspaceProvider reads the share query and resolves the route in its first
  // render, above every error boundary, so a throw here bricks the app and the
  // boot error screen's Reload re-runs the same URL. Names Object.prototype
  // owns used to resolve through the plain-object alias tables.
  describe.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'])(
    'with the inherited object name %s in the URL',
    (key) => {
      it('falls back to the default route for share keys that name no destination', () => {
        for (const param of ['tab', 'page', 'drill', 'coach', 'track', 'category']) {
          stubLocation('/', '', `?${param}=${key}`);
          expect(resolveRouteFromLocation(readShareFromUrl())).toBe('home');
        }
      });

      it('does not throw for ?item= and falls back once the API catalog is authoritative', () => {
        stubLocation('/', '', `?item=${key}`);
        expect(() => resolveRouteFromLocation(readShareFromUrl())).not.toThrow();

        setLiveCatalog(catalog, 'api');
        try {
          expect(resolveRouteFromLocation(readShareFromUrl())).toBe('home');
        } finally {
          setLiveCatalog(catalog, 'static');
        }
      });

      it('answers the path /name as an unknown page, not a legacy one', () => {
        stubLocation(`/${key}`);
        expect(resolveRouteFromLocation(null)).toBe('not-found');
      });
    },
  );
});

describe('isCatalogItemLocked', () => {
  function withItem(item: Partial<Item>) {
    setLiveCatalog(
      {
        ...catalog,
        getItem: () => ({ ...catalog.getItem(catalog.firstItemId), ...item }) as Item,
      },
      'static',
    );
  }

  afterEach(() => setLiveCatalog(catalog, 'static'));

  it('opens published items even when old plan metadata remains', () => {
    withItem({ locked: false, unlock: { required_plan: 'pro' } });
    expect(isCatalogItemLocked('x', 'free')).toBe(false);
    expect(isCatalogItemLocked('x', 'starter')).toBe(false);
    expect(isCatalogItemLocked('x', 'pro')).toBe(false);
  });

  it('leaves items without a plan requirement open', () => {
    withItem({ locked: false });
    expect(isCatalogItemLocked('x', 'free')).toBe(false);
  });

  it('does not apply an old static locked flag', () => {
    withItem({ locked: true });
    expect(isCatalogItemLocked('x', 'pro')).toBe(false);
  });
});

describe('catalogItemLockVerdict (practice lock, not nav reroute)', () => {
  function withItem(item: Partial<Item>) {
    setLiveCatalog(
      {
        ...catalog,
        getItem: () => ({ ...catalog.getItem(catalog.firstItemId), ...item }) as Item,
      },
      'static',
    );
  }

  afterEach(() => setLiveCatalog(catalog, 'static'));

  it('opens old Pro rows for a signed-in free account', () => {
    withItem({ locked: true, unlock: { min_plan: 'pro' } });
    expect(catalogItemLockVerdict('x', { plan: 'free', isAnonymous: false })).toEqual({
      locked: false,
    });
  });

  it('opens old requires_auth rows to guests', () => {
    withItem({
      locked: true,
      unlock: { min_plan: 'free', required_entitlement: 'premium_content', requires_auth: true },
    });
    expect(catalogItemLockVerdict('x', { plan: 'free', isAnonymous: true })).toEqual({
      locked: false,
    });
    expect(catalogItemLockVerdict('x', { plan: 'free', isAnonymous: false })).toEqual({
      locked: false,
    });
  });

  it('opens deep published problems for guests and accounts', () => {
    const base = catalog.items.find((item) => item.kind === 'problem')!;
    const items = Array.from({ length: FREE_PROBLEMS_PER_TOPIC + 1 }, (_, index) => ({
      ...base,
      id: `positional-problem-${index}`,
      pluginId: `positional-plugin-${index}`,
      topicId: 'positional-topic',
    }));
    const topic = {
      ...catalog.topics[0]!,
      id: 'positional-topic',
      courseId: base.courseId,
      items,
    };
    const itemsById = new Map(items.map((item) => [item.id, item]));
    setLiveCatalog(
      {
        ...catalog,
        topics: [topic],
        items,
        requiredItems: items,
        firstItemId: items[0]!.id,
        getItem: (id) => itemsById.get(id),
        getTopic: (id) => (id === topic.id ? topic : undefined),
      },
      'static',
    );

    const deepItem = items[FREE_PROBLEMS_PER_TOPIC]!;
    expect(catalogItemLockVerdict(deepItem.id, { plan: 'free', isAnonymous: true })).toEqual({
      locked: false,
    });
    expect(isCatalogItemLocked(deepItem.id, 'free', false)).toBe(false);
    expect(catalogItemLockVerdict(deepItem.id, { plan: 'free', isAnonymous: false })).toEqual({
      locked: false,
    });
    const access = catalogItemAccessVerdict(deepItem.id, { plan: 'free', isAnonymous: false });
    expect(access).toEqual({ locked: false, read: true, practice: true });
    expect(isHardPlanWall(access)).toBe(false);
  });

  it('lets Next enter a formerly Pro static row', () => {
    withItem({ locked: true, unlock: { min_plan: 'pro' } });
    const access = catalogItemAccessVerdict('x', { plan: 'free', isAnonymous: false });
    expect(access.read).toBe(true);
    expect(access.practice).toBe(true);
    expect(isHardPlanWall(access)).toBe(false);
  });

  // The read tier is where the token is offered: Next, deep links and history
  // must still enter it — the statement renders, the ribbon asks.
  it('reads an API-painted read-tier problem for a signed-in account, with the plan ask', () => {
    setLiveCatalog(
      {
        ...catalog,
        getItem: () =>
          ({
            ...catalog.getItem(catalog.firstItemId),
            locked: true,
            unlock: { min_plan: 'pro', required_entitlement: 'premium_content', access: 'read' },
          }) as Item,
      },
      'api',
    );
    const access = catalogItemAccessVerdict('x', { plan: 'free', isAnonymous: false });
    expect(access).toEqual({ locked: true, read: true, practice: false, reason: 'plan' });
    expect(isHardPlanWall(access)).toBe(false);
  });
});
