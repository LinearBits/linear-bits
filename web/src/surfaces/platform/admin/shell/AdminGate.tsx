import {
  ChevronDown,
  Eye,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Phone,
  Shield,
  ShieldOff,
} from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { formatAuthError } from '@/shell/auth/formatAuthError';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAuth, type PhoneAuthChannel } from './adminAuth';
import { configuredAdminIdentifier } from './adminEnv';
import { cn } from '@admin/lib/cn';

const PASSWORD_MAX_BYTES = 72;

function passwordWithinByteLimit(password: string): boolean {
  return new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES;
}

const APP_PATH = '/';
const RESET_PASSWORD_PATH = pagePath('reset-password');
const FALLBACK_FORM_ID = 'admin-signin-fallback';

function LoginForm({
  onSubmit,
  providersLoading,
  phoneEnabled,
  phoneChannels,
  onStartPhoneOtp,
  onVerifyPhoneOtp,
  callbackError,
  onClearCallbackError,
}: {
  onSubmit: (identifier: string, password: string) => Promise<{ error?: string }>;
  providersLoading: boolean;
  phoneEnabled: boolean;
  phoneChannels: PhoneAuthChannel[];
  onStartPhoneOtp: (
    phone: string,
    channel: PhoneAuthChannel,
  ) => Promise<{ challengeId?: string; expiresIn?: number; error?: string }>;
  onVerifyPhoneOtp: (challengeId: string, code: string) => Promise<{ error?: string }>;
  callbackError: string | null;
  onClearCallbackError: () => void;
}) {
  const configuredIdentifier = configuredAdminIdentifier();
  const [method, setMethod] = useState<'password' | 'phone'>('password');
  // The configured address is a convenience for the platform admin; teammates
  // can replace it with their own address.
  const [identifier, setIdentifier] = useState(configuredIdentifier);
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [channel, setChannel] = useState<PhoneAuthChannel>('sms');
  const [challenge, setChallenge] = useState<{ id: string; expiresIn: number } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const normalizedPhone = phone.trim().replace(/[\s().-]/g, '');
  const showMethodTabs = !providersLoading && phoneEnabled;
  const passwordTabRef = useRef<HTMLButtonElement>(null);
  const phoneTabRef = useRef<HTMLButtonElement>(null);

  const selectMethod = (next: 'password' | 'phone') => {
    setMethod(next);
    setChallenge(null);
    setError(null);
    onClearCallbackError();
  };

  const onMethodKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    let next: 'password' | 'phone' | null = null;
    if (event.key === 'Home') next = 'password';
    if (event.key === 'End') next = 'phone';
    if (
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown'
    ) {
      next = method === 'password' ? 'phone' : 'password';
    }
    if (!next) return;
    event.preventDefault();
    selectMethod(next);
    (next === 'password' ? passwordTabRef : phoneTabRef).current?.focus();
  };

  useEffect(() => {
    if (phoneChannels.includes(channel)) return;
    const first = phoneChannels[0];
    if (first) setChannel(first);
  }, [phoneChannels, channel]);

  const signInWithPassword = async (nextIdentifier: string, nextPassword: string) => {
    setSubmitting(true);
    setError(null);
    onClearCallbackError();
    try {
      if (!passwordWithinByteLimit(nextPassword)) {
        setError(formatAuthError('password must be at most 72 bytes'));
        return;
      }
      const result = await onSubmit(nextIdentifier.trim(), nextPassword);
      if (result.error) setError(formatAuthError(result.error));
    } finally {
      setSubmitting(false);
    }
  };

  const submit = async () => {
    if (method === 'password') {
      await signInWithPassword(identifier, password);
      return;
    }
    setSubmitting(true);
    setError(null);
    onClearCallbackError();
    try {
      if (!challenge) {
        if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
          setError('Enter a valid phone number with country code.');
          return;
        }
        const result = await onStartPhoneOtp(normalizedPhone, channel);
        if (result.error || !result.challengeId) {
          setError(formatAuthError(result.error ?? 'Unable to send a sign-in code.'));
          return;
        }
        setChallenge({ id: result.challengeId, expiresIn: result.expiresIn ?? 0 });
        setCode('');
        return;
      }
      if (!/^\d{4,10}$/.test(code)) {
        setError('Enter the verification code we sent.');
        return;
      }
      const result = await onVerifyPhoneOtp(challenge.id, code);
      if (result.error) setError(formatAuthError(result.error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      id={FALLBACK_FORM_ID}
      aria-label="Sign in with password or phone"
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {showMethodTabs ? (
        <div
          role="tablist"
          aria-label="Sign-in method"
          className="grid grid-cols-2 rounded-xl bg-panel2 p-1"
        >
          <button
            ref={passwordTabRef}
            type="button"
            role="tab"
            id="admin-signin-tab-password"
            aria-controls="admin-signin-panel-password"
            aria-selected={method === 'password'}
            tabIndex={method === 'password' ? 0 : -1}
            onClick={() => selectMethod('password')}
            onKeyDown={onMethodKeyDown}
            className={cn(
              'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold',
              method === 'password' ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3',
            )}
          >
            <Lock className="h-3.5 w-3.5" />
            Password
          </button>
          <button
            ref={phoneTabRef}
            type="button"
            role="tab"
            id="admin-signin-tab-phone"
            aria-controls="admin-signin-panel-phone"
            aria-selected={method === 'phone'}
            tabIndex={method === 'phone' ? 0 : -1}
            onClick={() => selectMethod('phone')}
            onKeyDown={onMethodKeyDown}
            className={cn(
              'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold',
              method === 'phone' ? 'bg-panel text-ink shadow-theme-sm' : 'text-ink3',
            )}
          >
            <Phone className="h-3.5 w-3.5" />
            Phone
          </button>
        </div>
      ) : null}

      {method === 'phone' && showMethodTabs ? (
        <div
          role="tabpanel"
          id="admin-signin-panel-phone"
          aria-labelledby="admin-signin-tab-phone"
          className="space-y-4"
        >
          {challenge ? (
            <>
              <p className="rounded-xl border border-edge bg-panel2 px-3 py-2 text-xs text-ink2">
                Code sent to <strong>{phone}</strong>
                {challenge.expiresIn > 0
                  ? ` · expires in ${Math.max(1, Math.ceil(challenge.expiresIn / 60))} min`
                  : ''}
              </p>
              <label className="block space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
                  Verification code
                </span>
                <span className="relative block">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                  <input
                    className="min-h-11 w-full rounded-lg border border-edge bg-panel2 py-2 pl-9 pr-3 text-sm outline-none focus:border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)]"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.replace(/\D/g, '').slice(0, 10))
                    }
                    maxLength={10}
                    required
                  />
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setChallenge(null);
                  setCode('');
                  setError(null);
                }}
                className="inline-flex min-h-11 items-center text-xs font-semibold text-accent hover:underline"
              >
                Change phone number
              </button>
            </>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
                  Phone number
                </span>
                <span className="relative block">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                  <input
                    className="min-h-11 w-full rounded-lg border border-edge bg-panel2 py-2 pl-9 pr-3 text-sm outline-none focus:border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)]"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+1 555 123 4567"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    maxLength={32}
                    required
                  />
                </span>
                <span className="block text-xs font-normal text-ink3">
                  Include your country code.
                </span>
              </label>
              {phoneChannels.length > 1 ? (
                <fieldset className="space-y-1">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-ink3">
                    Send code by
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {phoneChannels.map((item) => (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={channel === item}
                        onClick={() => setChannel(item)}
                        className={cn(
                          'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-semibold',
                          channel === item
                            ? 'border-accent bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent'
                            : 'border-edge text-ink3',
                        )}
                      >
                        {item === 'whatsapp' ? (
                          <MessageCircle className="h-3.5 w-3.5" />
                        ) : (
                          <Phone className="h-3.5 w-3.5" />
                        )}
                        {item === 'whatsapp' ? 'WhatsApp' : 'Text message'}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <div
          {...(showMethodTabs
            ? {
                role: 'tabpanel' as const,
                id: 'admin-signin-panel-password',
                'aria-labelledby': 'admin-signin-tab-password',
              }
            : {})}
          className="space-y-4"
        >
          <label className="block space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
              Email or username
            </span>
            <input
              className="min-h-11 w-full rounded-lg border border-edge bg-panel2 px-3 py-2 text-sm outline-none focus:border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)]"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
              Password
            </span>
            <input
              className="min-h-11 w-full rounded-lg border border-edge bg-panel2 px-3 py-2 text-sm outline-none focus:border-[color:color-mix(in_srgb,var(--accent)_60%,transparent)]"
              type="password"
              autoComplete="current-password"
              value={password}
              // Accepted whole and checked on submit. Dropping the keystrokes
              // here silently truncated a pasted passphrase, and made the
              // 72-byte error below unreachable — so an over-long password
              // failed as a generic bad-credentials message.
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
        </div>
      )}
      {error || callbackError ? (
        <p role="alert" className="text-sm text-bad">
          {error ?? formatAuthError(callbackError!)}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className={cn(
          'min-h-11 w-full rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast',
          submitting && 'opacity-60',
        )}
      >
        {submitting
          ? method === 'phone' && !challenge
            ? 'Sending code…'
            : 'Signing in…'
          : method === 'phone'
            ? challenge
              ? 'Verify and sign in'
              : 'Send code'
            : 'Sign in'}
      </button>
      {method === 'password' ? (
        <a
          href={RESET_PASSWORD_PATH}
          className="flex min-h-11 items-center justify-center rounded-lg text-center text-xs text-ink3 hover:text-accent"
        >
          Forgot password?
        </a>
      ) : null}
    </form>
  );
}

/**
 * The console's sign-in is LinearBits sign-in: the same panel, providers and
 * session as everywhere else in the app. The password and phone form stays as
 * a fallback so nothing an operator relies on today goes away.
 */
function AdminSignIn(props: Parameters<typeof LoginForm>[0]) {
  // A configured identity is a prefill for that form, so it opens with it.
  const [showFallback, setShowFallback] = useState(() => Boolean(configuredAdminIdentifier()));
  return (
    <div className="w-full max-w-sm space-y-4 rounded-xl border border-edge bg-panel p-5 shadow-theme">
      <div className="space-y-1 text-center">
        <Shield className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
        <h1 className="text-lg font-bold">LinearBits Admin</h1>
        <p className="text-sm text-ink3">
          Sign in with your LinearBits account. The console opens for accounts with admin access.
        </p>
      </div>
      <button
        type="button"
        onClick={() => openAuthDialog({ tab: 'login', source: 'admin' })}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        Sign in with LinearBits
      </button>
      <button
        type="button"
        aria-expanded={showFallback}
        aria-controls={showFallback ? FALLBACK_FORM_ID : undefined}
        onClick={() => setShowFallback((open) => !open)}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-edge px-4 py-2 text-xs font-semibold text-ink2 transition hover:text-ink"
      >
        Use password or phone
        <ChevronDown
          className={cn('h-3.5 w-3.5 transition-transform', showFallback && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {showFallback ? <LoginForm {...props} /> : null}
      <a
        href={APP_PATH}
        className="flex min-h-11 items-center justify-center rounded-lg text-center text-xs text-ink3 hover:text-accent"
      >
        Back to LinearBits
      </a>
    </div>
  );
}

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
      <div className="grid h-full place-items-center bg-bg text-ink">
        <Loader2 className="h-8 w-8 animate-spin text-accent" aria-label="Loading" />
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="grid h-full place-items-center bg-bg p-8 text-center text-ink">
        <div className="max-w-md space-y-3">
          <Shield className="mx-auto h-10 w-10 text-ink3" />
          <h1 className="text-xl font-bold">Backend unavailable</h1>
          <p className="text-sm text-ink3">
            Set <code className="text-ink2">VITE_API_SERVER_URL</code> and ensure the LinearBits API
            is running.
          </p>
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
      <div className="grid h-full place-items-center bg-bg p-8 text-center text-ink">
        <div className="max-w-md space-y-3">
          <ShieldOff className="mx-auto h-10 w-10 text-warn" />
          <h1 className="text-xl font-bold">Admin API unreachable</h1>
          <p className="text-sm text-ink3">
            The LinearBits API did not answer, so this console cannot tell whether you are signed
            in. Signing in again will not help until it is back.
          </p>
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={sessionRetrying}
              aria-busy={sessionRetrying}
              onClick={() => {
                setSessionRetrying(true);
                void refreshProfile().finally(() => setSessionRetrying(false));
              }}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast disabled:opacity-60"
            >
              {sessionRetrying ? 'Retrying…' : 'Retry connection'}
            </button>
            <a
              href={APP_PATH}
              className="inline-flex min-h-11 items-center rounded-lg text-xs text-ink3 hover:text-accent"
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
      <div className="grid h-full place-items-center overflow-y-auto bg-bg p-4 text-ink sm:p-8">
        <div className="w-full max-w-sm space-y-4 rounded-xl border border-[color:color-mix(in_srgb,var(--warn)_50%,transparent)] bg-panel p-5 text-center shadow-theme">
          <Eye className="mx-auto h-8 w-8 text-warn" />
          <h1 className="text-lg font-bold">Viewing as another user</h1>
          <p className="text-sm text-ink3">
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
            className="min-h-11 w-full rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast disabled:opacity-60"
          >
            {stoppingImpersonation ? 'Restoring…' : 'Stop viewing as user'}
          </button>
          <a
            href={APP_PATH}
            className="flex min-h-11 items-center justify-center rounded-xl border border-edge px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent"
          >
            Go to LinearBits
          </a>
        </div>
      </div>
    );
  }

  if (profile && !isAdmin) {
    return (
      <div className="grid h-full place-items-center overflow-y-auto bg-bg p-4 text-ink sm:p-8">
        <div className="w-full max-w-sm space-y-4 rounded-xl border border-edge bg-panel p-5 text-center shadow-theme">
          <ShieldOff className="mx-auto h-8 w-8 text-warn" />
          <h1 className="text-lg font-bold">Access denied</h1>
          <p className="text-sm text-ink3">
            Signed in as{' '}
            <strong className="text-ink">{profile.email ?? profile.display_name}</strong> — this
            account does not have admin access.
          </p>
          <div className="flex flex-col gap-2">
            <a
              href={APP_PATH}
              className="flex min-h-11 items-center justify-center rounded-xl border border-edge px-4 py-2 text-sm font-semibold text-ink2 transition hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent"
            >
              Go to LinearBits
            </a>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-panel2 px-4 py-2 text-sm font-semibold text-ink2 transition hover:text-ink"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="grid h-full min-h-0 place-items-center overflow-y-auto bg-bg p-4 text-ink sm:p-8">
        <div className="w-full max-w-sm space-y-3">
          {authCallbackError === 'session-cookie-blocked' ||
          authCallbackError === 'session-expired' ? (
            <div className="rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_60%,transparent)] px-3 py-2 text-center text-xs text-ink3">
              <p className="mb-2">
                {authCallbackError === 'session-expired'
                  ? 'Your admin session expired. Retry or sign in again.'
                  : 'Session cookie was blocked or expired. Retry after allowing cookies.'}
              </p>
              <button
                type="button"
                disabled={sessionRetrying}
                onClick={() => {
                  setSessionRetrying(true);
                  void refreshProfile().finally(() => setSessionRetrying(false));
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-edge bg-panel px-3 py-1.5 text-xs font-semibold text-ink2 hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent disabled:opacity-60"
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
