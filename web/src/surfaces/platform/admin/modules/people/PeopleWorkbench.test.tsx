/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { PeopleWorkbench } from './PeopleWorkbench';
import { fetchPeoplePage, fetchPersonDetail, type PersonRow } from './peopleApi';

vi.mock('./peopleApi', () => ({
  fetchPeoplePage: vi.fn(),
  fetchPersonDetail: vi.fn(),
}));

const person = (over: Partial<PersonRow> = {}): PersonRow => ({
  profileId: 'p-1',
  displayName: 'Grace Hopper',
  email: 'grace@acme.test',
  emailVerified: true,
  accountStatus: 'active',
  createdAt: '2026-11-01T10:00:00Z',
  employers: [
    {
      organizationId: 'org-1',
      organizationName: 'Acme',
      role: 'owner',
      status: 'active',
      erpLinked: true,
    },
  ],
  erpAccounts: [
    {
      erpUserId: 'u-1',
      tenantId: 't-1',
      tenantName: 'Acme Ops',
      status: 'active',
      linkSource: 'email',
      employeeId: '',
      customerId: '',
    },
  ],
  ...over,
});

let location = '';
function LocationProbe() {
  const loc = useLocation();
  location = loc.pathname + loc.search;
  return null;
}

function renderAt(entry = '/people') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ToastProvider>
        <PeopleWorkbench />
        <LocationProbe />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(fetchPeoplePage).mockReset();
  vi.mocked(fetchPersonDetail).mockReset();
  vi.mocked(fetchPeoplePage).mockResolvedValue({
    ok: true,
    data: { rows: [person()], nextCursor: '', erpVisible: true },
  });
});
afterEach(cleanup);

describe('PeopleWorkbench', () => {
  it('lists people with verification, Jobs teams and ERP accounts', async () => {
    renderAt();
    const table = await screen.findByRole('table');
    expect(await within(table).findByText('Grace Hopper')).toBeTruthy();
    expect(within(table).getByText('grace@acme.test')).toBeTruthy();
    expect(within(table).getByText('Verified')).toBeTruthy();
    expect(within(table).getByText('Acme')).toBeTruthy();
    expect(within(table).getByText('Acme Ops')).toBeTruthy();
    expect(fetchPeoplePage).toHaveBeenCalledWith({ q: '' });
  });

  it('shows a dash for ERP accounts this reader may not see', async () => {
    vi.mocked(fetchPeoplePage).mockResolvedValue({
      ok: true,
      data: { rows: [person({ erpAccounts: null })], nextCursor: '', erpVisible: false },
    });
    renderAt();
    expect(await screen.findByText(/ERP accounts show with owner/)).toBeTruthy();
    expect(screen.queryByText('Acme Ops')).toBeNull();
  });

  it('searches on a debounced q kept in the URL', async () => {
    renderAt();
    await screen.findByText('Grace Hopper');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search by name or email' }), {
      target: { value: 'ada' },
    });
    await waitFor(() => expect(fetchPeoplePage).toHaveBeenCalledWith({ q: 'ada' }));
    expect(location).toBe('/people?q=ada');
  });

  it('loads the next page with the cursor and appends it', async () => {
    vi.mocked(fetchPeoplePage)
      .mockResolvedValueOnce({
        ok: true,
        data: { rows: [person()], nextCursor: 'next-1', erpVisible: true },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          rows: [person({ profileId: 'p-2', displayName: 'Ada Lovelace', email: 'ada@x.test' })],
          nextCursor: '',
          erpVisible: true,
        },
      });
    renderAt();
    fireEvent.click(await screen.findByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText('Grace Hopper')).toBeTruthy();
    expect(fetchPeoplePage).toHaveBeenLastCalledWith({ q: '', cursor: 'next-1' });
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('opens a person with Learn, Jobs and ERP sections and an Accounts link', async () => {
    vi.mocked(fetchPersonDetail).mockResolvedValue({
      ok: true,
      data: {
        person: person(),
        erpVisible: true,
        presence: {
          profileId: 'p-1',
          learn: {
            enrolled: 3,
            completed: 1,
            credentials: 2,
            courses: [{ courseId: 'algo', progress: 0.4, enrolledAt: '', completedAt: '' }],
          },
          jobs: { resumes: 1, applicationCount: 5, applications: [], employers: [] },
          erp: {
            available: true,
            emailVerified: true,
            workspaces: [
              {
                tenantId: 't-1',
                tenantName: 'Acme Ops',
                role: 'admin',
                launchPath: '',
                companies: [{ id: 'c-1', name: 'Acme Inc', role: '' }],
                employees: [
                  {
                    id: 'e-1',
                    companyId: 'c-1',
                    companyName: 'Acme Inc',
                    name: 'Grace',
                    status: '',
                  },
                ],
                customers: [],
              },
            ],
          },
        },
      },
    });
    renderAt();
    fireEvent.click(await screen.findByText('Grace Hopper'));
    const dialog = await screen.findByRole('dialog');
    expect(location).toBe('/people?open=p-1');
    expect(fetchPersonDetail).toHaveBeenCalledWith('p-1');
    const learn = await within(dialog).findByRole('region', { name: 'Learn' });
    expect(within(learn).getByText('algo')).toBeTruthy();
    expect(within(learn).getByText('40%')).toBeTruthy();
    const jobs = within(dialog).getByRole('region', { name: 'Jobs' });
    expect(within(jobs).getByText('5')).toBeTruthy();
    const erp = within(dialog).getByRole('region', { name: 'ERP' });
    expect(within(erp).getByText('Matched by email')).toBeTruthy();
    expect(within(erp).getByText(/Company: Acme Inc/)).toBeTruthy();
    expect(within(erp).getByText(/Employee: Grace · Acme Inc/)).toBeTruthy();
    expect(
      within(dialog).getByRole('link', { name: 'Open in Accounts' }).getAttribute('href'),
    ).toBe('/admin/users?open=p-1');
  });

  it('says a product is off and explains a hidden ERP', async () => {
    vi.mocked(fetchPersonDetail).mockResolvedValue({
      ok: true,
      data: {
        person: person({ erpAccounts: null }),
        erpVisible: false,
        presence: {
          profileId: 'p-1',
          learn: null,
          jobs: null,
          erp: { available: false, emailVerified: false, workspaces: [] },
        },
      },
    });
    renderAt('/people?open=p-1');
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Learn is off.')).toBeTruthy();
    expect(within(dialog).getByText('Jobs is off.')).toBeTruthy();
    expect(within(dialog).getByText(/ERP details need the owner/)).toBeTruthy();
  });

  it('drops the previous search and its cursor when a new search fails', async () => {
    vi.mocked(fetchPeoplePage)
      .mockResolvedValueOnce({
        ok: true,
        data: { rows: [person()], nextCursor: 'next-1', erpVisible: true },
      })
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'query failed' });
    renderAt();
    await screen.findByRole('button', { name: 'Load more' });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search by name or email' }), {
      target: { value: 'bob' },
    });
    expect(await screen.findByText('query failed')).toBeTruthy();
    expect(screen.queryByText('Grace Hopper')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(fetchPeoplePage).not.toHaveBeenCalledWith({ q: 'bob', cursor: 'next-1' });
  });

  it('reports a failed directory read with a retry', async () => {
    vi.mocked(fetchPeoplePage)
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'query failed' })
      .mockResolvedValueOnce({
        ok: true,
        data: { rows: [person()], nextCursor: '', erpVisible: true },
      });
    renderAt();
    expect(await screen.findByText('query failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Grace Hopper')).toBeTruthy();
  });
});
