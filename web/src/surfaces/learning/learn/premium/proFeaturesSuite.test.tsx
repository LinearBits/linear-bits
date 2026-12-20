/** @vitest-environment happy-dom */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest';
import { QuotaWarningBanner } from '@/surfaces/commerce/billing/usage/QuotaWarningBanner';
import { ProAllowanceHud } from '@/surfaces/commerce/billing/usage/ProAllowanceHud';
import { ProCodeInsightsBar } from './ProCodeInsightsBar';
import { ProPerksShowcase } from '@/surfaces/commerce/billing/usage/ProPerksShowcase';
import { ProTeaseHighlights } from './ProTeaseHighlights';
import { StandingLimitsPanel } from '@/surfaces/commerce/billing/usage/StandingLimitsPanel';

const mockTrack = vi.hoisted(() => vi.fn());
const mockUpgradeOpen = vi.hoisted(() => vi.fn());
const mockFetchBillingUsage = vi.hoisted(() => vi.fn());
interface MockPlan {
  id: string;
  name: string;
  price_cents: number;
  features: string[];
  allowances: Record<string, { limit: number; period: string }>;
}
const mockPlans = vi.hoisted((): MockPlan[] => [
  {
    id: 'pro',
    name: 'Pro',
    price_cents: 1900,
    features: [
      'premium_content',
      'problem_scenes',
      'extra_solutions',
      'debug_trace',
      'company_loops',
      'depth_rooms',
    ],
    allowances: {
      sandbox_runs: { limit: 200, period: 'day' },
      interview_boards: { limit: 15, period: 'never' },
      booking_links: { limit: 5, period: 'never' },
      board_guests: { limit: 10, period: 'never' },
      streak_freezes: { limit: 4, period: 'month' },
    },
  },
  {
    id: 'free',
    name: 'Free',
    price_cents: 0,
    features: [],
    allowances: {
      sandbox_runs: { limit: 5, period: 'day' },
      streak_freezes: { limit: 1, period: 'month' },
    },
  },
]);
const mockEntitlements = vi.hoisted(() => ({
  planId: 'free',
  loading: false,
  minPlan: () => 'pro',
  can: vi.fn((_k: string) => false),
  catalog: mockPlans,
}));
const mockSharedEntitlements = vi.hoisted(() => ({
  me: {
    plan_id: 'free',
    subscription_status: 'none',
    limits: {
      sandbox_runs: 5,
      ai_requests: 10,
      printable_pack_exports: 2,
      timed_assessment_starts: 1,
    } as Record<string, number>,
    balances: {
      sandbox_runs: 1,
      ai_requests: 2,
      printable_pack_exports: 1,
      timed_assessment_starts: 1,
    } as Record<string, number>,
  },
  effectivePlanId: 'free',
  meError: false,
  meHidden: false,
  fullCatalog: {
    plans: mockPlans,
    entitlements: [
      { key: 'premium_content', display_name: 'Pro Library & Insights', kind: 'flag' },
      { key: 'problem_scenes', display_name: '3D Memory Rooms', kind: 'flag' },
    ],
  },
}));

vi.mock('@/lib/analytics/track', () => ({ track: mockTrack }));
vi.mock('@linearbits/shared/billing/api', () => ({
  fetchBillingUsage: mockFetchBillingUsage,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => mockSharedEntitlements,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    signedIn: true,
    isAnonymous: false,
    loading: false,
    profile: { plan_id: mockSharedEntitlements.me.plan_id },
  }),
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => mockEntitlements,
}));
vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => false,
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: mockUpgradeOpen }),
}));
vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => null,
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({ trusted: true, revalidating: false, sessionExpired: false }),
}));

