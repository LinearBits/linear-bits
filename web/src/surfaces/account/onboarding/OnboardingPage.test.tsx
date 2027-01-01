// @vitest-environment happy-dom
import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { Profile } from '@linearbits/shared/api/types';
import { FREE_ROOM_HREF, hasWelcomeDockRequest, takeWelcomeDockRequest } from './freeRoom';

const mocks = vi.hoisted(() => ({
  profile: null as Profile | null,
  isAnonymous: false,
  platformFetchResult: vi.fn(),
  mergeUserSettingsResult: vi.fn(),
}));

function makeProfile(patch: Partial<Profile>): Profile {
  return {
    id: 'p1',
    display_name: 'Test User',
    avatar_seed: 'seed',
    is_anonymous: false,
    email_verified_at: '2026-01-01T00:00:00Z',
    xp: 0,
    level: 1,
    streak_days: 0,
    created_at: '2026-01-01T00:00:00Z',
    ...patch,
  } as Profile;
}

const nav = {
  navigateToAppUrl: vi.fn(),
  enterCourseMap: vi.fn(),
  enterPlans: vi.fn(),
};
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
  useOptionalWorkspaceNavigation: () => nav,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    mocks.profile ? { profile: mocks.profile, isAnonymous: mocks.isAnonymous } : null,
}));
vi.mock('@/platform/api/platformClient', () => ({
  platformFetchResult: mocks.platformFetchResult,
}));
vi.mock('@/platform/api/userSettingsApi', () => ({
  mergeUserSettingsResult: mocks.mergeUserSettingsResult,
}));

import { OnboardingPage } from './OnboardingPage';

