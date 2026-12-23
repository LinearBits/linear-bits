import { Loader2Icon } from 'lucide-react';
import { ContentMark } from '@/components/shared/ContentMark';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { learnErrors } from '@/lib/errors/learnErrors';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { effectivePlanId as planFromProfile, planHeldDuringOutage } from '@/platform';
import { useAuth, useEntitlements } from '@/shell/auth';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { isOnboardingCompleted } from '@/surfaces/account/onboarding/onboardingState';
import { useWorkspaceNavigation } from '@/store/workspace';
import { readPendingPremiumAction } from '../checkout/pendingPremiumAction';
import { resumePendingPremiumAction } from '../checkout/premiumActionResume';
import { usePlanCheckoutReturn } from '../checkout/usePlanCheckoutReturn';
import { runsAndTracesPhrase, useRunAllowances } from '../catalog/planAllowances';
import { SUBSCRIBED_COPY as copy, subscribedConfirmedBody } from './subscribedCopy';
import { SubscribedStartHere } from './SubscribedStartHere';
import '@/styles/marketing-tokens.css';
import './SubscribedPage.css';

const ROOM_ART = '/assets/landing/hero-two-pointers-hall.webp';

function nextConfirmedAction(): 'resume' | 'onboarding' | 'learn' {
  if (readPendingPremiumAction()) return 'resume';
  // Durable store too: a Pro walk is saved to localStorage and its tab copy is
  // dropped, so the session-only read sent every returning subscriber who had
  // already finished /start back through it.
  if (!isOnboardingCompleted()) return 'onboarding';
  return 'learn';
}

export function SubscribedPage() {
  useDocumentTitle(copy.title);
  const runtime = useAppRuntime();
  const phase = usePlanCheckoutReturn('subscribed');
  const { profile } = useAuth();
  const { effectivePlanId } = useEntitlements();
  const shared = useOptionalEntitlements();
  const { enterBrowse, enterOnboarding, enterProfile, navigateToAppUrl } = useWorkspaceNavigation();
  const signedIn = Boolean(profile && !profile.is_anonymous);
  // A missing payload fail-closes to Free, and so does the first paint before
  // billing answers. Either one would tell a subscriber they have not paid.
  // The profile still names the plan they hold.
  const profileHeld = planFromProfile(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const heldPlan = shared?.accountMismatch
    ? 'free'
    : planHeldDuringOutage(
        shared?.meError === true || planPayloadUnread(shared),
        effectivePlanId,
        profileHeld,
      );
  // A comp or other non-free effective plan already holds Pro. Stripe's
  // active/trialing check is only for counting a checkout, not for this page.
  const alreadyPaid = heldPlan !== 'free';
  const next = nextConfirmedAction();
  const runs = useRunAllowances(alreadyPaid ? heldPlan : 'pro');

  const heading =
    phase === 'checking'
      ? copy.checkingTitle
      : phase === 'confirmed'
        ? copy.confirmedTitle
        : phase === 'unconfirmed'
          ? copy.unconfirmedTitle
          : alreadyPaid
            ? copy.alreadyProTitle
            : copy.idleTitle;

  const body =
    phase === 'checking'
      ? copy.checkingBody
      : phase === 'confirmed'
        ? subscribedConfirmedBody(runsAndTracesPhrase(runs.paidRuns, runs.paidTraces))
        : phase === 'unconfirmed'
          ? learnErrors.billing.checkoutUnconfirmed
          : alreadyPaid
            ? copy.alreadyProBody
            : signedIn
              ? copy.idleSignedInBody
              : copy.idleBody;

  const showConfirmedActions = phase === 'confirmed' || (phase === 'idle' && alreadyPaid);

  return (
    <div className="mk subscribed-page relative isolate flex h-full flex-col overflow-clip">
      <div className="subscribed-page__scroll min-h-0 flex-1 overflow-y-auto">
        <div className="subscribed-page__wrap">
          <section className="subscribed-page__result" aria-label="Subscription status">
            <div aria-live="polite" aria-atomic="true">
              <p className="subscribed-page__eyebrow">
                {showConfirmedActions ? copy.confirmedEyebrow : copy.idleEyebrow}
              </p>
              <h1>{heading}</h1>
              {phase === 'checking' ? (
                <p className="subscribed-page__status">
                  <Loader2Icon className="h-5 w-5 animate-spin" aria-hidden="true" />
                  {body}
                </p>
              ) : (
                <p>{body}</p>
              )}
            </div>
            <div className="subscribed-page__actions">
              {showConfirmedActions ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="subscribed-page__cta"
                  onClick={() => {
                    if (next === 'resume') {
                      resumePendingPremiumAction(navigateToAppUrl, runtime);
                      return;
                    }
                    if (next === 'onboarding') {
                      enterOnboarding();
                      return;
                    }
                    enterBrowse();
                  }}
                >
                  {next === 'resume'
                    ? copy.resumeCta
                    : next === 'onboarding'
                      ? copy.onboardingCta
                      : copy.learnCta}
                </button>
              ) : null}
              {phase === 'idle' && !signedIn ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="subscribed-page__cta"
                  onClick={() => openAuthDialog({ tab: 'login', source: 'subscribed' })}
                >
                  {copy.signInCta}
                </button>
              ) : null}
              {phase === 'unconfirmed' ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="subscribed-page__cta"
                  onClick={() => void shared?.refresh?.()}
                >
                  Re-check subscription status
                </button>
              ) : null}
              {phase === 'unconfirmed' || (phase === 'idle' && signedIn && !alreadyPaid) ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="subscribed-page__cta subscribed-page__cta--ghost"
                  onClick={enterProfile}
                >
                  {copy.profileCta}
                </button>
              ) : null}
            </div>
            {showConfirmedActions ? <SubscribedStartHere /> : null}
          </section>
          <figure className="subscribed-page__figure">
            <img src={ROOM_ART} alt="" width={1376} height={768} />
            <ContentMark />
          </figure>
        </div>
      </div>
    </div>
  );
}
