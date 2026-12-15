import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ auth: vi.fn(), status: vi.fn() }));
vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: api.auth,
  platformFetchStatus: api.status,
}));

import {
  addUserNote,
  fetchUserSessions,
  revokeUserSession,
  sendUserPasswordReset,
  adjustUserXp,
  anonymizeUser,
  fetchUserActivity,
  forceLogoutUser,
  impersonateUser,
  reactivateUser,
  suspendUser,
} from './usersApi';

const success = (data: unknown) => ({ ok: true, status: 200, data });

describe('Learn admin account operations', () => {
  beforeEach(() => {
    api.auth.mockReset();
    api.status.mockReset();
  });

  it('confirms an XP change and escapes the user path', async () => {
    api.auth.mockResolvedValueOnce(success({ xp: 35 }));
    expect(await adjustUserXp('user/1', 25, 'xp-intent-1')).toEqual({ ok: true, data: { xp: 35 } });
    expect(api.auth).toHaveBeenCalledWith('/api/admin/users/user%2F1/xp', {
      method: 'POST',
      headers: { 'Idempotency-Key': 'xp-intent-1' },
      body: JSON.stringify({ delta: 25 }),
    });
    api.auth.mockResolvedValueOnce(success({}));
    expect(await adjustUserXp('user/1', 25, 'xp-intent-1')).toMatchObject({
      ok: false,
      status: 200,
    });
  });

  it('requires completed anonymization and session action responses', async () => {
    api.auth.mockResolvedValueOnce(success({ ok: true, subscription_ended: false }));
    expect(await anonymizeUser('user-1')).toEqual({
      ok: true,
      data: { ok: true, subscription_ended: false },
    });
    api.auth.mockResolvedValueOnce(success({ ok: true }));
    expect(await anonymizeUser('user-1')).toMatchObject({ ok: false });

    api.auth.mockResolvedValueOnce(success({ ok: true }));
    expect(await forceLogoutUser('user-1')).toMatchObject({ ok: true });
    api.auth.mockResolvedValueOnce(success({}));
    expect(await forceLogoutUser('user-1')).toMatchObject({ ok: false });

    api.auth.mockResolvedValueOnce(success({ ok: true }));
    expect(await impersonateUser('user-1')).toMatchObject({ ok: true });
    api.auth.mockResolvedValueOnce(success({}));
    expect(await impersonateUser('user-1')).toMatchObject({ ok: false });
  });

  it('accepts only the requested account status', async () => {
    api.auth.mockResolvedValueOnce(
      success({ ok: true, account_status: 'suspended', subscription_ended: true }),
    );
    expect(await suspendUser('user-1', 'risk')).toEqual({
      ok: true,
      data: { ok: true, account_status: 'suspended', subscription_ended: true },
    });
    api.auth.mockResolvedValueOnce(
      success({ ok: true, account_status: 'active', subscription_ended: false }),
    );
    expect(await suspendUser('user-1', 'risk')).toMatchObject({ ok: false });
    api.auth.mockResolvedValueOnce(
      success({ ok: true, account_status: 'active', subscription_ended: false }),
    );
    expect(await reactivateUser('user-1', 'appeal')).toMatchObject({ ok: true });
    api.auth.mockResolvedValueOnce(success({}));
    expect(await reactivateUser('user-1', 'appeal')).toMatchObject({ ok: false });
  });

  it('reports a malformed activity response instead of an empty audit trail', async () => {
    api.status.mockResolvedValueOnce({ ok: true, status: 200, data: { rows: [] } });
    expect(await fetchUserActivity('user/1')).toEqual({ ok: true, data: [] });
    expect(api.status).toHaveBeenCalledWith('/api/admin/users/user%2F1/activity');
    api.status.mockResolvedValueOnce({ ok: true, status: 200, data: {} });
    expect(await fetchUserActivity('user-1')).toEqual({
      ok: false,
      status: 200,
      error: 'Activity could not be verified.',
    });
  });

  it('posts a staff note and requires a confirmed response', async () => {
    api.auth.mockResolvedValueOnce(success({ ok: true }));
    expect(await addUserNote('user-1', 'Called')).toEqual({ ok: true, data: { ok: true } });
    expect(api.auth).toHaveBeenCalledWith('/api/admin/users/user-1/notes', {
      method: 'POST',
      body: JSON.stringify({ body: 'Called' }),
    });
    api.auth.mockResolvedValueOnce(success({}));
    expect(await addUserNote('user-1', 'Called')).toMatchObject({ ok: false });
  });

  it('normalises a null session list and rejects malformed rows', async () => {
    api.status.mockResolvedValueOnce(success({ rows: null }));
    expect(await fetchUserSessions('user-1')).toEqual({ ok: true, data: [] });
    expect(api.status).toHaveBeenCalledWith('/api/admin/users/user-1/sessions');
    api.status.mockResolvedValueOnce(success({ rows: [{ id: 'x', token: 'leak' }] }));
    expect(await fetchUserSessions('user-1')).toMatchObject({ ok: false });
  });

  it('revokes one session by its public id', async () => {
    api.auth.mockResolvedValueOnce(success({ ok: true, current: false }));
    expect(await revokeUserSession('user-1', 'aaaaaaaabbbbbbbb')).toEqual({
      ok: true,
      data: { ok: true, current: false },
    });
    expect(api.auth).toHaveBeenCalledWith('/api/admin/users/user-1/sessions/aaaaaaaabbbbbbbb', {
      method: 'DELETE',
    });
  });

  it('passes a refused password reset through with its reason', async () => {
    api.auth.mockResolvedValueOnce({ ok: false, status: 409, error: 'account is suspended' });
    expect(await sendUserPasswordReset('user-1')).toEqual({
      ok: false,
      status: 409,
      error: 'account is suspended',
    });
    expect(api.auth).toHaveBeenCalledWith('/api/admin/users/user-1/password-reset', {
      method: 'POST',
    });
  });
});
