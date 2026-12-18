import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';

const userPath = (profileId: string, action: string) =>
  `/api/admin/users/${encodeURIComponent(profileId)}/${action}`;
const unverified = (action: string, status: number) => ({
  ok: false as const,
  status,
  error: `${action} could not be verified. Refresh this user before trying again.`,
});

function confirmed(data: unknown): data is Record<string, unknown> & { ok: true } {
  return (
    data !== null &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    'ok' in data &&
    data.ok === true
  );
}

/**
 * `idempotencyKey` names the operator's intent: a retry after a lost response
 * reuses it and the API answers with the first result instead of applying the
 * delta twice.
 */
export async function adjustUserXp(profileId: string, delta: number, idempotencyKey: string) {
  const result = await platformAuthRequest<unknown>(userPath(profileId, 'xp'), {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ delta }),
  });
  if (!result.ok) return result;
  const data = result.data;
  if (
    !data ||
    typeof data !== 'object' ||
    !('xp' in data) ||
    typeof data.xp !== 'number' ||
    !Number.isSafeInteger(data.xp) ||
    data.xp < 0
  )
    return unverified('XP change', result.status);
  return { ok: true as const, data: { xp: data.xp } };
}

/**
 * GDPR erasure. `subscription_ended` reports whether an active Stripe
 * subscription was cancelled as part of the scrub — the one signal that says
 * whether an erased account is still being billed.
 */
export async function anonymizeUser(profileId: string) {
  const result = await platformAuthRequest<unknown>(userPath(profileId, 'anonymize'), {
    method: 'POST',
  });
  if (!result.ok) return result;
  const data = result.data;
  if (!confirmed(data) || typeof data.subscription_ended !== 'boolean')
    return unverified('Account anonymization', result.status);
  return { ok: true as const, data: { ok: true, subscription_ended: data.subscription_ended } };
}

async function confirmedAction(profileId: string, action: 'force-logout' | 'impersonate') {
  const result = await platformAuthRequest<unknown>(userPath(profileId, action), {
    method: 'POST',
  });
  if (!result.ok) return result;
  if (!confirmed(result.data))
    return unverified(
      action === 'force-logout' ? 'Session revocation' : 'View-as session',
      result.status,
    );
  return { ok: true as const, data: { ok: true } };
}

export const forceLogoutUser = (profileId: string) => confirmedAction(profileId, 'force-logout');

async function changeAccountStatus(
  profileId: string,
  reason: string,
  action: 'suspend' | 'reactivate',
) {
  const result = await platformAuthRequest<unknown>(userPath(profileId, action), {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
  if (!result.ok) return result;
  const data = result.data;
  const expected = action === 'suspend' ? 'suspended' : 'active';
  if (
    !confirmed(data) ||
    data.account_status !== expected ||
    typeof data.subscription_ended !== 'boolean'
  ) {
    return unverified(
      action === 'suspend' ? 'Account suspension' : 'Account reactivation',
      result.status,
    );
  }
  return {
    ok: true as const,
    data: { ok: true, account_status: expected, subscription_ended: data.subscription_ended },
  };
}

export const suspendUser = (profileId: string, reason: string) =>
  changeAccountStatus(profileId, reason, 'suspend');
export const reactivateUser = (profileId: string, reason: string) =>
  changeAccountStatus(profileId, reason, 'reactivate');

export const impersonateUser = (profileId: string) => confirmedAction(profileId, 'impersonate');

export interface UserActivityRow {
  id: number;
  action: string;
  resource: string;
  record_id: string | null;
  summary: string | null;
  actor_email: string | null;
  created_at: string;
}

export type UserActivityResult =
  | { ok: true; data: UserActivityRow[] }
  // The status rides along so a panel can tell "you may not read this" from
  // "the audit log is broken" — the two read identically from `error` alone.
  | { ok: false; status: number; error: string };

export async function fetchUserActivity(profileId: string): Promise<UserActivityResult> {
  const res = await platformFetchStatus<{ rows: UserActivityRow[] }>(
    userPath(profileId, 'activity'),
  );
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  if (!Array.isArray(res.data?.rows))
    return { ok: false, status: res.status, error: 'Activity could not be verified.' };
  return { ok: true, data: res.data.rows };
}

export async function addUserNote(profileId: string, body: string) {
  const result = await platformAuthRequest<unknown>(userPath(profileId, 'notes'), {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
  if (!result.ok) return result;
  if (!confirmed(result.data)) return unverified('Staff note', result.status);
  return { ok: true as const, data: { ok: true } };
}

/**
 * One live session. The server never sends the session token: `id` is a
 * truncated hash of it, usable only to revoke that session. The sessions table
 * records no IP, device or last-used time, so `issued_at` is derived from the
 * fixed 30-day lifetime.
 */
export interface UserSession {
  id: string;
  issued_at: string;
  expires_at: string;
  impersonated: boolean;
  current: boolean;
}

export type UserSessionsResult =
  | { ok: true; data: UserSession[] }
  | { ok: false; status: number; error: string };

function isUserSession(value: unknown): value is UserSession {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === 'string' &&
    typeof row.issued_at === 'string' &&
    typeof row.expires_at === 'string' &&
    typeof row.impersonated === 'boolean' &&
    typeof row.current === 'boolean'
  );
}

export async function fetchUserSessions(profileId: string): Promise<UserSessionsResult> {
  const res = await platformFetchStatus<{ rows: unknown }>(userPath(profileId, 'sessions'));
  if (!res.ok) return { ok: false, status: res.status, error: res.error };
  const rows = res.data?.rows ?? [];
  if (!Array.isArray(rows) || !rows.every(isUserSession))
    return { ok: false, status: res.status, error: 'Sessions could not be verified.' };
  return { ok: true, data: rows };
}

export async function revokeUserSession(profileId: string, sessionId: string) {
  const result = await platformAuthRequest<unknown>(
    userPath(profileId, `sessions/${encodeURIComponent(sessionId)}`),
    { method: 'DELETE' },
  );
  if (!result.ok) return result;
  const data = result.data;
  if (!confirmed(data) || typeof data.current !== 'boolean')
    return unverified('Session revocation', result.status);
  return { ok: true as const, data: { ok: true, current: data.current } };
}

export async function sendUserPasswordReset(profileId: string) {
  const result = await platformAuthRequest<unknown>(userPath(profileId, 'password-reset'), {
    method: 'POST',
  });
  if (!result.ok) return result;
  if (!confirmed(result.data)) return unverified('Password reset', result.status);
  return { ok: true as const, data: { ok: true } };
}
