import { Suspense, useCallback, useMemo, type ReactNode } from 'react';
import { LockIcon, UnlockIcon } from 'lucide-react';
import { ErrorBoundary } from '@linearbits/design/ui/ErrorBoundary';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { getLiveCatalogSource, useLiveCatalog } from '@/content/catalogStore';
import {
  catalogAccessVerdict,
  isProOnlyProblem,
  type CatalogAccessVerdict,
  type CatalogLockReason,
  type CatalogLockViewer,
} from '@/content/catalogLock';
import { planDisplayName } from '@/platform';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import type { Item } from '@/content/types';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { billingDevUnlock } from '@linearbits/shared/billing/helpers';
import { effectivePlanId, planHeldDuringOutage } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { ProductAuthGate } from '@/shell/auth/ProductAuthGate';
import { ProductPlanGate } from '@/shell/auth/ProductPlanGate';
import { SessionExpiredNotice } from '@/surfaces/commerce/billing/checkout/SessionExpiredNotice';
import { useSessionIntegrity } from '@/surfaces/commerce/billing/checkout/sessionIntegrity';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { useProblemTokenAccess } from '@/surfaces/learning/learn/tokens/useProblemTokenAccess';
import { useTokens, useTokensUnlimited } from '@/hooks/useTokens';
import { useStaffAccess } from '@/store/billing/staffAccess';
import {
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { LockedRibbon } from './lockedAffordances';
import { PracticeAccessContext } from './practiceAccess';
import type { CatalogItemAccessState } from './practiceAccess';
import { PREMIUM_CONTENT, usePremiumFeature } from './premiumFeatures';
import { useAutoUnlock } from './autoUnlock';
import { TokenWall } from './TokenWall';
import { tokenCount, tokenOpens, useUnlockOffer } from './unlockOutcome';

export type { CatalogItemAccessState } from './practiceAccess';
export { PracticeAccessContext, usePracticeAccess, usePracticeAllowed } from './practiceAccess';

const VERDICT_OPEN: CatalogAccessVerdict = { locked: false, read: true, practice: true };

/**
 * Viewer identity for lock verdicts. Provider-less/unconfigured surfaces count
 * as anonymous — the positional gate stays fail-closed offline (bodies are
 * bundled anyway; this is a presentation gate).
 */
function useCatalogLockViewer(): CatalogLockViewer {
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const staff = useStaffAccess();
  const profile = auth?.profile ?? null;
  const signedIn =
    !!auth?.configured &&
    !!profile &&
    !profile.is_anonymous &&
    !auth.isAnonymous &&
    !auth.loading &&
    !auth.authUnavailable;
  // Comps and grandfathered plans exist only on `/api/billing/me`. The profile
  // pair stays free for those accounts, and this gate was still reading it, so
  // a paid comp met the token wall.
  const billedPlan = entitlements?.effectivePlanId;
  const profilePlan = effectivePlanId(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  // A failed billing read fail-closes a missing payload to Free. This gate
  // would then lock a subscriber out of problems they already hold. A payload
  // that is still here (a comp) keeps winning; otherwise the profile does.
  const plan = !signedIn
    ? 'free'
    : staff
      ? 'pro'
      : planHeldDuringOutage(entitlements?.meError, billedPlan, profilePlan);
  return {
    plan,
    isAnonymous: !signedIn,
  };
}

import { CatalogItemScenePreviewSlot } from '@/components/shared/surfaceSlots';

function CatalogItemScenePreviewBoundary({ children }: { readonly children: ReactNode }) {
  return (
    <ErrorBoundary
      onError={(error, info) =>
        reportCrash(error, {
          where: 'catalog-item-preview',
          extra: { componentStack: info.componentStack?.split('\n').slice(0, 8).join('\n') ?? '' },
        })
      }
      fallback={<p className="product-auth-gate__preview-unavailable">Preview unavailable.</p>}
    >
      {children}
    </ErrorBoundary>
  );
}

/**
 * A locked problem is still a problem, and the wall is the one place a visitor
 * decides whether it is worth an account. Only `problem` items have a scene to
 * show — a locked reading or quiz keeps the plain wall.
 */
function catalogItemScene(item: Item): { preview: ReactNode; previewLabel: string } | null {
  if (item.kind !== 'problem') return null;
  return {
    preview: (
      <CatalogItemScenePreviewBoundary key={item.id}>
        <Suspense fallback={null}>
          <CatalogItemScenePreviewSlot item={item} />
        </Suspense>
      </CatalogItemScenePreviewBoundary>
    ),
    previewLabel: `A look inside “${item.title}”`,
  };
}

/**
 * The sign-in wall. The ask is the free account — never a spend and never a
 * subscription that skips the free step in front of it. Learning content is not
 * priced (migration 270), so the wall names no tokens.
 */
function opensWholeProblem(cost: number | null): string {
  const phrase = tokenOpens(cost);
  return `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)} the whole problem`;
}

function CatalogItemAuthWall({
  item,
  proOnly,
  planLabel,
}: {
  item: Item;
  proOnly: boolean;
  planLabel: string;
}) {
  const perks = proOnly
    ? [
        `${planLabel} opens this problem`,
        'Pro saves your learning to your account and adds hosted runs',
      ]
    : [
        'The whole problem — Python solutions, scenes and its memory room',
        'Your bookmarks and tags kept on your account',
        'Pro saves your progress, notes and plans to your account and adds hosted runs',
      ];
  const scene = catalogItemScene(item);
  return (
    <ProductAuthGate
      variant="catalog-item"
      icon={<LockIcon className="h-6 w-6" strokeWidth={1.5} />}
      eyebrow={proOnly ? 'Pro problem' : 'Free account'}
      title={
        proOnly
          ? `Sign in to open “${item.title}” with ${planLabel}`
          : `Sign in free to open “${item.title}”`
      }
      lede={
        proOnly
          ? `This problem requires ${planLabel}. Sign in to open it with your plan.`
          : 'Sign in free to open this problem whole — its Python solutions, scenes and memory room.'
      }
      features={perks.map((label) => ({
        icon: <UnlockIcon className="h-4 w-4" strokeWidth={1.5} aria-hidden />,
        label,
      }))}
      {...(scene ?? {})}
      headingLevel="h1"
    />
  );
}

/** One identity for the life of the page — see `useCatalogItemAccess` below. */
const ACCESS_OPEN: CatalogItemAccessState = { state: 'open' };
const ACCESS_RESOLVING: CatalogItemAccessState = { state: 'resolving' };

export function useCatalogItemAccess(itemId: string): CatalogItemAccessState {
  const runtime = useAppRuntime();
  const liveCatalog = useLiveCatalog();
  const item = liveCatalog.getItem(itemId);
  const proOnly = isProOnlyProblem(item);
  const { allowed, resolved } = usePremiumFeature(PREMIUM_CONTENT);
  const viewer = useCatalogLockViewer();
  const freeSet = useFreeSetConfig();
  const tokenAccess = useProblemTokenAccess();
  const walletUnlimited = useTokensUnlimited();
  const staff = useStaffAccess();
  const { trusted: sessionTrusted, sessionExpired } = useSessionIntegrity();
  // The wallet's `unlimited` flag is cleared only on an identity change
  // (`accountKey`/`identityEpoch`), not on `sessionExpired` — a dead session
  // that has not yet cleared the auth profile would otherwise keep this open
  // the same way a stale `usePremiumFeature` answer would if it skipped
  // `integrity.trusted`. AND it here so both paths fail closed the same way.
  const unlimited = (walletUnlimited || staff) && sessionTrusted && !sessionExpired;
  const verdict = catalogAccessVerdict(
    liveCatalog,
    itemId,
    viewer,
    getLiveCatalogSource(runtime),
    freeSet,
  );
  // These states feed `PracticeAccessContext.Provider` at three call sites, so a
  // fresh object per render churned the context identity for every consumer.
  // The two constant states are module singletons; the locked one is memoized on
  // its own two fields.
  const lockedReason = verdict.reason ?? 'plan';
  const lockedRead = verdict.read === true;
  const lockedTargetId = proOnly ? null : tokenAccess.targetIdFor(itemId);
  const lockedState = useMemo<CatalogItemAccessState>(
    () => ({
      state: 'locked',
      reason: lockedReason,
      ...(lockedRead ? { read: true } : {}),
      ...(proOnly ? { proOnly: true } : {}),
      ...(lockedTargetId ? { tokenTargetId: lockedTargetId } : {}),
    }),
    [lockedReason, lockedRead, proOnly, lockedTargetId],
  );

  const devUnlock = billingDevUnlock();
  if (tokenAccess.unlockedFor(itemId)) return ACCESS_OPEN;
  if (!verdict.locked && verdict.reason === undefined) return ACCESS_OPEN;
  if (!resolved) return ACCESS_RESOLVING;
  if (devUnlock || (allowed && !(viewer.isAnonymous && item?.unlock?.requires_auth === true))) {
    return ACCESS_OPEN;
  }
  // Unlimited token allowances open metered problems, but an authored Pro
  // problem still needs its content entitlement.
  if (unlimited && !proOnly) return ACCESS_OPEN;
  return lockedState;
}

/**
 * Verdict flavor for list callbacks (chips, aria labels, fabricated unlock
 * hints). Unresolved entitlements count as locked — list hosts route through
 * `openProblem`, which lands on a wall, never on content.
 */
export function useCatalogItemVerdict(): (itemId: string) => CatalogAccessVerdict {
  const runtime = useAppRuntime();
  const liveCatalog = useLiveCatalog();
  const { allowed } = usePremiumFeature(PREMIUM_CONTENT);
  const viewer = useCatalogLockViewer();
  const { plan, isAnonymous } = viewer;
  const freeSet = useFreeSetConfig();
  const tokenAccess = useProblemTokenAccess();
  const walletUnlimited = useTokensUnlimited();
  const staff = useStaffAccess();
  const { trusted: sessionTrusted, sessionExpired } = useSessionIntegrity();
  // Same fail-closed pair as useCatalogItemAccess: a dead session can still
  // look trusted inside the grace window.
  const unlimited = (walletUnlimited || staff) && sessionTrusted && !sessionExpired;
  const tokenUnlockedFor = tokenAccess.unlockedFor;
  return useMemo(() => {
    // One verdict per item for the life of these inputs: list hosts (plan trays,
    // problem tables, mobile browse) call this once per row on every render, and
    // the anonymous branch of catalogAccessVerdict walks the free-set rules each
    // time. PlansHub wrapped the same function in a WeakMap for this reason.
    const devUnlock = billingDevUnlock();
    const verdicts = new Map<string, CatalogAccessVerdict>();
    return (itemId: string) => {
      const item = liveCatalog.getItem(itemId);
      const proOnly = isProOnlyProblem(item);
      if (devUnlock || (unlimited && !proOnly)) return VERDICT_OPEN;
      // Cards, chips and pool pitches read this. A token-unlocked problem that
      // still reported "locked" here would be advertised for sale twice and
      // excluded from the very pools it is now eligible for.
      if (tokenUnlockedFor(itemId)) return VERDICT_OPEN;
      let verdict = verdicts.get(itemId);
      if (!verdict) {
        verdict = catalogAccessVerdict(
          liveCatalog,
          itemId,
          { plan, isAnonymous },
          getLiveCatalogSource(runtime),
          freeSet,
        );
        verdicts.set(itemId, verdict);
      }
      if (allowed && !(isAnonymous && item?.unlock?.requires_auth === true)) return VERDICT_OPEN;
      return verdict;
    };
    // freeSet belongs here: without it an admin edit to the curated list leaves
    // every surface painting stale verdicts until a reload.
  }, [liveCatalog, allowed, unlimited, plan, isAnonymous, freeSet, tokenUnlockedFor, runtime]);
}

/**
 * Fold many item verdicts into the one reason to pitch, or null when nothing
 * is withheld. 'sign-in' wins the mixed case: an account opens at least those
 * items, and pitching a plan to someone who only needs to sign in is the
 * wrong ask. The single home for this precedence — surfaces that pitch a
 * whole pool (assessment, deck, walk) must agree on it.
 */
export function withheldLockReason(
  ids: Iterable<string>,
  verdictFor: (itemId: string) => CatalogAccessVerdict,
): CatalogLockReason | null {
  let reason: CatalogLockReason | null = null;
  for (const id of ids) {
    const verdict = verdictFor(id);
    if (!verdict.locked && verdict.reason === undefined) continue;
    if (verdict.reason === 'sign-in') return 'sign-in';
    reason = 'plan';
  }
  return reason;
}

/**
 * Practice predicate used by drills, runners, decks, and pools. Hard-lock
 * policy keeps this aligned with item-open access.
 */
export function useIsPracticeBlocked(): (itemId: string) => boolean {
  const verdictFor = useCatalogItemVerdict();
  return useCallback(
    (itemId: string) => {
      const verdict = verdictFor(itemId);
      return verdict.locked || verdict.reason !== undefined;
    },
    [verdictFor],
  );
}

/**
 * Wraps a problem/quiz surface and enforces the final render-layer wall. This
 * backstop covers cold deep links, browser history, and stale API snapshots.
 */
export function CatalogItemGate({
  item,
  children,
  resolvingFallback,
  preserveWhileResolving = false,
  requirePractice = false,
}: {
  item: Item;
  children: ReactNode;
  resolvingFallback?: ReactNode;
  /**
   * Keep `children` mounted while access is still resolving. A separate
   * fallback would mount the problem book, then mount it again when the
   * check finishes.
   */
  preserveWhileResolving?: boolean;
  requirePractice?: boolean;
}) {
  const access = useCatalogItemAccess(item.id);
  const proOnly = isProOnlyProblem(item);
  const tokens = useTokens();
  const entitlements = useOptionalEntitlements();
  const reloadTokens = tokens.refresh;
  const { sessionExpired, minPlan } = usePremiumFeature(PREMIUM_CONTENT);
  const tokenTargetId = access.state === 'locked' ? (access.tokenTargetId ?? null) : null;
  const offer = useUnlockOffer(
    tokenTargetId
      ? {
          action: TOKEN_ACTION_PROBLEM_UNLOCK,
          targetKind: TOKEN_TARGET_PROBLEM,
          targetId: tokenTargetId,
        }
      : null,
  );
  // Derived from the entitlement, not written out — a Starter-gated problem was
  // still announced as "a Pro problem". No catalog argument on purpose: the
  // PLAN_NAMES fallback names every plan id without pulling a billing fetch into
  // a gate that renders on every locked problem.
  const premiumPlanLabel = planDisplayName(minPlan);
  // A problem costs 1 token out of a monthly 1,000, so after the learner has
  // agreed to that ONCE the charge lands on its own and the header chip is what
  // reports it. The wall below is what asks the first time, and again once the
  // wallet runs low — see autoUnlock.ts for why those are the two moments worth
  // interrupting for.
  const auto = useAutoUnlock(offer, !sessionExpired);
  const runLimits = paidRunLimitsPhrase(useRunAllowances(minPlan));
  if (access.state === 'open' || (access.state === 'resolving' && preserveWhileResolving)) {
    return (
      <PracticeAccessContext.Provider
        value={access.state === 'open' ? ACCESS_OPEN : ACCESS_RESOLVING}
      >
        {children}
      </PracticeAccessContext.Provider>
    );
  }
  if (access.state === 'resolving') {
    if (resolvingFallback !== undefined) return <>{resolvingFallback}</>;
    // Silent and aria-hidden on purpose: this resolve is usually sub-100ms, and
    // announcing it would flash on every problem open.
    return (
      <div
        className="catalog-item-gate__resolving min-h-0 flex-1"
        data-testid="catalog-item-gate-resolving"
        aria-hidden="true"
      />
    );
  }
  if (auto.status === 'spending') {
    // A spend is not the same as a resolve: it is a round trip that moves a
    // learner's balance, and it must not be a silent blank region. Announced,
    // and named, so someone using a screen reader knows a token is being spent
    // rather than that the page went empty.
    return (
      <div
        className="catalog-item-gate__resolving flex min-h-0 flex-1 items-center justify-center"
        data-testid="catalog-item-gate-spending"
        role="status"
      >
        <p className="text-[length:var(--fs-sm)] text-ink2">Opening “{item.title}”…</p>
      </div>
    );
  }
  // The read tier renders the surface instead of replacing it. The context
  // below is what makes every drill, panel and section inside resolve to its
  // locked affordance — the same context the studio bodies already provide, so
  // nothing downstream needs to know a visitor is reading rather than paying.
  if (access.read && !requirePractice) {
    return (
      <PracticeAccessContext.Provider value={access}>
        <div className="catalog-item-gate__read flex h-full min-h-0 w-full flex-1 flex-col gap-3 overflow-hidden">
          <LockedRibbon title={item.title} />
          <div className="catalog-item-gate__body relative flex min-h-0 w-full flex-1 flex-col overflow-hidden">
            {children}
          </div>
        </div>
      </PracticeAccessContext.Provider>
    );
  }
  if (access.reason === 'sign-in' || !offer.signedIn) {
    return <CatalogItemAuthWall item={item} proOnly={proOnly} planLabel={premiumPlanLabel} />;
  }
  const scene = catalogItemScene(item);
  // A lapsed session is not a purchase decision: the viewer may already pay for
  // this, so they are told to sign back in before either ask is made.
  if (!sessionExpired && offer.outcome === 'token' && offer.target && offer.cost !== null) {
    return (
      <TokenWall
        rememberConsent
        target={offer.target}
        label="this problem"
        title={`Open “${item.title}” for ${tokenCount(offer.cost)}`}
        lede={`${opensWholeProblem(offer.cost)} for the rest of this token period. You have ${tokenCount(offer.balance)} left.`}
        planLabel={premiumPlanLabel}
        source="locked-catalog-item"
        headingLevel="h1"
        testId="catalog-item-token-wall"
        {...(auto.status === 'failed' ? { notice: auto.error } : {})}
        {...(scene ? { preview: scene.preview, previewLabel: scene.previewLabel } : {})}
      />
    );
  }
  if (!sessionExpired && offer.walletPending) {
    return (
      <div
        className="catalog-item-gate__resolving flex min-h-0 flex-1 items-center justify-center"
        data-testid="catalog-item-gate-wallet-pending"
        role="status"
      >
        <p className="text-[length:var(--fs-sm)] text-ink2">Checking your tokens…</p>
      </div>
    );
  }
  // A wallet that is still loading, or whose endpoint is down, reads as empty
  // here, so the plan is offered only once the wallet has answered. Learning
  // tokens are retired (migration 270): the pitch never states a balance.
  const walletAnswered = offer.signedIn && !sessionExpired && offer.walletKnown;
  // useUnlockOffer clears walletKnown for both a failed token read and a failed
  // plan read. Only the token failure should ask for the wallet again.
  const planUnread = entitlements?.meError === true && offer.signedIn && !sessionExpired;
  const balanceUnread =
    !planUnread && tokens.signedIn && tokens.errored && !offer.unlimited && !sessionExpired;
  const planPitch = `${premiumPlanLabel} opens it and adds ${runLimits} and verified submissions. Pro also saves your learning to your account on every device.`;
  return (
    <ProductPlanGate
      feature={PREMIUM_CONTENT}
      {...(scene ?? {})}
      title={
        sessionExpired
          ? `“${item.title}” is locked again`
          : proOnly
            ? `“${item.title}” requires ${premiumPlanLabel}`
            : planUnread
              ? 'We could not confirm your plan'
              : balanceUnread
                ? `“${item.title}” could not be opened`
                : `“${item.title}” needs ${premiumPlanLabel}`
      }
      lede={
        proOnly
          ? planPitch
          : balanceUnread
            ? 'Your token balance could not be read just now, so this stayed shut. Nothing was spent.'
            : planUnread
              ? 'A subscription you already have stays open. Nothing was charged.'
              : planPitch
      }
      headingLevel="h1"
      offerPlan={walletAnswered}
    >
      {balanceUnread ? (
        <button
          tabIndex={0}
          type="button"
          className="mt-3 rounded-lg border border-edge px-3 py-1.5 text-sm font-semibold text-ink"
          onClick={() => void reloadTokens()}
        >
          Try again
        </button>
      ) : null}
      {/* Renders only after a lapsed session, so a subscriber is told to sign
          back in rather than pitched a plan they already pay for. */}
      <SessionExpiredNotice className="mt-3 text-left" />
    </ProductPlanGate>
  );
}
