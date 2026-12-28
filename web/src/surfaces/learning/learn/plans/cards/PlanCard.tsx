import { memo, useId, type CSSProperties } from 'react';
import {
  ArchiveIcon as Archive,
  ArchiveRestoreIcon,
  EyeIcon,
  PlayIcon,
  Trash2Icon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { isPrepPlanArchived, type PrepPlanSummary } from '../data/prepPlansApi';
import { PlanArt } from '../planArt';
import { ProgressRing } from './CardChrome';
import { PlanCompanyTags } from './PlanCompanyTags';
import { PLAN_TEMPLATES } from '../data/planTemplates';
import { companyForPlanTemplate } from '../data/companyPlanTemplates';

const PLAN_TEMPLATE_ITEMS_BY_ID = new Map(
  PLAN_TEMPLATES.map((template) => [template.id, template.itemIds]),
);

/**
 * Card for a saved plan. One primary button opens the plan; the resume,
 * archive and delete controls come after it in DOM order (secondary tab stops)
 * so they never nest buttons. Gallery density uses an art-region overlay; row
 * density (the Practice rail) keeps resume visible as a compact icon. An
 * archived plan still opens, but offers restore instead of resume.
 */
export const PlanCard = memo(function PlanCard({
  plan,
  index,
  onOpen,
  onStart,
  onDelete,
  onArchive,
  layout = 'gallery',
}: {
  plan: PrepPlanSummary;
  index: number;
  onOpen: () => void;
  onStart: () => void;
  onDelete: () => void;
  /** Archive an active plan, or restore an archived one. Omitted hides the control. */
  onArchive?: (() => void) | undefined;
  layout?: 'gallery' | 'row';
}) {
  const companyDescriptionId = useId();
  const empty = plan.itemCount === 0;
  const archived = isPrepPlanArchived(plan);
  const archiveLabel = `${archived ? 'Restore' : 'Archive'} session: ${plan.title}`;
  const ArchiveIcon = archived ? ArchiveRestoreIcon : Archive;
  const preferredCompanyId = companyForPlanTemplate(plan.sourceTemplateId)?.id;
  const taggedItemIds =
    plan.itemIds ??
    (plan.sourceTemplateId ? PLAN_TEMPLATE_ITEMS_BY_ID.get(plan.sourceTemplateId) : undefined) ??
    [];

  if (layout === 'row') {
    return (
      <div
        className="plan-row-card group bg-surface-100 border-border-default"
        style={{ '--stagger': Math.min(index, 12) } as CSSProperties}
      >
        <button
          tabIndex={0}
          type="button"
          onClick={onOpen}
          aria-label={`Open session: ${plan.title} — ${plan.completedCount} of ${plan.itemCount} complete, updated ${relativeTime(plan.updatedAt)}`}
          aria-describedby={companyDescriptionId}
          className="plan-row-card__hit text-left"
        >
          <div className="plan-row-card__art">
            <PlanArt
              artId={empty ? 'empty' : plan.id}
              animated={false}
              className="absolute inset-0 h-full w-full"
            />
          </div>
          <div className="plan-row-card__meta">
            <p className="line-clamp-2 break-words font-semibold leading-tight text-ink">
              {plan.title}
            </p>
            <PlanCompanyTags
              id={companyDescriptionId}
              itemIds={taggedItemIds}
              preferredCompanyId={preferredCompanyId}
              compact
            />
            <p className={cn('mt-0.5 font-mono tabular-nums text-ink3', chromeText.xs)}>
              {plan.completedCount}/{plan.itemCount} · updated {relativeTime(plan.updatedAt)}
            </p>
          </div>
          <ProgressRing value={plan.completedCount} max={plan.itemCount} size={28} />
        </button>
        <div className="plan-row-card__actions">
          {archived ? null : (
            <button
              tabIndex={0}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (empty) onOpen();
                else onStart();
              }}
              aria-label={`${empty ? 'Open' : 'Resume'} ${plan.title}, updated ${relativeTime(plan.updatedAt)}`}
              className="plan-row-card__resume"
            >
              {empty ? <EyeIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
            </button>
          )}
          {onArchive ? (
            <button
              tabIndex={0}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onArchive();
              }}
              aria-label={archiveLabel}
              title={archived ? 'Restore to your sessions' : 'Archive for reference'}
              className="plan-row-card__archive"
              data-archived={archived ? 'true' : undefined}
            >
              <ArchiveIcon className="h-3.5 w-3.5" />
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            aria-label={`Delete session: ${plan.title}, updated ${relativeTime(plan.updatedAt)}`}
            className="plan-row-card__delete"
          >
            <Trash2Icon className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="plan-art-card group"
      style={{ '--stagger': Math.min(index, 12) } as CSSProperties}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={onOpen}
        aria-label={`Open session: ${plan.title} — ${plan.completedCount} of ${plan.itemCount} complete, updated ${relativeTime(plan.updatedAt)}`}
        aria-describedby={companyDescriptionId}
        className="plan-art-card__hit flex w-full flex-col text-left"
      >
        <div className="relative aspect-[16/9] w-full overflow-hidden">
          <PlanArt
            artId={empty ? 'empty' : plan.id}
            animated={false}
            className="absolute inset-0 h-full w-full transition-transform duration-300 motion-safe:group-hover:scale-105"
          />
          <div className="plan-art-card__scrim" aria-hidden />
        </div>
        <div className="flex w-full items-center gap-3 border-t border-border-muted bg-surface-75 p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold leading-tight text-ink">{plan.title}</p>
            <PlanCompanyTags
              id={companyDescriptionId}
              itemIds={taggedItemIds}
              preferredCompanyId={preferredCompanyId}
              compact
            />
            <p className={cn('mt-1 font-mono tabular-nums text-ink3', chromeText.xs)}>
              {plan.completedCount}/{plan.itemCount} · updated {relativeTime(plan.updatedAt)}
            </p>
          </div>
          <ProgressRing value={plan.completedCount} max={plan.itemCount} />
        </div>
      </button>

      {/* Overlay controls, aligned to the art region via an aspect-ratio mirror. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] aspect-[16/9]">
        <button
          tabIndex={0}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={`Delete session: ${plan.title}, updated ${relativeTime(plan.updatedAt)}`}
          className={cn(
            'plan-art-card__chip pointer-events-auto absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full text-ink3',
            'opacity-0 transition hover:border-bad/50 hover:text-bad',
            'focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100',
          )}
        >
          <Trash2Icon className="h-4 w-4" />
        </button>
        {onArchive ? (
          <button
            tabIndex={0}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onArchive();
            }}
            aria-label={archiveLabel}
            title={archived ? 'Restore to your sessions' : 'Archive for reference'}
            className={cn(
              'plan-art-card__chip pointer-events-auto absolute right-11 top-2 grid h-8 w-8 place-items-center rounded-full text-ink3',
              'opacity-0 transition hover:text-ink',
              'focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100',
            )}
          >
            <ArchiveIcon className="h-4 w-4" />
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          hidden={archived}
          onClick={(e) => {
            e.stopPropagation();
            if (empty) onOpen();
            else onStart();
          }}
          aria-label={`${empty ? 'Open' : 'Resume'} ${plan.title}, updated ${relativeTime(plan.updatedAt)}`}
          className={cn(
            'pointer-events-auto absolute bottom-2.5 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5',
            'rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-sm',
            'opacity-0 transition-opacity hover:opacity-90',
            'focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100',
          )}
        >
          {empty ? <EyeIcon className="h-3.5 w-3.5" /> : <PlayIcon className="h-3.5 w-3.5" />}
          {empty ? 'Open' : 'Resume'}
        </button>
      </div>
    </div>
  );
});
