/** Stripe publishable key for Learn Embedded Checkout (pk_* is safe to ship in the SPA). */
export function stripePublishableKey(): string {
  const key = String(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? '').trim();
  return key;
}
