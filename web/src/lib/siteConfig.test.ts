import { describe, expect, it } from 'vitest';
import { ROLE_CATEGORIES as CONSOLE_ROLE_CATEGORIES } from '@/lib/jobsPlatform/roleVocabulary';
import { ROLE_CATEGORIES as JOBS_ROLE_CATEGORIES } from '@jobs/shell/jobs/data/roleTaxonomy';
import { DEFAULT_CHROME_EXTENSION_STORE_URL } from './integrations/extensionStores';
import {
  DEFAULT_JOBS_SITE_CONFIG,
  DEFAULT_LIBRARY_PINS,
  DEFAULT_SITE_ANNOUNCEMENT,
  DEFAULT_SITE_CONFIG,
  getFeatureDecision,
  isFeatureEnabled,
  mergeSiteConfig,
  JOBS_ROLE_CATEGORY_IDS,
  normalizeFreeSolutionLanguages,
  normalizeJobsSiteConfig,
  normalizeLibraryPins,
  normalizeSiteAnnouncement,
} from './siteConfig';
import { FREE_PRACTICE_ITEM_IDS } from './freePracticeContract';

describe('feature flag evaluation', () => {
  it('keeps default-off surfaces operator-enableable', () => {
    const config = mergeSiteConfig({ featureFlags: { tech: true, mobile: true } });
    expect(config.featureFlags?.tech).toBe(true);
    expect(config.featureFlags?.mobile).toBe(true);
    expect(isFeatureEnabled(config, 'tech')).toBe(true);
    expect(isFeatureEnabled(config, 'mobile')).toBe(true);
  });

  it('blocks a child flag while its dependency is off', () => {
    const config = mergeSiteConfig({ featureFlags: { learn: false, pattern_verse: true } });
    expect(isFeatureEnabled(config, 'pattern_verse')).toBe(false);
    expect(getFeatureDecision(config, 'pattern_verse')).toMatchObject({
      state: 'blocked',
      source: 'dependency',
      blockedBy: ['learn'],
    });
  });

  it('marks development-only flags unavailable in production builds', () => {
    const config = mergeSiteConfig({ featureFlags: { experiments: true } });
    expect(getFeatureDecision(config, 'experiments', { development: false })).toMatchObject({
      enabled: false,
      state: 'unavailable',
      source: 'build',
    });
    expect(getFeatureDecision(config, 'experiments', { development: true }).enabled).toBe(true);
  });
});

describe('free practice boot contract', () => {
  it('fails closed to Easy-only rules and the 24 free Easy practice steps', () => {
    expect(DEFAULT_SITE_CONFIG.freeAccess).toMatchObject({
      enabled: true,
      guestTasteCount: 24,
      keepStarterProblems: false,
      rules: {
        difficulties: ['Easy'],
        guestPreview: true,
      },
    });
    expect(DEFAULT_SITE_CONFIG.freeAccess?.itemIds).toEqual(FREE_PRACTICE_ITEM_IDS);
  });
});

describe('announcement', () => {
  it('is off until the server sends one', () => {
    expect(DEFAULT_SITE_CONFIG.announcement).toEqual(DEFAULT_SITE_ANNOUNCEMENT);
    expect(mergeSiteConfig({ featureFlags: {} }).announcement).toEqual(DEFAULT_SITE_ANNOUNCEMENT);
    expect(mergeSiteConfig(null).announcement?.enabled).toBe(false);
  });

  it('fills the fields the payload omits and keeps the ones it sends', () => {
    const config = mergeSiteConfig({
      announcement: { enabled: true, id: 'launch-2026-10', message: 'New Run stage is live.' },
    });
    expect(config.announcement).toEqual({
      enabled: true,
      id: 'launch-2026-10',
      message: 'New Run stage is live.',
      href: '',
      tone: 'info',
      dismissible: true,
    });
    expect(
      mergeSiteConfig({
        announcement: {
          enabled: true,
          id: 'x',
          message: 'm',
          href: '/pricing',
          tone: 'success',
          dismissible: false,
        },
      }).announcement,
    ).toMatchObject({ href: '/pricing', tone: 'success', dismissible: false });
  });

  it('paints an unknown tone as info', () => {
    expect(
      normalizeSiteAnnouncement({ tone: 'danger' as unknown as 'info', enabled: true }).tone,
    ).toBe('info');
    expect(normalizeSiteAnnouncement({ tone: 'warning' }).tone).toBe('warning');
  });
});

describe('free solution languages', () => {
  it('defaults to all four reference languages until the server says otherwise', () => {
    expect(DEFAULT_SITE_CONFIG.freeSolutionLanguages).toEqual([
      'go',
      'python',
      'java',
      'typescript',
    ]);
    expect(mergeSiteConfig({}).freeSolutionLanguages).toEqual([
      'go',
      'python',
      'java',
      'typescript',
    ]);
    expect(mergeSiteConfig(null).freeSolutionLanguages).toEqual([
      'go',
      'python',
      'java',
      'typescript',
    ]);
  });

  it('takes the operator list lowercased, trimmed and de-duplicated', () => {
    expect(
      mergeSiteConfig({ freeSolutionLanguages: [' Go', 'PYTHON', 'go', ''] }).freeSolutionLanguages,
    ).toEqual(['go', 'python']);
    // An explicit empty list means no language is free; it is not a missing field.
    expect(mergeSiteConfig({ freeSolutionLanguages: [] }).freeSolutionLanguages).toEqual([]);
    expect(normalizeFreeSolutionLanguages('go')).toEqual(['go', 'python', 'java', 'typescript']);
  });

  it('carries no client-side plan toggles: plans live in the billing catalog', () => {
    expect(DEFAULT_SITE_CONFIG).not.toHaveProperty('proFeatures');
  });
});

