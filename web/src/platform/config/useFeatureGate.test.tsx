/** @vitest-environment happy-dom */
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

const { siteConfig } = vi.hoisted(() => ({
  siteConfig: { config: { featureFlags: {} }, settled: false, configTrusted: false },
}));

vi.mock('./siteConfigContext', () => ({ useSiteConfig: () => siteConfig }));

import { useFeatureGate } from './useSiteConfigFeatures';

describe('useFeatureGate', () => {
  it('opens an EMPTY gate before the config settles', () => {
    // There is nothing to wait for. Returning false here emptied every list
    // filtered by this hook during the unsettled first render and for the whole
    // of any config outage — which crashed the profile page, whose section
    // filter then produced `[]` and read `.icon` off `sections[0]`.
    siteConfig.settled = false;
    const { result } = renderHook(() => useFeatureGate());
    expect(result.current([])).toBe(true);
  });

  it('still withholds a flagged gate until the config settles', () => {
    siteConfig.settled = false;
    const { result } = renderHook(() => useFeatureGate());
    expect(result.current(['billing'])).toBe(false);
  });

  it('consults the flags once settled', () => {
    siteConfig.settled = true;
    siteConfig.configTrusted = true;
    siteConfig.config = { featureFlags: { billing: true, dojo: false } };
    const { result } = renderHook(() => useFeatureGate());
    expect(result.current(['billing'])).toBe(true);
    expect(result.current(['dojo'])).toBe(false);
    expect(result.current(['billing', 'dojo'])).toBe(false);
  });
});
