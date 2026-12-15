/** @vitest-environment happy-dom */

import { beforeEach, describe, expect, it } from 'vitest';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { getTelemetrySnapshot, resetTelemetryLogForTests } from './telemetryLog';
import { trackGa4Ecommerce } from './ga4Ecommerce';

describe('trackGa4Ecommerce', () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    (window as Window & { dataLayer?: unknown[] }).dataLayer = [];
    resetConsentForTests();
    resetTelemetryLogForTests();
  });

  it('drops GA4 ecommerce pushes before analytics consent', () => {
    trackGa4Ecommerce('begin_checkout', {
      currency: 'usd',
      value: 19,
      items: [{ item_id: 'pro:month', item_name: 'Pro Monthly', price: 19 }],
    });
    expect((window as Window & { dataLayer?: unknown[] }).dataLayer).toEqual([]);
    expect(getTelemetrySnapshot().counts.droppedNoConsent).toBe(1);
  });

  it('clears prior ecommerce payload and pushes GA4 begin_checkout and purchase when consented', () => {
    setConsent(true);
    trackGa4Ecommerce('purchase', {
      transaction_id: 'cs_test_123',
      currency: 'usd',
      value: 144,
      coupon: 'SPRING20',
      items: [
        {
          item_id: 'pro:year',
          item_name: 'Pro Annual',
          item_category: 'standard',
          item_variant: 'year',
          price: 144,
          quantity: 1,
        },
      ],
    });

    const dl = (window as Window & { dataLayer?: unknown[] }).dataLayer ?? [];
    expect(dl).toEqual([
      { ecommerce: null },
      {
        event: 'purchase',
        ecommerce: {
          currency: 'USD',
          value: 144,
          transaction_id: 'cs_test_123',
          coupon: 'SPRING20',
          items: [
            {
              item_id: 'pro:year',
              item_name: 'Pro Annual',
              item_category: 'standard',
              item_variant: 'year',
              price: 144,
              quantity: 1,
            },
          ],
        },
      },
    ]);
    const snap = getTelemetrySnapshot();
    expect(snap.counts.sent).toBe(1);
    expect(snap.entries[0]?.sinks.ga4Ecommerce).toBe(true);
    expect(snap.entries[0]?.params).toEqual({
      currency: 'USD',
      item_id: 'pro:year',
      coupon: 'applied',
    });
  });
});
