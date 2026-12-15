/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PeoplePresence } from '@/platform/api/peopleApi';

const getMyPeoplePresence = vi.hoisted(() => vi.fn());
const navigateToAppUrl = vi.hoisted(() => vi.fn());
const authState = { userId: 'p-1', isAnonymous: false, loading: false, identityEpoch: 1 };

vi.mock('@/platform/api/peopleApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/peopleApi')>()),
  getMyPeoplePresence: () => getMyPeoplePresence(),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuth: () => authState }));
vi.mock('@/lib/navigation/appRoute', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/navigation/appRoute')>()),
  navigateToAppUrl,
}));

import { YourWorkspacesSection } from './YourWorkspacesSection';

const presence: PeoplePresence = {
  profileId: 'p-1',
  learn: { enrolled: 4, completed: 2, credentials: 1, courses: [] },
  jobs: {
    resumes: 1,
    applicationCount: 3,
    applications: [],
    employers: [
      {
        organizationId: 'org-1',
        organizationName: 'Acme Hiring',
        role: 'hiring_manager',
        status: 'active',
        erpLinked: true,
      },
    ],
  },
  erp: {
    available: true,
    emailVerified: true,
    workspaces: [
      {
        tenantId: 't-1',
        tenantName: 'Acme Ops',
        role: 'admin',
        launchPath: '/dashboard',
        companies: [{ id: 'c-1', name: 'Acme Inc', role: '' }],
        employees: [
          { id: 'e-1', companyId: 'c-1', companyName: 'Acme Inc', name: 'Grace', status: '' },
        ],
        customers: [],
      },
    ],
  },
};

describe('YourWorkspacesSection', () => {
  beforeEach(() => {
    getMyPeoplePresence.mockReset();
    navigateToAppUrl.mockReset();
    authState.userId = 'p-1';
    authState.isAnonymous = false;
  });
  afterEach(cleanup);

  it('lists ERP workspaces with records, and Learn and Jobs summaries', async () => {
    getMyPeoplePresence.mockResolvedValue({ ok: true, data: presence });
    render(<YourWorkspacesSection />);
    expect(screen.getByRole('status').textContent).toContain('Loading your workspaces');

    expect(await screen.findByText('Acme Ops', { selector: 'p' })).toBeTruthy();
    expect(screen.getByText(/^Acme Inc$/)).toBeTruthy();
    expect(screen.getByText(/Grace · Acme Inc/)).toBeTruthy();

    const open = screen.getByRole('link', { name: /Open Acme Ops/ });
    expect(open.getAttribute('href')).toBe('/erp?tenant=t-1');
    fireEvent.click(open);
    expect(navigateToAppUrl).toHaveBeenCalledWith('/erp?tenant=t-1');

    const teams = screen.getByRole('list', { name: 'Hiring teams' });
    expect(within(teams).getByText('Hiring manager')).toBeTruthy();
    expect(within(teams).getByText('ERP linked')).toBeTruthy();
    expect(within(teams).getByRole('link', { name: 'Acme Hiring' }).getAttribute('href')).toBe(
      '/jobs/employer?org=org-1',
    );
    expect(screen.getByText('Courses enrolled').nextSibling?.textContent).toBe('4');
    expect(screen.getByText('Applications').nextSibling?.textContent).toBe('3');
  });

  it('says ERP workspaces need a verified email', async () => {
    getMyPeoplePresence.mockResolvedValue({
      ok: true,
      data: { ...presence, erp: { available: true, emailVerified: false, workspaces: [] } },
    });
    render(<YourWorkspacesSection />);
    expect((await screen.findByTestId('workspaces-unverified')).textContent).toContain(
      'need a verified email',
    );
  });

  it('says nothing about the ERP when it is unavailable', async () => {
    getMyPeoplePresence.mockResolvedValue({
      ok: true,
      data: { ...presence, erp: { available: false, emailVerified: false, workspaces: [] } },
    });
    render(<YourWorkspacesSection />);
    await screen.findByText('Courses enrolled');
    expect(screen.queryByText('Company workspaces')).toBeNull();
    expect(screen.queryByText(/ERP workspaces/)).toBeNull();
  });

  it('draws nothing when every product is off', async () => {
    getMyPeoplePresence.mockResolvedValue({
      ok: true,
      data: {
        profileId: 'p-1',
        learn: null,
        jobs: null,
        erp: { available: false, emailVerified: false, workspaces: [] },
      },
    });
    const { container } = render(<YourWorkspacesSection />);
    await vi.waitFor(() => expect(getMyPeoplePresence).toHaveBeenCalled());
    await vi.waitFor(() => expect(container.innerHTML).toBe(''));
  });

  it('offers a retry when the read fails', async () => {
    getMyPeoplePresence
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, data: presence });
    render(<YourWorkspacesSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Acme Ops', { selector: 'p' })).toBeTruthy();
    expect(getMyPeoplePresence).toHaveBeenCalledTimes(2);
  });

  it('is not drawn for a guest', () => {
    authState.isAnonymous = true;
    const { container } = render(<YourWorkspacesSection />);
    expect(container.innerHTML).toBe('');
    expect(getMyPeoplePresence).not.toHaveBeenCalled();
  });
});
