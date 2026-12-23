/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  consumePricingCompareRequest,
  pricingCompareHref,
  pricingCompareRequested,
  requestPricingCompare,
} from './pricingCompareIntent';

describe('pricingCompareIntent', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
  });

  afterEach(() => {
    consumePricingCompareRequest(runtime);
    runtime.dispose();
    window.history.replaceState({}, '', '/');
  });

  it('builds the anchored href from the pricing path', () => {
    expect(pricingCompareHref('/pricing')).toBe('/pricing#compare');
    expect(pricingCompareHref('/pricing#old')).toBe('/pricing#compare');
  });

  it('honours the #compare hash on a full load', () => {
    expect(pricingCompareRequested(runtime)).toBe(false);
    window.history.replaceState({}, '', '/pricing#compare');
    expect(pricingCompareRequested(runtime)).toBe(true);
  });

  it('holds an in-app request through a slow load until the page consumes it', () => {
    requestPricingCompare(runtime, 1_000);
    expect(pricingCompareRequested(runtime, 1_000)).toBe(true);
    // Read twice (a dev double render) and well past a slow route load.
    expect(pricingCompareRequested(runtime, 15_000)).toBe(true);
    expect(pricingCompareRequested(runtime, 15_000)).toBe(true);
    consumePricingCompareRequest(runtime);
    expect(pricingCompareRequested(runtime, 15_001)).toBe(false);
  });

  it('drops a request whose navigation never happened', () => {
    requestPricingCompare(runtime, 1_000);
    expect(pricingCompareRequested(runtime, 61_001)).toBe(false);
  });
});
