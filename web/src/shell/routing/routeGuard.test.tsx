/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';

const { mockFetch, enterBrowse, adminAccess } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  enterBrowse: vi.fn(),
  adminAccess: { allowed: false },
}));

vi.mock('@/platform/api/platformClient', () => ({ platformFetchResult: mockFetch }));
// The console gate also honours VITE_ADMIN_EMAIL from .env.local, so the suite
// decides admin-ness itself rather than depending on the developer's env.
vi.mock('@/lib/adminAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/adminAccess')>()),
  canOpenAdminConsole: () => adminAccess.allowed,
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn(), enterBrowse, canvasVariant: null }),
}));
// SiteConfigProvider also fires two fire-and-forget Memory Room mirror loads on
// mount. They share `platformFetchResult`, while this suite's exact call-count
// assertions are about the site-config fetch specifically.
vi.mock('@/shell/config/loadMemoryRoomOverrides', () => ({
  loadMemoryRoomOverrides: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/shell/config/loadMemoryRoomAnnotations', () => ({
  loadMemoryRoomAnnotations: vi.fn().mockResolvedValue(undefined),
}));

import { SiteConfigProvider } from '@/shell/config/SiteConfigProvider';
import { AuthContext, type AuthApi } from '@/platform/session/authContext';
import { ROUTES, RouteGuard, type RouteEntry } from './routes';

const mounted = vi.fn();

function GatedPage() {
  mounted();
  return <div>Gated route body</div>;
}

const entry: RouteEntry = {
  Component: GatedPage,
  label: 'Practice',
  requiredFlags: { keys: ['learn', 'plans'], feature: 'Practice' },
};

function renderGuard() {
  return render(
    <SiteConfigProvider>
      <RouteGuard entry={entry} />
    </SiteConfigProvider>,
  );
}

