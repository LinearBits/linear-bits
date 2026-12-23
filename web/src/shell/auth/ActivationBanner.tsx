import { useState } from 'react';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAuth } from '@/platform/session/authContext';
import { humanizeRequestError, humanizeThrownError } from './humanizeRequestError';

/**
 * Nudges an account that has not confirmed its email address.
 *
 * A nudge, not a wall: whether unverified accounts are actually blocked is the
 * `accountActivation.required` server flag, and that gate lives in the API. This
 * bar exists so the state is visible before an owner ever turns the gate on —
 * flipping it with nobody having been told is how you generate a support queue.
 *
 * Rendered as a shell row rather than a fixed overlay, matching
 * {@link ImpersonationBanner}: a fixed bar covers the header it sits above.
 */
export function ActivationBanner() {
  const { profile, isAnonymous, refreshProfile } = useAuth();
  const [sending, setSending] = useState(false);
  // Keyed by account so a switch to another unverified account does not
  // inherit the previous one's "sent" or error line.
  const [sentFor, setSentFor] = useState<string | null>(null);
  const [errorFor, setErrorFor] = useState<{ id: string; message: string } | null>(null);

  const email = profile?.email?.trim() ?? '';
  // No address means nothing to confirm — phone and wallet sign-ins are not
  // asked to verify an email they never gave.
  if (!profile || isAnonymous || !email || profile.email_verified_at) return null;

  const accountId = profile.id;
  const sent = sentFor === accountId;
  const error = errorFor?.id === accountId ? errorFor.message : '';

  const resend = async () => {
    setSending(true);
    setErrorFor(null);
    try {
      const res = await platformAuthRequest<{ ok: boolean; already_verified?: boolean }>(
        '/api/auth/resend-activation',
        { method: 'POST', body: JSON.stringify({}) },
      );
      if (!res.ok) {
        setErrorFor({
          id: accountId,
          message: humanizeRequestError(res, 'Could not send the email.'),
        });
      }
      // Confirmed in another tab: re-read the profile so the banner goes away
      // instead of claiming a mail was sent.
      else if (res.data?.already_verified) void refreshProfile();
      else setSentFor(accountId);
    } catch (err) {
      setErrorFor({
        id: accountId,
        message: humanizeThrownError(err, 'Could not send the email.'),
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="status"
      className="ph-no-capture flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border-warning bg-warnbg px-4 py-1.5 text-xs text-warn"
      data-analytics-sensitive="true"
    >
      <span>
        Confirm <strong className="font-semibold">{email}</strong> to finish activating your
        account.
      </span>
      {sent ? (
        <span className="font-semibold">Sent — check your inbox.</span>
      ) : (
        <button
          tabIndex={sending ? -1 : 0}
          type="button"
          disabled={sending}
          onClick={() => void resend()}
          className="font-semibold underline underline-offset-2 disabled:opacity-60"
        >
          {sending ? 'Sending…' : 'Resend the email'}
        </button>
      )}
      <a href={pagePath('activate')} className="font-semibold underline underline-offset-2">
        I have a link
      </a>
      {error ? <span className="text-bad">{error}</span> : null}
    </div>
  );
}