beforeEach(() => {
  mockTrack.mockClear();
  mockUpgradeOpen.mockClear();
  mockFetchBillingUsage.mockResolvedValue({
    meters: {
      sandbox_runs: { limit: 5, balance: 1, used: 4 },
      ai_requests: { limit: 10, balance: 2, used: 8 },
      printable_pack_exports: { limit: 2, balance: 1, used: 1 },
      timed_assessment_starts: { limit: 1, balance: 1, used: 0 },
    },
    meter_meta: {
      sandbox_runs: { period: 'day', resets_at: '2026-11-19T00:00:00Z' },
    },
    standing_limits: {
      interview_boards: 1,
      booking_links: 1,
      board_guests: 2,
    },
    ledger: [],
  });
  mockSharedEntitlements.me.plan_id = 'free';
  mockSharedEntitlements.me.subscription_status = 'none';
  mockSharedEntitlements.me.limits = {
    sandbox_runs: 5,
    ai_requests: 10,
    printable_pack_exports: 2,
    timed_assessment_starts: 1,
  };
  mockSharedEntitlements.me.balances = {
    sandbox_runs: 1,
    ai_requests: 2,
    printable_pack_exports: 1,
    timed_assessment_starts: 1,
  };
  mockEntitlements.planId = 'free';
  window.sessionStorage.clear();
});

afterEach(cleanup);

