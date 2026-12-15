import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchResult = vi.hoisted(() => vi.fn());
vi.mock('./platformClient', () => ({ platformFetchResult: fetchResult }));

import { erpWorkspaceHref, getMyPeoplePresence, parsePeoplePresence } from './peopleApi';

describe('parsePeoplePresence', () => {
  it('reads Learn, Jobs and ERP presence', () => {
    const presence = parsePeoplePresence({
      profileId: 'p-1',
      learn: {
        enrolled: 3,
        completed: 1,
        credentials: 2,
        courses: [
          { courseId: 'algo', progress: 0.5, enrolledAt: '2026-11-01T00:00:00Z' },
          { courseId: 'ds', progress: 7, enrolledAt: '', completedAt: '2026-11-20T00:00:00Z' },
          { progress: 1 },
        ],
      },
      jobs: {
        resumes: 2,
        applicationCount: 4,
        applications: [
          {
            id: 's-1',
            organizationName: 'Acme',
            jobTitle: 'Engineer',
            stage: 'new',
            submittedAt: '2026-11-10T00:00:00Z',
          },
        ],
        employers: [
          {
            organizationId: 'org-1',
            organizationName: 'Acme',
            role: 'owner',
            status: 'active',
            erpLinked: true,
          },
          { organizationName: 'No id' },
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
            companies: [{ id: 'c-1', name: 'Acme Inc', role: 'admin' }],
            employees: [{ id: 'e-1', companyId: 'c-1', name: 'Grace', status: 'active' }],
            customers: 'nope',
          },
          { tenantName: 'No id' },
        ],
      },
    });
    expect(presence.profileId).toBe('p-1');
    expect(presence.learn).toEqual({
      enrolled: 3,
      completed: 1,
      credentials: 2,
      courses: [
        { courseId: 'algo', progress: 0.5, enrolledAt: '2026-11-01T00:00:00Z', completedAt: '' },
        { courseId: 'ds', progress: 1, enrolledAt: '', completedAt: '2026-11-20T00:00:00Z' },
      ],
    });
    expect(presence.jobs?.applicationCount).toBe(4);
    expect(presence.jobs?.employers).toEqual([
      {
        organizationId: 'org-1',
        organizationName: 'Acme',
        role: 'owner',
        status: 'active',
        erpLinked: true,
      },
    ]);
    expect(presence.erp.workspaces).toEqual([
      {
        tenantId: 't-1',
        tenantName: 'Acme Ops',
        role: 'admin',
        launchPath: '/dashboard',
        companies: [{ id: 'c-1', name: 'Acme Inc', role: 'admin' }],
        employees: [
          { id: 'e-1', companyId: 'c-1', companyName: '', name: 'Grace', status: 'active' },
        ],
        customers: [],
      },
    ]);
  });

  it('reads a product that is off, and an unavailable ERP, as saying nothing', () => {
    const presence = parsePeoplePresence({
      profileId: 'p-1',
      learn: null,
      jobs: null,
      erp: { available: false, emailVerified: true, workspaces: [{ tenantId: 't-1' }] },
    });
    expect(presence).toEqual({
      profileId: 'p-1',
      learn: null,
      jobs: null,
      erp: { available: false, emailVerified: false, workspaces: [] },
    });
    expect(parsePeoplePresence('garbage')).toEqual({ ...presence, profileId: '' });
  });

  it('never counts fewer applications than it lists', () => {
    const presence = parsePeoplePresence({
      jobs: { applicationCount: 'x', applications: [{ id: 'a' }, { id: 'b' }] },
    });
    expect(presence.jobs?.applicationCount).toBe(2);
  });
});

describe('erpWorkspaceHref', () => {
  it('deep-links the workspace on the ERP route, keeping an /erp launch path', () => {
    expect(erpWorkspaceHref({ tenantId: 't 1', launchPath: '/dashboard' })).toBe(
      '/erp?tenant=t%201',
    );
    expect(erpWorkspaceHref({ tenantId: 't1', launchPath: '' })).toBe('/erp?tenant=t1');
    expect(erpWorkspaceHref({ tenantId: 't1', launchPath: '/erp/hr' })).toBe('/erp/hr?tenant=t1');
    expect(erpWorkspaceHref({ tenantId: 't1', launchPath: '//evil.example/erp' })).toBe(
      '/erp?tenant=t1',
    );
  });
});

describe('getMyPeoplePresence', () => {
  beforeEach(() => fetchResult.mockReset());

  it('parses the member route and passes refusals through', async () => {
    fetchResult.mockResolvedValueOnce({ ok: true, status: 200, data: { profileId: 'p-9' } });
    const ok = await getMyPeoplePresence();
    expect(fetchResult).toHaveBeenCalledWith('/api/people/me');
    expect(ok.ok && ok.data.profileId).toBe('p-9');

    fetchResult.mockResolvedValueOnce({ ok: false, status: 401, error: 'sign in required' });
    expect(await getMyPeoplePresence()).toEqual({ ok: false, status: 401 });
  });
});
