import { useId, type CSSProperties } from 'react';
import { Loader2Icon, LockIcon, ArrowUpRightIcon } from 'lucide-react';
import {
  useLiveProblemUnlockBalance,
  useLiveProblemUnlockCost,
  useLockHold,
  type LockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { tokenCount } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { PlanArt } from '../planArt';
import type { PlanItemsAccess } from '../planState/usePlanItemsAccess';
import { FALLBACK_TINTS, type PlanTemplateView } from '../data/planTemplatesApi';
import { DifficultyDots, formatMinutes, TimeChip } from './CardChrome';
import { countLabel } from '@/lib/utils/plural';

/** Names a token only while the server prices a problem; otherwise the plan opens it. */
export function planLockedNeed(
  hold: LockHold,
  signInUnlocks: boolean,
  problemCost: number | null,
  balance?: number | null,
): string {
  if (hold === 'pending') return 'the plan to finish loading';
  if (hold === 'unconfirmed') return 'a confirmed plan';
  if (signInUnlocks) return 'a free account';
  if (
    typeof balance === 'number' &&
    balance > 0 &&
    typeof problemCost === 'number' &&
    problemCost > balance
  ) {
    return `${tokenCount(balance)} left cannot cover it, or Pro`;
  }
  if (typeof problemCost === 'number' && problemCost > 0) {
    return problemCost === 1
      ? 'a token or Pro'
      : `${problemCost.toLocaleString('en-US')} tokens or Pro`;
  }
  return 'Pro';
}
import { PlanCompanyTags } from './PlanCompanyTags';
import { usePlanTemplateImpression } from '../usePlanTemplateImpression';

/**
 * Gallery card for a starter template. The whole card is one button (single
 * tab stop); opening its sheet keeps the learner in the collection gallery.
 */
export function PlanTemplateCard({
  template,
  index,
  busy,
  disabled,
  access,
  plansLocked = false,
  onUse,
}: {
  template: PlanTemplateView;
  index: number;
  busy: boolean;
  disabled: boolean;
  /** Resolved once by the hub for every card — see `planItemsAccessFor`. */
  access: PlanItemsAccess;
  /** True when the viewer lacks the `plans` entitlement (clicking prompts Pro). */
  plansLocked?: boolean;
  onUse: (template: PlanTemplateView) => void;
}) {
  const impressionRef = usePlanTemplateImpression<HTMLDivElement>(template.id);
  const companyDescriptionId = useId();
  const accent =
    template.accent ?? FALLBACK_TINTS[index % FALLBACK_TINTS.length] ?? 'var(--accent)';
  const minutesLabel =
    template.totalEstimatedMinutes > 0
      ? `, about ${formatMinutes(template.totalEstimatedMinutes)}`
      : '';
  // Templates advertise their whole membership, so a card that would otherwise
  // read as "9 problems" to someone who can open three has to say so.
  const { lockedCount, signInUnlocks } = access;
  const lockHold = useLockHold();
  const problemCost = useLiveProblemUnlockCost();
  const problemBalance = useLiveProblemUnlockBalance();
  const lockedNeed = planLockedNeed(lockHold, signInUnlocks, problemCost, problemBalance);
  const lockedLabel = lockedCount > 0 ? `, ${lockedCount} locked` : '';

  return (
    <div
      ref={impressionRef}
      className="plan-art-card group bg-surface-100 border-border-default"
      style={
        {
          '--plan-art-accent': accent,
          '--stagger': Math.min(index, 12),
        } as CSSProperties
      }
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => onUse(template)}
        disabled={disabled || busy || template.itemIds.length === 0}
        aria-haspopup="dialog"
        aria-label={`Explore set: ${template.title} — ${countLabel(template.problemCount, 'problem')}${minutesLabel}${plansLocked ? ', Pro' : lockedLabel}`}
        aria-describedby={companyDescriptionId}
        className="plan-art-card__hit flex w-full flex-col text-left disabled:cursor-not-allowed"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden">
          <PlanArt
            artId={template.id}
            accent={accent}
            animated={false}
            className="absolute inset-0 h-full w-full transition-transform duration-300 motion-safe:group-hover:scale-105"
          />
          <div className="plan-art-card__scrim" aria-hidden />
          {template.totalEstimatedMinutes > 0 && (
            <TimeChip minutes={template.totalEstimatedMinutes} className="absolute right-2 top-2" />
          )}
          <span
            className={cn(
              'pointer-events-none absolute bottom-2.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5',
              'rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-sm',
              'opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100',
            )}
          >
            {busy ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : plansLocked ? (
              <LockIcon className="h-3.5 w-3.5" />
            ) : (
              <ArrowUpRightIcon className="h-3.5 w-3.5" />
            )}
            {plansLocked ? 'Pro set' : 'Explore set'}
          </span>
        </div>
        <div className="flex w-full flex-col gap-1 p-4">
          <p className="line-clamp-2 font-semibold leading-tight text-ink">{template.title}</p>
          <p className={cn('line-clamp-2 text-ink3', chromeText.xs)}>{template.tagline}</p>
          <PlanCompanyTags id={companyDescriptionId} itemIds={template.itemIds} compact />
        </div>
        <div className="mt-auto flex w-full items-center justify-between gap-2 border-t border-border-muted bg-surface-75 px-4 py-2.5">
          <span className="flex min-w-0 items-center gap-1.5 font-mono text-[length:var(--fs-2xs)] tabular-nums text-ink3">
            {countLabel(template.problemCount, 'problem')}
            {lockedCount > 0 ? (
              <span
                className="inline-flex items-center gap-0.5"
                aria-hidden
                data-testid="plan-template-locked"
                title={`${countLabel(lockedCount, 'problem')} ${
                  lockedCount === 1 ? 'needs' : 'need'
                } ${lockedNeed}`}
              >
                <LockIcon className="h-2.5 w-2.5" />
                {lockedCount}
              </span>
            ) : null}
          </span>
          <DifficultyDots counts={template.difficulty} />
        </div>
      </button>
    </div>
  );
}
