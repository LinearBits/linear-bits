import { useMemo, useState } from 'react';
import {
  ArrowLeftIcon,
  BookmarkPlusIcon,
  FlameIcon,
  LayersIcon,
  Loader2Icon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  TargetIcon,
  TrendingUpIcon,
  type LucideIcon,
} from 'lucide-react';
import type { SessionDraft, SessionDraftItem, SessionReasonCode } from '@linearbits/shared';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { Meter } from '@linearbits/design/components';
import { useCatalog } from '@/content/catalogLive';
import { DIFFICULTY_TINT } from '@/content/difficultyTint';
import { getCategoryById } from '@/content/taxonomy';
import { studioChrome } from '@/shell/studioChrome';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { formatMinutes } from '../cards/CardChrome';
import type { SessionSource } from './useSessionBuilder';

const REASON_BADGES: Record<
  SessionReasonCode,
  { label: string; icon: LucideIcon; className: string }
> = {
  warmup: { label: 'warm-up', icon: FlameIcon, className: 'bg-panel2 text-ink2' },
  overdue_review: { label: 'review', icon: RotateCcwIcon, className: 'bg-warnbg text-warn' },
  weak_skill: { label: 'weak spot', icon: TargetIcon, className: 'bg-badbg text-bad' },
  coverage: { label: 'coverage', icon: LayersIcon, className: 'bg-accentbg text-accent' },
  stretch: { label: 'stretch', icon: TrendingUpIcon, className: 'bg-goodbg text-good' },
};

function ReasonBadge({ reason }: { reason: SessionReasonCode }) {
  const badge = REASON_BADGES[reason];
  const Icon = badge.icon;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5',
        'text-[length:var(--fs-2xs)] font-medium',
        badge.className,
      )}
    >
      <Icon className="h-3 w-3" aria-hidden />
      {badge.label}
    </span>
  );
}

function PreviewRow({
  item,
  index,
  title,
  available,
}: {
  item: SessionDraftItem;
  index: number;
  title: string;
  /** False when the client catalog can't open this item — rendered muted. */
  available: boolean;
}) {
  return (
    <li
      className={cn(
        'flex items-center gap-2.5 rounded-xl border px-3 py-2 motion-safe:animate-[browse-rail-rise_260ms_ease_backwards]',
        available ? 'border-edge bg-panel2/60' : 'border-dashed border-edge2 bg-panel2/30',
      )}
      style={{ animationDelay: `${Math.min(index, 12) * 45}ms` }}
    >
      <span
        className={cn('h-2 w-2 shrink-0 rounded-full', !available && 'opacity-50')}
        style={{ background: DIFFICULTY_TINT[item.difficulty] }}
        aria-label={item.difficulty}
        role="img"
      />
      <span
        className={cn(
          'min-w-0 flex-1 truncate',
          available ? 'text-ink' : 'text-ink3',
          chromeText.sm,
        )}
      >
        {title}
      </span>
      {available ? (
        <>
          <span className="font-mono text-[length:var(--fs-2xs)] tabular-nums text-ink3">
            {formatMinutes(item.estimatedMinutes)}
          </span>
          <ReasonBadge reason={item.reason} />
        </>
      ) : (
        <span className="shrink-0 text-[length:var(--fs-2xs)] italic text-ink3">
          not available offline
        </span>
      )}
    </li>
  );
}

/**
 * Read-only draft review: budget meter, category coverage, per-item reason
 * badges, and the act-on-it row (Start now / Save as plan / Shuffle / Adjust).
 */
