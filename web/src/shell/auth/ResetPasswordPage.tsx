import { useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  Loader2Icon,
  LockIcon,
  MailIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import {
  getAppBasePath,
  pathnameRest,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuth } from '@/platform/session/authContext';
import { AccountRouteFrame } from './AccountRouteFrame';
import { EMAIL_RE } from './authValidation';
import { formatAuthError } from './formatAuthError';
import { PASSWORD_MAX_BYTES, passwordBytes, passwordStrength } from './passwordRules';
import { authStrings as s } from './strings';

/** Read without side effects so React's development double-initialization retains the token. */
function readResetToken(): string {
  if (typeof location === 'undefined') return '';
  if (pathnameRest(location.pathname) !== 'reset-password') return '';
  const params = new URLSearchParams(location.search);
  return params.get('token')?.trim() ?? '';
}

/** Remove the credential from browser-visible history after React captures it in memory. */
function removeResetTokenFromUrl(): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  if (pathnameRest(location.pathname) !== 'reset-password') return;
  const params = new URLSearchParams(location.search);
  if (!params.has('token')) return;
  params.delete('token');
  const query = params.toString();
  replaceAppUrl(`${getAppBasePath()}/reset-password${query ? `?${query}` : ''}${location.hash}`);
}

function useResetToken(): [string, () => void, boolean] {
  const [token, setToken] = useState(readResetToken);
  const [routeActive, setRouteActive] = useState(
    () => typeof location !== 'undefined' && pathnameRest(location.pathname) === 'reset-password',
  );
  useEffect(() => {
    removeResetTokenFromUrl();
    const sync = () => {
      const active = pathnameRest(location.pathname) === 'reset-password';
      setRouteActive(active);
      if (!active) {
        setToken('');
        return;
      }
      const next = readResetToken();
      if (!next) return;
      setToken(next);
      removeResetTokenFromUrl();
    };
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);
  return [token, () => setToken(''), routeActive];
}

export function ResetPasswordPage() {
  const { resetPassword, forgotPassword } = useAuth();
  const { goHome } = useWorkspaceNavigation();
  useDocumentTitle('Reset password · LinearBits');
  const [token, clearToken, routeActive] = useResetToken();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The one error whose remedy is a NEW link rather than a corrected input.
  const linkExpired = /invalid or expired/i.test(error ?? '');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const requestIdRef = useRef(0);
  const passwordId = useId();
  const confirmId = useId();
  const emailId = useId();
  const confirmHintId = useId();
  const passwordHintId = useId();
  // The submit button is disabled until the passwords match, so `onReset`'s
  // mismatch guard could never render its message — the user just saw a dead
  // button with no reason. Say it inline, as they type.
  const confirmMismatch = confirm.length > 0 && password !== confirm;
  const strength = passwordStrength(password);
  const passwordTooLong = passwordBytes(password) > PASSWORD_MAX_BYTES;
  const canSubmitReset =
    !busy && Boolean(token) && password.length >= 8 && !passwordTooLong && password === confirm;
  const canSubmitForgot = !busy && email.trim().length > 0 && EMAIL_RE.test(email.trim());

  useEffect(() => {
    requestIdRef.current += 1;
    setPassword('');
    setConfirm('');
    setEmail('');
    setShowPassword(false);
    setError(null);
    setBusy(false);
    setDone(false);
    setForgotSent(false);
  }, [routeActive, token]);

  const submitAuthRequest = async (
    request: () => Promise<{ error?: string }>,
    onSuccess: () => void,
  ) => {
    const requestId = ++requestIdRef.current;
    setBusy(true);
    try {
      const result = await request();
      if (requestId !== requestIdRef.current) return;
      if (result.error) setError(formatAuthError(result.error));
      else onSuccess();
    } catch (error) {
      if (requestId === requestIdRef.current) {
        setError(formatAuthError(error instanceof Error ? error.message : 'server_error'));
      }
    } finally {
      if (requestId === requestIdRef.current) setBusy(false);
    }
  };

  const onReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) {
      setError(s.resetInvalidLink);
      return;
    }
    if (password.length < 8) {
      setError(s.resetPasswordTooShort);
      return;
    }
    if (passwordBytes(password) > PASSWORD_MAX_BYTES) {
      setError(s.passwordTooLong);
      return;
    }
    if (password !== confirm) {
      setError(s.resetPasswordMismatch);
      return;
    }
    await submitAuthRequest(
      () => resetPassword(token, password),
      () => setDone(true),
    );
  };

  const onForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!EMAIL_RE.test(email.trim())) {
      setError(s.invalidEmail);
      return;
    }
    await submitAuthRequest(
      () => forgotPassword(email.trim()),
      () => setForgotSent(true),
    );
  };

  return (
    <AccountRouteFrame>
      {!token ? (
        forgotSent ? (
          <div className="space-y-3 text-center">
            <div role="status" className="space-y-3">
              <h1 className="text-lg font-bold">{s.forgotSentTitle}</h1>
              <p className="text-sm text-ink3">{s.forgotSentBody}</p>
            </div>
            <button
              tabIndex={0}
              type="button"
              className="inline-flex min-h-11 items-center justify-center rounded-md px-3 text-sm font-semibold text-accent hover:underline"
              onClick={goHome}
            >
              {s.backToApp}
            </button>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={(e) => void onForgot(e)}>
            <div className="space-y-1 text-center">
              <h1 className="text-lg font-bold">{s.forgotTitle}</h1>
              <p className="text-sm text-ink3">{s.forgotSubtitle}</p>
            </div>
            <label className="block space-y-1" htmlFor={emailId}>
              <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
                {s.email}
              </span>
              <div className="relative">
                <MailIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
                <input
                  id={emailId}
                  type="email"
                  className="w-full rounded-xl border border-edge bg-panel2 py-2.5 pl-9 pr-3 text-base outline-none sm:text-sm focus:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/40"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            </label>
            {error ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-bad/35 bg-badbg px-3 py-2.5 text-sm text-bad"
              >
                <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </p>
            ) : null}
            <button
              tabIndex={!canSubmitForgot ? -1 : 0}
              type="submit"
              disabled={!canSubmitForgot}
              className={cn(
                'inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-accent px-3 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]',
                'disabled:opacity-45',
              )}
            >
              {busy ? (
                <>
                  <Loader2Icon className="h-4 w-4 animate-spin" />
                  {s.sendingResetLink}
                </>
              ) : (
                <>
                  {s.sendResetLink}
                  <ArrowRightIcon className="h-4 w-4" />
                </>
              )}
            </button>
            <button
              tabIndex={0}
              type="button"
              className="inline-flex min-h-11 w-full items-center justify-center rounded-md px-3 text-center text-xs font-semibold text-ink3 hover:text-accent"
              onClick={goHome}
            >
              {s.backToApp}
            </button>
          </form>
        )
      ) : done ? (
        <div className="space-y-3 text-center">
          <div role="status" className="space-y-3">
            <h1 className="text-lg font-bold">{s.resetSuccessTitle}</h1>
            <p className="text-sm text-ink3">{s.resetSuccessBody}</p>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-accent px-3 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]"
            onClick={goHome}
          >
            {s.backToApp}
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => void onReset(e)}>
          <div className="space-y-1 text-center">
            <h1 className="text-lg font-bold">{s.resetTitle}</h1>
            <p className="text-sm text-ink3">{s.resetSubtitle}</p>
          </div>
          <label className="block space-y-1" htmlFor={passwordId}>
            <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
              {s.newPassword}
            </span>
            <div className="relative">
              <LockIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3" />
              <input
                id={passwordId}
                type={showPassword ? 'text' : 'password'}
                className="w-full rounded-xl border border-edge bg-panel2 py-2.5 pl-9 pr-12 text-base outline-none sm:text-sm focus:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/40"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={72}
                aria-invalid={passwordTooLong || undefined}
                aria-describedby={passwordTooLong || strength ? passwordHintId : undefined}
              />
              <button
                tabIndex={0}
                type="button"
                className="absolute end-0 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-ink3 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? s.hidePassword : s.showPassword}
              >
                {showPassword ? (
                  <EyeOffIcon className="h-4 w-4" />
                ) : (
                  <EyeIcon className="h-4 w-4" />
                )}
              </button>
            </div>
            {passwordTooLong ? (
              <p id={passwordHintId} className="text-xs text-bad">
                {s.passwordTooLong}
              </p>
            ) : strength ? (
              <p id={passwordHintId} className="text-xs text-ink3">
                {s.passwordStrength[strength]}
              </p>
            ) : null}
          </label>
          <label className="block space-y-1" htmlFor={confirmId}>
            <span className="text-xs font-semibold uppercase tracking-wide text-ink3">
              {s.confirmPassword}
            </span>
            <input
              id={confirmId}
              type={showPassword ? 'text' : 'password'}
              className="w-full rounded-xl border border-edge bg-panel2 px-3 py-2.5 text-base outline-none sm:text-sm focus:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/40"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={72}
              aria-invalid={confirmMismatch || undefined}
              aria-describedby={confirmMismatch ? confirmHintId : undefined}
            />
            {confirmMismatch ? (
              <p id={confirmHintId} className="text-xs text-bad">
                {s.resetPasswordMismatch}
              </p>
            ) : null}
          </label>
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-bad/35 bg-badbg px-3 py-2.5 text-sm text-bad"
            >
              <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {error}
                {/* The copy says "Request a new one" and this screen had
                  no such control — the request form only renders when
                  there is NO token, and the expired one is still in
                  hand. Give the sentence something to point at. */}
                {linkExpired ? (
                  <>
                    {' '}
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={clearToken}
                      className="font-semibold underline underline-offset-2"
                    >
                      Request a new link
                    </button>
                  </>
                ) : null}
              </span>
            </div>
          ) : null}
          <button
            tabIndex={!canSubmitReset ? -1 : 0}
            type="submit"
            disabled={!canSubmitReset}
            className={cn(
              'inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-accent px-3 py-2.5 text-sm font-semibold text-[var(--accent-contrast)]',
              'disabled:opacity-45',
            )}
          >
            {busy ? (
              <>
                <Loader2Icon className="h-4 w-4 animate-spin" />
                {s.resettingPassword}
              </>
            ) : (
              <>
                {s.resetPasswordCta}
                <ArrowRightIcon className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      )}
    </AccountRouteFrame>
  );
}
