import { replaceAppUrl } from '@/lib/navigation/appRoute';

export function consumeAuthCallback(): {
  success: boolean;
  created: boolean;
  error: string | null;
} {
  const url = new URL(window.location.href);
  const auth = url.searchParams.get('auth');
  const accountEntry = auth === 'login' || auth === 'signup';
  const success = auth === 'success';
  // Set by the provider callback only when the round trip created the account.
  // Read alongside `auth` so a stray marker on some other URL means nothing.
  const created = success && url.searchParams.get('auth_new') === '1';
  const error = url.searchParams.get('auth_error');
  const hasCallbackParams =
    (auth !== null && !accountEntry) ||
    url.searchParams.has('auth_error') ||
    url.searchParams.has('auth_new');
  if (hasCallbackParams) {
    if (!accountEntry) url.searchParams.delete('auth');
    url.searchParams.delete('auth_error');
    url.searchParams.delete('auth_new');
    url.searchParams.delete('next');
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
  }
  return { success, created, error };
}

/** What a callback reads as once a settled bootstrap has handled it. */
export const HANDLED_AUTH_CALLBACK = { success: false, created: false, error: null } as const;
