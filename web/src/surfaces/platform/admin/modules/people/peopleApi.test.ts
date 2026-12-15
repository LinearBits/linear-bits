import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchStatus = vi.hoisted(() => vi.fn());
vi.mock('@linearbits/shared/api/client', () => ({ platformFetchStatus: fetchStatus }));

import { fetchPeoplePage, fetchPersonDetail } from './peopleApi';

const wireRow = {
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
      linkSource: 'profile',
      employeeId: 'e-1',
    },
  ],
};

describe('people admin api', () => {
  beforeEach(() => fetchStatus.mockReset());

  it('pages the directory with q, cursor and limit, and parses each row', async () => {
    fetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        rows: [wireRow, { displayName: 'no id' }, 'junk'],
        nextCursor: 'abc',
        erpVisible: true,
      },
    });
    const res = await fetchPeoplePage({ q: ' grace ', cursor: 'xyz', limit: 25 });
    expect(fetchStatus).toHaveBeenCalledWith('/api/admin/people?q=grace&cursor=xyz&limit=25');
    expect(res).toEqual({
      ok: true,
      data: {
        nextCursor: 'abc',
        erpVisible: true,
        rows: [
          {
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
                linkSource: 'profile',
                employeeId: 'e-1',
                customerId: '',
              },
            ],
          },
        ],
      },
    });
  });

  it('keeps hidden ERP accounts as null, not an empty list', async () => {
    fetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [{ ...wireRow, erpAccounts: null }], nextCursor: '', erpVisible: false },
    });
    const res = await fetchPeoplePage({});
    expect(fetchStatus).toHaveBeenCalledWith('/api/admin/people');
    expect(res.ok && res.data.rows[0]?.erpAccounts).toBeNull();
    expect(res.ok && res.data.nextCursor).toBe('');
  });

  it('reads one person with their presence', async () => {
    fetchStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        person: wireRow,
        presence: {
          profileId: 'p-1',
          learn: { enrolled: 2, completed: 1, credentials: 0, courses: [] },
          jobs: null,
          erp: { available: true, emailVerified: true, workspaces: [] },
        },
        erpVisible: true,
      },
    });
    const res = await fetchPersonDetail('p/1');
    expect(fetchStatus).toHaveBeenCalledWith('/api/admin/people/p%2F1');
    expect(res.ok && res.data.presence.learn?.enrolled).toBe(2);
    expect(res.ok && res.data.presence.jobs).toBeNull();
    expect(res.ok && res.data.person.email).toBe('grace@acme.test');
  });

  it('passes refusals through and rejects an unreadable person', async () => {
    fetchStatus.mockResolvedValueOnce({ ok: false, status: 404, error: 'not found' });
    expect(await fetchPersonDetail('p-1')).toEqual({ ok: false, status: 404, error: 'not found' });
    fetchStatus.mockResolvedValueOnce({ ok: true, status: 200, data: { person: {} } });
    expect((await fetchPersonDetail('p-1')).ok).toBe(false);
  });
});
