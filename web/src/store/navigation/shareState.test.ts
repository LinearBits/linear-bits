import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { DEFAULT_THEME_PRESET } from '@/styles/themes/themePresets';
import {
  resolveShareItemId,
  buildInviteUrl,
  buildInterviewInviteUrl,
  buildWorkspaceEntryUrl,
  isUnknownCatalogItem,
  normalizeShareState,
  readRoomFromUrl,
  readShareFromUrl,
  shareStateFromSearchParams,
  shareStateToSearchString,
  type ShareState,
} from './shareState';

/** Names every plain object inherits; none is a real item id, tab or route. */
const PROTOTYPE_KEYS = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'];

function decodeShareFromUrl(url: string) {
  const hashIdx = url.indexOf('#');
  const beforeHash = hashIdx >= 0 ? url.slice(0, hashIdx) : url;
  const hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
  const query = beforeHash.includes('?') ? beforeHash.slice(beforeHash.indexOf('?')) : '';
  const fromQuery = shareStateFromSearchParams(query);
  const hashToken = (() => {
    const raw = hash.startsWith('#') ? hash.slice(1) : hash;
    for (const part of raw.split('&')) {
      if (part.startsWith('guestToken=')) {
        try {
          return decodeURIComponent(part.slice('guestToken='.length));
        } catch {
          return part.slice('guestToken='.length);
        }
      }
    }
    return undefined;
  })();
  if (fromQuery) {
    return hashToken && !fromQuery.guestToken ? { ...fromQuery, guestToken: hashToken } : fromQuery;
  }
  return hashToken ? { guestToken: hashToken } : null;
}

