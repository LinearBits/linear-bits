/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EmbeddedCheckoutDialog } from './EmbeddedCheckoutDialog';

const mocks = vi.hoisted(() => ({ loadStripe: vi.fn(async () => null) }));

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: mocks.loadStripe,
}));

vi.mock('@stripe/react-stripe-js', () => ({
  EmbeddedCheckoutProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="stripe-provider">{children}</div>
  ),
  EmbeddedCheckout: () => <div data-testid="stripe-embedded">checkout</div>,
}));

vi.mock('./stripePublishableKey', () => ({
  stripePublishableKey: () => 'pk_test_learn',
}));

describe('EmbeddedCheckoutDialog', () => {
  it('renders nothing without a client secret', () => {
    const { container } = render(<EmbeddedCheckoutDialog clientSecret={null} onClose={() => {}} />);
    expect(container.firstChild).toBeNull();
  });

  it('mounts Stripe Embedded Checkout and closes from the header control', () => {
    const onClose = vi.fn();
    render(<EmbeddedCheckoutDialog clientSecret="cs_test_secret" onClose={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Secure checkout' });
    expect(dialog.classList.contains('embedded-checkout__panel--split')).toBe(false);
    expect(screen.getByRole('complementary', { name: 'Checkout information' })).toBeTruthy();
    expect(dialog.closest('.embedded-checkout')?.classList.contains('ph-no-capture')).toBe(true);
    expect(dialog.closest('.embedded-checkout')?.getAttribute('data-analytics-sensitive')).toBe(
      'true',
    );
    expect(screen.getByTestId('stripe-embedded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps the selected plan and trust context visible around Stripe checkout', () => {
    render(
      <EmbeddedCheckoutDialog
        clientSecret="cs_test_secret"
        presentation={{
          planName: 'Pro',
          interval: 'year',
          priceCents: 7900,
          trialDays: 7,
          currency: 'usd',
          priceBook: 'standard',
          adaptivePricing: true,
        }}
        onClose={() => {}}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Complete your Pro upgrade' })).toBeTruthy();
    const summary = screen.getByRole('region', { name: 'Selected subscription' });
    expect(summary.textContent).toContain('Pro · Yearly');
    expect(summary.textContent).toContain('$79/year');
    expect(screen.getByRole('complementary', { name: 'Order summary' }).contains(summary)).toBe(
      true,
    );
    expect(summary.querySelector('strong')?.getAttribute('translate')).toBe('no');
    expect(summary.textContent).toContain('7-day trial for eligible new members');
    expect(screen.getByText('Payment handled by Stripe')).toBeTruthy();
    expect(screen.getByText('Cancel anytime')).toBeTruthy();
    expect(screen.getByRole('dialog').classList.contains('embedded-checkout__panel--split')).toBe(
      true,
    );
  });

  // The last line a buyer reads before paying. A year-or-month ternary here
  // labelled a weekly checkout "Monthly · $9/month".
  it('names the weekly cycle in the summary rather than defaulting to monthly', () => {
    render(
      <EmbeddedCheckoutDialog
        clientSecret="cs_test_secret"
        presentation={{
          planName: 'Pro',
          interval: 'week',
          priceCents: 900,
          trialDays: 0,
          currency: 'usd',
          priceBook: 'standard',
          adaptivePricing: true,
        }}
        onClose={() => {}}
      />,
    );

    const summary = screen.getByRole('region', { name: 'Selected subscription' });
    expect(summary.textContent).toContain('Pro · Weekly');
    expect(summary.textContent).toContain('$9/week');
    expect(summary.textContent).toContain('Cancel anytime from your profile');
  });

  it('labels Access pricing as a USD base and leaves the local total to Stripe', () => {
    render(
      <EmbeddedCheckoutDialog
        clientSecret="cs_test_secret"
        presentation={{
          planName: 'Pro',
          interval: 'year',
          priceCents: 3000,
          trialDays: 0,
          currency: 'usd',
          priceBook: 'access',
          adaptivePricing: true,
        }}
        onClose={() => {}}
      />,
    );

    const summary = screen.getByRole('region', { name: 'Selected subscription' });
    expect(summary.textContent).toContain('Regional Access pricing');
    expect(summary.textContent).toContain('$30/year');
    expect(summary.textContent).toContain('USD base price · Final local amount shown by Stripe');
    expect(summary.textContent).not.toContain('estimated');
  });

  it('explains a blocked Stripe.js and retries instead of showing an empty panel', async () => {
    // Ad blockers block js.stripe.com; the rejection used to be cached for the
    // whole session, so reopening the dialog stayed blank forever. A fresh module
    // registry is the only way to reach that cache from a second test.
    vi.resetModules();
    mocks.loadStripe.mockClear().mockRejectedValueOnce(new Error('Failed to load Stripe.js'));
    const { EmbeddedCheckoutDialog: Dialog } = await import('./EmbeddedCheckoutDialog');
    render(<Dialog clientSecret="cs_test_secret" onClose={() => {}} />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Checkout could not load');
    expect(screen.queryByTestId('stripe-embedded')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('stripe-embedded')).toBeTruthy());
    expect(mocks.loadStripe).toHaveBeenCalledTimes(2);
  });
});
