import {
  ChevronDownIcon,
  KeyRoundIcon,
  LockIcon,
  LogInIcon,
  MessageCircleIcon,
  PhoneIcon,
  ShieldIcon,
} from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { formatAuthError } from '@/shell/auth/formatAuthError';
import { pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@linearbits/shared/ui/cn';
import { type PhoneAuthChannel } from './adminAuth';
import { configuredAdminIdentifier } from '@/lib/adminAccess';

const passwordWithinByteLimit = (pw: string) => new TextEncoder().encode(pw).length <= 72;

export const APP_PATH = '/';
const RESET_PASSWORD_PATH = pagePath('reset-password');
const FALLBACK_FORM_ID = 'admin-signin-fallback';
const GATE_INPUT_CLS =
  'min-h-11 w-full rounded-[var(--radius)] border border-border-control bg-field py-2 text-sm text-ink outline-none transition placeholder:text-foreground-lighter hover:border-border-control-hover focus:border-brand focus:ring-2 focus:ring-brand/15';
export const GATE_PRIMARY_BTN_CLS =
  'min-h-11 w-full rounded-[var(--radius)] border border-border-brand bg-primary-solid px-4 py-2 text-sm font-medium text-primary-solid-foreground transition-colors hover:bg-primary-solid-hover';
export const GATE_SECONDARY_BTN_CLS =
  'flex min-h-11 items-center justify-center rounded-[var(--radius)] border border-border-control bg-control px-4 py-2 text-sm font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-200 hover:text-ink';
const GATE_TAB_CLS =
  'relative -mb-px inline-flex min-h-11 items-center justify-center gap-1.5 border-b-2 px-2 py-1.5 text-xs font-medium transition-colors';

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
          className="grid grid-cols-2 border-b border-border-default"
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
              GATE_TAB_CLS,
              method === 'password'
                ? 'border-brand text-ink'
                : 'border-transparent text-foreground-light hover:border-border-stronger hover:text-ink',
            )}
          >
            <LockIcon className="h-3.5 w-3.5" /> Password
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
              GATE_TAB_CLS,
              method === 'phone'
                ? 'border-brand text-ink'
                : 'border-transparent text-foreground-light hover:border-border-stronger hover:text-ink',
            )}
          >
            <PhoneIcon className="h-3.5 w-3.5" /> Phone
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
              <p className="rounded-[var(--radius)] border border-border-default bg-surface-75 px-3 py-2 text-xs text-foreground-light">
                Code sent to <strong className="text-ink">{phone}</strong>
                {challenge.expiresIn > 0
                  ? ` · expires in ${Math.max(1, Math.ceil(challenge.expiresIn / 60))} min`
                  : ''}
              </p>
              <label className="block space-y-1">
                <span className="heading-meta text-[11px] text-foreground-lighter">
                  Verification code
                </span>
                <span className="relative block">
                  <KeyRoundIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-lighter" />
                  <input
                    className={cn(GATE_INPUT_CLS, 'pl-9 pr-3')}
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
                tabIndex={0}
                type="button"
                onClick={() => {
                  setChallenge(null);
                  setCode('');
                  setError(null);
                }}
                className="inline-flex min-h-11 items-center text-xs font-medium text-accent hover:underline"
              >
                Change phone number
              </button>
            </>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="heading-meta text-[11px] text-foreground-lighter">
                  Phone number
                </span>
                <span className="relative block">
                  <PhoneIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-lighter" />
                  <input
                    className={cn(GATE_INPUT_CLS, 'pl-9 pr-3')}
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
                <span className="block text-xs font-normal text-foreground-lighter">
                  Include your country code.
                </span>
              </label>
              {phoneChannels.length > 1 ? (
                <fieldset className="space-y-1.5">
                  <legend className="heading-meta text-[11px] text-foreground-lighter">
                    Send code by
                  </legend>
                  <div className="grid grid-cols-2 gap-2">
                    {phoneChannels.map((item) => (
                      <button
                        tabIndex={0}
                        key={item}
                        type="button"
                        aria-pressed={channel === item}
                        onClick={() => setChannel(item)}
                        className={cn(
                          'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[var(--radius)] border px-2 py-1.5 text-xs font-medium transition-colors',
                          channel === item
                            ? 'border-border-brand bg-brand-200/30 text-accent'
                            : 'border-border-control bg-control text-foreground-light hover:border-border-control-hover hover:text-ink',
                        )}
                      >
                        {item === 'whatsapp' ? (
                          <MessageCircleIcon className="h-3.5 w-3.5" />
                        ) : (
                          <PhoneIcon className="h-3.5 w-3.5" />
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
            <span className="heading-meta text-[11px] text-foreground-lighter">
              Email or username
            </span>
            <input
              className={cn(GATE_INPUT_CLS, 'px-3')}
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label className="block space-y-1">
            <span className="heading-meta text-[11px] text-foreground-lighter">Password</span>
            <input
              className={cn(GATE_INPUT_CLS, 'px-3')}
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
        tabIndex={submitting ? -1 : 0}
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className={cn(GATE_PRIMARY_BTN_CLS, submitting && 'opacity-60')}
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
          className="flex min-h-11 items-center justify-center rounded-[var(--radius)] text-center text-xs text-foreground-lighter transition-colors hover:text-accent"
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
export function AdminSignIn(props: Parameters<typeof LoginForm>[0]) {
  // A configured identity is a prefill for that form, so it opens with it.
  const [showFallback, setShowFallback] = useState(() => Boolean(configuredAdminIdentifier()));
  return (
    <div className="w-full max-w-sm space-y-4 rounded-[var(--radius)] border border-border-default bg-surface-100 p-6 shadow-theme-md">
      <div className="space-y-1.5 text-center">
        <ShieldIcon className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
        <h1 className="heading-title text-ink">LinearBits Admin</h1>
        <p className="text-sm text-foreground-light">
          Sign in with your LinearBits account. The console opens for accounts with admin access.
        </p>
      </div>
      <button
        tabIndex={0}
        type="button"
        onClick={() => openAuthDialog({ tab: 'login', source: 'admin' })}
        className={cn(GATE_PRIMARY_BTN_CLS, 'inline-flex items-center justify-center gap-2')}
      >
        <LogInIcon className="h-4 w-4" aria-hidden="true" />
        Sign in with LinearBits
      </button>
      <button
        tabIndex={0}
        type="button"
        aria-expanded={showFallback}
        aria-controls={showFallback ? FALLBACK_FORM_ID : undefined}
        onClick={() => setShowFallback((open) => !open)}
        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-border-control bg-control px-4 py-2 text-xs font-medium text-foreground-light transition-colors hover:border-border-control-hover hover:bg-surface-200 hover:text-ink"
      >
        Use password or phone
        <ChevronDownIcon
          className={cn('h-3.5 w-3.5 transition-transform', showFallback && 'rotate-180')}
          aria-hidden="true"
        />
      </button>
      {showFallback ? <LoginForm {...props} /> : null}
      <a
        href={APP_PATH}
        className="flex min-h-11 items-center justify-center rounded-[var(--radius)] text-center text-xs text-foreground-lighter transition-colors hover:text-accent"
      >
        Back to LinearBits
      </a>
    </div>
  );
}
