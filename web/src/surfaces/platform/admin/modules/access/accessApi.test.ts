import { beforeEach, describe, expect, it, vi } from 'vitest';

const authRequest = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: authRequest,
}));

import {
  auditActivityHref,
  fetchAccessPolicy,
  fetchRoleHistory,
  saveAdminAccess,
} from './accessApi';

describe('access policy API', () => {
  beforeEach(() => authRequest.mockReset());

  it('rejects an incomplete or malformed access policy', async () => {
    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { allowed_domains: ['linearbits.com'], modules: [] },
    });
    expect((await fetchAccessPolicy()).ok).toBe(false);

    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { allowed_domains: null, modules: [], admins: [] },
    });
    expect((await fetchAccessPolicy()).ok).toBe(false);
  });
});

describe('saveAdminAccess', () => {
  beforeEach(() => authRequest.mockReset());

  it('saves a scoped admin role and grants as one authority', async () => {
    authRequest.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'u1', admin_role: 'admin', admin_modules: {} },
    });

    const result = await saveAdminAccess('u1', 'admin', {});

    expect(result.ok).toBe(true);
    expect(authRequest).toHaveBeenCalledWith('/api/admin/users/u1', {
      method: 'PATCH',
      body: JSON.stringify({ admin_role: 'admin', admin_modules: {} }),
    });
  });

  it('accepts the exact admin grants returned by the server', async () => {
    authRequest.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'u2', admin_role: 'admin', admin_modules: { users: 'view', content: 'manage' } },
    });
    expect((await saveAdminAccess('u2', 'admin', { users: 'view', content: 'manage' })).ok).toBe(
      true,
    );
  });

  it('rejects an acknowledgement that omits the saved grants', async () => {
    authRequest.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'u2', admin_role: 'admin' },
    });

    const result = await saveAdminAccess('u2', 'admin', { users: 'view' });

    expect(result.ok).toBe(false);
  });

  it('rejects a role echo without a grant object', async () => {
    authRequest.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'u3', admin_role: 'admin', admin_modules: null },
    });
    expect((await saveAdminAccess('u3', 'admin', {})).ok).toBe(false);
  });

  it('rejects an acknowledgement for a different account', async () => {
    authRequest.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'other', admin_role: 'admin', admin_modules: { users: 'manage' } },
    });
    expect((await saveAdminAccess('u4', 'admin', { users: 'manage' })).ok).toBe(false);
  });

  it('rejects a successful response that applied a different role or grant set', async () => {
    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'u5', admin_role: 'support', admin_modules: {} },
    });
    expect((await saveAdminAccess('u5', 'admin', { users: 'view' })).ok).toBe(false);

    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'u5', admin_role: 'admin', admin_modules: { users: 'manage' } },
    });
    expect((await saveAdminAccess('u5', 'admin', { users: 'view' })).ok).toBe(false);

    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 'u5', admin_role: 'admin', admin_modules: { users: 'view', content: 'manage' } },
    });
    expect((await saveAdminAccess('u5', 'admin', { users: 'view' })).ok).toBe(false);
  });
});

describe('fetchRoleHistory', () => {
  beforeEach(() => authRequest.mockReset());

  it("asks the audit log for one profile and keeps only that profile's role changes", async () => {
    authRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        rows: [
          { id: 2, action: 'role_change', record_id: 'u2', summary: 'mine', created_at: '' },
          { id: 1, action: 'role_change', record_id: 'u9', summary: 'other', created_at: '' },
        ],
        total: 2,
      },
    });
    const res = await fetchRoleHistory('u2');
    const url = String(authRequest.mock.calls[0]?.[0]);
    expect(url).toContain('/api/admin/audit?');
    const params = new URLSearchParams(url.split('?')[1]);
    expect(params.get('resource')).toBe('profiles');
    expect(params.get('action')).toBe('role_change');
    expect(params.get('record_id')).toBe('u2');
    expect(res.ok && res.rows.map((r) => r.summary)).toEqual(['mine']);
  });

  it('normalises a null rows slice to an empty list', async () => {
    authRequest.mockResolvedValueOnce({ ok: true, status: 200, data: { rows: null, total: 0 } });
    const res = await fetchRoleHistory('u2');
    expect(res.ok && res.rows).toEqual([]);
  });

  it('builds the audit-module link for an operator', () => {
    expect(auditActivityHref('a+b@x.com')).toBe('/admin/audit?actor_email=a%2Bb%40x.com');
  });
});
