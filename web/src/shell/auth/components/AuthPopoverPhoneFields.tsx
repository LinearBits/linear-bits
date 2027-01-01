import { KeyRoundIcon, MessageCircleIcon, PhoneIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { authStrings as s } from '../strings';
import { OTP_RE } from '../authValidation';
import type { AuthPopoverFormState } from '../authFormState';
import { AuthField } from './AuthField';

export function AuthPopoverPhoneFields({
  phoneId,
  otpId,
  phoneOtp,
  phoneChannels,
  onClearOtpTimer,
  onScheduleOtpSubmit,
  onClearError,
  onResend,
  busy = false,
}: {
  phoneId: string;
  otpId: string;
  phoneOtp: AuthPopoverFormState['phoneOtp'];
  phoneChannels: AuthPopoverFormState['providers']['providers']['phone']['channels'];
  onClearOtpTimer: () => void;
  onScheduleOtpSubmit: () => void;
  onClearError: () => void;
  onResend?: (() => void) | undefined;
  busy?: boolean;
}) {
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

  if (otpChallenge) {
    return (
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
            onClearOtpTimer();
            if (clean.length === 6 && OTP_RE.test(clean)) {
              onScheduleOtpSubmit();
            }
          }}
          placeholder={s.codePlaceholder}
          autoComplete="one-time-code"
          maxLength={10}
          required
          leading={<KeyRoundIcon className="h-4 w-4" />}
        />
        <div className="-mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {onResend ? (
            <button
              tabIndex={busy ? -1 : 0}
              type="button"
              disabled={busy}
              className="auth-popover-link text-xs font-semibold underline-offset-2 hover:underline disabled:opacity-50"
              onClick={() => {
                onClearOtpTimer();
                onResend();
              }}
            >
              {s.resendCode}
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="auth-popover-link ms-auto text-xs font-semibold underline-offset-2 hover:underline"
            onClick={() => {
              onClearOtpTimer();
              setOtpChallenge(null);
              setOtpCode('');
              onClearError();
            }}
          >
            {s.changePhone}
          </button>
        </div>
      </>
    );
  }

  return (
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
        footer={<p className="mt-1 text-[length:var(--fs-xs,12px)] text-ink3">{s.phoneHint}</p>}
      />
      {phoneChannels.length > 1 ? (
        <fieldset className="flex flex-col gap-1">
          <legend className="auth-field__label text-xs font-medium text-ink2">
            {s.sendCodeBy}
          </legend>
          <div className="grid grid-cols-2 gap-1.5">
            {phoneChannels.map((channel) => (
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
  );
}
