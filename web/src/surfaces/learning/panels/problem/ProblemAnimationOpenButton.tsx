import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { useToast } from '@/shell/ToastProvider';
import { DialogChunkFallback } from '@linearbits/design/components';
import { FilmIcon } from 'lucide-react';
import type { Item } from '@/content';
import {
  closeOverlay,
  openOverlay,
  readOverlayParam,
  updateOverlay,
  useOverlayClaim,
} from '@/lib/navigation/overlayRoute';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  mergeCatalogItemAccess,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import {
  tokenCount,
  type UnlockOffer,
  type UnlockTarget,
} from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import { PRO_LOCK_HOST, ProLockBadge } from '@linearbits/design/components/ProLockBadge';
import {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { listProblemAnimations } from '@/content/problemAnimations';
import { preloadableLazy } from '@/shell/preloadableLazy';
import './ProblemAnimationDialog.css';

const ProblemAnimationDialog = preloadableLazy(() =>
  import('./ProblemAnimationDialog').then((module) => module.ProblemAnimationDialog),
);

/**
 * The replay's chunk failed to load or its first render threw. Without its own
 * boundary that took down the surrounding panel, and the `anim` overlay param
 * kept re-opening the broken dialog on every retry: say so and close it.
 */
function AnimationDialogUnavailable({ onClose }: { onClose: () => void }) {
  const { push } = useToast();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    push("Couldn't open the animation. Check your connection and try again.", 'bad');
    onCloseRef.current();
  }, [push]);
  return null;
}

function lockedLabel(
  offer: UnlockOffer,
  planLabel: string,
  planUnread: boolean,
  planStillUnread: boolean,
): string {
  if (planStillUnread) return 'Show animation — checking your plan';
  if (offer.walletPending) return 'Show animation — checking your tokens';
  if (offer.ask === 'sign-in') return 'Show animation — sign in free';
  if (offer.ask === 'token' && offer.cost !== null) {
    return `Show animation — opens this problem for ${tokenCount(offer.cost)}, ${offer.balance} left`;
  }
  if (planUnread) return 'Show animation — we could not confirm your plan';
  if (offer.walletKnown === false) return 'Show animation — token balance could not be read';
  if (offer.balance > 0 && typeof offer.cost === 'number' && offer.cost > offer.balance) {
    return `Show animation — ${tokenCount(offer.balance)} left cannot cover it. ${tokenCount(offer.cost)} open this problem, and ${planLabel} opens it`;
  }
  if (typeof offer.cost === 'number' && offer.cost > 1) {
    return `Show animation — ${tokenCount(offer.cost)} open this problem, and ${planLabel} opens it`;
  }
  return `Show animation — ${planLabel} opens it`;
}

type ProblemAnimationOpenButtonProps = {
  item: Item;
  preferredInput?: unknown;
  className?: string;
};

/**
 * Compact film button that downloads the replay dialog only after an allowed
 * activation. Open state is `?anim={itemId}` (`&animv=` for a non-default
 * replay), so a refresh reopens the replay and Back closes it.
 */
