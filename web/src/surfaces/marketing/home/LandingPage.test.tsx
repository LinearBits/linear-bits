/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BIGO_CITY_CAST_IDS } from '@/lib/memory/bigOCityCastSummary';

const navMocks = vi.hoisted(() => ({
  enterBrowse: vi.fn(),
  enterLearn: vi.fn(),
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
    useFeatureGate: enabled,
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

describe('Learn landing at /', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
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

  it('presents the Never Forget / Recall in Seconds hero with canonical Dex and open interview-prep showcases', async () => {
    render(<LandingPage />);

    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toContain('Never forget an algorithm.');
    expect(h1.textContent).toContain('Recall in seconds.');

    // Canonical Memory Language character Dex leaning on the live binary_search.py console
    const character = screen.getByRole('img', { name: /Dex, Big O City/i });
    expect(character.getAttribute('src')).toBe('/assets/landing/hero-dex.webp');

    // Wait for below-the-fold open showcases chunk to resolve
    expect(await screen.findByText(`${BIGO_CITY_CAST_IDS.length} guides`)).toBeTruthy();

    // Core showcases open directly on / without collapsed accordions or ERP/Jobs cross-sell
    expect(document.getElementById('recall')).toBeTruthy();
    expect(document.getElementById('recall-engine')).toBeTruthy();
    expect(document.getElementById('memory-language')).toBeTruthy();
    expect(document.getElementById('interview-prep')).toBeTruthy();
    expect(document.getElementById('interview-prep')?.closest('details')).toBeNull();
    expect(document.getElementById('animations')).toBeTruthy();
    expect(document.getElementById('craft-reel')).toBeTruthy();
    expect(document.getElementById('suite')).toBeNull();

    // Interactive Triptych recall feedback + Two Sum onboarding handoff
    fireEvent.click(screen.getByRole('button', { name: /Test recall now/i }));
    fireEvent.click(screen.getByRole('button', { name: /^if \(target - x\) in seen:/i }));
    expect(screen.getAllByRole('status').some((el) => /Locked/i.test(el.textContent ?? ''))).toBe(
      true,
    );
    expect(screen.getByRole('link', { name: /Try the next question/i }).getAttribute('href')).toBe(
      '/start?pattern=two-sum&recallResult=correct',
    );

    // Interactive Recall in Seconds speed drill
    fireEvent.click(screen.getByRole('button', { name: /hi = mid\s+# keep feasible boundary/i }));
    expect(
      screen.getAllByRole('status').some((el) => /Recalled in/i.test(el.textContent ?? '')),
    ).toBe(true);

    // Flagship Learn capabilities visible
    expect(screen.getAllByRole('link', { name: /Animation Hub/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /BigO City/i }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Courses/i }).length).toBeGreaterThan(0);

    // Retired essay guide links are gone
    expect(screen.queryByRole('link', { name: /Why you forget/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Anki vs/i })).toBeNull();
  });

  it('offers free-room entry and a timed mock pitch to guests', () => {
    render(<LandingPage />);
    expect(screen.getByText(/up to 4 problems .* 70 minutes/i)).toBeTruthy();
    const freeRoomLinks = screen.getAllByRole('link', { name: /Try a free room/i });
    expect(freeRoomLinks.length).toBeGreaterThanOrEqual(1);
    expect(freeRoomLinks.every((link) => link.getAttribute('href') === '/start#room')).toBe(true);
  });

  it('hides guest copy, FAQ, and pricing sales pitch for signed-in Pro learners', () => {
    authMock.isAnonymous = false;
    authMock.userId = 'u-pro';
    authMock.profile = { id: 'u-pro', email: 'learner@linearbits.com' };
    entitlementsMock.effectivePlanId = 'pro';
    lastItemMock.mockReturnValue('two-sum-sorted');

    render(<LandingPage />);

    expect(screen.queryByText(/right in this browser/i)).toBeNull();
    expect(screen.queryByText(/How the Memory-First Studio works/i)).toBeNull();
    expect(document.getElementById('pricing')).toBeNull();
    expect(document.getElementById('technique')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Continue /i }).length).toBeGreaterThan(0);
  });
});