describe('Learner Pro Features suite', () => {
  it('renders ProAllowanceHud with real backend meters and Upgrade CTA', async () => {
    render(<ProAllowanceHud />);
    await waitFor(() => expect(screen.getByTestId('pro-allowance-hud')).toBeTruthy());
    expect(screen.getByText('Code runs')).toBeTruthy();
    expect(screen.getByText('AI Coach')).toBeTruthy();
    expect(screen.getByText('Printable study packs')).toBeTruthy();
    expect(screen.getByText('Timed assessments')).toBeTruthy();
    expect(screen.getByText(/Upgrade for more/)).toBeTruthy();
    // Unlock tokens were retired (migration 270): no meter, no copy.
    expect(screen.getByTestId('pro-allowance-hud').textContent).not.toMatch(/token/i);
  });

  it('hides retired token balances, owner-only booking links, and domain-table streak freezes from learners', async () => {
    mockSharedEntitlements.me.limits = {
      ...mockSharedEntitlements.me.limits,
      learn_tokens: 40,
      streak_freezes: 1,
    };
    mockSharedEntitlements.me.balances = {
      ...mockSharedEntitlements.me.balances,
      learn_tokens: 12,
    };
    render(
      <>
        <ProAllowanceHud />
        <StandingLimitsPanel />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId('standing-limits-panel')).toBeTruthy());
    expect(screen.queryByText(/learn tokens|unlock tokens/i)).toBeNull();
    expect(screen.queryByText('Booking links')).toBeNull();
    expect(screen.queryByText(/streak freezes/i)).toBeNull();
    expect(screen.getByText('Interview boards')).toBeTruthy();
  });

  it('keeps ProAllowanceHud calm for Pro members and shows StandingLimitsPanel', async () => {
    mockSharedEntitlements.me.plan_id = 'pro';
    mockSharedEntitlements.me.subscription_status = 'active';
    mockSharedEntitlements.me.limits = { sandbox_runs: 200, resume_slots: 4 };
    mockSharedEntitlements.me.balances = { sandbox_runs: 180, resume_slots: 0 };
    mockFetchBillingUsage.mockResolvedValue({
      meters: {
        sandbox_runs: { limit: 200, balance: 180, used: 20 },
        saved_searches: { limit: 50, balance: 0, used: 50 },
      },
      standing_limits: { interview_boards: 15, booking_links: 5, board_guests: 10 },
      ledger: [],
    });
    render(
      <>
        <ProAllowanceHud />
        <StandingLimitsPanel />
      </>,
    );
    await waitFor(() =>
      expect(screen.getByText('All Pro meters are comfortably within limits.')).toBeTruthy(),
    );
    expect(screen.queryByText(/resume slots|saved searches/i)).toBeNull();
    expect(screen.getByTestId('standing-limits-panel')).toBeTruthy();
    expect(screen.getByText('15')).toBeTruthy();
  });

  it('shows proactive near-cap QuotaWarningBanner and dismisses cleanly', async () => {
    render(<QuotaWarningBanner />);
    const banner = await screen.findByTestId('quota-warning-banner');
    expect(banner.textContent).toMatch(/80% used/);
    fireEvent.click(screen.getByRole('button', { name: /Dismiss/i }));
    expect(screen.queryByTestId('quota-warning-banner')).toBeNull();
  });

  it('tracks lock_view and opens upgrade dialog from ProTeaseHighlights and ProCodeInsightsBar', () => {
    render(
      <>
        <ProTeaseHighlights />
        <ProCodeInsightsBar />
      </>,
    );
    // The tease sells only what Pro adds; free study tools never appear as Pro.
    const tease = screen.getByTestId('pro-tease-highlights');
    expect(tease.textContent).not.toMatch(/Memory Room|Languages|Study Pack|Debug Trace/i);
    fireEvent.click(screen.getByText('Account sync'));
    expect(mockTrack).toHaveBeenCalledWith('lock_view', {
      reason: 'plan',
      feature: 'personalization',
    });
    expect(mockUpgradeOpen).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'tease-personalization', planId: 'pro' }),
    );
    fireEvent.click(screen.getByText('AI Coach'));
    expect(mockTrack).toHaveBeenLastCalledWith('lock_view', { reason: 'plan' });

    const toolbar = screen.getByTestId('pro-code-insights-bar');
    expect(toolbar.querySelectorAll('button')).toHaveLength(7);
    fireEvent.click(screen.getByText('Explain'));
    expect(mockUpgradeOpen).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'code-insights', planId: 'pro' }),
    );
  });

  it('renders the catalog-driven Free vs Pro table in ProPerksShowcase with live allowances', () => {
    const [pro, free] = mockPlans;
    mockSharedEntitlements.fullCatalog.plans = [
      {
        ...pro!,
        features: [
          ...pro!.features,
          'personalization',
          'code_execution',
          'priority_support',
          'auto_apply',
        ],
        allowances: { ...pro!.allowances, ai_requests: { limit: 20, period: 'day' } },
      },
      { ...free!, features: ['premium_content', 'problem_scenes'] },
    ];
    onTestFinished(() => {
      mockSharedEntitlements.fullCatalog.plans = mockPlans;
    });
    render(<ProPerksShowcase />);
    const showcase = screen.getByTestId('pro-perks-showcase');
    // Free headliners follow the catalog grants and use the /pricing labels, so
    // the Pro list cannot imply that the library is paid.
    expect(screen.getByText('Full problem library (Easy, Medium & Hard)')).toBeTruthy();
    expect(screen.getByText('Memory House & Scene Book')).toBeTruthy();
    expect(screen.queryByText('Pro Library & Insights')).toBeNull();

    const body = () => screen.getByTestId('pro-pillar-preview-body').textContent;
    const openTab = (id: string) => fireEvent.click(screen.getByTestId(`pro-pillar-tab-${id}`));
    openTab('progress');
    expect(body()).toContain('save in this browser');
    expect(body()).toContain('syncs every device');
    expect(body()).toContain('1 streak freeze a month');
    expect(body()).toContain('4 streak freezes a month');
    openTab('code');
    // Free 5 and Pro 200 hosted runs a day come from the catalog allowances.
    expect(body()).toContain('5 hosted runs a day on the hosted runner');
    expect(body()).toContain('200 hosted runs a day, with verified submissions');
    expect(body()).toMatch(/Check my twist.*Performance Lab/);
    expect(body()).not.toContain('BYOK');
    openTab('practice');
    expect(screen.getByRole('link', { name: 'Depth Rooms' }).getAttribute('href')).toBe(
      '/pro/depth-rooms',
    );
    expect(screen.getByRole('link', { name: 'Mid & Senior company loops' })).toBeTruthy();
    expect(body()).toContain('Mid & Senior company interview loops');
    openTab('career');
    expect(body()).toContain('15 live boards with up to 10 guests each');
    expect(body()).not.toContain('pilot');
    expect(body()).not.toMatch(/hosted résumé drafts|priority job alerts|booking link/i);
    expect(showcase.textContent).not.toMatch(
      /\btokens?\b|zero-config|cryptographic|100 hosted cloud runs|20 zero-config/i,
    );
  });
});
