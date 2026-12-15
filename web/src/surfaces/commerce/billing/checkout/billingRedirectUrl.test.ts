import { describe, expect, it } from 'vitest';
import { isTrustedBillingRedirect } from './billingRedirectUrl';

describe('isTrustedBillingRedirect', () => {
  it('accepts Stripe checkout and portal hosts', () => {
    expect(isTrustedBillingRedirect('https://checkout.stripe.com/c/pay/cs_test')).toBe(true);
    expect(isTrustedBillingRedirect('https://billing.stripe.com/session/xyz')).toBe(true);
    expect(isTrustedBillingRedirect('https://checkout.stripe.test/pay')).toBe(true);
  });

  it('rejects off-origin and non-https URLs', () => {
    expect(isTrustedBillingRedirect('https://evil.example/phish')).toBe(false);
    expect(isTrustedBillingRedirect('http://checkout.stripe.com/c/pay/cs_test')).toBe(false);
    expect(isTrustedBillingRedirect('https://docs.stripe.com/checkout')).toBe(false);
    expect(isTrustedBillingRedirect('not a url')).toBe(false);
    expect(isTrustedBillingRedirect('')).toBe(false);
  });
});
