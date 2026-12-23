/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  applyAnalyticsRuntimeConfigPayload,
  getAnalyticsProviderConfig,
  patchAnalyticsProviderConfig,
  resetAnalyticsRuntimeConfigForTests,
  setAnalyticsRuntimeConfigForTests,
} from './runtimeConfig';
import { getTelemetrySnapshot, resetTelemetryLogForTests } from './telemetryLog';
import { track } from './track';
import { trackGa4Ecommerce } from './ga4Ecommerce';

vi.mock('./posthogClient', () => ({
  capturePostHogEvent: vi.fn(),
  APPROVED_PRODUCT_EVENTS: new Set(['screen_view', 'paywall_view', 'checkout_start', 'purchase']),
}));

describe('analytics runtimeConfig enforcement', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    runtime = createTestRuntime();
    resetConsentForTests(runtime);
    resetTelemetryLogForTests(runtime);
    resetAnalyticsRuntimeConfigForTests(runtime);
    (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
    setConsent(true, runtime);
  });

  afterEach(() => {
    resetAnalyticsRuntimeConfigForTests(runtime);
    resetTelemetryLogForTests(runtime);
    resetConsentForTests(runtime);
  });

  it('applies clamped payload settings from /api/analytics/config', () => {
    applyAnalyticsRuntimeConfigPayload(
      {
        providers: {
          gtm: { enabled: false, sample_rate: 1.5, debug_mode: true },
          ga4: { enabled: true, sample_rate: 0.25 },
        },
      },
      runtime,
    );
    expect(getAnalyticsProviderConfig('gtm', runtime)).toMatchObject({
      enabled: false,
      sample_rate: 1,
      debug_mode: true,
    });
    expect(getAnalyticsProviderConfig('ga4', runtime)).toMatchObject({
      enabled: true,
      sample_rate: 0.25,
    });
  });

  it('suppresses dataLayer push when gtm is disabled while still tracking enabled sinks', () => {
    setAnalyticsRuntimeConfigForTests(
      {
        gtm: { enabled: false },
        posthog: { enabled: true },
        first_party_engagement: { enabled: true },
      },
      runtime,
    );
    track('screen_view', { surface: 'pricing' }, runtime);
    const dl = (window as Window & { dataLayer?: unknown[] }).dataLayer ?? [];
    expect(dl).toEqual([]);
    const snap = getTelemetrySnapshot(runtime);
    expect(snap.entries[0]?.sinks).toMatchObject({
      gtm: false,
      posthog: true,
      firstParty: true,
    });
  });

  it('records dropped_disabled when all sinks are turned off', () => {
    setAnalyticsRuntimeConfigForTests(
      {
        gtm: { enabled: false },
        posthog: { enabled: false },
        first_party_engagement: { enabled: false },
      },
      runtime,
    );
    track('paywall_view', { feature: 'printable_packs' }, runtime);
    const snap = getTelemetrySnapshot(runtime);
    expect(snap.entries[0]?.status).toBe('dropped_disabled');
    expect(snap.entries[0]?.params).toEqual({});
  });

  it('gates GA4 ecommerce view_item_list and select_item on ga4 runtime config', () => {
    trackGa4Ecommerce(
      'view_item_list',
      {
        item_list_id: 'pricing_plans',
        item_list_name: 'Pricing Plans',
        currency: 'USD',
        items: [{ item_id: 'pro', item_name: 'LinearBits Pro', price: 24 }],
      },
      runtime,
    );
    let dl = (window as Window & { dataLayer?: unknown[] }).dataLayer ?? [];
    expect(dl).toHaveLength(2);
    expect(dl[1]).toMatchObject({
      event: 'view_item_list',
      ecommerce: {
        item_list_id: 'pricing_plans',
        items: [{ item_id: 'pro', item_name: 'LinearBits Pro', price: 24, quantity: 1 }],
      },
    });

    (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
    setAnalyticsRuntimeConfigForTests({ ga4: { enabled: false } }, runtime);
    trackGa4Ecommerce(
      'select_item',
      {
        currency: 'USD',
        items: [{ item_id: 'pro', item_name: 'LinearBits Pro', price: 24 }],
      },
      runtime,
    );
    dl = (window as Window & { dataLayer?: unknown[] }).dataLayer ?? [];
    expect(dl).toEqual([]);
    expect(getTelemetrySnapshot(runtime).entries[0]?.status).toBe('dropped_disabled');
  });

  it('patches a single provider without resetting other providers back to defaults (F046)', () => {
    applyAnalyticsRuntimeConfigPayload(
      {
        providers: {
          gtm: { enabled: false, sample_rate: 0.2, debug_mode: true },
          posthog: { enabled: false, sample_rate: 0.5 },
          ga4: { enabled: true, sample_rate: 0.75 },
        },
      },
      runtime,
    );

    patchAnalyticsProviderConfig('ga4', { enabled: false, debug_mode: true }, runtime);

    expect(getAnalyticsProviderConfig('ga4', runtime)).toMatchObject({
      enabled: false,
      sample_rate: 0.75,
      debug_mode: true,
    });
    expect(getAnalyticsProviderConfig('gtm', runtime)).toMatchObject({
      enabled: false,
      sample_rate: 0.2,
      debug_mode: true,
    });
    expect(getAnalyticsProviderConfig('posthog', runtime)).toMatchObject({
      enabled: false,
      sample_rate: 0.5,
    });
  });
});
