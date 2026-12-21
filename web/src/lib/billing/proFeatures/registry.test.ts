import { describe, expect, it } from 'vitest';
import {
  PRO_FEATURES,
  PRO_FEATURE_GROUPS,
  findProFeature,
  parseProLocation,
  proCopy,
  proEntryHref,
  proFacts,
  proFeatureForKey,
  proFeatureForSource,
  proFeaturePath,
  proFeaturesIn,
} from './index';

const CATALOG = [
  {
    id: 'free',
    allowances: {
      sandbox_runs: { limit: 5, period: 'day' },
      streak_freezes: { limit: 1, period: 'month' },
    },
  },
  {
    id: 'pro',
    allowances: {
      sandbox_runs: { limit: 200, period: 'week' },
      interview_boards: { limit: 15, period: 'never' },
      board_guests: { limit: 10, period: 'never' },
      streak_freezes: { limit: 4, period: 'month' },
    },
  },
] as unknown as Parameters<typeof proFacts>[0];

describe('Pro feature registry', () => {
  it('gives every feature its own id, a group and enough to fill a page', () => {
    expect(new Set(PRO_FEATURES.map(({ id }) => id)).size).toBe(PRO_FEATURES.length);
    expect(PRO_FEATURE_GROUPS.flatMap(({ id }) => proFeaturesIn(id)).length).toBe(
      PRO_FEATURES.length,
    );
    for (const feature of PRO_FEATURES) {
      expect(feature.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(feature.details.length).toBeGreaterThanOrEqual(2);
      expect(feature.steps.length).toBeGreaterThanOrEqual(2);
      expect(proEntryHref(feature.open)).toMatch(/^\//);
    }
  });

  it('quotes the live catalog and stays readable without one', () => {
    const live = proFacts(CATALOG);
    const unknown = proFacts(undefined);
    const copy = (id: string, side: 'free' | 'pro', facts = live) =>
      proCopy(findProFeature(id)![side], facts);
    expect(copy('hosted-runs', 'pro')).toContain('200 hosted runs a week');
    expect(copy('hosted-runs', 'free')).toContain('5 hosted runs a day');
    expect(copy('live-boards', 'pro')).toContain('15 live boards with up to 10 guests each');
    expect(copy('streak-freezes', 'pro')).toContain('4 streak freezes a month');
    expect(copy('unlimited-jobs', 'free', unknown)).toBe('Add or apply to 20 jobs a day.');
    expect(copy('unlimited-jobs', 'pro', unknown)).toBe('Unlimited jobs in your pipeline.');
    for (const { id } of PRO_FEATURES) {
      expect(copy(id, 'pro', unknown)).not.toMatch(/undefined|null|NaN/);
      expect(copy(id, 'free', unknown)).not.toMatch(/undefined|null|NaN/);
    }
  });

  it('finds the feature a usage limit belongs to', () => {
    expect(proFeatureForKey('debug_traces')?.id).toBe('debug-trace');
    expect(proFeatureForKey('sandbox_runs')?.id).toBe('hosted-runs');
    expect(proFeatureForKey('tracked_jobs')?.id).toBe('unlimited-jobs');
    expect(proFeatureForKey('booking_links')).toBeNull();
  });

  it('finds the feature an upgrade prompt was opened for', () => {
    expect(proFeatureForSource('pro:depth-rooms')?.id).toBe('depth-rooms');
    expect(proFeatureForSource('feature:debug_trace')?.id).toBe('debug-trace');
    expect(proFeatureForSource('tease-ai_coach')?.id).toBe('ai-coach');
    expect(proFeatureForSource('tease-post_solve_tools')?.id).toBe('go-further');
    expect(proFeatureForSource('pro:hub')).toBeNull();
    expect(proFeatureForSource('perks-showcase')).toBeNull();
  });
});

describe('Pro paths', () => {
  it('round-trips each feature page', () => {
    for (const feature of PRO_FEATURES) {
      expect(parseProLocation(proFeaturePath(feature.id))).toEqual({ view: 'feature', feature });
    }
  });

  it('tells the hub from a page that does not exist', () => {
    expect(parseProLocation('/pro')).toEqual({ view: 'hub' });
    expect(parseProLocation('/pro/')).toEqual({ view: 'hub' });
    expect(parseProLocation('/pro/nope')).toEqual({ view: 'missing' });
    expect(parseProLocation('/pro/ai-coach/extra')).toEqual({ view: 'missing' });
    expect(parseProLocation('/pro/%E0%A4%A')).toEqual({ view: 'missing' });
  });
});
