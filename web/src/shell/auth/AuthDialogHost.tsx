import { Suspense, useCallback, useEffect, useRef } from 'react';
import { DialogChunkFallback } from '@linearbits/design/components';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { useToast } from '@/shell/ToastProvider';
import { analyticsOriginOf } from '@/lib/analytics/origin';
import { track } from '@/lib/analytics/track';
import { capturePublicProblemActivation } from '@/store/acquisition/publicProblemActivation';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  closeAuthDialog,
  openAuthDialog,
  useAuthDialogRequest,
  type AuthDialogCloseResult,
} from '@/platform/session/authDialogStore';
import { lazyOf } from '@/shell/preloadableLazy';
import { loadAuthPopover } from './authPopoverChunk';
import { accountEntryDeepLinkTab, clearSignInDeepLink, finishSignInDeepLink } from './authEvents';

const AuthPopover = lazyOf(loadAuthPopover, (module) => module.AuthPopover);

/**
 * The panel's chunk failed to load (offline, flaky network) or the panel threw.
 * Without its own boundary that reached the app-wide one and replaced the whole
 * page with an error card; now the request is dropped and the learner told.
 */
function AuthPanelUnavailable({ onClose }: { onClose: () => void }) {
  const { push } = useToast();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    push("Couldn't open sign-in. Check your connection and try again.", 'bad');
    onCloseRef.current();
  }, [push]);
  return null;
}

/**
 * The app's one sign-in panel.
 *
 * Mounted once, next to the other app-wide dialog hosts. Every entry point —
 * the header button, a locked-item prompt, an upsell CTA, the `?auth=` deep
 * link, a failed OAuth callback — opens it through `openAuthDialog`, so the
 * visitor always meets the same panel and never two of them.
 */
export function AuthDialogHost() {
  // Optional on purpose: chrome-only renders (tests, embeds) mount the frame
  // without an AuthProvider, and the panel cannot exist without one anyway.
  const auth = useAuthOptional();
  const loading = auth?.loading ?? true;
  const authCallbackError = auth?.authCallbackError ?? null;
  const clearAuthCallbackError = auth?.clearAuthCallbackError;
  const request = useAuthDialogRequest();
  const signedIn = Boolean(auth?.configured && auth.profile && !auth.isAnonymous);
  const done = signedIn && !request?.signInAgain;
  const doneRef = useRef(done);
  doneRef.current = done;

  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (deepLinkHandled.current || loading) return;
    const tab = accountEntryDeepLinkTab();
    if (!tab) return;
    deepLinkHandled.current = true;
    if (tab === 'signup') capturePublicProblemActivation();
    if (signedIn) {
      finishSignInDeepLink();
      return;
    }
    openAuthDialog({ tab, source: 'deep-link' });
  }, [loading, signedIn]);

  // A failed provider callback is a page-wide signal: the signed-out half opens
  // the panel here, the signed-in half opens the account menu on the primary
  // AuthButton.
  useEffect(() => {
    if (!authCallbackError || signedIn) return;
    openAuthDialog({ tab: 'login', source: 'auth-callback-error' });
  }, [authCallbackError, signedIn]);

  // One event per panel, not per render: every sign-in entry point routes
  // through this host, so this is the single place a signup can be attributed to
  // the wall that asked for it. The free-text `source` is folded to a closed set.
  const requestId = request?.id ?? null;
  const requestSource = request?.source;
  // The reset-password tab is only ever reached from inside the login tab.
  const requestTab = request?.tab === 'signup' ? 'signup' : 'login';
  useEffect(() => {
    if (requestId === null) return;
    track('auth_dialog_view', { origin: analyticsOriginOf(requestSource), tab: requestTab });
  }, [requestId, requestSource, requestTab]);

  const handleOpenChange = useCallback(
    (open: boolean, result?: AuthDialogCloseResult) => {
      if (open) return;
      clearAuthCallbackError?.();
      // A successful submit closes before this host re-renders with the session.
      const nowSignedIn = result?.signedIn ?? doneRef.current;
      if (nowSignedIn) finishSignInDeepLink();
      else clearSignInDeepLink();
      closeAuthDialog({ signedIn: nowSignedIn });
    },
    [clearAuthCallbackError],
  );

  // Password/phone submit closes itself. Wallet (and any in-place session
  // flip) only updates auth state — without this the sheet stays mounted at
  // --z-auth and eats every sidebar click.
  useEffect(() => {
    if (!done || !request) return;
    clearAuthCallbackError?.();
    finishSignInDeepLink();
    closeAuthDialog({ signedIn: true });
  }, [done, request, clearAuthCallbackError]);

  if (!request || !auth) return null;

  return (
    <ErrorBoundary
      label="auth-dialog"
      resetKey={request.id}
      fallback={<AuthPanelUnavailable onClose={() => handleOpenChange(false)} />}
    >
      <Suspense fallback={<DialogChunkFallback label="Opening sign-in…" />}>
        <AuthPopover
          key={request.id}
          open
          onOpenChange={handleOpenChange}
          initialTab={request.tab ?? 'login'}
          {...(request.anchorRef ? { anchorRef: request.anchorRef } : {})}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
