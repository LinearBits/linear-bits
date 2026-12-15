/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@linearbits/shared/api/types';
import { canOpenAdminModule, getAdminModule } from '@admin/shell/adminRegistry';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { JobsWorkbench } from './JobsWorkbench';

const mocks = vi.hoisted(() => ({
  profile: {
    id: 'owner-1',
    email: 'owner@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
    admin_modules: {},
  } as unknown as Profile,
  fetchStatus: vi.fn(),
  authRequest: vi.fn(),
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mocks.profile, isAdmin: true }),
}));

vi.mock('@linearbits/shared/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/api/client')>();
  return {
    ...actual,
    platformFetchStatus: (...args: unknown[]) => mocks.fetchStatus(...args),
    platformAuthRequest: (...args: unknown[]) => mocks.authRequest(...args),
  };
});

const SAMPLE_KPIS = {
  generatedAt: '2026-12-10T08:00:00Z',
  catalog: {
    boards: 42,
    pollEnabledBoards: 40,
    pollFailedBoards: 1,
    visibleJobs: 1234,
    newJobs24h: 88,
    hiddenNotIT: 7,
    hiddenByOperator: 2,
    keptByOperator: 3,
    unclassified: 0,
    pollStaleMinutes: 12,
  },
  byRole: { backend: 600, frontend: 400 },
  candidates: {
    applications: 310,
    applications7d: 44,
    resumes: 190,
    savedSearches: 75,
    activeExtensionTokens: 18,
  },
  employers: {
    organizations: 15,
    verified: 12,
    manualPending: 4,
    publishedPostings: 29,
    submissions7d: 6,
  },
  credits: { spent30d: 90, granted30d: 140 },
  outbox: {
    notificationPending: 1,
    notificationDead: 2,
    forwardPending: 0,
    forwardStuck: 1,
    emailApplyNeedsReview: 0,
  },
};

function renderWorkbench(initialEntry = '/admin/jobs') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <ToastProvider>
        <AdminNavigationGuard>
          <Routes>
            <Route path="/admin/jobs" element={<JobsWorkbench />} />
          </Routes>
        </AdminNavigationGuard>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('JobsWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profile = {
      id: 'owner-1',
      email: 'owner@linearbits.com',
      is_admin: true,
      admin_role: 'owner',
      admin_modules: {},
    } as unknown as Profile;

    mocks.fetchStatus.mockImplementation(async (path: string) => {
      if (path === '/api/jobs/admin/kpis') {
        return { ok: true, status: 200, data: SAMPLE_KPIS };
      }
      if (path === '/api/jobs/admin/worker-status') {
        return {
          ok: true,
          status: 200,
          data: {
            loops: [
              {
                label: 'Board poller',
                lastRunAt: '2026-12-10T07:55:00Z',
                runs: 14,
                intervalSec: 900,
                running: false,
              },
            ],
          },
        };
      }
      if (path === '/api/jobs/admin/autoapply-stats') {
        return {
          ok: true,
          status: 200,
          data: {
            autopilotEnabledProfiles: 5,
            kitsReady: 12,
            assistedApplications: 19,
            creditsGranted: 140,
            creditsConsumed: 90,
            profilesWithCredits: 22,
          },
        };
      }
      if (path === '/api/jobs/admin/employer-verifications') {
        return {
          ok: true,
          status: 200,
          data: {
            organizations: [
              {
                organizationId: 'org-1',
                name: 'Northstar Robotics',
                slug: 'northstar-robotics',
                domain: 'northstar.example',
                website: 'https://northstar.example',
                verificationStatus: 'manual_pending',
                verificationNote: 'Verified corporate email domain',
                createdAt: '2026-12-09T12:00:00Z',
              },
            ],
          },
        };
      }
      return { ok: true, status: 200, data: {} };
    });

    mocks.authRequest.mockImplementation(async (path: string) => {
      if (path === '/api/jobs/admin/poll') {
        return { ok: true, status: 200, data: { status: 'started' } };
      }
      return { ok: true, status: 200, data: { ok: true } };
    });
  });

  afterEach(cleanup);

  it('registers jobs in Operations and requires site-config manage access', () => {
    const mod = getAdminModule('/jobs');
    expect(mod).toMatchObject({
      id: 'jobs',
      group: 'Operations',
      path: 'jobs',
      viaModule: 'config',
      viaLevel: 'manage',
    });

    const manager = {
      id: 'admin-mgr',
      email: 'mgr@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { config: 'manage' },
    } as unknown as Profile;
    const viewer = {
      id: 'admin-view',
      email: 'viewer@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { config: 'view' },
    } as unknown as Profile;

    expect(canOpenAdminModule(manager, mod!)).toBe(true);
    expect(canOpenAdminModule(viewer, mod!)).toBe(false);
  });

  it('mounts the real JobsPlatformConsole through JobsAdminHostProvider with Admin primitives', async () => {
    renderWorkbench();

    // Real @admin ModuleHeader + AdminTabs rendered by @jobs-platform/JobsPlatformConsole.
    expect(screen.getByRole('heading', { name: 'Jobs' })).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Jobs views' })).toBeTruthy();

    // Real Overview KPIs, tab badges, and worker-loop AdminTable flow through JobsAdminHost.
    expect(await screen.findByText('1,234')).toBeTruthy();
    expect(screen.getByText('Board poller')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Moderation\s*7/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Mail\s*3/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Employers\s*4/ })).toBeTruthy();

    // Real header action dispatches through host.useToast().
    fireEvent.click(screen.getByRole('button', { name: 'Poll now' }));
    await waitFor(() => {
      expect(mocks.authRequest).toHaveBeenCalledWith('/api/jobs/admin/poll', { method: 'POST' });
    });
    expect(await screen.findByText(/Polling every board and feed in the background/i)).toBeTruthy();

    // Real tab switching invokes host.useGuardedAction() and renders Employers table.
    fireEvent.click(screen.getByRole('tab', { name: /Employers/ }));
    expect((await screen.findAllByText('Northstar Robotics')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Approve.*Northstar Robotics/i })).toBeTruthy();
  });
});
