import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';

/**
 * "Compare Free and Pro" links land on /pricing with the feature matrix open.
 * A full load carries `#compare`; an in-app navigation (which drops the hash)
 * leaves a request that the pricing page reads when it mounts and consumes
 * after mounting. It is not cleared on read: React may run a state initializer
 * twice in development. The expiry only drops a request whose navigation never
 * happened, so a slow /pricing load still honours it.
 */
export const PRICING_COMPARE_ANCHOR = 'compare';

const REQUEST_TTL_MS = 60_000;

interface PricingCompareState {
  requestedAt: number;
}

const PRICING_COMPARE_TOKEN = createRuntimeToken<PricingCompareState>(
  'commerce/pricingCompareIntent',
);

function compareState(runtime: AppRuntime): PricingCompareState {
  return runtime.get(PRICING_COMPARE_TOKEN, () => ({ requestedAt: 0 }));
}

/** Call right before navigating to /pricing from a "Compare" link. */
export function requestPricingCompare(runtime: AppRuntime, now: number = Date.now()): void {
  compareState(runtime).requestedAt = now;
}

/** The pricing page has honoured the request; later visits open folded. */
export function consumePricingCompareRequest(runtime: AppRuntime): void {
  compareState(runtime).requestedAt = 0;
}

export function pricingCompareRequested(runtime: AppRuntime, now: number = Date.now()): boolean {
  if (typeof window !== 'undefined' && window.location.hash === `#${PRICING_COMPARE_ANCHOR}`) {
    return true;
  }
  const { requestedAt } = compareState(runtime);
  return requestedAt > 0 && now - requestedAt < REQUEST_TTL_MS;
}

/** `/pricing#compare` for the link's href (new tab, crawlers). */
export function pricingCompareHref(pricingHref: string): string {
  return `${pricingHref.split('#')[0]}#${PRICING_COMPARE_ANCHOR}`;
}
