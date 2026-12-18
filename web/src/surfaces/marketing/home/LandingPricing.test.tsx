/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { BillingCatalog } from '@linearbits/shared/billing/types';
import { FALLBACK_PLANS } from '@/platform/api/billingApi';
import { EmbeddedCheckoutProvider } from '@/surfaces/commerce/billing/checkout/EmbeddedCheckoutProvider';
import { LandingPricing } from './LandingPricing';

const startCheckout = vi.fn();
const promptSignIn = vi.fn();
const onStartFree = vi.fn();
const onManagePlan = vi.fn();
const onComparePlans = vi.fn();
const ensureCatalog = vi.fn();
let catalog: BillingCatalog | null = null;

vi.mock('@/platform', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/billingApi')>(
    '@/platform/api/billingApi',
  );
  return { ...actual, startCheckout: (...args: unknown[]) => startCheckout(...args) };
});

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ fullCatalog: catalog, ensureCatalog, loading: false }),
}));

vi.mock('@/shell/auth/authEvents', () => ({ promptSignIn: () => promptSignIn() }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: vi.fn() }));

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(async () => null),
}));
vi.mock('@stripe/react-stripe-js', () => ({
  EmbeddedCheckoutProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  EmbeddedCheckout: () => <div data-testid="stripe-embedded">checkout</div>,
}));
vi.mock('@/surfaces/commerce/billing/checkout/stripePublishableKey', () => ({
  stripePublishableKey: () => 'pk_test_learn',
}));

import { useAuthOptional } from '@/platform/session/authContext';

const mockAuth = vi.mocked(useAuthOptional);

function liveCatalog(): BillingCatalog {
  return {
    enabled: true,
    services: [],
    entitlements: [],
    plans: FALLBACK_PLANS.map((plan) => ({ ...plan })),
    offers: [],
  };
}

function view(learnEnabled = true) {
  return render(
    <EmbeddedCheckoutProvider>
      <LandingPricing
        learnEnabled={learnEnabled}
        onStartFree={onStartFree}
        onManagePlan={onManagePlan}
        onComparePlans={onComparePlans}
        compareHref="/pricing"
      />
    </EmbeddedCheckoutProvider>,
  );
}