describe('library pins', () => {
  it('opens on the pair-sum run until an operator saves a list', () => {
    expect(DEFAULT_LIBRARY_PINS).toEqual([
      'prep-arrays-two-sum',
      'two-sum-sorted',
      'three-sum-core',
    ]);
    expect(mergeSiteConfig({}).libraryPins).toEqual(DEFAULT_LIBRARY_PINS);
    expect(mergeSiteConfig(null).libraryPins).toEqual(DEFAULT_LIBRARY_PINS);
  });

  it('keeps the operator order, trimmed and de-duplicated; [] pins nothing', () => {
    expect(mergeSiteConfig({ libraryPins: [' b', 'a', 'b', '', 'c'] }).libraryPins).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(mergeSiteConfig({ libraryPins: [] }).libraryPins).toEqual([]);
    expect(normalizeLibraryPins('two-sum')).toEqual(DEFAULT_LIBRARY_PINS);
  });
});

describe('jobs', () => {
  const EDGE = 'https://microsoftedge.microsoft.com/addons/detail/linear-job-companion/abc';

  it('defaults to list view, freshest first, every role and no marketplace listings on a fork', () => {
    const expected = {
      extensionStores: {
        chrome: '',
        edge: '',
        firefox: '',
        safari: '',
      },
      defaultView: 'list',
      defaultSort: 'fresh',
      featuredRoles: [],
    };
    expect(DEFAULT_JOBS_SITE_CONFIG).toEqual(expected);
    expect(DEFAULT_SITE_CONFIG.jobs).toEqual(expected);
    expect(mergeSiteConfig({}).jobs).toEqual(expected);
    expect(mergeSiteConfig({ featureFlags: {} }).jobs).toBe(DEFAULT_SITE_CONFIG.jobs);
    expect(mergeSiteConfig(null).jobs).toEqual(expected);
    for (const raw of [undefined, null, 'jobs', [], 7]) {
      expect(normalizeJobsSiteConfig(raw)).toEqual(expected);
    }
  });

  it('hands every caller its own copy of the defaults', () => {
    const first = normalizeJobsSiteConfig(undefined);
    first.featuredRoles.push('backend');
    first.extensionStores.chrome = DEFAULT_CHROME_EXTENSION_STORE_URL;
    expect(normalizeJobsSiteConfig(undefined).featuredRoles).toEqual([]);
    expect(DEFAULT_JOBS_SITE_CONFIG.extensionStores.chrome).toBe('');
  });

  it('falls back to the reference listing on LinearBits and honors an explicit opt out', () => {
    const origin = 'https://linearbits.com';
    expect(normalizeJobsSiteConfig(undefined, origin).extensionStores.chrome).toBe(
      DEFAULT_CHROME_EXTENSION_STORE_URL,
    );
    expect(
      normalizeJobsSiteConfig({ extensionStores: { chrome: ' ' } }, origin).extensionStores.chrome,
    ).toBe('');
  });

  it('keeps the operator values the client can use', () => {
    expect(
      mergeSiteConfig({
        jobs: {
          extensionStores: { edge: ` ${EDGE} ` },
          defaultView: 'grid',
          defaultSort: 'salary',
          featuredRoles: ['ai', ' backend', 'ai', 'qa'],
        },
      }).jobs,
    ).toEqual({
      extensionStores: {
        chrome: '',
        edge: EDGE,
        firefox: '',
        safari: '',
      },
      defaultView: 'grid',
      defaultSort: 'salary',
      featuredRoles: ['ai', 'backend', 'qa'],
    });
  });

  it('falls back field by field when a value is unusable', () => {
    expect(
      normalizeJobsSiteConfig({
        extensionStores: {
          // Not https, the wrong store's host, an unknown store, not a string.
          chrome: 'http://chromewebstore.google.com/detail/x',
          edge: DEFAULT_CHROME_EXTENSION_STORE_URL,
          opera: 'https://addons.opera.com/x',
          safari: 42,
        },
        defaultView: 'table',
        defaultSort: 'distance',
        featuredRoles: ['other', 'Backend', 3, 'devops'],
      }),
    ).toEqual({
      extensionStores: {
        chrome: '',
        edge: '',
        firefox: '',
        safari: '',
      },
      defaultView: 'list',
      defaultSort: 'fresh',
      featuredRoles: ['devops'],
    });
  });

  it('names the same 13 role categories as the Jobs module and the console', () => {
    expect([...JOBS_ROLE_CATEGORY_IDS]).toEqual([...JOBS_ROLE_CATEGORIES]);
    expect([...JOBS_ROLE_CATEGORY_IDS]).toEqual([...CONSOLE_ROLE_CATEGORIES]);
  });
});
