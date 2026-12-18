/**
 * The collaboration tool is open to anonymous visitors: everything that keeps
 * its state in this browser (the solo board, pins, drafts) or in an in-memory
 * realtime room (the Session Toolkit, planning poker) works without an account,
 * and nothing of theirs reaches the database. The actions that DO write a row —
 * going live with a Yjs board, opening an interview or study session — are
 * offered to them as a sign-in control instead of failing with a 401.
 */
import { useAuthOptional, type AuthApi } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { canSpeculateSignedInSession } from '@/store/auth/signedInHint';

export const GO_LIVE_SIGN_IN_LABEL = 'Sign in free to go live';
export const GO_LIVE_SIGN_IN_HINT = 'Sign in free to go live — your board stays on this device.';
export const STUDY_BOARD_SIGN_IN_LABEL = 'Sign in to create a study board';

/**
 * Whether the viewer is an anonymous host: no account behind this tab. While
 * `/api/auth/me` is still settling, the sign-in hint decides: a returning host
 * whose last verified session was an account is let straight in (the way the
 * account gate does), and a cold visitor with no hint is gated until the
 * verified answer lands.
 */
export function isAnonymousHost(
  auth:
    | (Pick<AuthApi, 'loading' | 'isAnonymous'> & { authUnavailable?: boolean })
    | null
    | undefined,
): boolean {
  if (!auth) return false;
  return auth.loading ? !canSpeculateSignedInSession(auth) : auth.isAnonymous;
}

export function useIsAnonymousHost(): boolean {
  return isAnonymousHost(useAuthOptional());
}

/** The one sign-in prompt for a DB-backed collaboration action. */
export function openGoLiveSignIn(): void {
  openAuthDialog({ tab: 'signup', source: 'collab-go-live' });
}
