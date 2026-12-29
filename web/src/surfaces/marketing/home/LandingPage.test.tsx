/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BIGO_CITY_CAST_IDS } from '@/lib/memory/bigOCityCastSummary';
import { takeWelcomeDockRequest } from '@/surfaces/account/onboarding/freeRoom';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { HOME_HREFS } from './homeContent';

const navMocks = vi.hoisted(() => ({
  enterBrowse: vi.fn(),
  enterProblemInMode: vi.fn(),
  enterProfile: vi.fn(),
  enterPricing: vi.fn(),
  enterMemoryLanguage: vi.fn(),
  navigateToAppUrl: vi.fn(),
}));

const authMock = vi.hoisted(() => ({
  configured: true,
  loading: false,
  isAnonymous: true,
  userId: null as string | null,
  profile: null as Record<string, unknown> | null,
}));

const entitlementsMock = vi.hoisted(() => ({
  planId: 'free',
  effectivePlanId: 'free',
  isAdmin: false,
  me: null as Record<string, unknown> | null,
}));

const lastItemMock = vi.hoisted(() => vi.fn<() => string | null>(() => null));

vi.mock('@/store/workspace', () => ({
  useWorkspaceAppearance: () => ({ theme: 'dark', setTheme: vi.fn(), density: 'comfortable' }),
  useWorkspaceNavigation: () => navMocks,
  readLastItemId: lastItemMock,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authMock,
  useAuth: () => authMock,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => entitlementsMock,
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => {
  const enabled = () => true;
  return {
    useFeatureFlag: enabled,
    useFeatureFlagReader: () => enabled,
    useFeatureGate: () => enabled,
    useSiteContactEmail: () => 'support@example.com',
  };
});

vi.mock('@/hooks/useJobsAccess', () => ({
  useJobsAccess: () => true,
}));

vi.mock('@/shell/auth', () => ({
  AuthButton: () => (
    <button tabIndex={0} type="button" data-testid="auth-user-menu">
      Account
    </button>
  ),
}));

vi.mock('@linearbits/shared/billing/api', () => ({
  fetchBillingCatalog: vi.fn().mockResolvedValue(null),
}));

import { LandingPage } from './LandingPage';

describe('Level 2 Learn LandingPage (/home)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/home');
    authMock.loading = false;
    authMock.isAnonymous = true;
    authMock.userId = null;
    authMock.profile = null;
    entitlementsMock.planId = 'free';
    entitlementsMock.effectivePlanId = 'free';
    entitlementsMock.isAdmin = false;
    lastItemMock.mockReturnValue(null);
  });

  afterEach(cleanup);

  it('advertises Memory Language, Animation Hub, Labs, and Courses with live feedback for guests', () => {
    render(<LandingPage />);

    // Level 2 wayfinding breadcrumb
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toContain(
      'LinearBits',
    );
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' }).textContent).toContain('Learn');

    // Interactive Hero recall feedback
    fireEvent.click(screen.getByRole('button', { name: /3\. Recall/i }));
    fireEvent.click(screen.getByRole('button', { name: /Check \(target - x\) in seen first/i }));
    expect(screen.getAllByRole('status').some((el) => /Correct/i.test(el.textContent ?? ''))).toBe(
      true,
    );

    // Interactive mini animation step in LearnPillarsShowcase
    fireEvent.click(screen.getByRole('button', { name: /Step animation/i }));
    expect(screen.getByText(/Step 2\/3/i)).toBeTruthy();

    // Flagship Learn capabilities visible
    expect(screen.getAllByRole('link', { name: /Animation Hub/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /BigO City/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Courses/i }).length).toBeGreaterThan(0);
    expect(screen.getByText(`${BIGO_CITY_CAST_IDS.length} cast guides`)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Watch Two Sum replay/i }).getAttribute('href')).toBe(
      HOME_HREFS.replay,
    );

    // Retired essay guide links are gone
    expect(screen.queryByRole('link', { name: /Why you forget/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Anki vs/i })).toBeNull();
  });

  it('hands off only the Two Sum answer and offers a timed mock to guests', () => {
    const runtime = { current: null as ReturnType<typeof useAppRuntime> | null };
    function Landing() {
      runtime.current = useAppRuntime();
      return <LandingPage />;
    }
    render(<Landing />);
    expect(screen.getByText(/up to 4 problems .* 70 minutes/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Trace the solution' }));
    fireEvent.click(screen.getByRole('button', { name: 'Test your recall' }));
    fireEvent.click(screen.getByRole('button', { name: /Store seen/ }));
    fireEvent.click(screen.getByRole('link', { name: /Try the next question/ }));
    expect(takeWelcomeDockRequest(runtime.current!)).toBe('wrong');
    expect(takeWelcomeDockRequest(runtime.current!)).toBeNull();
  });

  it('hides guest copy, FAQ, and pricing sales pitch for signed-in Pro learners', () => {
    authMock.isAnonymous = false;
    authMock.userId = 'u-pro';
    authMock.profile = { id: 'u-pro', email: 'learner@linearbits.com' };
    entitlementsMock.effectivePlanId = 'pro';
    lastItemMock.mockReturnValue('two-sum-sorted');

    render(<LandingPage />);

    expect(screen.queryByText(/No credit card required/i)).toBeNull();
    expect(screen.queryByText(/Frequently asked questions/i)).toBeNull();
    expect(document.getElementById('pricing')).toBeNull();
    expect(document.getElementById('technique')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Continue /i }).length).toBeGreaterThan(0);
  });
});
