import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useQuery } from '@tanstack/react-query';
import { AlertCircleIcon, CheckCircle2Icon, GiftIcon, Loader2Icon, LogInIcon } from 'lucide-react';
import { platformAuthRequest, platformFetchStatus, requireDocument } from '@linearbits/shared';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { queryClient } from '@/platform/api/query/queryClient';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { refreshTokens } from '@/store/billing/tokensStore';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { AccountRouteFrame } from './AccountRouteFrame';
import { forgetHeldToken, useOneTimeToken } from './oneTimeToken';
import {
  classifyRequestError,
  humanizeRequestError,
  humanizeThrownError,
} from './humanizeRequestError';

type Offer = {
  plan_name: string;
  duration_label: string;
  note?: string;
};

type Claimed = {
  plan_name: string;
  duration_label: string;
  granted_until: string;
};

function formatUntil(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Where a gifted subscription is claimed.
 *
 * The offer is shown before asking anyone to sign in — being told "sign in to
 * see what you won" is how phishing reads, and the preview endpoint reveals
 * only the gift, never the address it was sent to. Claiming is a deliberate
 * button rather than an on-mount action: unlike activation, this one moves
 * money-shaped state onto whichever account happens to be signed in, so it asks
 * first.
 */
export function RedeemGiftPage() {
  const runtime = useAppRuntime();
  useDocumentTitle('Claim your free access · LinearBits');
  const [token] = useOneTimeToken('redeem', { surviveRedirect: true });
  const { profile, refreshProfile, identityEpoch } = useAuth();
  const refreshEntitlements = useOptionalEntitlements()?.refresh;
  const { goHome } = useWorkspaceNavigation();
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<Claimed | null>(null);
  const [accessSync, setAccessSync] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const claimRequestRef = useRef(0);
  const claimInFlightRef = useRef(false);

  const signedIn = Boolean(profile && !profile.is_anonymous);
  const accountId = signedIn && profile ? profile.id : null;
  const claimAudience = accountId ? JSON.stringify([accountId, identityEpoch]) : null;
  const claimAudienceRef = useRef(claimAudience);
  claimAudienceRef.current = claimAudience;

  const previewQuery = useQuery<
    { ok: true; offer: Offer } | { ok: false; error: string; canRetry: boolean }
  >(
    {
      queryKey: ['comps', 'preview', accountId, token],
      queryFn: async () => {
        try {
          // The token goes in the body: a query string lands in proxy and access logs.
          const res = await platformFetchStatus<Offer>('/api/comps/preview', {
            method: 'POST',
            body: JSON.stringify({ token }),
          });
          if (res.ok) return { ok: true, offer: res.data };
          return {
            ok: false,
            error: humanizeRequestError(res, 'Could not read this invitation.'),
            canRetry: classifyRequestError(res) !== 'client',
          };
        } catch (err: unknown) {
          return {
            ok: false,
            error: humanizeThrownError(err, 'Could not read this invitation.'),
            canRetry: true,
          };
        }
      },
      enabled: Boolean(token),
      staleTime: 0,
      gcTime: 0,
    },
    queryClient,
  );
  const offer = token && previewQuery.data?.ok ? previewQuery.data.offer : null;
  const loading = Boolean(token) && previewQuery.isPending;
  const loadError = !token
    ? 'This link is missing its invitation code.'
    : previewQuery.data && !previewQuery.data.ok
      ? previewQuery.data.error
      : null;
  const canRetryLoad =
    Boolean(token) && previewQuery.data?.ok === false && previewQuery.data.canRetry;

  useEffect(() => {
    claimRequestRef.current += 1;
    claimInFlightRef.current = false;
    setClaiming(false);
    setClaimError(null);
    setClaimed(null);
    setAccessSync('idle');
  }, [accountId, token]);

  useEffect(() => {
    claimRequestRef.current += 1;
    claimInFlightRef.current = false;
    setClaiming(false);
    setClaimError(null);
  }, [claimAudience]);

  const syncAccess = useCallback(async () => {
    const actionAudience = claimAudienceRef.current;
    setAccessSync('loading');
    try {
      await Promise.all([
        refreshProfile(),
        refreshEntitlements?.() ?? Promise.resolve(),
        refreshTokens(undefined, runtime),
      ]);
      if (claimAudienceRef.current !== actionAudience) return;
      setAccessSync('ready');
    } catch {
      if (claimAudienceRef.current !== actionAudience) return;
      setAccessSync('error');
    }
  }, [refreshEntitlements, refreshProfile, runtime]);

  const claim = useCallback(async () => {
    const actionAudience = claimAudience;
    if (!actionAudience || claimInFlightRef.current) return;
    claimInFlightRef.current = true;
    const request = ++claimRequestRef.current;
    setClaiming(true);
    setClaimError(null);
    try {
      // `handleRedeemComp` always writes `duration_label`. A body missing it
      // is a dropped response, not a claim with no duration — the heading
      // below calls `.replace` on it unconditionally, and a `{}` used to
      // crash that render right after the plan was already granted. See
      // Learn infra flaw audit item 191.
      const res = requireDocument(
        await platformAuthRequest<Claimed>('/api/comps/redeem', {
          method: 'POST',
          body: JSON.stringify({ token }),
        }),
        ['duration_label'],
      );
      if (request !== claimRequestRef.current || claimAudienceRef.current !== actionAudience)
        return;
      if (!res.ok) {
        setClaimError(humanizeRequestError(res, 'Could not claim this gift.'));
        return;
      }
      setClaimed(res.data);
      forgetHeldToken('redeem');
      await syncAccess();
    } catch (err) {
      if (request !== claimRequestRef.current || claimAudienceRef.current !== actionAudience)
        return;
      setClaimError(humanizeThrownError(err, 'Could not claim this gift.'));
    } finally {
      if (request === claimRequestRef.current && claimAudienceRef.current === actionAudience) {
        claimInFlightRef.current = false;
        setClaiming(false);
      }
    }
  }, [claimAudience, syncAccess, token]);

  return (
    <AccountRouteFrame>
      {loading ? (
        <div className="space-y-3 text-center" role="status">
          <Loader2Icon className="mx-auto h-8 w-8 animate-spin text-accent" aria-hidden="true" />
          <h1 className="text-lg font-bold">Opening your invitation…</h1>
        </div>
      ) : claimed ? (
        <div className="space-y-3 text-center">
          <CheckCircle2Icon className="mx-auto h-8 w-8 text-good" aria-hidden="true" />
          <h1 className="text-lg font-bold">
            {claimed.plan_name} is yours for {claimed.duration_label.replace(/^a /, '')}
          </h1>
          <p className="text-sm text-ink3">
            Your free access is active
            {formatUntil(claimed.granted_until)
              ? ` through ${formatUntil(claimed.granted_until)}`
              : ''}
            . We won&rsquo;t charge you when it ends — your account simply returns to the free plan.
          </p>
          {accessSync === 'loading' ? (
            <p className="text-sm text-ink3" role="status">
              Gift applied. Access is still loading…
            </p>
          ) : null}
          {accessSync === 'error' ? (
            <p className="text-sm text-ink3" role="status">
              Gift applied on the server, but this tab could not refresh access yet.{' '}
              <button
                tabIndex={0}
                type="button"
                className="text-accent underline"
                onClick={() => void syncAccess()}
              >
                Try again
              </button>
            </p>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            disabled={accessSync === 'loading'}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60"
          >
            Start learning
          </button>
        </div>
      ) : loadError ? (
        <div className="space-y-3 text-center">
          <AlertCircleIcon className="mx-auto h-8 w-8 text-bad" aria-hidden="true" />
          <h1 className="text-lg font-bold">
            {canRetryLoad ? (
              <>Couldn&rsquo;t open this invitation</>
            ) : (
              <>This invitation isn&rsquo;t available</>
            )}
          </h1>
          <p role="alert" className="text-sm text-ink3">
            {loadError}
          </p>
          {canRetryLoad ? (
            <button
              tabIndex={previewQuery.isFetching ? -1 : 0}
              type="button"
              disabled={previewQuery.isFetching}
              onClick={() => void previewQuery.refetch()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60"
            >
              {previewQuery.isFetching ? 'Trying again…' : 'Try again'}
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="block w-full text-xs text-ink3 hover:text-accent"
          >
            Back to LinearBits
          </button>
        </div>
      ) : offer ? (
        <div className="space-y-4 text-center">
          <GiftIcon className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-lg font-bold">
              You have {offer.duration_label} of {offer.plan_name}
            </h1>
            <p className="text-sm text-ink3">
              No card, no trial that quietly starts charging. Claim it and it&rsquo;s yours for the
              period.
            </p>
          </div>
          {offer.note ? (
            <p className="rounded-xl border border-edge bg-panel2/60 px-3 py-2 text-left text-sm italic text-ink2">
              &ldquo;{offer.note}&rdquo;
            </p>
          ) : null}
          {claimError ? (
            <p role="alert" className="text-sm text-bad">
              {claimError}
            </p>
          ) : null}
          {signedIn ? (
            <>
              <button
                tabIndex={claiming ? -1 : 0}
                type="button"
                disabled={claiming}
                onClick={() => void claim()}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60"
              >
                {claiming ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : null}
                Claim as {profile?.email ?? profile?.display_name}
              </button>
              {/* The gift is bound to the invited address, so the account
                that is signed in right now is load-bearing information. */}
              <p className="text-xs text-ink3">
                Signed in as <strong className="text-ink2">{profile?.email}</strong>. The invitation
                only applies to the address it was sent to.
              </p>
            </>
          ) : (
            <>
              <button
                tabIndex={0}
                type="button"
                onClick={() => openAuthDialog({ tab: 'login', source: 'redeem-gift' })}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast"
              >
                <LogInIcon className="h-4 w-4" aria-hidden="true" />
                Sign in to claim
              </button>
              <p className="text-xs text-ink3">
                Use the address this invitation was emailed to. Create an account with it if you
                don&rsquo;t have one — then come back to this link.
              </p>
            </>
          )}
        </div>
      ) : null}
    </AccountRouteFrame>
  );
}
