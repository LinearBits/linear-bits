import { apiServerHttpBase } from '@/lib/network/apiServer';
import type { AuthProviderCapabilities, PhoneAuthChannel } from '@/platform/session/authContext';

// The sign-in options AuthProvider offers and the OAuth redirects it reads back.

export const DISABLED_PROVIDERS: AuthProviderCapabilities = {
  google: { enabled: false, start_url: '' },
  github: { enabled: false, start_url: '' },
  phone: { enabled: false, channels: [] },
  wallet: { enabled: false },
  // Fails CLOSED, unlike the other capabilities: offering a sign-up form the
  // server will refuse is worse than briefly hiding one it would have allowed.
  signup: { enabled: false },
};

export function normalizeProviders(
  value: AuthProviderCapabilities | null,
): AuthProviderCapabilities {
  if (!value) return DISABLED_PROVIDERS;
  const channels = Array.isArray(value.phone?.channels)
    ? value.phone.channels.filter(
        (channel): channel is PhoneAuthChannel => channel === 'sms' || channel === 'whatsapp',
      )
    : [];
  return {
    google: {
      enabled: Boolean(value.google?.enabled && value.google.start_url),
      start_url: typeof value.google?.start_url === 'string' ? value.google.start_url : '',
    },
    github: {
      enabled: Boolean(value.github?.enabled && value.github.start_url),
      start_url: typeof value.github?.start_url === 'string' ? value.github.start_url : '',
    },
    phone: {
      enabled: Boolean(value.phone?.enabled && channels.length > 0),
      channels,
    },
    signup: {
      enabled: Boolean(value.signup?.enabled),
    },
    wallet: {
      enabled: Boolean(value.wallet?.enabled),
    },
  };
}

export function oauthStartUrl(startPath: string): string | null {
  if (!startPath.startsWith('/') || startPath.startsWith('//')) return null;
  try {
    const apiBase = new URL(apiServerHttpBase());
    const target = new URL(startPath, apiBase);
    if (target.origin !== apiBase.origin) return null;
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    target.searchParams.set('return_to', returnTo.startsWith('/') ? returnTo : '/');
    target.searchParams.set('return_origin', window.location.origin);
    return target.toString();
  } catch {
    return null;
  }
}

/**
 * Every `auth_error` code the backend can redirect with, plus the one the client
 * raises itself when the session cookie is refused.
 *
 * The param is echoed into a role=alert inside the app's own sign-in dialog —
 * which AuthButton auto-opens — so an unvalidated value lets any link put
 * attacker-written text behind our branding. Anything unrecognized collapses to
 * a generic code.
 */
const AUTH_CALLBACK_ERROR_CODES: ReadonlySet<string> = new Set([
  'account_link_required',
  'account_unavailable',
  'denied',
  'exchange_failed',
  'identity_conflict',
  'invalid_code',
  'invalid_nonce',
  'invalid_session',
  'invalid_state',
  'server_error',
  'session_error',
  'signups_paused',
  'unavailable',
  'session-cookie-blocked',
]);

export function sanitizeAuthCallbackError(code: string | null): string | null {
  if (!code) return null;
  return AUTH_CALLBACK_ERROR_CODES.has(code) ? code : 'server_error';
}
