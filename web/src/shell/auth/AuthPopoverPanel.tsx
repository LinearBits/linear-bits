import { useEffect, useId, useRef } from 'react';
import {
  AlertCircleIcon,
  ArrowRightIcon,
  AtSignIcon,
  ChevronDownIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  Loader2Icon,
  LockIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  UserIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { BrandLogo } from '@/shell/BrandLogo';
import { LEGAL_PAGES, legalPageHref } from '@/surfaces/marketing/legal/legalPages';
import { authStrings as s } from './strings';
import { OTP_RE } from './authValidation';
import type { AuthPopoverFormState } from './authFormState';
import { GoogleMark } from './components/GoogleMark';
import { GitHubMark } from './components/GitHubMark';
import { AuthField } from './components/AuthField';
import { AuthTabList, LoginMethodList, PasswordStrengthMeter } from './components/AuthControls';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

import './auth-popover.css';

export type AuthPopoverPanelProps = AuthPopoverFormState;

export function AuthPopoverPanel({
  ids,
  layout,
  tab,
  loginMethod,
  credentials,
  phoneOtp,
  ui,
  validation,
  providers: providersState,
  actions,
}: AuthPopoverPanelProps) {
  const { panelRef, useAnchoredPopover, useSheetLayout, anchoredStyle } = layout;
  const { titleId, emailId, nameId, usernameId, passwordId, phoneId, otpId, errorId } = ids;
  const {
    credential,
    setCredential,
    password,
    setPassword,
    displayName,
    setDisplayName,
    username,
    setUsername,
    acceptTerms,
    setAcceptTerms,
  } = credentials;
  const termsId = `${usernameId}-terms`;
  const {
    phone,
    setPhone,
    phoneChannel,
    setPhoneChannel,
    otpCode,
    setOtpCode,
    otpChallenge,
    setOtpChallenge,
  } = phoneOtp;
  const {
    showPassword,
    setShowPassword,
    setCredentialTouched,
    setUsernameTouched,
    error,
    setError,
    shakeError,
    busy,
    forgotSent,
    moreOpen,
    setMoreOpen,
  } = ui;
  const moreId = useId();
  const { providersLoading, providersError, providers } = providersState;
  // Treated as open while the providers call is in flight so the tabs do not
  // flicker. Optional-chained: the four apps share this shape and an older or
  // partial /api/auth/providers payload (or a test double) can omit `signup`
  // entirely, which must degrade to "open" rather than crash the dialog.
  const signupsOn = useFeatureFlag('signups');
  const signupOpen = signupsOn && (providersLoading || providers.signup?.enabled !== false);
  const { credentialInvalid, usernameInvalid, requiresEmail, strength, canSubmit } = validation;
  const {
    onOpenChange,
    switchTab,
    switchLoginMethod,
    continueWithGoogle,
    continueWithGitHub,
    continueWithWallet,
    submit,
  } = actions;
  const otpTimerRef = useRef<number | null>(null);
  const clearOtpTimer = () => {
    if (otpTimerRef.current === null) return;
    window.clearTimeout(otpTimerRef.current);
    otpTimerRef.current = null;
  };
  useEffect(() => clearOtpTimer, []);
  useEffect(clearOtpTimer, [tab, loginMethod, otpChallenge]);
  // Google leads. While the providers call is in flight it is assumed on (and
  // disabled) so the dialog does not open on the full form and then fold it.
  const googleLeads = tab !== 'forgot' && (providersLoading || providers.google.enabled);
  // Everything else — GitHub, wallet, email/password, phone — sits behind one
  // disclosure. With no Google button there is nothing to fold it under.
  const moreShown = !googleLeads || moreOpen;
  const githubOn = !providersLoading && providers.github.enabled;
  const walletOn = tab === 'login' && !providersLoading && providers.wallet.enabled;
  const errorNode = error ? (
    <p
      id={errorId}
      role="alert"
      aria-live="assertive"
      className={cn(
        'auth-popover-error flex items-start gap-2 rounded-xl border border-bad/35 bg-badbg px-3 py-2.5 text-[0.8125rem] text-bad',
        shakeError && 'animate-[shake_0.45s_ease-in-out]',
      )}
    >
      <AlertCircleIcon className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{error}</span>
    </p>
  ) : null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      {...(error ? { 'aria-describedby': errorId } : {})}
      style={useAnchoredPopover && anchoredStyle ? anchoredStyle : undefined}
      data-analytics-sensitive="true"
      className={cn(
        'auth-popover-panel ph-no-capture relative flex flex-col max-h-[calc(100dvh-1rem)] w-full max-w-[22rem] overflow-hidden border border-border-overlay bg-overlay shadow-theme-xl',
        useAnchoredPopover
          ? cn(
              'fixed z-[var(--z-auth)] animate-auth-popover-in rounded-lg',
              !anchoredStyle && 'invisible',
            )
          : cn(
              'animate-auth-in',
              useSheetLayout
                ? 'auth-popover-panel--sheet max-w-none rounded-t-xl [padding-bottom:max(1rem,env(safe-area-inset-bottom))] sm:max-w-[22rem] sm:rounded-lg'
                : 'rounded-lg',
            ),
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="auth-popover-panel__inner relative min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5">
        <button
          tabIndex={0}
          type="button"
          onClick={() => onOpenChange(false)}
          className="auth-popover-panel__close absolute end-2 top-2 grid h-9 w-9 place-items-center rounded-lg text-ink3 transition-colors hover:bg-panel2 hover:text-ink"
          aria-label={s.close}
        >
          <XIcon className="h-3.5 w-3.5" />
        </button>

        <div className="auth-popover-panel__hero mb-4 flex flex-col items-start text-start">
          <BrandLogo className="auth-popover-panel__brand h-8 w-8" />
          <h2
            id={titleId}
            className="auth-popover-panel__title mt-3 text-lg font-semibold leading-snug tracking-tight text-ink"
          >
            {tab === 'forgot'
              ? forgotSent
                ? s.forgotSentTitle
                : s.forgotTitle
              : tab === 'login'
                ? s.welcomeBack
                : s.createAccount}
          </h2>
          <p className="auth-popover-panel__subtitle mt-1 text-[0.8125rem] leading-normal text-ink2">
            {tab === 'forgot'
              ? forgotSent
                ? s.forgotSentBody
                : s.forgotSubtitle
              : tab === 'login'
                ? s.loginSubtitle
                : s.signupSubtitle}
          </p>
        </div>

        {tab === 'login' && !signupsOn ? (
          <p
            className="auth-popover-panel__notice mb-3 rounded-md border border-border-default bg-surface-75 px-3 py-2 text-center text-xs text-foreground-light"
            data-testid="auth-signups-paused-notice"
            role="note"
          >
            {s.signupsPaused}
          </p>
        ) : null}
        {tab !== 'forgot' && providersError ? (
          <p
            className="auth-popover-panel__notice mb-3 rounded-md border border-border-default bg-surface-75 px-3 py-2 text-center text-xs text-foreground-light"
            data-testid="auth-providers-error-notice"
            role="note"
          >
            {s.providersUnavailable}
          </p>
        ) : null}

        {googleLeads ? (
          <div className="auth-google-lead flex flex-col gap-2">
            <button
              type="button"
              // aria-disabled, not disabled, while providers load: a disabled
              // button cannot take the dialog's initial focus.
              onClick={providersLoading ? undefined : continueWithGoogle}
              aria-disabled={providersLoading || undefined}
              aria-busy={providersLoading || undefined}
              tabIndex={0}
              {...(moreShown ? {} : { 'data-auth-autofocus': '' })}
              className="auth-google-button inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2.5 rounded-md border border-border-control bg-control px-4 text-[0.875rem] font-semibold text-ink shadow-theme-sm transition hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.99] aria-disabled:cursor-wait aria-disabled:opacity-70"
            >
              {providersLoading ? (
                <Loader2Icon
                  className="h-[1.125rem] w-[1.125rem] shrink-0 animate-spin"
                  aria-hidden
                />
              ) : (
                <GoogleMark className="h-[1.125rem] w-[1.125rem] shrink-0" />
              )}
              {s.continueWithGoogle}
            </button>
            <p className="text-center text-[length:var(--fs-2xs)] leading-snug text-ink3">
              {s.continueLegalPrefix}{' '}
              <a
                href={legalPageHref('terms')}
                className="auth-popover-link font-semibold underline underline-offset-2"
              >
                {LEGAL_PAGES.terms.label}
              </a>{' '}
              {s.signupLegalJoin}{' '}
              <a
                href={legalPageHref('privacy')}
                className="auth-popover-link font-semibold underline underline-offset-2"
              >
                {LEGAL_PAGES.privacy.label}
              </a>
              .
            </p>
            {!moreShown ? errorNode : null}
            <button
              type="button"
              aria-expanded={moreOpen}
              // Only while the region exists; a dangling id is an ARIA error.
              tabIndex={0}
              {...(moreOpen ? { 'aria-controls': moreId } : {})}
              data-testid="auth-more-options"
              onClick={() => setMoreOpen(!moreOpen)}
              className="auth-more-toggle mt-0.5 inline-flex items-center justify-center gap-1 self-center rounded-md px-3 py-1 text-xs font-semibold text-ink3 transition hover:bg-panel2 hover:text-ink"
            >
              {moreOpen ? s.fewerOptions : s.moreOptions}
              <ChevronDownIcon
                aria-hidden
                className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-180')}
              />
            </button>
          </div>
        ) : null}

        {moreShown ? (
          <div
            id={moreId}
            className={cn(
              'auth-more-options',
              googleLeads && 'mt-2 border-t border-border-default pt-3',
            )}
          >
            {tab !== 'forgot' && (githubOn || walletOn) ? (
              <div className="mb-2.5 flex flex-col gap-1.5">
                {githubOn ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={continueWithGitHub}
                    className="auth-provider-button inline-flex min-h-[2.25rem] w-full items-center justify-center gap-2 rounded-md border border-border-control bg-control px-4 text-[0.8125rem] font-semibold text-ink transition hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.99]"
                  >
                    <GitHubMark className="h-4 w-4 shrink-0" />
                    {s.continueWithGitHub}
                  </button>
                ) : null}
                {walletOn ? (
                  <button
                    tabIndex={busy ? -1 : 0}
                    type="button"
                    onClick={() => void continueWithWallet()}
                    disabled={busy}
                    className="auth-provider-button inline-flex min-h-[2.25rem] w-full items-center justify-center gap-2 rounded-md border border-border-control bg-control px-4 text-[0.8125rem] font-semibold text-ink transition hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.99] disabled:opacity-60"
                  >
                    <span
                      aria-hidden
                      className="grid h-4 w-4 place-items-center rounded-md bg-ink/90 text-[0.5625rem] font-bold text-canvas"
                    >
                      Ξ
                    </span>
                    {s.continueWithWallet}
                  </button>
                ) : null}
              </div>
            ) : null}

            {tab !== 'forgot' && signupOpen ? <AuthTabList tab={tab} onSwitch={switchTab} /> : null}

            {tab === 'login' && !providersLoading && providers.phone.enabled ? (
              <LoginMethodList method={loginMethod} onSwitch={switchLoginMethod} />
            ) : null}

            {tab === 'forgot' && forgotSent ? (
              <button
                tabIndex={0}
                type="button"
                className="mt-1 inline-flex min-h-[2.5rem] w-full items-center justify-center gap-1.5 rounded-md border border-edge bg-panel2 px-4 text-[0.8125rem] font-semibold text-ink2 transition hover:border-accent/40 hover:text-accent"
                onClick={() => switchTab('login')}
              >
                {s.backToSignIn}
              </button>
            ) : (
              <form
                noValidate
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                {tab === 'login' && loginMethod === 'phone' ? (
                  otpChallenge ? (
                    <>
                      <div className="rounded-xl border border-accent/20 bg-accent/5 px-3 py-2 text-xs leading-relaxed text-ink2">
                        {s.codeSentTo} <span className="font-semibold text-ink">{phone}</span>{' '}
                        {s.viaChannel[phoneChannel]}.
                        {otpChallenge.expiresIn > 0 ? (
                          <span className="text-ink3">
                            {' '}
                            {s.codeExpires(Math.max(1, Math.ceil(otpChallenge.expiresIn / 60)))}
                          </span>
                        ) : null}
                      </div>
                      <AuthField
                        id={otpId}
                        label={s.verificationCode}
                        type="text"
                        inputMode="numeric"
                        value={otpCode}
                        onChange={(value) => {
                          const clean = value.replace(/\D/g, '').slice(0, 10);
                          setOtpCode(clean);
                          clearOtpTimer();
                          if (clean.length === 6 && OTP_RE.test(clean)) {
                            otpTimerRef.current = window.setTimeout(() => {
                              otpTimerRef.current = null;
                              void submit();
                            }, 50);
                          }
                        }}
                        placeholder={s.codePlaceholder}
                        autoComplete="one-time-code"
                        maxLength={10}
                        required
                        leading={<KeyRoundIcon className="h-4 w-4" />}
                      />
                      <button
                        tabIndex={0}
                        type="button"
                        className="auth-popover-link -mt-1 self-end text-xs font-semibold underline-offset-2 hover:underline"
                        onClick={() => {
                          clearOtpTimer();
                          setOtpChallenge(null);
                          setOtpCode('');
                          setError(null);
                        }}
                      >
                        {s.changePhone}
                      </button>
                    </>
                  ) : (
                    <>
                      <AuthField
                        id={phoneId}
                        label={s.phoneNumber}
                        type="tel"
                        inputMode="tel"
                        value={phone}
                        onChange={setPhone}
                        placeholder={s.phonePlaceholder}
                        autoComplete="tel"
                        maxLength={32}
                        required
                        leading={<PhoneIcon className="h-4 w-4" />}
                        footer={<p className="mt-1 text-[0.6875rem] text-ink3">{s.phoneHint}</p>}
                      />
                      {providers.phone.channels.length > 1 ? (
                        <fieldset className="flex flex-col gap-1">
                          <legend className="auth-field__label text-xs font-medium text-ink2">
                            {s.sendCodeBy}
                          </legend>
                          <div className="grid grid-cols-2 gap-1.5">
                            {providers.phone.channels.map((channel) => (
                              <button
                                tabIndex={0}
                                key={channel}
                                type="button"
                                aria-pressed={phoneChannel === channel}
                                onClick={() => setPhoneChannel(channel)}
                                className={cn(
                                  'inline-flex min-h-[2.25rem] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition',
                                  phoneChannel === channel
                                    ? 'border-accent/50 bg-accent/10 text-accent'
                                    : 'border-edge bg-panel text-ink3 hover:text-ink',
                                )}
                              >
                                {channel === 'whatsapp' ? (
                                  <MessageCircleIcon className="h-3.5 w-3.5" />
                                ) : (
                                  <PhoneIcon className="h-3.5 w-3.5" />
                                )}
                                {s.channel[channel]}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                      ) : null}
                    </>
                  )
                ) : (
                  <>
                    {tab === 'signup' ? (
                      <div className="grid grid-cols-1 gap-2 min-[421px]:grid-cols-2">
                        <AuthField
                          id={nameId}
                          label={s.displayName}
                          value={displayName}
                          onChange={setDisplayName}
                          placeholder={s.namePlaceholder}
                          autoComplete="name"
                          required
                          leading={<UserIcon className="h-4 w-4" />}
                        />
                        <AuthField
                          id={usernameId}
                          label={s.usernameOptional}
                          value={username}
                          onChange={(value) => {
                            setUsername(value);
                            setUsernameTouched(value.trim().length > 0);
                          }}
                          placeholder={s.usernamePlaceholder}
                          autoComplete="username"
                          maxLength={30}
                          invalid={usernameInvalid}
                          {...(usernameInvalid ? { error: s.invalidUsername } : {})}
                          leading={<AtSignIcon className="h-4 w-4" />}
                        />
                      </div>
                    ) : null}

                    <AuthField
                      id={emailId}
                      label={tab === 'login' ? s.emailOrUsername : s.email}
                      type={tab === 'login' ? 'text' : 'email'}
                      value={credential}
                      onChange={(value) => {
                        setCredential(value);
                        setCredentialTouched(value.trim().length > 0);
                      }}
                      placeholder={tab === 'login' ? s.identifierPlaceholder : s.emailPlaceholder}
                      autoComplete={tab === 'login' ? 'username' : 'email'}
                      maxLength={254}
                      required
                      invalid={credentialInvalid}
                      {...(credentialInvalid
                        ? { error: requiresEmail ? s.invalidEmail : s.identifierRequired }
                        : {})}
                      leading={
                        tab === 'login' ? (
                          <AtSignIcon className="h-4 w-4" />
                        ) : (
                          <MailIcon className="h-4 w-4" />
                        )
                      }
                    />

                    {tab !== 'forgot' ? (
                      <AuthField
                        id={passwordId}
                        label={s.password}
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={setPassword}
                        placeholder={
                          tab === 'signup'
                            ? s.passwordSignupPlaceholder
                            : s.passwordLoginPlaceholder
                        }
                        autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                        maxLength={72}
                        required
                        leading={<LockIcon className="h-4 w-4" />}
                        trailing={
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => setShowPassword((v) => !v)}
                            className="auth-field__reveal grid h-8 w-8 place-items-center rounded-lg text-ink3 transition-colors hover:bg-panel2 hover:text-ink"
                            aria-label={showPassword ? s.hidePassword : s.showPassword}
                          >
                            {showPassword ? (
                              <EyeOffIcon className="h-4 w-4" />
                            ) : (
                              <EyeIcon className="h-4 w-4" />
                            )}
                          </button>
                        }
                        footer={
                          tab === 'signup' && strength ? (
                            <PasswordStrengthMeter strength={strength} />
                          ) : null
                        }
                      />
                    ) : null}
                  </>
                )}

                {tab === 'login' && loginMethod === 'password' ? (
                  <div className="-mt-1 flex justify-end">
                    <button
                      tabIndex={0}
                      type="button"
                      className="auth-popover-link text-xs font-semibold underline-offset-2 hover:underline"
                      onClick={() => switchTab('forgot')}
                    >
                      {s.forgotPassword}
                    </button>
                  </div>
                ) : null}

                {moreShown ? errorNode : null}

                {tab === 'signup' && setAcceptTerms ? (
                  // A recorded acceptance (migration 288) needs an act, not a footnote:
                  // the submit stays disabled until this is ticked, and the API
                  // refuses a sign-up without it.
                  <label
                    htmlFor={termsId}
                    className="mt-2.5 flex items-start gap-2 text-[length:var(--fs-2xs)] leading-snug text-ink3"
                  >
                    <input
                      id={termsId}
                      type="checkbox"
                      name="accept_terms"
                      required
                      checked={acceptTerms === true}
                      onChange={(event) => setAcceptTerms(event.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
                    />
                    <span>
                      {s.acceptTermsPrefix}{' '}
                      <a
                        href={legalPageHref('terms')}
                        className="auth-popover-link font-semibold underline underline-offset-2"
                      >
                        {LEGAL_PAGES.terms.label}
                      </a>{' '}
                      {s.signupLegalJoin}{' '}
                      <a
                        href={legalPageHref('privacy')}
                        className="auth-popover-link font-semibold underline underline-offset-2"
                      >
                        {LEGAL_PAGES.privacy.label}
                      </a>
                      .
                    </span>
                  </label>
                ) : null}

                <button
                  tabIndex={!canSubmit ? -1 : 0}
                  type="submit"
                  disabled={!canSubmit}
                  className={cn(
                    'auth-popover-submit mt-1 inline-flex min-h-[2.375rem] w-full items-center justify-center gap-1.5 rounded-md border border-border-brand bg-primary-solid px-4 text-[0.8125rem] font-semibold text-primary-solid-foreground shadow-theme-sm',
                    'transition-colors hover:bg-primary-solid-hover disabled:pointer-events-none',
                    // Busy keeps full strength behind its spinner; an incomplete form reads as unavailable.
                    busy ? 'disabled:opacity-100' : 'disabled:opacity-50 disabled:shadow-none',
                  )}
                >
                  {busy ? (
                    <>
                      <Loader2Icon className="h-4 w-4 animate-spin" />
                      {tab === 'forgot'
                        ? s.sendingResetLink
                        : tab === 'login' && loginMethod === 'phone'
                          ? otpChallenge
                            ? s.verifyingCode
                            : s.sendingCode
                          : tab === 'login'
                            ? s.signingIn
                            : s.creatingAccount}
                    </>
                  ) : (
                    <>
                      {tab === 'forgot'
                        ? s.sendResetLink
                        : tab === 'login' && loginMethod === 'phone'
                          ? otpChallenge
                            ? s.verifyAndSignIn
                            : s.sendCode
                          : tab === 'login'
                            ? s.logIn
                            : s.createAccountCta}
                      <ArrowRightIcon className="h-4 w-4 opacity-90" />
                    </>
                  )}
                </button>
              </form>
            )}

            {tab === 'forgot' && !forgotSent ? (
              <div className="auth-popover-switch mt-2.5 border-t border-border-default pt-2.5 text-center">
                <button
                  tabIndex={0}
                  type="button"
                  className="auth-popover-link text-xs font-semibold underline-offset-2 transition-colors hover:underline"
                  onClick={() => switchTab('login')}
                >
                  {s.backToSignIn}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
