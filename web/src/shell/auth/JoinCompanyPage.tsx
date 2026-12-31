import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  AlertCircleIcon,
  Building2Icon,
  CheckCircle2Icon,
  Loader2Icon,
  LogInIcon,
} from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pagePath } from '@/lib/navigation/appRoute';
import { acceptCompanyInvite, type CompanyInvite } from '@/platform/api/enterpriseApi';
import {
  refreshCompanyPage,
  useCompanyInvite,
  useCompanyPage,
} from '@/platform/api/queries/enterpriseQueries';
import { PlatformQueryError } from '@/platform/api/query/accountQuery';
import { refreshTokens } from '@/store/billing/tokensStore';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { AccountRouteFrame } from './AccountRouteFrame';
import { forgetHeldToken, useOneTimeToken } from './oneTimeToken';
import {
  classifyRequestError,
  humanizeThrownError,
  requestErrorSentence,
} from './humanizeRequestError';

const SEGMENT = 'enterprise/join';
const PRIMARY =
  'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:opacity-60';

export function JoinCompanyPage() {
  const runtime = useAppRuntime();
  useDocumentTitle('Join your company · LinearBits');
  const [token] = useOneTimeToken(SEGMENT, { surviveRedirect: true });
  const { profile, refreshProfile, identityEpoch } = useAuth();
  const entitlements = useOptionalEntitlements();
  const refreshEntitlements = entitlements?.refresh;
  const { goHome } = useWorkspaceNavigation();
  const invite = useCompanyInvite(token);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [inAnother, setInAnother] = useState(false);
  const [joined, setJoined] = useState<CompanyInvite | null>(null);

  const accountId = profile && !profile.is_anonymous ? profile.id : null;
  const audience = accountId ? `${accountId}\0${identityEpoch}` : null;
  const audienceRef = useRef(audience);
  audienceRef.current = audience;
  const joinInFlightRef = useRef(false);

  useEffect(() => {
    joinInFlightRef.current = false;
    setJoining(false);
    setJoinError(null);
    setInAnother(false);
    setJoined(null);
  }, [audience]);

  const join = useCallback(async () => {
    if (!audience || joinInFlightRef.current) return;
    joinInFlightRef.current = true;
    const stale = () => audienceRef.current !== audience;
    setJoining(true);
    setJoinError(null);
    setInAnother(false);
    try {
      const res = await acceptCompanyInvite(token);
      if (stale()) return;
      if (!res.ok || !res.data?.company_name) {
        setInAnother(!res.ok && res.status === 409);
        setJoinError(
          res.ok
            ? 'Could not join the company.'
            : requestErrorSentence(res, 'Could not join the company.'),
        );
        return;
      }
      setJoined(res.data);
      forgetHeldToken(SEGMENT);
      await Promise.allSettled([
        refreshProfile(),
        refreshEntitlements?.(),
        refreshTokens(undefined, runtime),
        refreshCompanyPage(),
      ]);
    } catch (err) {
      if (!stale()) setJoinError(humanizeThrownError(err, 'Could not join the company.'));
    } finally {
      if (!stale()) {
        joinInFlightRef.current = false;
        setJoining(false);
      }
    }
  }, [audience, refreshEntitlements, refreshProfile, runtime, token]);

  const invitation = invite.data?.company_name ? invite.data : null;
  // Signing in with the invited address takes the seat and spends the link, so
  // a link that no longer works may belong to someone who is already in.
  const ownCompany = useCompanyPage(accountId !== null && !invitation);
  const seatedIn = !invitation && ownCompany.data?.has_seat ? ownCompany.data.company_name : '';
  const companyPays =
    joined !== null || Date.parse(entitlements?.me?.company_access_until ?? '') > Date.now();
  const readFailure =
    invite.error instanceof PlatformQueryError
      ? { status: invite.error.status, error: invite.error.message }
      : {};
  // An outage says nothing about the link, so a new invitation would not help.
  const canRetryRead = Boolean(token) && classifyRequestError(readFailure) !== 'client';
  const unavailable = !token
    ? 'This link is missing its invitation code.'
    : requestErrorSentence(readFailure, 'Could not read this invitation.');

  return (
    <AccountRouteFrame>
      {joined || seatedIn ? (
        <div className="space-y-3 text-center">
          <CheckCircle2Icon className="mx-auto h-8 w-8 text-good" aria-hidden="true" />
          <h1 className="text-lg font-bold">
            {joined ? `You joined ${joined.company_name}` : `You are in ${seatedIn}`}
          </h1>
          <p className="text-sm text-ink3" role="status">
            {companyPays
              ? 'Your company pays for Pro, so you have nothing to buy.'
              : 'You already have a seat there.'}
          </p>
          <button
            tabIndex={joining ? -1 : 0}
            type="button"
            onClick={goHome}
            disabled={joining}
            className={PRIMARY}
          >
            Start learning
          </button>
        </div>
      ) : (token && invite.isPending) || (!invitation && accountId && ownCompany.isPending) ? (
        <div className="space-y-3 text-center" role="status">
          <Loader2Icon className="mx-auto h-8 w-8 animate-spin text-accent" aria-hidden="true" />
          <h1 className="text-lg font-bold">Opening your invitation…</h1>
        </div>
      ) : !invitation ? (
        <div className="space-y-3 text-center">
          <AlertCircleIcon className="mx-auto h-8 w-8 text-bad" aria-hidden="true" />
          <h1 className="text-lg font-bold">
            {canRetryRead ? (
              <>Couldn&rsquo;t open this invitation</>
            ) : (
              <>This invitation isn&rsquo;t available</>
            )}
          </h1>
          <p role="alert" className="text-sm text-ink3">
            {canRetryRead
              ? unavailable
              : `${unavailable} Ask the person who invited you to send a new one.`}
          </p>
          {canRetryRead ? (
            <button
              tabIndex={invite.isFetching ? -1 : 0}
              type="button"
              disabled={invite.isFetching}
              onClick={() => void invite.refetch()}
              className={PRIMARY}
            >
              {invite.isFetching ? 'Trying again…' : 'Try again'}
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="block min-h-11 w-full text-xs text-ink3 hover:text-accent"
          >
            Back to LinearBits
          </button>
        </div>
      ) : (
        <div className="space-y-4 text-center">
          <Building2Icon className="mx-auto h-8 w-8 text-accent" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-lg font-bold">Join {invitation.company_name}</h1>
            <p className="text-sm text-ink3">
              {invitation.company_name} pays for LinearBits Pro for its people. Join to get it on
              your account.
            </p>
          </div>
          {joinError ? (
            <p role="alert" className="text-sm text-bad">
              {joinError}
              {inAnother ? (
                <>
                  {' '}
                  <a
                    href={pagePath('enterprise-manage')}
                    className="font-semibold underline underline-offset-2"
                  >
                    Open your company plan
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          {accountId ? (
            <>
              <button
                tabIndex={joining ? -1 : 0}
                type="button"
                disabled={joining}
                onClick={() => void join()}
                className={PRIMARY}
              >
                {joining ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : null}
                Join as {profile?.email ?? profile?.display_name}
              </button>
              <p className="text-xs text-ink3">
                Company admins see your name and email, not your learning.
              </p>
            </>
          ) : (
            <>
              <button
                tabIndex={0}
                type="button"
                onClick={() => openAuthDialog({ tab: 'login', source: 'enterprise-join' })}
                className={PRIMARY}
              >
                <LogInIcon className="h-4 w-4" aria-hidden="true" />
                Sign in to join
              </button>
              <p className="text-xs text-ink3">
                New here? Create an account, then come back to this link.
              </p>
            </>
          )}
        </div>
      )}
    </AccountRouteFrame>
  );
}
