// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** usePremiumFeature's answer: Free-included features come back allowed for everyone. */
const premium = vi.hoisted(() => ({
  allowed: false,
  resolved: true,
  minPlan: 'pro' as string,
  sessionExpired: false,
}));
const staff = vi.hoisted(() => ({ on: false }));
const admin = vi.hoisted(() => ({ on: false }));
const billing = vi.hoisted(() => ({
  plans: undefined as
    | Array<{ id: string; allowances?: Record<string, { limit: number; period: string }> }>
    | undefined,
}));

vi.mock('./premiumFeatures', () => ({
  usePremiumFeature: () => ({ ...premium, loading: false }),
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => staff.on,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({ hasAdminAccess: admin.on, catalog: [] }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => (billing.plans ? { fullCatalog: { plans: billing.plans } } : null),
}));
vi.mock('@/shell/auth/ProductPlanGate', () => ({
  ProductPlanGate: ({ feature, title }: { feature: string; title?: string }) => (
    <section data-testid="plan-wall" data-feature={feature}>
      {title ?? 'wall'}
    </section>
  ),
}));
vi.mock('./PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ feature, title }: { feature: string; title: string }) => (
    <div data-testid="plan-upsell" data-feature={feature}>
      {title}
    </div>
  ),
}));
vi.mock('@/surfaces/commerce/billing/checkout/SessionExpiredNotice', () => ({
  SessionExpiredNotice: () => <p>Sign in again</p>,
}));

import { AppHeaderProvider, useAppHeaderState } from '@/shell/AppHeaderContext';
import { FeaturePlanGate } from './FeaturePlanGate';

function HeaderTitle() {
  return <output data-testid="header-title">{useAppHeaderState().title ?? ''}</output>;
}

function renderGate(props: Partial<Parameters<typeof FeaturePlanGate>[0]> = {}) {
  return render(
    <FeaturePlanGate feature="memorization" {...props}>
      <p>Surface</p>
    </FeaturePlanGate>,
  );
}

beforeEach(() => {
  premium.allowed = false;
  premium.resolved = true;
  premium.minPlan = 'pro';
  premium.sessionExpired = false;
  staff.on = false;
  admin.on = false;
  billing.plans = undefined;
});

describe('FeaturePlanGate', () => {
  it('opens the surface when the plan answer allows it (Free includes the feature)', () => {
    premium.allowed = true;
    premium.minPlan = 'free';
    renderGate();
    expect(screen.getByText('Surface')).toBeTruthy();
    expect(screen.queryByTestId('plan-wall')).toBeNull();
  });

  it('walls a viewer whose plan lacks the feature', () => {
    renderGate();
    expect(screen.queryByText('Surface')).toBeNull();
    expect(screen.getByTestId('plan-wall').getAttribute('data-feature')).toBe('memorization');
  });

  it('names the tab while the page wall stands in for the route', () => {
    const { rerender } = render(
      <AppHeaderProvider>
        <FeaturePlanGate feature="problem_scenes" headerTitle="Memory House">
          <p>Surface</p>
        </FeaturePlanGate>
        <HeaderTitle />
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('header-title').textContent).toBe('Memory House');

    rerender(
      <AppHeaderProvider>
        <FeaturePlanGate feature="problem_scenes" variant="inline" headerTitle="Memory House">
          <p>Surface</p>
        </FeaturePlanGate>
        <HeaderTitle />
      </AppHeaderProvider>,
    );
    // A dialog/panel upsell leaves the host page's title alone.
    expect(screen.getByTestId('header-title').textContent).toBe('');

    rerender(
      <AppHeaderProvider>
        <FeaturePlanGate feature="problem_scenes">
          <p>Surface</p>
        </FeaturePlanGate>
        <HeaderTitle />
      </AppHeaderProvider>,
    );
    // Without a title the wall leaves the header to its host page (the Dojo hub).
    expect(screen.getByTestId('header-title').textContent).toBe('');
  });

  it('renders the route head beside a page wall only', () => {
    const head = <span data-testid="route-head" />;
    const { rerender } = render(
      <AppHeaderProvider>
        <FeaturePlanGate feature="problem_scenes" wallHead={head}>
          <p>Surface</p>
        </FeaturePlanGate>
      </AppHeaderProvider>,
    );
    expect(screen.getByTestId('route-head')).toBeTruthy();

    rerender(
      <AppHeaderProvider>
        <FeaturePlanGate feature="problem_scenes" variant="inline" wallHead={head}>
          <p>Surface</p>
        </FeaturePlanGate>
      </AppHeaderProvider>,
    );
    // A dialog/panel upsell leaves the host page's head alone.
    expect(screen.queryByTestId('route-head')).toBeNull();

    rerender(
      <AppHeaderProvider>
        <FeaturePlanGate feature="problem_scenes" wallHead={head} bypass>
          <p>Surface</p>
        </FeaturePlanGate>
      </AppHeaderProvider>,
    );
    // The page itself sets its head once it renders.
    expect(screen.queryByTestId('route-head')).toBeNull();
    expect(screen.getByText('Surface')).toBeTruthy();
  });

  it('never walls before the plan answer resolves', () => {
    premium.resolved = false;
    renderGate();
    expect(screen.getByText('Surface')).toBeTruthy();
  });

  it('lets staff through, but not a legacy console role the API keeps on its plan', () => {
    staff.on = true;
    const first = renderGate();
    expect(screen.getByText('Surface')).toBeTruthy();
    first.unmount();
    // support/editor reach the console (hasAdminAccess) but are not Pro server-side.
    staff.on = false;
    admin.on = true;
    renderGate();
    expect(screen.queryByText('Surface')).toBeNull();
    expect(screen.getByTestId('plan-wall')).toBeTruthy();
  });

  it('asks a lapsed session to sign in again instead of selling the plan', () => {
    premium.sessionExpired = true;
    renderGate();
    expect(screen.getByText('Sign in again')).toBeTruthy();
    expect(screen.queryByTestId('plan-wall')).toBeNull();
  });

  it('uses the compact upsell inside dialogs and names the plan, not "Pro"', () => {
    premium.minPlan = 'pro';
    renderGate({ feature: 'games', variant: 'inline' });
    const upsell = screen.getByTestId('plan-upsell');
    expect(upsell.getAttribute('data-feature')).toBe('games');
    expect(upsell.textContent).toContain('Game Dojos');
  });

  describe('scheduling', () => {
    it('stays open while the Free plan grants booking links', () => {
      // Migration 300: one booking link on Free, while the flag itself is Pro.
      billing.plans = [
        { id: 'free', allowances: { booking_links: { limit: 1, period: 'never' } } },
      ];
      renderGate({ feature: 'scheduling' });
      expect(screen.getByText('Surface')).toBeTruthy();
    });

    it('falls back to the seeded Free booking link before the catalog answers', () => {
      renderGate({ feature: 'scheduling' });
      expect(screen.getByText('Surface')).toBeTruthy();
    });

    it('walls once the admin takes booking links off Free too', () => {
      billing.plans = [{ id: 'free', allowances: { sandbox_runs: { limit: 5, period: 'day' } } }];
      renderGate({ feature: 'scheduling' });
      expect(screen.getByTestId('plan-wall').getAttribute('data-feature')).toBe('scheduling');
    });
  });
});