describe('OnboardingPage (/start)', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
    localStorage.clear();
    sessionStorage.clear();
    mocks.profile = null;
    mocks.platformFetchResult.mockReset();
    mocks.platformFetchResult.mockResolvedValue({ ok: true, data: { invitations: [] } });
    mocks.mergeUserSettingsResult.mockReset();
    nav.navigateToAppUrl.mockReset();
    nav.enterCourseMap.mockReset();
    nav.enterPlans.mockReset();
  });

  it.each(['/start#room', '/start#done', '/start?pattern=bfs#room'])(
    'forwards deep link %s straight to the free room with the welcome dock asked for',
    (url) => {
      history.replaceState(null, '', url);
      render(
        <RuntimeProvider runtime={runtime}>
          <OnboardingPage />
        </RuntimeProvider>,
      );
      expect(hasWelcomeDockRequest(runtime)).toBe(true);
      expect(nav.navigateToAppUrl).toHaveBeenCalledTimes(1);
      expect(nav.navigateToAppUrl).toHaveBeenCalledWith(FREE_ROOM_HREF, { replace: true });
      expect(document.body.textContent).toBe('');
    },
  );

  it.each([
    ['/start?pattern=two-sum&recallResult=correct', 'correct'],
    ['/start?pattern=two-sum&recallResult=wrong', 'wrong'],
    ['/start?pattern=bfs&recallResult=wrong', 'direct'],
    ['/start?pattern=two-sum&recallResult=invalid', 'direct'],
  ])('restores the welcome dock from %s', (url, expected) => {
    history.replaceState(null, '', url);
    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );
    expect(takeWelcomeDockRequest(runtime)).toBe(expected);
    expect(takeWelcomeDockRequest(runtime)).toBeNull();
  });

  it('forwards deep links the same way under StrictMode', () => {
    history.replaceState(null, '', '/start#room');
    render(
      <StrictMode>
        <RuntimeProvider runtime={runtime}>
          <OnboardingPage />
        </RuntimeProvider>
      </StrictMode>,
    );
    expect(hasWelcomeDockRequest(runtime)).toBe(true);
    for (const call of nav.navigateToAppUrl.mock.calls) {
      expect(call).toEqual([FREE_ROOM_HREF, { replace: true }]);
    }
  });

  it('renders the goal picker on plain /start and routes students to Courses', () => {
    history.replaceState(null, '', '/start');
    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );
    expect(screen.getByRole('heading', { name: 'What are you preparing for?' })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /CS fundamentals/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Courses' }));
    expect(nav.enterCourseMap).toHaveBeenCalledOnce();
  });

  it('routes interview-prep learners to Practice and lets anyone skip straight to Two Sum', () => {
    history.replaceState(null, '', '/start');
    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /2 weeks/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Open Practice & Company Loops' }));
    expect(nav.enterPlans).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole('button', { name: 'Skip straight to Two Sum' }));
    expect(hasWelcomeDockRequest(runtime)).toBe(true);
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith(FREE_ROOM_HREF, { replace: true });
  });

  it('shows a zero-paywall platform launchpad for Platform Owner', () => {
    history.replaceState(null, '', '/start');
    mocks.profile = makeProfile({
      id: 'owner-1',
      email: 'owner@linearbits.com',
      display_name: 'Platform Owner',
      admin_role: 'owner',
    });

    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );

    expect(screen.getByText('Platform Owner · Full access')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Welcome back, Platform Owner' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'What are you preparing for?' })).toBeNull();
    expect(screen.getByRole('button', { name: /Admin Console/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /LinearBits Platform ERP/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /LinearBits Platform ERP/i }));
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith('/erp');
  });

  it('scopes the platform staff launchpad to granted modules for delegated Platform Admins', () => {
    history.replaceState(null, '', '/start');
    mocks.profile = makeProfile({
      id: 'admin-1',
      email: 'ops@linearbits.com',
      display_name: 'Ops Admin',
      admin_role: 'admin',
      admin_modules: { 'erp-platform': 'view', audit: 'view' },
    });

    const { rerender } = render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );

    expect(screen.getByText(/2 granted admin modules enabled for your role/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /LinearBits Platform ERP/i })).toBeTruthy();

    mocks.profile = makeProfile({
      id: 'admin-2',
      email: 'content@linearbits.com',
      display_name: 'Content Admin',
      admin_role: 'admin',
      admin_modules: { content: 'manage' },
    });
    rerender(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );
    expect(screen.getByText(/1 granted admin module enabled for your role/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /LinearBits Platform ERP/i })).toBeNull();
  });

  it('surfaces pending ERP invitations for invited members with 1-click accept', async () => {
    history.replaceState(null, '', '/start');
    mocks.profile = makeProfile({
      id: 'emp-1',
      email: 'emp@acme.test',
      display_name: 'Emp User',
    });
    mocks.platformFetchResult
      .mockResolvedValueOnce({
        ok: true,
        data: {
          invitations: [
            {
              invitationId: 'inv-1',
              tenantId: 'tenant-acme',
              tenantName: 'Acme Retail',
              companyId: 'comp-1',
              companyName: 'Acme HQ',
              role: 'cashier',
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { tenantId: 'tenant-acme', companyId: 'comp-1' },
      });

    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );

    expect(await screen.findByText(/Acme Retail/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Accept & open/i }));

    await waitFor(() =>
      expect(nav.navigateToAppUrl).toHaveBeenCalledWith('/erp?tenant=tenant-acme&company=comp-1', {
        replace: true,
      }),
    );
    expect(mocks.mergeUserSettingsResult).toHaveBeenCalledWith(
      expect.objectContaining({
        modulePrefs: { primary: 'erp', enabled: ['erp', 'learn'] },
      }),
      expect.any(Function),
      undefined,
      runtime,
    );
  });

  it('lets signed-in self-signup users choose Business ERP and persists onboarding preferences', async () => {
    history.replaceState(null, '', '/start');
    mocks.profile = makeProfile({
      id: 'user-1',
      email: 'founder@startup.test',
      display_name: 'Founder',
    });

    render(
      <RuntimeProvider runtime={runtime}>
        <OnboardingPage />
      </RuntimeProvider>,
    );

    await waitFor(() =>
      expect(mocks.platformFetchResult).toHaveBeenCalledWith('/api/erp/workspaces', {
        cache: 'no-store',
      }),
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Business ERP' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open ERP Workspaces' }));

    expect(mocks.mergeUserSettingsResult).toHaveBeenCalledWith(
      expect.objectContaining({
        onboarding: expect.objectContaining({ focus: 'erp' }),
        modulePrefs: { primary: 'erp', enabled: ['erp', 'learn'] },
      }),
      expect.any(Function),
      undefined,
      runtime,
    );
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith('/erp/workspaces');
  });
});