export function SessionPreview({
  draft,
  source,
  busy,
  saveError,
  saveLocked = false,
  onStartNow,
  onSaveAsPlan,
  onShuffle,
  onAdjust,
}: {
  draft: SessionDraft;
  source: SessionSource;
  /** True while the draft is being persisted as a plan. */
  busy: boolean;
  /** Save-step error message; the act-on-it buttons double as the retry. */
  saveError?: string | null;
  /** Saving is plan-held and the viewer is known not to hold it. */
  saveLocked?: boolean;
  onStartNow: () => void;
  onSaveAsPlan: () => void;
  onShuffle: () => void;
  onAdjust: () => void;
}) {
  const { catalog } = useCatalog();
  const [spin, setSpin] = useState(0);

  const overBudget = draft.totalMinutes > draft.budgetMinutes;
  const groups = useMemo(
    () =>
      draft.categoryCoverage.map((row) => ({
        categoryId: row.categoryId,
        count: row.count,
        title: getCategoryById(row.categoryId)?.title ?? row.categoryId,
        items: draft.items.filter((item) => item.categoryId === row.categoryId),
      })),
    [draft],
  );
  const sequence = useMemo(() => {
    const sections: { categoryId: string; title: string; items: SessionDraftItem[] }[] = [];
    for (const item of draft.items) {
      const previous = sections[sections.length - 1];
      if (previous?.categoryId === item.categoryId) previous.items.push(item);
      else
        sections.push({
          categoryId: item.categoryId,
          title: getCategoryById(item.categoryId)?.title ?? item.categoryId,
          items: [item],
        });
    }
    return sections;
  }, [draft.items]);

  return (
    <div className="flex flex-col gap-4">
      {/* Budget strip */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-sm font-semibold tabular-nums text-ink">
            {draft.totalMinutes} / {draft.budgetMinutes} min
          </span>
          {source === 'local' && (
            <span className={studioChrome.metaLabel}>generated on this device</span>
          )}
        </div>
        <Meter
          value={draft.totalMinutes}
          max={draft.budgetMinutes}
          tone={overBudget ? 'warn' : 'accent'}
          height={4}
          label="Session minutes against budget"
        />
        <div className="flex flex-wrap gap-1.5">
          {groups.map((group) => (
            <span
              key={group.categoryId}
              className="inline-flex items-center gap-1 rounded-full border border-edge bg-panel2 px-2 py-0.5 font-mono text-[length:var(--fs-2xs)] tabular-nums text-ink3"
            >
              {group.title} · {group.count}
            </span>
          ))}
        </div>
      </div>

      {/* Fill warnings worth surfacing to the learner */}
      {draft.warnings.includes('focus_unknown') && (
        <p className={cn('text-ink3', chromeText.xs)}>
          We couldn&rsquo;t match your focus to available topics — showing a general set instead.
        </p>
      )}
      {draft.warnings.includes('focus_relaxed') && (
        <p className={cn('text-ink3', chromeText.xs)}>
          Not enough problems in your focus — added related ones to fill the budget.
        </p>
      )}
      {draft.warnings.includes('underfilled') && (
        <p className={cn('text-ink3', chromeText.xs)}>
          Not enough unfinished problems to fill this budget — the session runs short.
        </p>
      )}
      {overBudget && (
        <p className={cn('text-warn', chromeText.xs)}>This session runs a little over budget.</p>
      )}

      {/* Keep the draft's run order; repeat a category heading if it reappears. */}
      <div className="flex flex-col gap-3">
        {sequence.map((group, sectionIndex) => (
          <section key={`${group.categoryId}-${sectionIndex}`} aria-label={group.title}>
            <span className={studioChrome.metaLabel}>{group.title}</span>
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {group.items.map((item, index) => {
                const resolved = catalog.getItem(item.itemId);
                return (
                  <PreviewRow
                    key={item.itemId}
                    item={item}
                    index={index}
                    title={resolved?.title ?? item.itemId}
                    available={resolved != null}
                  />
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {/* Save-step error — the Start now / Save as plan buttons below retry it. */}
      {saveError && (
        <p className={cn('text-bad', chromeText.xs)} role="alert">
          {saveError}
        </p>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          tabIndex={0}
          type="button"
          onClick={onStartNow}
          disabled={busy || draft.items.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90 disabled:opacity-50"
        >
          {busy ? (
            <Loader2Icon className="h-4 w-4 animate-spin" />
          ) : (
            <PlayIcon className="h-4 w-4" />
          )}
          Start now
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onSaveAsPlan}
          disabled={busy || draft.items.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl border border-edge px-4 py-2 text-sm font-medium text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink disabled:opacity-50"
        >
          <ProLockGlyph locked={saveLocked}>
            <BookmarkPlusIcon className="h-4 w-4" />
          </ProLockGlyph>
          Save session
          {saveLocked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
        </button>
        <button
          tabIndex={busy ? -1 : 0}
          type="button"
          onClick={() => {
            setSpin((prev) => prev + 1);
            onShuffle();
          }}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-50"
        >
          <RotateCwIcon
            key={spin}
            className={cn('h-4 w-4', spin > 0 && 'motion-safe:animate-[spin_500ms_ease-out]')}
          />
          Shuffle
        </button>
        <button
          tabIndex={busy ? -1 : 0}
          type="button"
          onClick={onAdjust}
          disabled={busy}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-50"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Adjust
        </button>
      </div>
    </div>
  );
}
