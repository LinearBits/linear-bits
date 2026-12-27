import { useEffect, useId, useState, type FormEvent } from 'react';
import { KeyRoundIcon, MessageCircleIcon, PhoneIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { formatAuthError } from '../formatAuthError';
import { authStrings as s } from '../strings';
import { useAuth, type PhoneAuthChannel } from '@/platform/session/authContext';
import { OTP_RE, PHONE_RE } from '../authValidation';
import { AuthField } from './AuthField';
import { GoogleMark } from './GoogleMark';
import { GitHubMark } from './GitHubMark';

/**
 * The "connect another sign-in method" block of the account menu.
 *
 * Split out of AuthUserMenu because it is the only stateful region of that
 * panel — an OTP challenge, its channel choice, and four failure paths — and
 * inlining it left the menu's own structure buried under three hundred lines
 * of form.
 */
export function ConnectAccounts({
  onError,
  onDone,
  hideHeading = false,
}: {
  /** Surfaces a failure in the menu's single alert region. */
  onError: (message: string | null) => void;
  /** A provider redirect is leaving: close the menu behind it. */
  onDone: () => void;
  /** When nested under a submenu the parent already names this block. */
  hideHeading?: boolean;
}) {
  const {
    impersonating,
    providers,
    startGoogleSignIn,
    startGitHubSignIn,
    startPhoneOtp,
    verifyPhoneOtp,
  } = useAuth();
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [phoneChannel, setPhoneChannel] = useState<PhoneAuthChannel>('sms');
  const [otpCode, setOtpCode] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<{ id: string; expiresIn: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const phoneId = useId();
  const otpId = useId();

  useEffect(() => {
    if (providers.phone.channels.includes(phoneChannel)) return;
    const firstChannel = providers.phone.channels[0];
    if (firstChannel) setPhoneChannel(firstChannel);
  }, [providers.phone.channels, phoneChannel]);

  // Impersonated sessions must not link providers onto the impersonated account.
  if (impersonating) return null;

  const google = providers.google.enabled;
  const github = providers.github.enabled;
  const phoneEnabled = providers.phone.enabled;
  if (!google && !github && !phoneEnabled) return null;

  const normalizedPhone = phone.trim().replace(/[\s().-]/g, '');

  const submitPhoneLink = async (resend = false) => {
    onError(null);
    if (!otpChallenge && !PHONE_RE.test(normalizedPhone)) {
      onError(s.invalidPhone);
      return;
    }
    if (otpChallenge && !resend && !OTP_RE.test(otpCode.trim())) {
      onError(s.invalidCode);
      return;
    }
    setBusy(true);
    try {
      if (!otpChallenge || resend) {
        const result = await startPhoneOtp(normalizedPhone, phoneChannel);
        if (result.error || !result.challengeId) {
          onError(formatAuthError(result.error ?? 'Unable to send a verification code.'));
          return;
        }
        setOtpChallenge({ id: result.challengeId, expiresIn: result.expiresIn ?? 0 });
        setOtpCode('');
        return;
      }
      const result = await verifyPhoneOtp(otpChallenge.id, otpCode.trim());
      if (result.error) {
        onError(formatAuthError(result.error));
        return;
      }
      setConnected(true);
      setOtpChallenge(null);
      setOtpCode('');
    } catch (error) {
      onError(formatAuthError(error instanceof Error ? error.message : 'server_error'));
    } finally {
      setBusy(false);
    }
  };

  const onPhoneFormSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) void submitPhoneLink();
  };

  const startProvider = (start: () => { error?: string }) => () => {
    onError(null);
    const result = start();
    if (result.error) {
      onError(formatAuthError(result.error));
      return;
    }
    onDone();
  };

  const body = (
    <>
      {google ? (
        <button
          tabIndex={0}
          type="button"
          className="account-menu__row"
          data-account-menu-item=""
          onClick={startProvider(startGoogleSignIn)}
        >
          <span className="account-menu__row-icon">
            <GoogleMark className="h-4 w-4" />
          </span>
          <span className="account-menu__row-label">{s.connectGoogle}</span>
        </button>
      ) : null}
      {github ? (
        <button
          tabIndex={0}
          type="button"
          className="account-menu__row"
          data-account-menu-item=""
          onClick={startProvider(startGitHubSignIn)}
        >
          <span className="account-menu__row-icon">
            <GitHubMark className="h-4 w-4" />
          </span>
          <span className="account-menu__row-label">{s.connectGitHub}</span>
        </button>
      ) : null}
      {phoneEnabled ? (
        <button
          tabIndex={0}
          type="button"
          className="account-menu__row"
          data-account-menu-item=""
          aria-expanded={phoneOpen}
          aria-label={s.connectPhone}
          onClick={() => {
            onError(null);
            setConnected(false);
            setPhoneOpen((value) => !value);
          }}
        >
          <span className="account-menu__row-icon">
            <PhoneIcon className="h-4 w-4" aria-hidden />
          </span>
          <span className="account-menu__row-label">{s.connectPhone}</span>
        </button>
      ) : null}

      {phoneEnabled && phoneOpen ? (
        <div className="account-menu__form" role="group" aria-label={s.connectPhone}>
          {connected ? (
            <p role="status" className="text-xs font-medium text-good">
              {s.phoneConnected}
            </p>
          ) : otpChallenge ? (
            <form className="space-y-2" onSubmit={onPhoneFormSubmit}>
              <p className="text-xs text-ink3">
                {s.codeSentTo} <span className="font-semibold text-ink">{phone}</span>{' '}
                {s.viaChannel[phoneChannel]}.
                {otpChallenge.expiresIn > 0
                  ? ` ${s.codeExpires(Math.max(1, Math.ceil(otpChallenge.expiresIn / 60)))}`
                  : ''}
              </p>
              <AuthField
                id={otpId}
                label={s.verificationCode}
                type="text"
                inputMode="numeric"
                value={otpCode}
                onChange={(value) => setOtpCode(value.replace(/\D/g, '').slice(0, 10))}
                placeholder={s.codePlaceholder}
                autoComplete="one-time-code"
                maxLength={10}
                leading={<KeyRoundIcon className="h-4 w-4" />}
              />
              <div className="flex items-center gap-2">
                <button
                  tabIndex={0}
                  type="submit"
                  disabled={busy || !OTP_RE.test(otpCode.trim())}
                  className="min-h-8 flex-1 rounded-lg bg-accent px-2.5 text-xs font-semibold text-[var(--accent-contrast)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? s.verifyingCode : s.verifyAndConnect}
                </button>
                <button
                  tabIndex={busy ? -1 : 0}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    onError(null);
                    setOtpChallenge(null);
                    setOtpCode('');
                  }}
                  className="min-h-8 rounded-lg px-2 text-xs font-medium text-ink3 hover:bg-panel disabled:opacity-50"
                >
                  {s.changePhone}
                </button>
              </div>
              <button
                tabIndex={busy ? -1 : 0}
                type="button"
                disabled={busy}
                onClick={() => void submitPhoneLink(true)}
                className="min-h-8 rounded-lg px-2 text-xs font-medium text-ink3 hover:bg-panel disabled:opacity-50"
              >
                {s.resendCode}
              </button>
            </form>
          ) : (
            <form className="space-y-2" onSubmit={onPhoneFormSubmit}>
              <p className="text-xs text-ink3">{s.connectPhoneHint}</p>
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
                leading={<PhoneIcon className="h-4 w-4" />}
              />
              {providers.phone.channels.length > 1 ? (
                <div className="flex gap-1" role="group" aria-label={s.sendCodeBy}>
                  {providers.phone.channels.map((channel) => (
                    <button
                      tabIndex={0}
                      key={channel}
                      type="button"
                      aria-pressed={phoneChannel === channel}
                      onClick={() => setPhoneChannel(channel)}
                      className={cn(
                        'min-h-8 flex-1 rounded-lg border px-2 text-xs font-medium',
                        phoneChannel === channel
                          ? 'border-accent bg-accent/10 text-accent'
                          : 'border-edge bg-panel text-ink3 hover:text-ink',
                      )}
                    >
                      {channel === 'whatsapp' ? (
                        <MessageCircleIcon className="me-1 inline h-3 w-3" />
                      ) : null}
                      {s.channel[channel]}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                tabIndex={0}
                type="submit"
                disabled={busy || !PHONE_RE.test(normalizedPhone)}
                className="min-h-8 w-full rounded-lg bg-accent px-2.5 text-xs font-semibold text-[var(--accent-contrast)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? s.sendingCode : s.sendCode}
              </button>
            </form>
          )}
        </div>
      ) : null}
    </>
  );

  if (hideHeading) return body;

  return (
    <div className="account-menu__section" role="group" aria-label="Connect a sign-in method">
      <p className="account-menu__section-label">Sign-in methods</p>
      {body}
    </div>
  );
}
