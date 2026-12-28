import { platformAuthRequest, platformFetchResult } from './platformClient';
import type { Profile } from '@linearbits/shared/api/types';

export type ProfilePatch = Partial<Pick<Profile, 'display_name' | 'avatar_seed'>>;

/**
 * Export and closure each call the Jobs service and, for closure, Stripe before
 * one erasure transaction; the API gives them 75 s (accountDataRouteTimeout in
 * backend/internal/transport/http/server.go). On the shared 15 s deadline a
 * heavy account's export never arrived, and a closure the server went on to
 * finish was reported to the learner as a network error.
 */
export const ACCOUNT_DATA_TIMEOUT_MS = 80_000;

export async function updateProfile(
  patch: ProfilePatch,
  accountId: string,
): Promise<Profile | null> {
  const result = await platformFetchResult<Profile>('/api/profiles/me', {
    method: 'PATCH',
    body: JSON.stringify({ ...patch, expected_profile_id: accountId }),
  });
  return result.ok ? result.data : null;
}

/**
 * GET /api/profiles/me/export — everything the account holds about you, as one
 * JSON document. Fetched rather than linked so the request carries the session
 * the same way every other authenticated call does, and so a failure surfaces
 * in the UI instead of as a browser error page.
 */
export async function exportMyData(
  accountId: string,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const result = await platformAuthRequest<unknown>('/api/profiles/me/export', {
    method: 'GET',
    timeoutMs: ACCOUNT_DATA_TIMEOUT_MS,
  });
  if (!result.ok) return result;
  if (
    !result.data ||
    typeof result.data !== 'object' ||
    !('profile_id' in result.data) ||
    result.data.profile_id !== accountId
  ) {
    return { ok: false, error: 'The account changed. Please try again.' };
  }
  return result;
}

/**
 * POST /api/profiles/me/delete — irreversible self-serve erasure.
 *
 * `confirm` must be the account's own email address; an account without one
 * (phone or wallet sign-in) sends "close my account" from a session it signed
 * in to within the last 10 minutes, or the server answers 403. The server cancels any
 * subscription first and refuses to erase anything if that fails. A later
 * erasure failure can leave the account open after billing was canceled.
 */
export async function closeMyAccount(
  confirm: string,
  reason: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const result = await platformAuthRequest<unknown>('/api/profiles/me/delete', {
    method: 'POST',
    body: JSON.stringify({ confirm, reason }),
    timeoutMs: ACCOUNT_DATA_TIMEOUT_MS,
  });
  if (!result.ok) return result;
  const data = result.data;
  if (
    !data ||
    typeof data !== 'object' ||
    !('ok' in data) ||
    data.ok !== true ||
    !('subscription_ended' in data) ||
    typeof data.subscription_ended !== 'boolean' ||
    !('sessions_terminated' in data) ||
    data.sessions_terminated !== true
  ) {
    return {
      ok: false,
      error:
        'Account closure could not be verified. Check your account status before trying again.',
    };
  }
  return { ok: true };
}
