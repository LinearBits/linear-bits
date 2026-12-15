import { readReducedMotion } from '@/lib/utils/useReducedMotion';

/** Landing pricing section anchor, shared by the toolbar, footer, and `#pricing` deep links. */
export const PRICING_SECTION_ID = 'pricing';

export function scrollToPricing(behavior: ScrollBehavior = 'smooth'): void {
  document.getElementById(PRICING_SECTION_ID)?.scrollIntoView({
    behavior: readReducedMotion() ? 'instant' : behavior,
    block: 'start',
  });
}

/** True when the current URL asks for the pricing section (`/home#pricing`). */
export function wantsPricingAnchor(): boolean {
  return typeof window !== 'undefined' && window.location.hash === `#${PRICING_SECTION_ID}`;
}