export function ProblemAnimationOpenButton({
  item,
  preferredInput,
  className,
}: ProblemAnimationOpenButtonProps): ReactNode {
  const inheritedAccess = usePracticeAccess();
  const keyedAccess = useCatalogItemAccess(item.id);
  const access = mergeCatalogItemAccess(inheritedAccess, keyedAccess);
  // One problem_unlock opens the problem whole, the replay included — so a
  // viewer holding tokens is offered the spend rather than a plan pitch.
  const tokenTargetId = access.state === 'locked' ? (access.tokenTargetId ?? null) : null;
  const target = useMemo<UnlockTarget | null>(
    () =>
      tokenTargetId
        ? {
            action: TOKEN_ACTION_PROBLEM_UNLOCK,
            targetKind: TOKEN_TARGET_PROBLEM,
            targetId: tokenTargetId,
          }
        : null,
    [tokenTargetId],
  );
  const { promptLockedAccess, offer, planLabel, reloadWallet } = useLockedAccessPrompt(target);
  const entitlements = useOptionalEntitlements();
  const planUnread = entitlements?.meError === true && offer.signedIn;
  const planStillUnread = planPayloadUnread(entitlements) && offer.signedIn;
  const replayOn = useFeatureFlag('animation_replay');
  const animations = useMemo(() => (replayOn ? listProblemAnimations(item) : []), [item, replayOn]);
  // Problems the replay's own pager stepped to: the studio following one of
  // those keeps the replay open; any other problem change closes it.
  const pagedItemIds = useRef(new Set<string>());
  const open = useOverlayClaim('anim', animations.length > 0 ? item.id : null, {
    follow: (nextId) => pagedItemIds.current.has(nextId),
  });
  useEffect(() => {
    if (!open) pagedItemIds.current.clear();
  }, [open]);
  const itemIdRef = useRef(item.id);
  itemIdRef.current = item.id;
  useEffect(() => {
    // Closed only by a real lock, and only when the verdict lands on it: a
    // token spend asks for the replay while the item still reads locked, and
    // 'resolving' is the transient read after it — neither may drop it.
    if (access.state === 'locked' && readOverlayParam('anim') === itemIdRef.current) {
      closeOverlay('anim');
    }
  }, [access.state]);
  if (animations.length === 0) return null;

  const locked = access.state === 'locked';
  const expanded = access.state === 'open' && open;
  const warmReplay = () => {
    if (access.state === 'open') void ProblemAnimationDialog.preload();
  };
  const label = locked
    ? lockedLabel(offer, planLabel, planUnread, planStillUnread)
    : access.state === 'resolving'
      ? 'Checking animation access'
      : 'Show animation';

  return (
    <>
      <button
        tabIndex={0}
        type="button"
        className={['two-sum-steps__anim-btn nowheel nodrag', locked && PRO_LOCK_HOST, className]
          .filter(Boolean)
          .join(' ')}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        disabled={access.state === 'resolving'}
        data-animation-locked={locked ? '' : undefined}
        data-open={expanded ? '' : undefined}
        onPointerEnter={warmReplay}
        onFocus={warmReplay}
        onClick={(event) => {
          event.stopPropagation();
          if (access.state === 'locked') {
            if (planStillUnread || offer.walletPending) return;
            if (planUnread) {
              void entitlements?.refresh?.();
              return;
            }
            if (offer.ask === 'plan' && offer.walletKnown === false) {
              void reloadWallet();
              return;
            }
            promptLockedAccess({
              reason: offer.ask,
              feature: 'the animation',
              source: 'locked-problem-animation',
              ...(offer.ask === 'token' && offer.target
                ? {
                    token: offer.target,
                    onUnlocked: () => openOverlay('anim', item.id),
                  }
                : {}),
            });
            return;
          }
          openOverlay('anim', item.id);
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <FilmIcon className="two-sum-steps__anim-glyph" aria-hidden />
        {locked ? (
          <ProLockBadge
            kind={offer.ask === 'token' && !planStillUnread && !planUnread ? 'token' : 'lock'}
          />
        ) : null}
      </button>
      {expanded ? (
        <ErrorBoundary
          label="problem-animation-dialog"
          fallback={<AnimationDialogUnavailable onClose={() => closeOverlay('anim')} />}
        >
          <Suspense fallback={<DialogChunkFallback label="Loading animation…" />}>
            <ProblemAnimationDialog
              item={item}
              animations={animations}
              preferredInput={preferredInput}
              initialAnimationId={readOverlayParam('animv')}
              onAnimationChange={(animationId) => updateOverlay({ animv: animationId })}
              onSelectItem={(nextItem) => pagedItemIds.current.add(nextItem.id)}
              onClose={() => closeOverlay('anim')}
            />
          </Suspense>
        </ErrorBoundary>
      ) : null}
    </>
  );
}
