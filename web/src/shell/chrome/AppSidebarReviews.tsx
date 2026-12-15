import { useMemo, useRef } from 'react';
import { Play } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Item } from '@/content/types';
import { srsSnapshot } from '@/store/persistence';
import { schedulableSrsCards, useReviewQueue } from '@/store/study';
import {
  continueReviewSession,
  resumeOrStartServerReviewSession,
  startReviewSession,
  useReviewOwnerGuard,
} from '@/store/study/reviewSession';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { ROW, ROW_IDLE } from './appSidebarRow';

const DUE_PREVIEW = 5;

/** Spaced-review CTA + short due queue — studio rail value now lives here. */
export function ReviewsSection({ rail }: { rail: boolean }) {
  const auth = useAuthOptional();
  const ownerId = auth?.userId ?? '';
  const isCurrentOwner = useReviewOwnerGuard(ownerId);
  const catalog = useLiveCatalog();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const { openProblem } = useWorkspaceNavigation();
  const memorization = useMemorizationEntitlement();
  const reviewAllowedRef = useRef(memorization.allowed);
  reviewAllowedRef.current = memorization.allowed;
  const signedIn = Boolean(auth?.configured && auth.profile && !auth.isAnonymous);
  // Off by the operator switch is a pause, not a plan lock: it has nothing to sell.
  const reviewsFlagOn = useFeatureFlag('memorization');
  const memorizationPlan = useFeaturePlanPrompt('memorization', 'sidebar-reviews');
  const savedLearningPlan = useFeaturePlanPrompt('personalization', 'sidebar-reviews');
  const paused = signedIn && !reviewsFlagOn;
  const dueQueue = useReviewQueue();
  const dueCount = dueQueue.length;
  const dueRows = useMemo(() => {
    const rows: { id: string; title: string; queueIndex: number; kind: Item['kind'] }[] = [];
    for (let i = 0; i < dueQueue.length && rows.length < DUE_PREVIEW; i++) {
      const id = dueQueue[i]!;
      const item = catalog.getItem(id);
      if (!item) continue;
      rows.push({ id, title: item.title, queueIndex: i, kind: item.kind });
    }
    return rows;
  }, [catalog, dueQueue]);
  const moreDue = Math.max(0, dueCount - dueRows.length);

  const startReview = async () => {
    if (!reviewAllowedRef.current || !isCurrentOwner(ownerId)) return;
    const cards = schedulableSrsCards(srsSnapshot().cards, catalog);
    const freshDue = Object.values(cards)
      .filter((card) => card.due <= Date.now())
      .sort((a, b) => a.due - b.due)
      .map((card) => card.problemId);
    const local =
      continueReviewSession(cards, ownerId) ||
      (freshDue.length ? startReviewSession(freshDue, ownerId) : null);
    if (local) {
      openProblem(local, { stage: 'run' });
      return;
    }
    const id = await resumeOrStartServerReviewSession(
      cards,
      ownerId,
      catalog,
      () => isCurrentOwner(ownerId) && reviewAllowedRef.current,
    );
    if (id && isCurrentOwner(ownerId) && reviewAllowedRef.current)
      openProblem(id, { stage: 'run' });
  };

  if (!memorization.resolved && !memorization.allowed) return null;

  return (
    <div className="app-sidebar__reviews">
      {/* One element in both presentations: the rail hides the label and
          badge in CSS, so focus survives the flyout opening around it. */}
      {memorization.allowed ? (
        <button
          type="button"
          data-sidebar-destination
          onClick={() => void startReview()}
          aria-label={dueCount > 0 ? `Reviews due, ${dueCount}` : 'Check for due reviews'}
          title={
            rail
              ? dueCount > 0
                ? `Reviews due (${dueCount})`
                : 'Check for due reviews'
              : undefined
          }
          data-due={dueCount > 0 ? 'true' : undefined}
          className={cn(ROW, 'w-full', dueCount > 0 ? 'text-accent hover:bg-accentbg' : ROW_IDLE)}
        >
          <Play className="shrink-0" strokeWidth={1.85} aria-hidden />
          <span className="app-sidebar__label min-w-0 flex-1 truncate">
            {dueCount > 0 ? 'Reviews due' : 'Check for due reviews'}
          </span>
          {dueCount > 0 ? <span className="app-sidebar__badge shrink-0">{dueCount}</span> : null}
        </button>
      ) : (
        <button
          type="button"
          disabled={paused}
          onClick={
            paused
              ? undefined
              : signedIn
                ? memorizationPlan.locked
                  ? memorizationPlan.prompt
                  : savedLearningPlan.prompt
                : () => openAuthDialog({ tab: 'signup', source: 'sidebar-reviews' })
          }
          aria-label={
            paused
              ? 'Spaced review paused'
              : signedIn
                ? `Spaced review${PRO_LOCK_SR_SUFFIX}`
                : `Spaced review, sign in free${PRO_LOCK_SR_SUFFIX}`
          }
          title={
            rail
              ? paused
                ? 'Spaced review temporarily paused'
                : signedIn
                  ? `Spaced review · comes with ${memorizationPlan.planName}`
                  : 'Spaced review · Sign in free'
              : undefined
          }
          data-plan-locked={paused ? undefined : ''}
          className={cn(ROW, ROW_IDLE, 'w-full', paused && 'cursor-default opacity-55')}
        >
          <ProLockGlyph locked={!paused}>
            <Play className="shrink-0" strokeWidth={1.85} aria-hidden />
          </ProLockGlyph>
          <span className="app-sidebar__label min-w-0 flex-1 truncate">
            {paused
              ? 'Spaced review · Paused'
              : signedIn
                ? `Spaced review · ${memorizationPlan.planName}`
                : 'Spaced review · Sign in free'}
          </span>
        </button>
      )}
      {dueRows.length > 0 ? (
        <div
          className="app-sidebar__due flex flex-col gap-px"
          role="group"
          aria-label="Due for review"
        >
          {dueRows.map((row, index) => {
            const lock = catalogLockPresentation(
              catalog.getItem(row.id),
              lockVerdictFor(row.id),
              lockHold,
            );
            return (
              <button
                key={row.id}
                type="button"
                data-sidebar-destination
                onClick={() => {
                  if (!memorization.allowed || !isCurrentOwner(ownerId)) return;
                  const fromIndex = dueQueue.slice(row.queueIndex);
                  startReviewSession(fromIndex.length ? fromIndex : [row.id], ownerId);
                  openProblem(row.id, { stage: 'run' });
                }}
                title={row.title}
                aria-label={`${row.title}${lock.ariaSuffix}`}
                className={cn(ROW, ROW_IDLE, 'w-full')}
              >
                <span className="app-sidebar__due-index shrink-0 font-mono tabular-nums text-ink3">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{row.title}</span>
                {lock.locked ? (
                  <ContentLockChip
                    data-testid="sidebar-due-lock"
                    unlock={lock.unlock}
                    itemKind={row.kind}
                    className="shrink-0"
                  />
                ) : null}
              </button>
            );
          })}
          {moreDue > 0 ? (
            <button
              type="button"
              data-sidebar-destination
              onClick={() => void startReview()}
              className={cn(ROW, ROW_IDLE, 'w-full text-ink3')}
            >
              <span className="app-sidebar__due-index shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate">+{moreDue} more</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
