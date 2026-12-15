/**
 * Hosted Stripe checkout and customer-portal URLs the client may assign to
 * `window.location`. Anything else is treated as an open redirect.
 */
const STRIPE_HOSTED = /^(checkout|billing)(\.[a-z0-9-]+)*\.stripe\.(com|test)$/i;

export function isTrustedBillingRedirect(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    return STRIPE_HOSTED.test(parsed.hostname);
  } catch {
    return false;
  }
}