describe('RouteGuard feature gating', () => {
  beforeEach(() => {
    mounted.mockClear();
    enterBrowse.mockClear();
    mockFetch.mockReset();
  });

  it('holds a flagged route until the site config resolves', async () => {
    let settle: (value: { ok: boolean; data: unknown }) => void = () => {};
    mockFetch.mockReturnValue(
      new Promise<{ ok: boolean; data: unknown }>((resolve) => {
        settle = resolve;
      }),
    );

    renderGuard();

    // Fail-open would have mounted the page (and run its effects) here.
    expect(mounted).not.toHaveBeenCalled();

    settle({ ok: true, data: { featureFlags: { learn: true, plans: false } } });

    expect(await screen.findByText(/Practice/)).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });

  it('mounts the route once every required flag resolves on', async () => {
    mockFetch.mockResolvedValue({ ok: true, data: { featureFlags: { learn: true, plans: true } } });

    renderGuard();

    expect(await screen.findByText('Gated route body')).toBeTruthy();
    expect(mounted).toHaveBeenCalled();
  });

  it('recovers feature flags after a transient config outage', async () => {
    mockFetch
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'Temporarily unavailable' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { featureFlags: { learn: true, plans: false } },
      });

    renderGuard();
    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

    act(() => window.dispatchEvent(new Event('online')));

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(/Practice/)).toBeTruthy();
    expect(screen.queryByText('Gated route body')).toBeNull();
  });

  it('replaces a disabled Tech deep link with Library after flags settle', async () => {
    const techEntry: RouteEntry = {
      Component: GatedPage,
      label: 'Tech Encyclopedia',
      requiredFlags: { keys: ['tech'], feature: 'Tech Encyclopedia' },
      disabledRedirect: 'library',
    };
    mockFetch.mockResolvedValue({ ok: true, data: { featureFlags: { tech: false } } });

    render(
      <SiteConfigProvider>
        <RouteGuard entry={techEntry} />
      </SiteConfigProvider>,
    );

    expect(enterBrowse).not.toHaveBeenCalled();
    await waitFor(() => expect(enterBrowse).toHaveBeenCalledWith(null, null, { replace: true }));
    expect(screen.getByRole('status', { name: 'Opening the Library' })).toBeTruthy();
    expect(mounted).not.toHaveBeenCalled();
  });

  describe('admin-only routes', () => {
    const adminEntry: RouteEntry = {
      Component: GatedPage,
      label: 'Animation Hub',
      requiredFlags: { keys: ['learn'], feature: 'Animation Hub' },
      adminOnly: true,
    };

    function renderAs(auth: Partial<AuthApi> | null) {
      return render(
        <SiteConfigProvider>
          <AuthContext.Provider value={auth as AuthApi}>
            <RouteGuard entry={adminEntry} />
          </AuthContext.Provider>
        </SiteConfigProvider>,
      );
    }

    beforeEach(() => {
      adminAccess.allowed = false;
      mockFetch.mockResolvedValue({ ok: true, data: { featureFlags: { learn: true } } });
    });

    it('404s a guest even when the flag is on', async () => {
      renderAs({
        loading: false,
        isAnonymous: true,
        profile: { id: 'g', is_admin: false } as never,
      });
      expect(await screen.findByText(/Page not found|not found/i)).toBeTruthy();
      expect(mounted).not.toHaveBeenCalled();
    });

    it('404s a signed-in learner', async () => {
      renderAs({ loading: false, isAnonymous: false, profile: { id: 'u' } as never });
      expect(await screen.findByText(/not found/i)).toBeTruthy();
      expect(mounted).not.toHaveBeenCalled();
    });

    it('holds the route while the session is still loading', async () => {
      renderAs({ loading: true, isAnonymous: false, profile: null });
      await waitFor(() => expect(mockFetch).toHaveBeenCalled());
      expect(screen.queryByText(/not found/i)).toBeNull();
      expect(mounted).not.toHaveBeenCalled();
    });

    it('404s an impersonating admin or unavailable auth session', async () => {
      adminAccess.allowed = true;
      const { unmount } = renderAs({
        loading: false,
        isAnonymous: false,
        impersonating: true,
        profile: { id: 'a', is_admin: true, admin_role: 'owner' } as never,
      });
      expect(await screen.findByText(/not found/i)).toBeTruthy();
      expect(mounted).not.toHaveBeenCalled();
      unmount();

      renderAs({
        loading: false,
        isAnonymous: false,
        authUnavailable: true,
        profile: { id: 'a', is_admin: true, admin_role: 'owner' } as never,
      });
      expect(await screen.findByText(/not found/i)).toBeTruthy();
      expect(mounted).not.toHaveBeenCalled();
    });

    it('mounts for an admin', async () => {
      adminAccess.allowed = true;
      renderAs({
        loading: false,
        isAnonymous: false,
        profile: { id: 'a', is_admin: true, admin_role: 'owner' } as never,
      });
      expect(await screen.findByText('Gated route body')).toBeTruthy();
    });
  });

  describe('Resume Studio admin tier', () => {
    const resumeEntry: RouteEntry = {
      Component: GatedPage,
      label: 'Resume Studio',
      requiredFlags: { keys: ['resume_studio'], feature: 'Resume Studio' },
      adminTierOnly: true,
    };

    function renderResumeAs(auth: Partial<AuthApi> | null) {
      return render(
        <SiteConfigProvider>
          <AuthContext.Provider value={auth as AuthApi}>
            <RouteGuard entry={resumeEntry} />
          </AuthContext.Provider>
        </SiteConfigProvider>,
      );
    }

    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        data: { featureFlags: { resume_studio: true } },
      });
    });

    it.each([
      ['guest', { isAnonymous: true, profile: null }],
      ['customer', { isAnonymous: false, profile: { id: 'u' } }],
      ['support', { isAnonymous: false, profile: { id: 's', admin_role: 'support' } }],
      ['editor', { isAnonymous: false, profile: { id: 'e', admin_role: 'editor' } }],
      [
        'impersonating admin',
        { isAnonymous: false, impersonating: true, profile: { id: 'a', admin_role: 'admin' } },
      ],
    ])('hides the route from a %s', async (_name, auth) => {
      renderResumeAs({ loading: false, ...auth } as Partial<AuthApi>);
      expect(await screen.findByText(/not found/i)).toBeTruthy();
      expect(mounted).not.toHaveBeenCalled();
    });

    it.each(['owner', 'admin'])('opens for a %s', async (admin_role) => {
      renderResumeAs({
        loading: false,
        isAnonymous: false,
        profile: { id: 'a', email: 'admin@linearbits.com', admin_role } as never,
      });
      expect(await screen.findByText('Gated route body')).toBeTruthy();
    });
  });

  describe('articles admin preview', () => {
    function renderPreviewAs(auth: Partial<AuthApi> | null) {
      return render(
        <SiteConfigProvider>
          <AuthContext.Provider value={auth as AuthApi}>
            <RouteGuard entry={{ ...ROUTES.articles, Component: GatedPage }} />
          </AuthContext.Provider>
        </SiteConfigProvider>,
      );
    }

    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        data: { featureFlags: { learn: true, articles: true } },
      });
    });

    it.each([
      ['guest', { isAnonymous: true, profile: null }],
      ['Pro member', { isAnonymous: false, profile: { id: 'pro' } }],
      ['support', { isAnonymous: false, profile: { id: 's', admin_role: 'support' } }],
      ['editor', { isAnonymous: false, profile: { id: 'e', admin_role: 'editor' } }],
      [
        'impersonating admin',
        { isAnonymous: false, impersonating: true, profile: { id: 'a', admin_role: 'admin' } },
      ],
    ])('hides from %s', async (_name, auth) => {
      renderPreviewAs({ loading: false, ...auth } as Partial<AuthApi>);
      expect(await screen.findByText(/not found/i)).toBeTruthy();
      expect(mounted).not.toHaveBeenCalled();
    });

    it.each(['owner', 'admin'])('opens for %s', async (admin_role) => {
      renderPreviewAs({
        loading: false,
        isAnonymous: false,
        profile: { id: 'a', email: 'ops@linearbits.com', admin_role } as never,
      });
      expect(await screen.findByText('Gated route body')).toBeTruthy();
    });
  });
});
