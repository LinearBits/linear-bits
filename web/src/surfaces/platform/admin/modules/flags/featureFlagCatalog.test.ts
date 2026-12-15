import { describe, expect, it } from 'vitest';
import { DEFAULT_FEATURE_FLAGS } from '@/lib/siteConfig';
import { FEATURE_FLAG_CATALOG } from './featureFlagCatalog';

describe('featureFlagCatalog', () => {
  it('covers every learner-side flag key exactly once', () => {
    const catalogKeys = FEATURE_FLAG_CATALOG.map(({ key }) => key);
    expect(new Set(catalogKeys).size).toBe(catalogKeys.length);
    expect([...catalogKeys].sort()).toEqual(Object.keys(DEFAULT_FEATURE_FLAGS).sort());
  });

  it('agrees with learner defaults on every key', () => {
    for (const { key, defaultOn } of FEATURE_FLAG_CATALOG) {
      expect(
        { key, defaultOn },
        `admin defaultOn for "${key}" must match DEFAULT_FEATURE_FLAGS`,
      ).toEqual({
        key,
        defaultOn: DEFAULT_FEATURE_FLAGS[key],
      });
    }
  });

  it('has a human label for every flag', () => {
    for (const { label } of FEATURE_FLAG_CATALOG) {
      expect(label.trim().length).toBeGreaterThan(2);
    }
  });
});