describe('shareState', () => {
  describe('shareStateToSearchString / shareStateFromSearchParams', () => {
    it('round-trips readable query params', () => {
      const state: ShareState = {
        item: 'prep-design-phone-directory',
        id: '16.2',
        input: 'ph1',
        tab: 'run',
        drill: 'type',
        mode: 'learn',
        focus: 'problem',
        theme: 'light',
        themePreset: 'archival-diorama',
        dir: 'LR',
      };
      const qs = shareStateToSearchString(state);
      expect(qs).toContain('item=prep-design-phone-directory');
      expect(qs).toContain('input=ph1');
      expect(qs).toContain('tab=run');
      expect(qs).toContain('drill=type');
      expect(qs).toContain('theme=light');
      expect(qs).not.toContain('id=');
      expect(qs).not.toContain('mode=');
      expect(qs).not.toContain('focus=');
      expect(qs).toContain('themePreset=archival-diorama');
      expect(qs).not.toContain('dir=');
      expect(qs).not.toContain('coach=');
      expect(qs).not.toContain('#s=');
      expect(shareStateFromSearchParams(qs)).toEqual(
        normalizeShareState({
          item: 'prep-design-phone-directory',
          input: 'ph1',
          tab: 'run',
          drill: 'type',
          theme: 'light',
          themePreset: 'archival-diorama',
        }),
      );
    });

    it('normalizes legacy Practice links into the Run Type-along feature', () => {
      expect(normalizeShareState({ tab: 'practice', drill: 'type' })).toMatchObject({
        tab: 'run',
        drill: 'type',
      });
      expect(normalizeShareState({ tab: 'typing', drill: 'type' })).toMatchObject({
        tab: 'run',
        drill: 'type',
      });
      expect(normalizeShareState({ tab: 'recall' })).toMatchObject({ tab: 'build' });
      expect(normalizeShareState({ tab: 'assemble' })).toMatchObject({ tab: 'build' });
      expect(normalizeShareState({ tab: 'cases' })).toMatchObject({ tab: 'problem' });
      expect(normalizeShareState({ tab: 'simulate' })).toMatchObject({ tab: 'viz' });
      expect(normalizeShareState({ drill: 'type' }).drill).toBe('type');
      expect(
        normalizeShareState({ drill: 'coding' } as unknown as ShareState).drill,
      ).toBeUndefined();
      expect(
        normalizeShareState({ drill: 'rebuild' } as unknown as ShareState).drill,
      ).toBeUndefined();
      expect(
        normalizeShareState({ drill: 'assemble' } as unknown as ShareState).drill,
      ).toBeUndefined();
      expect(shareStateFromSearchParams('?drill=nope')).toEqual({});
    });

    it('omits default tab and coach values', () => {
      const qs = shareStateToSearchString({
        item: 'two-sum',
        tab: 'overview',
        coach: 'notes',
        mode: 'learn',
        focus: 'problem',
      });
      expect(qs).not.toContain('tab=');
      expect(qs).not.toContain('coach=');
      expect(qs).toBe('?item=two-sum');
    });

    it('omits default appearance and problem routing params', () => {
      const qs = shareStateToSearchString({
        item: 'prep-arrays-find-duplicate-and-missing',
        id: '1.6',
        input: 'dm1',
        mode: 'learn',
        focus: 'problem',
        theme: 'dark',
        palette: 'default',
        themePreset: DEFAULT_THEME_PRESET,
        dir: 'LR',
      });
      expect(qs).toBe('?item=prep-arrays-find-duplicate-and-missing&input=dm1');
    });

    it('serializes the exact library browse selection', () => {
      const qs = shareStateToSearchString({
        trackId: 'interview-prep',
        categoryId: 'arrays',
        page: 'gallery',
      });
      expect(qs).toContain('track=interview-prep');
      expect(qs).toContain('category=arrays');
      expect(qs).toContain('page=gallery');
      expect(shareStateFromSearchParams(qs)?.trackId).toBe('interview-prep');
      expect(shareStateFromSearchParams(qs)?.categoryId).toBe('arrays');
    });

    it('returns null when no share keys are present', () => {
      expect(shareStateFromSearchParams('?embed=1')).toBeNull();
    });
  });

  describe('readShareFromUrl', () => {
    const original = globalThis.location;

    beforeEach(() => {
      // @ts-expect-error mocking location
      globalThis.location = {
        origin: 'https://test.app',
        pathname: '/learn/studio',
        hash: '',
        search: '',
      };
    });

    afterEach(() => {
      globalThis.location = original;
    });

    // The redirect and alias tables are plain objects, so `?item=constructor`
    // normalized to the Object function and the second normalization
    // (resolveShareItemId, run while WorkspaceProvider renders) threw on it.
    it.each(PROTOTYPE_KEYS)('reads the inherited object name %s as plain text', (key) => {
      // @ts-expect-error mocking location
      globalThis.location = {
        origin: 'https://test.app',
        pathname: '/',
        hash: '',
        search: `?item=${key}&tab=${key}`,
      };
      const shared = readShareFromUrl();
      expect(shared).toEqual({ item: key, tab: key });
      expect(() => resolveShareItemId(shared)).not.toThrow();
    });
  });

  describe('buildWorkspaceEntryUrl', () => {
    const original = globalThis.location;

    beforeEach(() => {
      // @ts-expect-error mocking location
      globalThis.location = { origin: 'https://test.app', pathname: '/', hash: '', search: '' };
    });

    afterEach(() => {
      globalThis.location = original;
    });

    it('builds a canvas URL when no itemId or trackId is given', () => {
      const url = buildWorkspaceEntryUrl({ theme: 'dark' });
      expect(url).toContain('/learn/studio?');
      expect(url).toContain('mode=visualize');
      expect(url).toContain('focus=canvas');
      expect(url).not.toContain('#s=');
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.mode).toBe('visualize');
      expect(decoded?.focus).toBe('canvas');
    });

    it('builds a problem URL when itemId is given', () => {
      const url = buildWorkspaceEntryUrl({ itemId: 'two-sum', mode: 'play' });
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.item).toBe('two-sum');
      expect(decoded?.mode).toBe('play');
      expect(decoded?.focus).toBeUndefined();
      expect(url).toContain('item=two-sum');
      expect(url).toContain('mode=play');
      expect(url).not.toContain('focus=');
    });

    it('defaults problem mode to learn without writing defaults', () => {
      const url = buildWorkspaceEntryUrl({ itemId: 'two-sum' });
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.item).toBe('two-sum');
      expect(decoded?.mode).toBeUndefined();
      expect(url).toBe('https://test.app/learn/studio?item=two-sum');
    });

    it('builds a problem canvas URL when mode is visualize', () => {
      const url = buildWorkspaceEntryUrl({ itemId: 'two-sum', mode: 'visualize' });
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.item).toBe('two-sum');
      expect(decoded?.mode).toBe('visualize');
      expect(url).toContain('item=two-sum');
      expect(url).toContain('mode=visualize');
      expect(url).not.toContain('focus=');
    });

    it('omits the manifest number from a prep problem entry URL', () => {
      const url = buildWorkspaceEntryUrl({ itemId: 'prep-arrays-find-duplicate-and-missing' });
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.item).toBe('prep-arrays-find-duplicate-and-missing');
      expect(decoded?.id).toBeUndefined();
      expect(url).toBe('https://test.app/learn/studio?item=prep-arrays-find-duplicate-and-missing');
    });

    it('builds an exact Library URL when track and category are given', () => {
      const url = buildWorkspaceEntryUrl({ trackId: 'go', categoryId: 'go-basics' });
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.trackId).toBe('go');
      expect(decoded?.categoryId).toBe('go-basics');
      expect(decoded?.focus).toBeUndefined();
      expect(decoded?.item).toBeUndefined();
      expect(decoded?.mode).toBeUndefined();
      expect(url).toBe('https://test.app/learn/studio?track=go&category=go-basics');
    });
  });

  describe('normalizeShareState', () => {
    it('keeps the interview variant', () => {
      expect(normalizeShareState({ focus: 'canvas', variant: 'interview' }).variant).toBe(
        'interview',
      );
    });

    it('drops unrecognized variant values', () => {
      const messy = { focus: 'canvas', variant: 'wild' } as unknown as ShareState;
      const normalized = normalizeShareState(messy);
      expect('variant' in normalized).toBe(false);
      expect(normalized.focus).toBe('canvas');
    });

    it('drops invalid page and coach values', () => {
      const normalized = normalizeShareState({
        page: 'bogus',
        coach: 'bogus',
      } as unknown as ShareState);
      expect('page' in normalized).toBe(false);
      expect('coach' in normalized).toBe(false);
    });

    it.each(PROTOTYPE_KEYS)('keeps the inherited object name %s as text, idempotently', (key) => {
      const once = normalizeShareState({ item: key, tab: key });
      expect(once).toEqual({ item: key, tab: key });
      expect(normalizeShareState(once)).toEqual(once);
    });

    it('ignores values that are not strings instead of throwing', () => {
      const messy = { item: () => 'x', tab: {}, id: 5, room: ['a'] } as unknown as ShareState;
      expect(normalizeShareState(messy)).toEqual({});
    });

    it('keeps an item named after an Object.prototype member as a plain string', () => {
      // `?item=constructor` used to resolve through a plain-object lookup table
      // and come back as the `Object` function, which crashed the next
      // `.trim()` during the workspace navigation render.
      for (const item of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
        expect(normalizeShareState({ item }).item).toBe(item);
        expect(() => resolveShareItemId({ item })).not.toThrow();
      }
    });
  });

  describe('resolveShareItemId', () => {
    it('resolves from item slug', () => {
      expect(resolveShareItemId({ item: 'prep-arrays-find-duplicate-and-missing' })).toBe(
        'prep-arrays-find-duplicate-and-missing',
      );
    });

    it('resolves from manifest id number when item is omitted', () => {
      expect(resolveShareItemId({ id: '1.6', mode: 'learn' })).toBe(
        'prep-arrays-find-duplicate-and-missing',
      );
    });

    it('resolves a legacy duplicate item slug to its curated twin', () => {
      expect(resolveShareItemId({ item: 'prep-sliding-window-minimum-window-substring' })).toBe(
        'minimum-window-substring-core',
      );
    });

    it('prefers valid item slug over id', () => {
      expect(
        resolveShareItemId({ item: 'prep-arrays-find-duplicate-and-missing', id: '9.9' }),
      ).toBe('prep-arrays-find-duplicate-and-missing');
    });

    it('keeps plausible lesson slugs while the partial static fallback is ready', async () => {
      const { staticCatalog } = await import('@/content/staticCatalog');
      const { resetLiveCatalogForTests, setLiveCatalog } = await import('@/content/catalogStore');
      try {
        setLiveCatalog(staticCatalog, 'static');
        expect(resolveShareItemId({ item: 'backtracking-pruning' })).toBe('backtracking-pruning');
        expect(isUnknownCatalogItem('backtracking-pruning')).toBe(false);
      } finally {
        resetLiveCatalogForTests();
      }
    });

    it('rejects unknown kebab slugs once the API catalog is authoritative', async () => {
      const { staticCatalog } = await import('@/content/staticCatalog');
      const { resetLiveCatalogForTests, setLiveCatalog } = await import('@/content/catalogStore');
      try {
        setLiveCatalog(staticCatalog, 'api');
        expect(resolveShareItemId({ item: 'totally-unknown-share-slug-zzz' })).toBeUndefined();
        expect(isUnknownCatalogItem('totally-unknown-share-slug-zzz')).toBe(true);
      } finally {
        resetLiveCatalogForTests();
      }
    });

    it('retires compile-time plugin metadata missing from the authoritative API catalog', async () => {
      const { PLUGIN_META_SUMMARY } = await import('@/core/pluginMetaSummary');
      const { staticCatalog } = await import('@/content/staticCatalog');
      const { resetLiveCatalogForTests, setLiveCatalog } = await import('@/content/catalogStore');
      const retired = Object.entries(PLUGIN_META_SUMMARY).find(
        ([itemId, entry]) => entry.n && !staticCatalog.getItem(itemId),
      );
      expect(retired).toBeDefined();
      const [itemId, entry] = retired!;
      const manifestId = entry.n;
      if (!manifestId) throw new Error('Retired plugin fixture needs a manifest number');
      try {
        setLiveCatalog(staticCatalog, 'api');
        expect(resolveShareItemId({ item: itemId })).toBeUndefined();
        expect(resolveShareItemId({ id: manifestId })).toBeUndefined();
        expect(isUnknownCatalogItem(itemId)).toBe(true);
      } finally {
        resetLiveCatalogForTests();
      }
    });

    it.each(PROTOTYPE_KEYS)(
      'treats the inherited object name %s as an unknown item once the API catalog is authoritative',
      async (key) => {
        const { staticCatalog } = await import('@/content/staticCatalog');
        const { resetLiveCatalogForTests, setLiveCatalog } = await import('@/content/catalogStore');
        try {
          setLiveCatalog(staticCatalog, 'api');
          expect(resolveShareItemId({ item: key })).toBeUndefined();
          expect(isUnknownCatalogItem(key)).toBe(true);
        } finally {
          resetLiveCatalogForTests();
        }
      },
    );

    it('does not treat an empty API response as proof that a deep link was retired', async () => {
      const { buildCatalog } = await import('@/content/catalog');
      const { resetLiveCatalogForTests, setLiveCatalog } = await import('@/content/catalogStore');
      try {
        setLiveCatalog(buildCatalog([]), 'api');
        expect(resolveShareItemId({ item: 'still-loading-lesson' })).toBe('still-loading-lesson');
        expect(isUnknownCatalogItem('still-loading-lesson')).toBe(false);
      } finally {
        resetLiveCatalogForTests();
      }
    });
  });

  describe('buildInviteUrl', () => {
    const original = globalThis.location;

    beforeEach(() => {
      // @ts-expect-error mocking location
      globalThis.location = { origin: 'https://test.app', pathname: '/', hash: '', search: '' };
    });

    afterEach(() => {
      globalThis.location = original;
    });

    it('embeds room in query params', () => {
      const url = buildInviteUrl({ mode: 'visualize', focus: 'canvas', theme: 'dark' }, 'WXYZ9999');
      expect(url).toContain('/learn/studio?');
      expect(url).toContain('room=WXYZ9999');
      expect(url).not.toContain('#s=');
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.room).toBe('WXYZ9999');
      expect(decoded?.focus).toBe('canvas');
    });
  });

  describe('buildInterviewInviteUrl', () => {
    const original = globalThis.location;

    beforeEach(() => {
      // @ts-expect-error mocking location
      globalThis.location = { origin: 'https://test.app', pathname: '/', hash: '', search: '' };
    });

    afterEach(() => {
      globalThis.location = original;
    });

    it('embeds room/session kind in query and guest token in the hash', () => {
      const url = buildInterviewInviteUrl(
        { mode: 'visualize', focus: 'canvas', theme: 'dark' },
        'ROOM1234',
        'tok_abc',
      );
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.room).toBe('ROOM1234');
      expect(decoded?.sessionKind).toBe('interview');
      expect(decoded?.variant).toBe('interview');
      expect(decoded?.guestToken).toBe('tok_abc');
      expect(url).toContain('#guestToken=tok_abc');
      expect(url.split('#')[0]?.includes('guestToken')).toBe(false);
    });

    it('omits guestToken when not provided', () => {
      const url = buildInterviewInviteUrl({ mode: 'visualize', focus: 'canvas' }, 'ROOM1234');
      const decoded = decodeShareFromUrl(url);
      expect(decoded?.variant).toBe('interview');
      expect(decoded && 'guestToken' in decoded).toBe(false);
    });

    it('readShareFromUrl merges the guest token from the hash into query-derived share state', () => {
      const url = buildInterviewInviteUrl({ mode: 'visualize' }, 'ABCD', 'tok123');
      const query = url.includes('?') ? (url.slice(url.indexOf('?')).split('#')[0] ?? '') : '';
      const hash = url.includes('#') ? url.slice(url.indexOf('#')) : '';
      expect(url).toContain('#guestToken=tok123');
      expect(url.split('#')[0]?.includes('guestToken')).toBe(false);

      // @ts-expect-error mocking location
      globalThis.location = {
        origin: 'https://test.app',
        pathname: '/learn/studio',
        search: query,
        hash,
      };
      const share = readShareFromUrl();
      expect(share?.room).toBe('ABCD');
      expect(share?.sessionKind).toBe('interview');
      expect(share?.guestToken).toBe('tok123');
    });
  });

  describe('readRoomFromUrl', () => {
    const original = globalThis.location;

    beforeEach(() => {
      // @ts-expect-error mocking location
      delete globalThis.location;
    });

    afterEach(() => {
      globalThis.location = original;
    });

    it('extracts room from query params', () => {
      // @ts-expect-error mocking location
      globalThis.location = { hash: '', search: '?room=TESTCODE&mode=visualize' };
      expect(readRoomFromUrl()).toBe('TESTCODE');
    });

    it('returns null when no room present', () => {
      // @ts-expect-error mocking location
      globalThis.location = { hash: '', search: '?mode=visualize' };
      expect(readRoomFromUrl()).toBeNull();
    });
  });
});
