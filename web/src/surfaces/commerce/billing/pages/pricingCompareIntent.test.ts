/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  consumePricingCompareRequest,
  pricingCompareHref,
  pricingCompareRequested,
  requestPricingCompare,
} from './pricingCompareIntent';

describe('pricingCompareIntent', () => {
  afterEach(() => {
    consumePricingCompareRequest();
    window.history.replaceState({}, '', '/');
  });

  it('builds the anchored href from the pricing path', () => {
    expect(pricingCompareHref('/pricing')).toBe('/pricing#compare');
    expect(pricingCompareHref('/pricing#old')).toBe('/pricing#compare');
  });

  it('honours the #compare hash on a full load', () => {
    expect(pricingCompareRequested()).toBe(false);
    window.history.replaceState({}, '', '/pricing#compare');
    expect(pricingCompareRequested()).toBe(true);
  });

  it('holds an in-app request through a slow load until the page consumes it', () => {
    requestPricingCompare(1_000);
    expect(pricingCompareRequested(1_000)).toBe(true);
    // Read twice (a dev double render) and well past a slow route load.
    expect(pricingCompareRequested(15_000)).toBe(true);
    expect(pricingCompareRequested(15_000)).toBe(true);
    consumePricingCompareRequest();
    expect(pricingCompareRequested(15_001)).toBe(false);
  });

  it('drops a request whose navigation never happened', () => {
    requestPricingCompare(1_000);
    expect(pricingCompareRequested(61_001)).toBe(false);
  });
});
