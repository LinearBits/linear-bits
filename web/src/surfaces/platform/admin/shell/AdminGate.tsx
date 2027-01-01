import { EyeIcon, Loader2Icon, LogOutIcon, ShieldIcon, ShieldOffIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { formatAuthError } from '@/shell/auth/formatAuthError';
import { cn } from '@linearbits/shared/ui/cn';
import { useAuth } from './adminAuth';
import {
  APP_PATH,
  AdminSignIn,
  GATE_PRIMARY_BTN_CLS,
  GATE_SECONDARY_BTN_CLS,
} from './AdminGateLoginForm';

export function AdminGate({ children }: { children: ReactNode }) {
  const {
    configured,
    loading,
    authUnavailable,
    profile: sessionProfile,
    isAnonymous,
    isAdmin,
    providers,
    providersLoading,
    authCallbackError,
    clearAuthCallbackError,
    startPhoneOtp,
    verifyPhoneOtp,
    signInPassword,
    signOut,
    refreshProfile,
    impersonating,
    impersonatorEmail,
    stopImpersonation,
  } = useAuth();
  const [sessionRetrying, setSessionRetrying] = useState(false);
  const [stoppingImpersonation, setStoppingImpersonation] = useState(false);
  const [stopImpersonationError, setStopImpersonationError] = useState<string | null>(null);
  // A guest is not an account. The learner app mints anonymous profiles on its
  // own (`/api/auth/guest`), so unlike the standalone console this gate sees a
  // non-null profile for a visitor who never signed in — and treating that as
  // "signed in as someone" put the sign-in form behind a Sign out button.
  const profile = isAnonymous ? null : sessionProfile;

  if (loading) {
    return (
      <div className="grid h-full place-items-center bg-studio text-ink">
        <Loader2Icon className="h-8 w-8 animate-spin text-accent" aria-label="Loading" />
      </div>
    );
  }

  if (!configured) {
    return (
      <div
        data-admin-gate-outage="true"
        className="grid h-full place-items-center bg-studio p-6 text-center text-ink"
      >
        <div className="w-full max-w-md space-y-4 rounded-[var(--radius)] border border-border-default bg-surface-100 p-6 shadow-theme-md">
          <ShieldIcon className="mx-auto h-9 w-9 text-foreground-lighter" aria-hidden="true" />
          <h1 className="heading-section text-ink">Backend unavailable</h1>
          <p className="text-sm text-foreground-light">
            {import.meta.env.DEV ? (
              <>
                The LinearBits API is not reachable. Check that the backend server is running and{' '}
                <code className="font-mono text-ink">VITE_API_SERVER_URL</code> is configured, then
                try again.
              </>
            ) : (
              'The LinearBits API could not be reached right now. Please try again in a moment.'
            )}
          </p>
          <div className="flex flex-col items-center gap-2">
            <button
              tabIndex={sessionRetrying ? -1 : 0}
              type="button"
              disabled={sessionRetrying}
              aria-busy={sessionRetrying}
              onClick={() => {
                setSessionRetrying(true);
                void refreshProfile().finally(() => setSessionRetrying(false));
              }}
              className={cn(
                GATE_PRIMARY_BTN_CLS,
                'inline-flex items-center justify-center disabled:opacity-60',
              )}
            >
              {sessionRetrying ? 'Retrying…' : 'Retry connection'}
            </button>
            <a
              href={APP_PATH}
              className="inline-flex min-h-11 items-center rounded-[var(--radius)] text-xs text-foreground-lighter transition-colors hover:text-accent"
            >
              Back to LinearBits
            </a>
          </div>
        </div>
      </div>
    );
  }

  // `/api/auth/me` failed for a non-auth reason, so "signed out" is not a fact
  // — it is the absence of an answer. Falling through to the sign-in form told
  // the operator to retype credentials that cannot be checked, and every
  // attempt came back as a generic auth error.
  if (authUnavailable && !profile) {
    return (
      <div
        data-admin-gate-outage="true"
        className="grid h-full place-items-center bg-studio p-6 text-center text-ink"
      >
        <div className="w-full max-w-md space-y-4 rounded-[var(--radius)] border border-border-default bg-surface-100 p-6 shadow-theme-md">
          <ShieldOffIcon className="mx-auto h-9 w-9 text-warn" aria-hidden="true" />
          <h1 className="heading-section text-ink">Admin API unreachable</h1>
          <p className="text-sm text-foreground-light">
            The LinearBits API did not answer, so this console cannot tell whether you are signed
            in. Signing in again will not help until it is back.
          </p>
          <div className="flex flex-col items-center gap-2">
            <button
              tabIndex={sessionRetrying ? -1 : 0}
              type="button"
              disabled={sessionRetrying}
              aria-busy={sessionRetrying}
              onClick={() => {
                setSessionRetrying(true);
                void refreshProfile().finally(() => setSessionRetrying(false));
              }}
              className={cn(
                GATE_PRIMARY_BTN_CLS,
                'inline-flex items-center justify-center disabled:opacity-60',
              )}
            >
              {sessionRetrying ? 'Retrying…' : 'Retry connection'}
            </button>
            <a
              href={APP_PATH}
              className="inline-flex min-h-11 items-center rounded-[var(--radius)] text-xs text-foreground-lighter transition-colors hover:text-accent"
            >
              Back to LinearBits
            </a>
          </div>
        </div>
      </div>
    );
  }

  // "View as user" swaps the whole session, so the operator lands here as a
  // non-admin. Without this branch the console is a dead end — the only exit
  // would be signing out, which does not restore the admin session.
  if (impersonating) {
    return (
      <div className="grid h-full place-items-center overflow-y-auto bg-studio p-4 text-ink sm:p-8">
        <div className="w-full max-w-sm space-y-4 rounded-[var(--radius)] border border-border-warning bg-surface-100 p-6 text-center shadow-theme-md">
          <EyeIcon className="mx-auto h-8 w-8 text-warn" />
          <h1 className="heading-section text-ink">Viewing as another user</h1>
          <p className="text-sm text-foreground-light">
            This session is viewing the app as{' '}
            {/* The impersonated identity, which may legitimately be a guest —
                so this reads the raw session rather than the account-only view. */}
            <strong className="text-ink">
              {sessionProfile?.email ?? sessionProfile?.display_name ?? 'a user'}
            </strong>
            {impersonatorEmail ? (
              <>
                {' '}
                on behalf of <strong className="text-ink">{impersonatorEmail}</strong>
              </>
            ) : null}
            . Admin tools stay locked until you restore your own session.
          </p>
          {stopImpersonationError ? (
            <p role="alert" className="text-sm text-bad">
              {formatAuthError(stopImpersonationError)}
            </p>
          ) : null}
          <button
            tabIndex={stoppingImpersonation ? -1 : 0}
            type="button"
            disabled={stoppingImpersonation}
            aria-busy={stoppingImpersonation}
            onClick={() => {
              setStoppingImpersonation(true);
              setStopImpersonationError(null);
              void stopImpersonation()
                .then((res) => {
                  if (res.error) setStopImpersonationError(res.error);
                })
                .finally(() => setStoppingImpersonation(false));
            }}
            className={cn(GATE_PRIMARY_BTN_CLS, 'disabled:opacity-60')}
          >
            {stoppingImpersonation ? 'Restoring…' : 'Stop viewing as user'}
          </button>
          <a href={APP_PATH} className={GATE_SECONDARY_BTN_CLS}>
            Go to LinearBits
          </a>
        </div>
      </div>
    );
  }

  if (profile && !isAdmin) {
    return (
      <div className="grid h-full place-items-center overflow-y-auto bg-studio p-4 text-ink sm:p-8">
        <div className="w-full max-w-sm space-y-4 rounded-[var(--radius)] border border-border-default bg-surface-100 p-6 text-center shadow-theme-md">
          <ShieldOffIcon className="mx-auto h-8 w-8 text-warn" />
          <h1 className="heading-section text-ink">Access denied</h1>
          <p className="text-sm text-foreground-light">
            Signed in as{' '}
            <strong className="text-ink">{profile.email ?? profile.display_name}</strong> — this
            account does not have admin access.
          </p>
          <div className="flex flex-col gap-2">
            <a href={APP_PATH} className={GATE_SECONDARY_BTN_CLS}>
              Go to LinearBits
            </a>
            <button
              tabIndex={0}
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius)] border border-border-muted bg-surface-75 px-4 py-2 text-sm font-medium text-foreground-light transition-colors hover:bg-surface-200 hover:text-ink"
            >
              <LogOutIcon className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="grid h-full min-h-0 place-items-center overflow-y-auto bg-studio p-4 text-ink sm:p-8">
        <div className="w-full max-w-sm space-y-3">
          {authCallbackError === 'session-cookie-blocked' ||
          authCallbackError === 'session-expired' ? (
            <div className="rounded-[var(--radius)] border border-border-default bg-surface-75 px-3 py-2.5 text-center text-xs text-foreground-light">
              <p className="mb-2">
                {authCallbackError === 'session-expired'
                  ? 'Your admin session expired. Retry or sign in again.'
                  : 'Session cookie was blocked or expired. Retry after allowing cookies.'}
              </p>
              <button
                tabIndex={sessionRetrying ? -1 : 0}
                type="button"
                disabled={sessionRetrying}
                onClick={() => {
                  setSessionRetrying(true);
                  void refreshProfile().finally(() => setSessionRetrying(false));
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius)] border border-border-control bg-control px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-border-control-hover hover:bg-surface-200 disabled:opacity-60"
              >
                {sessionRetrying ? 'Retrying…' : 'Retry session'}
              </button>
            </div>
          ) : null}
          <AdminSignIn
            onSubmit={signInPassword}
            providersLoading={providersLoading}
            phoneEnabled={providers.phone.enabled}
            phoneChannels={providers.phone.channels}
            onStartPhoneOtp={startPhoneOtp}
            onVerifyPhoneOtp={verifyPhoneOtp}
            callbackError={authCallbackError}
            onClearCallbackError={clearAuthCallbackError}
          />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
