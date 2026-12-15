import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_CATALOG,
  FEATURE_FLAG_KEYS,
  FEATURE_FLAGS,
  featureFlagAncestors,
  isFeatureFlagEnabled,
  type FeatureFlagKey,
} from './featureFlags';

describe('feature flag registry', () => {
  it('derives defaults and admin entries from every registry key', () => {
    expect(FEATURE_FLAG_CATALOG.map(({ key }) => key)).toEqual(FEATURE_FLAG_KEYS);
    expect(Object.keys(DEFAULT_FEATURE_FLAGS)).toEqual(FEATURE_FLAG_KEYS);
    for (const key of FEATURE_FLAG_KEYS) {
      expect(DEFAULT_FEATURE_FLAGS[key]).toBe(FEATURE_FLAGS[key].defaultOn);
      expect(FEATURE_FLAGS[key].label.trim()).not.toBe('');
      expect(FEATURE_FLAGS[key].description.trim()).not.toBe('');
    }
  });

  it('references known dependencies and contains no dependency cycle', () => {
    const visit = (key: FeatureFlagKey, path: readonly FeatureFlagKey[]) => {
      expect(path).not.toContain(key);
      for (const dependency of FEATURE_FLAGS[key].dependencies) {
        expect(FEATURE_FLAG_KEYS).toContain(dependency);
        visit(dependency as FeatureFlagKey, [...path, key]);
      }
    };
    for (const key of FEATURE_FLAG_KEYS) visit(key, []);
  });

  it('ships new independently controlled surfaces with deliberate defaults', () => {
    expect(DEFAULT_FEATURE_FLAGS.billing).toBe(true);
    expect(DEFAULT_FEATURE_FLAGS.ai_coach).toBe(true);
    expect(DEFAULT_FEATURE_FLAGS.ai_coach_customers).toBe(true);
    expect(FEATURE_FLAGS.ai_coach_customers.dependencies).toEqual(['learn', 'ai_coach']);
    expect(DEFAULT_FEATURE_FLAGS.feedback).toBe(true);
    // Public: /learn/pattern-verse has a row in SEO_ROUTES, so the flag that
    // gates it has to ship on. `routes.seoFlags.test.ts` enforces the pairing.
    expect(DEFAULT_FEATURE_FLAGS.pattern_verse).toBe(true);
    expect(FEATURE_FLAGS.pattern_verse.dependencies).toEqual(['learn']);
    expect(DEFAULT_FEATURE_FLAGS.mobile).toBe(false);
    expect(DEFAULT_FEATURE_FLAGS.tech).toBe(false);
    expect(DEFAULT_FEATURE_FLAGS.memory_alphabet).toBe(true);
  });

  it('closes billing, AI coach, and Jobs when site config is unread', () => {
    const unread = { featureFlags: {} };
    const options = { configTrusted: false };
    // A fail-closed flag, and everything that depends on one, waits for a
    // trusted config; the rest fall back to their shipped default.
    const closedWhenUnread = (key: FeatureFlagKey) =>
      [key, ...featureFlagAncestors(key)].some((k) => FEATURE_FLAGS[k].failureMode === 'closed');
    for (const key of FEATURE_FLAG_KEYS) {
      const enabled = isFeatureFlagEnabled(unread, key, options);
      if (closedWhenUnread(key)) {
        expect(enabled, key).toBe(false);
        continue;
      }
      expect(enabled, key).toBe(FEATURE_FLAGS[key].defaultOn);
    }
    // Billing, metered AI, and Jobs with its modules (server-enforced) are among them.
    for (const key of ['billing', 'ai_coach', 'jobs', 'jobs_customers', 'jobs_ai_apply'] as const) {
      expect(closedWhenUnread(key), key).toBe(true);
    }
  });
});

describe('isFeatureFlagEnabled memo', () => {
  it('answers each flag map on its own and keys on the evaluation options', () => {
    const closed = FEATURE_FLAG_KEYS.find((key) => FEATURE_FLAGS[key].failureMode === 'closed');
    const on = { featureFlags: { ...DEFAULT_FEATURE_FLAGS, billing: true } };
    const off = { featureFlags: { ...DEFAULT_FEATURE_FLAGS, billing: false } };
    expect(isFeatureFlagEnabled(on, 'billing', { development: false })).toBe(true);
    expect(isFeatureFlagEnabled(on, 'billing', { development: false })).toBe(true);
    // A config change arrives as a new flag map, which is answered afresh.
    expect(isFeatureFlagEnabled(off, 'billing', { development: false })).toBe(false);
    if (closed) {
      const flags = { featureFlags: { ...DEFAULT_FEATURE_FLAGS, [closed]: true } };
      const trusted = isFeatureFlagEnabled(flags, closed, { configTrusted: true });
      expect(isFeatureFlagEnabled(flags, closed, { configTrusted: false })).toBe(false);
      expect(isFeatureFlagEnabled(flags, closed, { configTrusted: true })).toBe(trusted);
    }
  });
});
