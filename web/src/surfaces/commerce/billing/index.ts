/**
 * Public surface of the billing feature.
 *
 * Folder map: `catalog/` turns the billing catalog into the pricing model,
 * `cards/` renders plan cards and lock affordances, `checkout/` owns the
 * Stripe checkout/session machinery, `section/` is the signed-in billing
 * panel on the profile page, and `pages/` holds route-level surfaces.
 *
 * Route-level pages (PricingPage, BillingUsagePage) stay out of
 * this barrel: the lock chips and session hooks here are used from catalog
 * and lesson surfaces, and those chunks should not carry a checkout page.
 */
export { catalogLockPresentation, ContentLockChip, useLockHold } from './cards/ContentLockChip';
export { CycleToggle } from './cards/CycleToggle';
export { PlanCard, type BillingCycle } from './cards/PlanCard';
export {
  checkoutBlocked,
  checkoutBlockedNotice,
  checkoutCurrencyNotice,
  defaultCycle,
  featureLabeler,
  isRegionalAccessPricing,
  planCurrencyForCycle,
  regionalAccessPending,
  pricingCardSlotsForCycle,
  freePlanCardMeter,
  usePricingModel,
} from './catalog/pricingCatalog';
export { usePlanCheckout } from './checkout/usePlanCheckout';
export { BillingSection } from './section/BillingSection';
