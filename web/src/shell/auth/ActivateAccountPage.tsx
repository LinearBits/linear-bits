import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircleIcon, CheckCircle2Icon, Loader2Icon, MailCheckIcon } from 'lucide-react';
import { platformAuthRequest } from '@linearbits/shared';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { AccountRouteFrame } from './AccountRouteFrame';
import { useOneTimeToken } from './oneTimeToken';
import {
  classifyRequestError,
  humanizeRequestError,
  humanizeThrownError,
  type RequestErrorKind,
} from './humanizeRequestError';

type State =
  | { kind: 'idle' }
  | { kind: 'working' }
  | { kind: 'done'; email: string }
  | { kind: 'failed'; message: string; cause: RequestErrorKind };

function failedState(error: string, fallback: string): State {
  return {
    kind: 'failed',
    message: humanizeRequestError({ error }, fallback),
    cause: classifyRequestError({ error }),
  };
}

function thrownState(err: unknown, fallback: string): State {
  const error = err instanceof Error ? err.message : '';
  return {
    kind: 'failed',
    message: humanizeThrownError(err, fallback),
    cause: classifyRequestError({ error }),
  };
}

/**
 * Confirms an email address from the link in the activation mail.
 *
 * Activation runs on mount rather than behind a button: the person already
 * expressed intent by clicking the link in their inbox, and a second "yes, I
 * meant it" is a step that only loses people. The token is stripped from the
 * URL on read, so a refresh lands on the resend path rather than replaying a
 * spent capability.
 */
