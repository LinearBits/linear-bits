import { navigateToAppUrl, replaceAppUrl } from '@/lib/navigation/appRoute';
import { openAuthDialog } from '@/platform/session/authDialogStore';

export function accountEntryDeepLinkTab(search?: string): 'login' | 'signup' | null {
  const value = search ?? (typeof location === 'undefined' ? '' : location.search);
  const intent = new URLSearchParams(value).get('auth');
  return intent === 'login' || intent === 'signup' ? intent : null;
}

export function signInDeepLinkRequested(search?: string): boolean {
  return accountEntryDeepLinkTab(search) === 'login';
}

export function clearSignInDeepLink(): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  const url = new URL(location.href);
  if (!accountEntryDeepLinkTab(url.search) && !url.searchParams.has('next')) return;
  url.searchParams.delete('auth');
  url.searchParams.delete('next');
  replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
}

/** The page `/login?next=` was opened for, when it is a page of this app. */
export function signInReturnPath(search: string): string | null {
  const next = new URLSearchParams(search).get('next');
  if (!next?.startsWith('/') || /[\\\s]/.test(next)) return null;
  try {
    const target = new URL(next, location.origin);
    if (target.origin !== location.origin || target.pathname === '/login') return null;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return null;
  }
}

/** Ends a sign-in deep link for a signed-in visitor: on to the page they asked for. */
export function finishSignInDeepLink(): void {
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  const next = accountEntryDeepLinkTab() ? signInReturnPath(location.search) : null;
  if (next) navigateToAppUrl(next, { replace: true });
  else clearSignInDeepLink();
}

/**
 * Auth entry points, from least to most specific.
 *
 * Several sign-in controls can be mounted on one page — the app header, the
 * floating guest-save notice, a page-level CTA. They all open the same panel
 * (see `openAuthDialog`); the priority decides which one owns page-wide
 * signals such as an OAuth callback error, so a page never answers one event
 * with two panels.
 */
export const AUTH_ENTRY_PRIORITY = {
  inline: 10,
  header: 20,
  page: 30,
} as const;

export type AuthEntryHost = {
  id: number;
  priority: number;
};

const entryHosts: AuthEntryHost[] = [];
const entryHostListeners = new Set<() => void>();
let entryHostSeq = 0;

function notifyEntryHosts(): void {
  for (const listener of [...entryHostListeners]) listener();
}

function primaryEntryHost(): AuthEntryHost | null {
  let best: AuthEntryHost | null = null;
  // `>=` over registration order: the most recently mounted host wins a tie.
  for (const host of entryHosts) if (!best || host.priority >= best.priority) best = host;
  return best;
}

export function createAuthEntryHostId(): number {
  entryHostSeq += 1;
  return entryHostSeq;
}

export function registerAuthEntryHost(host: AuthEntryHost): () => void {
  entryHosts.push(host);
  notifyEntryHosts();
  return () => {
    const index = entryHosts.indexOf(host);
    if (index >= 0) entryHosts.splice(index, 1);
    notifyEntryHosts();
  };
}

export function subscribeAuthEntryHosts(listener: () => void): () => void {
  entryHostListeners.add(listener);
  return () => {
    entryHostListeners.delete(listener);
  };
}

export function primaryAuthEntryHostId(): number | null {
  return primaryEntryHost()?.id ?? null;
}

/**
 * Ask for the app's centered sign-in dialog.
 *
 * Upsell CTAs (pricing cards, the upgrade dialog, locked chips) need a
 * signed-out visitor to authenticate without leaving the page — routing them
 * to /profile only reaches the guest preview, which has no billing section.
 * Only the header AuthButton itself still anchors a popover.
 */
export function promptSignIn(): void {
  if (typeof window === 'undefined') return;
  openAuthDialog({ tab: 'login', source: 'prompt' });
}