describe('LandingPricing', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    startCheckout.mockReset();
    promptSignIn.mockReset();
    onStartFree.mockReset();
    onManagePlan.mockReset();
    onComparePlans.mockReset();
    mockAuth.mockReturnValue(null);
    catalog = liveCatalog();
    window.location.hash = '';
  });

  it('keeps paid pricing and checkout fail closed until the live catalog answers', async () => {
    catalog = null;
    view();

    const cards = await screen.findAllByRole('article');
    expect(
      cards.map((card) => [card.getAttribute('data-plan'), card.getAttribute('data-cycle')]),
    ).toEqual([
      ['free', null],
      ['pro', 'week'],
    ]);
    expect(within(cards[1]!).getByText('Managed AI Apply')).toBeTruthy();
    expect(within(cards[1]!).queryByText('Job tracking')).toBeNull();
    expect(screen.queryByRole('radiogroup', { name: 'Billing cycle' })).toBeNull();
    expect(within(cards[1]!).getByText('Live price unavailable')).toBeTruthy();
    expect(within(cards[1]!).queryByText('$79')).toBeNull();
    expect(within(cards[1]!).getByRole('button', { name: 'Checkout unavailable' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('keeps Pro card bullets scannable', () => {
    view();

    const pro = screen.getAllByRole('article')[1]!;
    const items = within(pro).getAllByRole('listitem');
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items.length).toBeLessThanOrEqual(8);
    expect(within(pro).queryByText(/more$/)).toBeNull();
    expect(within(pro).queryByText('Saved progress & spaced review')).toBeNull();
  });

  it("never sells the owner's booking links on a learner card", () => {
    view();

    for (const card of screen.getAllByRole('article')) {
      expect(within(card).queryByText(/booking links|Video Creatives/i)).toBeNull();
    }
  });

  it('prices Pro on the cycle toggle, opening on weekly', () => {
    view();

    expect(
      screen.getByRole('heading', { name: 'Start free. Go Pro when you need more.' }),
    ).toBeTruthy();
    expect(
      screen.getByText(
        /The full problem library with lessons and Memory Rooms\. Pro saves your progress.*100 hosted runs/,
      ),
    ).toBeTruthy();

    // One Pro card priced by the toggle, opening on weekly like every surface.
    const pro = screen.getAllByRole('article')[1]!;
    expect(pro.getAttribute('data-cycle')).toBe('week');
    expect(within(pro).getByText('$7')).toBeTruthy();
    expect(within(pro).getByText('Billed weekly · cancel anytime')).toBeTruthy();

    // Yearly still states its real saving, with no struck-through list price.
    fireEvent.click(screen.getByRole('radio', { name: /Yearly/ }));
    const yearly = screen.getAllByRole('article')[1]!;
    expect(within(yearly).getByText('$79')).toBeTruthy();
    expect(within(yearly).getByText('Save 61%')).toBeTruthy();
    expect(within(yearly).getByText('$6.58/mo billed yearly · save 61%')).toBeTruthy();
    expect(screen.queryByText('$228')).toBeNull();

    const cycles = screen.getByRole('radiogroup', { name: 'Billing cycle' });
    expect(
      within(cycles)
        .getAllByRole('radio')
        .map((option) => option.textContent),
    ).toEqual(['Weekly$7', 'Monthly$17', 'Yearly$79']);
  });

  it('reprices the Pro card when the cycle changes', () => {
    view();

    fireEvent.click(screen.getByRole('radio', { name: /Monthly/ }));

    const pro = screen
      .getAllByRole('article')
      .filter((card) => card.classList.contains('pcard'))
      .find((card) => card.getAttribute('data-plan') === 'pro');
    expect(pro?.getAttribute('data-cycle')).toBe('month');
    expect(within(pro!).getByText('$17')).toBeTruthy();
  });

  it('prices the weekly cycle in weeks', () => {
    view();

    fireEvent.click(screen.getByRole('radio', { name: /Weekly/ }));

    const pro = screen
      .getAllByRole('article')
      .find((card) => card.getAttribute('data-plan') === 'pro');
    expect(pro?.getAttribute('data-cycle')).toBe('week');
    expect(within(pro!).getByText('$7')).toBeTruthy();
    expect(within(pro!).getByText('/wk')).toBeTruthy();
    // No cycle has a trial in the catalog, so the CTA must not offer one.
    expect(within(pro!).getByRole('button', { name: 'Become Pro weekly' })).toBeTruthy();
  });

  it('sends the free plan straight into learning', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Start free' }));

    expect(onStartFree).toHaveBeenCalledOnce();
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('prompts sign-in in place for guests instead of routing to the profile', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro weekly' }));

    expect(promptSignIn).toHaveBeenCalledOnce();
    expect(onManagePlan).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Sign in to continue');
  });

  it('starts checkout for a signed-in learner on the chosen interval', async () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    startCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
    });
    view();

    fireEvent.click(screen.getByRole('button', { name: 'Become Pro weekly' }));

    await waitFor(() =>
      expect(startCheckout).toHaveBeenCalledWith(
        'pro',
        'week',
        undefined,
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 700, currency: 'usd' },
      ),
    );
    expect(await screen.findByTestId('stripe-embedded')).toBeTruthy();
  });

  it('sends a paying member who picks Free to billing, not into the free walk', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'pro', subscription_status: 'active' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Free in billing' }));

    expect(onManagePlan).toHaveBeenCalledOnce();
    expect(onStartFree).not.toHaveBeenCalled();
  });

  it('keeps the Free card to Free items and explains how free accounts save their work', () => {
    view();
    const free = screen
      .getAllByRole('article')
      .find((card) => card.getAttribute('data-plan') === 'free');
    expect(free).toBeTruthy();
    expect(within(free!).queryByText(/Saved learning and personal defaults/)).toBeNull();
    expect(free!.textContent).not.toMatch(/included with Pro/);
    // Free keeps learning in this browser; saving it to the account is Pro.
    expect(free!.textContent).toContain(
      'Your progress stays in this browser. A free account keeps your bookmarks and tags.',
    );
    expect(free!.textContent).not.toMatch(/free account saves your notes/i);
  });

  it('links to the full comparison page as a real anchor', () => {
    view();
    const compare = screen.getByRole('link', { name: 'Compare Free and Pro' });
    expect(compare.getAttribute('href')).toBe('/pricing');
    // Modifier click is the browser's; a plain click stays client-side.
    fireEvent.click(compare, { metaKey: true });
    expect(onComparePlans).not.toHaveBeenCalled();
    fireEvent.click(compare);
    expect(onComparePlans).toHaveBeenCalledOnce();
  });

  it('labels Regional Access pricing without estimating a converted amount', () => {
    catalog = {
      ...liveCatalog(),
      pricing_context: {
        price_book: 'access',
        country_code: 'IN',
        base_currency: 'usd',
        adaptive_pricing: true,
      },
      plans: liveCatalog().plans.map((plan) => ({
        ...plan,
        price_book: plan.id === 'pro' ? 'access' : 'standard',
        currency: 'usd',
        trial_days: 0,
        price_cents:
          plan.id !== 'pro'
            ? plan.price_cents
            : plan.interval === 'week'
              ? 200
              : plan.interval === 'year'
                ? 3000
                : 600,
      })),
    };
    view();

    expect(document.body.textContent).toContain('Regional Access pricing');
    expect(screen.getByRole('radio', { name: /Weekly\s+\$2/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Monthly\s+\$6/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Yearly\s+\$30/ })).toBeTruthy();
    expect(document.body.textContent).toContain('Final local amount shown by Stripe at checkout.');
    expect(document.body.textContent).not.toContain('₹');
  });

  it('honours a /home#pricing deep link once the section has mounted', async () => {
    const scrollIntoView = vi.fn();
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);
    window.location.hash = '#pricing';

    view();

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    vi.restoreAllMocks();
  });

  it('leaves the page alone when no pricing anchor was requested', async () => {
    const scrollIntoView = vi.fn();
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(scrollIntoView);

    view();

    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    expect(scrollIntoView).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe('LandingPricing with the learn product switched off', () => {
  it('stops the free card promising a signup its action cannot perform', async () => {
    // `onStartFree` degrades to "scroll to the method band" when `learn` is off,
    // so "Start free" advertised an account the click never creates.
    view(false);
    expect(await screen.findByRole('button', { name: 'See how it works' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start free' })).toBeNull();
  });
});
