import { describe, expect, it } from 'vitest';
import { ROLE_CATEGORIES as CONSOLE_ROLE_CATEGORIES } from '@/lib/jobsPlatform/roleVocabulary';
import { ROLE_CATEGORIES as JOBS_ROLE_CATEGORIES } from '@jobs/shell/jobs/data/roleTaxonomy';
import {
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
  it('defaults to Python only until the server says otherwise', () => {
    expect(DEFAULT_SITE_CONFIG.freeSolutionLanguages).toEqual(['python']);
    expect(mergeSiteConfig({}).freeSolutionLanguages).toEqual(['python']);
    expect(mergeSiteConfig(null).freeSolutionLanguages).toEqual(['python']);
  });

  it('takes the operator list lowercased, trimmed and de-duplicated', () => {
    expect(
      mergeSiteConfig({ freeSolutionLanguages: [' Go', 'PYTHON', 'go', ''] }).freeSolutionLanguages,
    ).toEqual(['go', 'python']);
    // An explicit empty list means no language is free; it is not a missing field.
    expect(mergeSiteConfig({ freeSolutionLanguages: [] }).freeSolutionLanguages).toEqual([]);
    expect(normalizeFreeSolutionLanguages('go')).toEqual(['python']);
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

describe('Jobs site configuration', () => {
  it('uses the installed module’s defaults and normalizes saved settings', () => {
    expect(mergeSiteConfig({}).jobs).toEqual(normalizeJobsSiteConfig(undefined));
    expect(mergeSiteConfig({ featureFlags: {} }).jobs).toBe(DEFAULT_SITE_CONFIG.jobs);
    expect(mergeSiteConfig(null).jobs).toEqual(normalizeJobsSiteConfig(undefined));
    const jobs = { defaultSort: 'salary' as const, defaultView: 'grid' as const };
    expect(mergeSiteConfig({ jobs }).jobs).toEqual(normalizeJobsSiteConfig(jobs));
  });

  it('exposes the same role categories to site config and the console', () => {
    expect(JOBS_ROLE_CATEGORY_IDS).toBe(JOBS_ROLE_CATEGORIES);
    expect(JOBS_ROLE_CATEGORY_IDS).toBe(CONSOLE_ROLE_CATEGORIES);
  });
});
