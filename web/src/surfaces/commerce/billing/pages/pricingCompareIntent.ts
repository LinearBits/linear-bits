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
let requestedAt = 0;

/** Call right before navigating to /pricing from a "Compare" link. */
export function requestPricingCompare(now: number = Date.now()): void {
  requestedAt = now;
}

/** The pricing page has honoured the request; later visits open folded. */
export function consumePricingCompareRequest(): void {
  requestedAt = 0;
}

export function pricingCompareRequested(now: number = Date.now()): boolean {
  if (typeof window !== 'undefined' && window.location.hash === `#${PRICING_COMPARE_ANCHOR}`) {
    return true;
  }
  return requestedAt > 0 && now - requestedAt < REQUEST_TTL_MS;
}

/** `/pricing#compare` for the link's href (new tab, crawlers). */
export function pricingCompareHref(pricingHref: string): string {
  return `${pricingHref.split('#')[0]}#${PRICING_COMPARE_ANCHOR}`;
}