export function ActivateAccountPage() {
  useDocumentTitle('Activate your account · LinearBits');
  const [token, , routeActive] = useOneTimeToken('activate');
  const { profile, refreshProfile, identityEpoch } = useAuth();
  const { goHome } = useWorkspaceNavigation();
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [resent, setResent] = useState(false);
  const [resending, setResending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const requestIdRef = useRef(0);
  const resendRequestIdRef = useRef(0);
  const resendInFlightRef = useRef(false);
  // The activation token is single-use, so what starts the request must be the
  // token and the route alone. `refreshProfile` is a no-op until the session
  // settles and a different function whenever the account changes; as an effect
  // dependency it replayed the POST, and the replay answered "no longer valid"
  // over a successful activation. It is only needed once the reply is in, so it
  // is read through a ref, and a token that has already started is latched.
  const refreshProfileRef = useRef(refreshProfile);
  refreshProfileRef.current = refreshProfile;
  const startedTokenRef = useRef<string | null>(null);

  const signedIn = Boolean(profile && !profile.is_anonymous);
  const alreadyVerified = Boolean(profile?.email_verified_at);
  const resendAudience = signedIn && profile ? JSON.stringify([profile.id, identityEpoch]) : null;
  const resendAudienceRef = useRef(resendAudience);
  resendAudienceRef.current = resendAudience;

  useEffect(() => {
    const active = routeActive && token !== '';
    // A replay of the same token (StrictMode re-runs effects on mount) must not
    // spend it twice, nor discard the reply of the request already in flight.
    if (active && startedTokenRef.current === token) return;
    startedTokenRef.current = active ? token : null;
    const requestId = ++requestIdRef.current;
    resendRequestIdRef.current += 1;
    resendInFlightRef.current = false;
    setState({ kind: 'idle' });
    setResent(false);
    setResending(false);
    if (!active) return;
    setState({ kind: 'working' });
    void platformAuthRequest<{ ok: boolean; email: string }>('/api/auth/activate', {
      method: 'POST',
      body: JSON.stringify({ token }),
    })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        if (!res.ok) {
          setState(failedState(res.error, 'Could not activate this account.'));
          return;
        }
        setState({ kind: 'done', email: res.data.email });
        // The session's cached profile still says unverified; refresh so any
        // banner elsewhere in the app clears without a reload.
        void refreshProfileRef.current();
      })
      .catch((err: unknown) => {
        if (requestId !== requestIdRef.current) return;
        setState(thrownState(err, 'Could not activate this account.'));
      });
  }, [routeActive, token, attempt]);

  const retryActivation = useCallback(() => {
    startedTokenRef.current = null;
    setAttempt((count) => count + 1);
  }, []);

  useEffect(() => {
    resendRequestIdRef.current += 1;
    resendInFlightRef.current = false;
    setResent(false);
    setResending(false);
  }, [resendAudience]);

  const resend = useCallback(async () => {
    const actionAudience = resendAudience;
    if (!actionAudience || resendInFlightRef.current) return;
    resendInFlightRef.current = true;
    const requestId = ++resendRequestIdRef.current;
    setResending(true);
    try {
      const res = await platformAuthRequest<{ ok: boolean; already_verified?: boolean }>(
        '/api/auth/resend-activation',
        { method: 'POST', body: JSON.stringify({}) },
      );
      if (requestId !== resendRequestIdRef.current || resendAudienceRef.current !== actionAudience)
        return;
      if (!res.ok) {
        setResent(false);
        setState(failedState(res.error, 'Could not resend the activation email.'));
      } else if (res.data?.already_verified) {
        // Confirmed in another tab: nothing was sent, so re-read the profile
        // instead of claiming a mail is on its way.
        setResent(false);
        void refreshProfileRef.current();
      } else setResent(true);
    } catch (err) {
      if (requestId !== resendRequestIdRef.current || resendAudienceRef.current !== actionAudience)
        return;
      setState(thrownState(err, 'Could not resend the activation email.'));
    } finally {
      if (
        requestId === resendRequestIdRef.current &&
        resendAudienceRef.current === actionAudience
      ) {
        resendInFlightRef.current = false;
        setResending(false);
      }
    }
  }, [resendAudience]);

  return (
    <AccountRouteFrame>
      {state.kind === 'working' ? (
        <div className="space-y-3 text-center" role="status">
          <Loader2Icon className="mx-auto h-8 w-8 animate-spin text-accent" aria-hidden="true" />
          <h1 className="text-lg font-bold">Activating your account…</h1>
        </div>
      ) : state.kind === 'done' ? (
        <div className="space-y-3 text-center">
          <CheckCircle2Icon className="mx-auto h-8 w-8 text-good" aria-hidden="true" />
          <h1 className="text-lg font-bold">You&rsquo;re all set</h1>
          <p className="text-sm text-ink3">
            <strong className="text-ink">{state.email}</strong> is confirmed. Your account is fully
            active.
          </p>
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast"
          >
            Start learning
          </button>
        </div>
      ) : state.kind === 'failed' ? (
        <div className="space-y-3 text-center">
          <AlertCircleIcon className="mx-auto h-8 w-8 text-bad" aria-hidden="true" />
          <h1 className="text-lg font-bold">
            {state.cause === 'client' ? (
              <>That link didn&rsquo;t work</>
            ) : (
              <>Couldn&rsquo;t activate</>
            )}
          </h1>
          <p role="alert" className="text-sm text-ink3">
            {state.message}
          </p>
          {token && state.cause !== 'client' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={retryActivation}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-edge px-4 text-sm font-semibold text-ink2 hover:border-accent/50 hover:text-accent"
            >
              Try this link again
            </button>
          ) : null}
          {signedIn && alreadyVerified ? (
            <p className="text-xs text-ink3">
              This account&rsquo;s email is already confirmed, so you don&rsquo;t need a new link.
            </p>
          ) : signedIn ? (
            resent ? (
              <p role="status" className="text-sm text-good">
                Sent. Check your inbox for a fresh activation link.
              </p>
            ) : (
              <button
                tabIndex={resending ? -1 : 0}
                type="button"
                disabled={resending}
                onClick={() => void resend()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60"
              >
                {resending ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <MailCheckIcon className="h-4 w-4" aria-hidden="true" />
                )}
                Email me a new link
              </button>
            )
          ) : (
            // Not signed in, so there is no account to resend for yet.
            <>
              <button
                tabIndex={0}
                type="button"
                onClick={() => openAuthDialog({ tab: 'login', source: 'activate-account' })}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast"
              >
                Sign in
              </button>
              <p className="text-xs text-ink3">
                Sign in first, then request a new activation email from your account.
              </p>
            </>
          )}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg text-sm text-ink3 hover:text-accent"
          >
            Back to LinearBits
          </button>
        </div>
      ) : alreadyVerified ? (
        <div className="space-y-3 text-center">
          <CheckCircle2Icon className="mx-auto h-8 w-8 text-good" aria-hidden="true" />
          <h1 className="text-lg font-bold">Already activated</h1>
          <p className="text-sm text-ink3">This account&rsquo;s email is confirmed.</p>
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast"
          >
            Start learning
          </button>
        </div>
      ) : (
        <div className="space-y-3 text-center">
          <MailCheckIcon className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
          <h1 className="text-lg font-bold">Check your inbox</h1>
          <p className="text-sm text-ink3">
            Open the activation link we emailed you. It expires 48 hours after it was sent.
          </p>
          {signedIn ? (
            resent ? (
              <p role="status" className="text-sm text-good">
                Sent — check your inbox.
              </p>
            ) : (
              <button
                tabIndex={resending ? -1 : 0}
                type="button"
                disabled={resending}
                onClick={() => void resend()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-edge px-4 text-sm font-semibold text-ink2 hover:border-accent/50 hover:text-accent disabled:opacity-60"
              >
                {resending ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : null}
                Send it again
              </button>
            )
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="inline-flex min-h-11 w-full items-center justify-center rounded-lg text-sm text-ink3 hover:text-accent"
          >
            Back to LinearBits
          </button>
        </div>
      )}
    </AccountRouteFrame>
  );
}
