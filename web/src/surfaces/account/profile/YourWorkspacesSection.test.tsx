/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PeoplePresence } from '@/platform/api/peopleApi';
import { YourWorkspacesSection } from './YourWorkspacesSection';

const getMyPeoplePresence = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    userId: 'user-1',
    isAnonymous: false,
    loading: false,
    identityEpoch: 1,
  }),
}));

vi.mock('@/platform/api/peopleApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/peopleApi')>()),
  getMyPeoplePresence,
}));

const PRESENCE: PeoplePresence = {
  profileId: 'user-1',
  learn: {
    enrolled: 3,
    completed: 1,
    credentials: 2,
    courses: [{ courseId: 'go', progress: 0.5, enrolledAt: '2026-01-01', completedAt: '' }],
  },
  jobs: {
    resumes: 2,
    applicationCount: 4,
    applications: [],
    employers: [
      {
        organizationId: 'org-1',
        organizationName: 'Northwind Recruiting',
        role: 'recruiter',
        status: 'active',
        erpLinked: false,
      },
    ],
  },
  erp: {
    available: true,
    emailVerified: true,
    workspaces: [
      {
        tenantId: 'ten-1',
        tenantName: 'Acme Operations',
        role: 'owner',
        launchPath: '/erp/workspace?tenant=ten-1&company=co-1',
        companies: [{ id: 'co-1', name: 'Acme Inc', role: 'owner' }],
        employees: [],
        customers: [],
      },
    ],
  },
};

describe('YourWorkspacesSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMyPeoplePresence.mockResolvedValue({ ok: true, data: PRESENCE });
  });

  afterEach(cleanup);

  it('shows only ERP company workspaces in erp mode', async () => {
    render(<YourWorkspacesSection mode="erp" />);
    expect((await screen.findAllByText('Acme Operations')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Northwind Recruiting')).toBeNull();
    expect(screen.queryByText(/Courses enrolled/i)).toBeNull();
  });

  it('shows only Jobs summary in jobs mode', async () => {
    render(<YourWorkspacesSection mode="jobs" />);
    expect(await screen.findByText('Northwind Recruiting')).toBeTruthy();
    expect(screen.queryByText('Acme Operations')).toBeNull();
    expect(screen.queryByText(/Courses enrolled/i)).toBeNull();
  });

  it('shows only Learn progress in learn mode', async () => {
    render(<YourWorkspacesSection mode="learn" />);
    await waitFor(() => expect(screen.getByText('Courses enrolled')).toBeTruthy());
    expect(screen.queryByText('Acme Operations')).toBeNull();
    expect(screen.queryByText('Northwind Recruiting')).toBeNull();
  });
});
