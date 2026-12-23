import { memo, useCallback, useMemo, useState } from 'react';
import {
  BookmarkIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  CircleIcon,
  CircleDotIcon,
  PlayIcon,
} from 'lucide-react';
import { DifficultyChip } from '@linearbits/design/components';
import { browseBreadcrumbForItem } from '@/content/browse';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Difficulty, Item } from '@/content/types';
import { useSyncedStudyLists } from '@/hooks/useStudyListsSync';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { cn } from '@/lib/utils/cn';
import { toggleBookmark, useBookmarks } from '@/store/persistence/bookmarks';
import { EMPTY_STUDY_LIST_IDS } from '@/store/persistence/studyLists';
import type { LearningItemState } from '@/store/study';
import { libraryPatternLabel } from '@/store/study/libraryPreview';
import { statusTone } from '@/store/study/studioTableCells';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
  type LockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  CompanyFrequencyMeter,
  CompanyInterviewTags,
} from '@/surfaces/learning/learn/problems/company-tags';

const STATUS_ICON = {
  'not-started': CircleIcon,
  'in-progress': CircleDotIcon,
  completed: CheckCircle2Icon,
  mastered: CheckCircle2Icon,
} as const;

export interface StudioLibraryGroupedViewProps {
  items: readonly Item[];
  blindMode?: boolean;
  learningStateFor: (item: Item) => LearningItemState;
  onOpen: (id: string) => void;
  onSelectCompany?: (companyId: string) => void;
  onPickTopic?: (categoryId: string) => void;
}

interface GroupedItemEntry {
  readonly item: Item;
  readonly canonicalId: string;
  readonly status: LearningItemState['status'];
}

interface TopicBucket {
  id: string;
  title: string;
  entries: GroupedItemEntry[];
  solved: number;
  firstUnsolvedId: string | null;
  difficulty: Record<Difficulty, { total: number; solved: number }>;
}

const StudioLibraryGroupedRow = memo(function StudioLibraryGroupedRow({
  item,
  status,
  verdict,
  lockHold,
  blindMode,
  isSaved,
  memberListIds,
  onOpen,
  onSelectCompany,
}: {
  item: Item;
  status: LearningItemState['status'];
  verdict: CatalogAccessVerdict;
  lockHold: LockHold;
  blindMode: boolean;
  isSaved: boolean;
  memberListIds: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onSelectCompany?: (companyId: string) => void;
}) {
  const StatusIcon = STATUS_ICON[status];
  const lock = catalogLockPresentation(item, verdict, lockHold);
  const pattern = blindMode ? null : libraryPatternLabel(item);
  return (
    <li
      onClick={() => onOpen(item.id)}
      className="flex cursor-pointer items-center gap-2.5 px-3.5 py-2 transition hover:bg-panel2/50"
    >
      <span className={cn('shrink-0', statusTone(status))}>
        <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      {lock.locked ? (
        <ContentLockChip
          unlock={lock.unlock}
          itemKind={item.kind}
          hold={lockHold}
          iconOnly
          className="shrink-0"
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen(item.id);
            }}
            className="truncate text-left text-sm font-medium text-ink hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {item.title}
          </button>
          {pattern ? (
            <span className="hidden rounded bg-panel2 px-1.5 py-0.5 text-xs text-ink3 md:inline-block">
              {pattern}
            </span>
          ) : null}
        </div>
      </div>

      <div className="hidden shrink-0 items-center gap-2 sm:flex">
        <CompanyInterviewTags
          problem={item}
          compact
          maxVisible={2}
          {...(onSelectCompany ? { onSelectCompany } : {})}
        />
        <CompanyFrequencyMeter problem={item} />
      </div>

      {!blindMode && item.difficulty ? (
        <DifficultyChip difficulty={item.difficulty} />
      ) : blindMode ? (
        <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-xs text-ink3">
          Hidden
        </span>
      ) : null}

      <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <ProblemListPickerPopover itemId={item.id} variant="row" memberListIds={memberListIds} />
        <button
          tabIndex={0}
          type="button"
          aria-pressed={isSaved}
          aria-label={isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
          onClick={() => toggleBookmark(item.id)}
          className={cn(
            'rounded p-1 text-ink3 transition hover:bg-panel2 hover:text-ink',
            isSaved && 'text-accent',
          )}
        >
          <BookmarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </li>
  );
});

/**
 * NeetCode Practice & Striver A2Z style collapsible topic-grouped view over
 * the filtered Library items, with rolled-up `X/Y` progress meters, Easy/Med/Hard
 * counts, Blind Mode masking, clickable company tags, and `+ List` actions.
 */
export function StudioLibraryGroupedView({
  items,
  blindMode = false,
  learningStateFor,
  onOpen,
  onSelectCompany,
}: StudioLibraryGroupedViewProps) {
  const catalog = useLiveCatalog();
  const verdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const { itemIds: savedIds } = useBookmarks();
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const { memberListsByItem } = useSyncedStudyLists();

  const groups = useMemo<TopicBucket[]>(() => {
    const map = new Map<string, TopicBucket>();
    for (const item of items) {
      const crumb = browseBreadcrumbForItem(item.id, catalog);
      const id = crumb.category?.id ?? 'other';
      const title = crumb.category?.title ?? 'Other';
      let bucket = map.get(id);
      if (!bucket) {
        bucket = {
          id,
          title,
          entries: [],
          solved: 0,
          firstUnsolvedId: null,
          difficulty: {
            Easy: { total: 0, solved: 0 },
            Medium: { total: 0, solved: 0 },
            Hard: { total: 0, solved: 0 },
          },
        };
        map.set(id, bucket);
      }
      const st = learningStateFor(item);
      const solved = st.completed || st.mastered;
      bucket.entries.push({
        item,
        canonicalId: canonicalItemId(item.id),
        status: st.status,
      });
      if (solved) {
        bucket.solved += 1;
      } else if (bucket.firstUnsolvedId === null) {
        bucket.firstUnsolvedId = item.id;
      }
      if (
        item.difficulty === 'Easy' ||
        item.difficulty === 'Medium' ||
        item.difficulty === 'Hard'
      ) {
        bucket.difficulty[item.difficulty].total += 1;
        if (solved) bucket.difficulty[item.difficulty].solved += 1;
      }
    }
    return [...map.values()];
  }, [catalog, items, learningStateFor]);

  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set());
  const toggleGroup = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-edge bg-panel p-8 text-center text-sm text-ink3">
        No matching problems for these filters.
      </div>
    );
  }

  return (
    <div data-testid="studio-library-grouped-view" className="space-y-2.5 p-3">
      {groups.map((group) => {
        const collapsed = collapsedIds.has(group.id);
        const totalInGroup = group.entries.length;
        const pct = totalInGroup > 0 ? Math.round((group.solved / totalInGroup) * 100) : 0;
        const firstUnsolvedId = group.firstUnsolvedId ?? group.entries[0]?.item.id ?? null;

        return (
          <section
            key={group.id}
            className="overflow-hidden rounded-xl border border-edge bg-panel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 bg-panel2/60 px-3.5 py-2.5">
              <button
                tabIndex={0}
                type="button"
                aria-expanded={!collapsed}
                onClick={() => toggleGroup(group.id)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <ChevronDownIcon
                  className={cn(
                    'h-4 w-4 shrink-0 text-ink3 transition-transform',
                    collapsed && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
                <span className="truncate text-sm font-semibold text-ink">
                  {blindMode ? `Group (${totalInGroup})` : group.title}
                </span>
                <span className="font-mono text-xs tabular-nums text-ink2">
                  {group.solved}/{totalInGroup}
                </span>
              </button>

              <div className="flex shrink-0 items-center gap-3">
                {!blindMode ? (
                  <div className="hidden items-center gap-2 font-mono text-[11px] tabular-nums sm:flex">
                    {group.difficulty.Easy.total > 0 ? (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        E {group.difficulty.Easy.solved}/{group.difficulty.Easy.total}
                      </span>
                    ) : null}
                    {group.difficulty.Medium.total > 0 ? (
                      <span className="text-amber-600 dark:text-amber-400">
                        M {group.difficulty.Medium.solved}/{group.difficulty.Medium.total}
                      </span>
                    ) : null}
                    {group.difficulty.Hard.total > 0 ? (
                      <span className="text-rose-600 dark:text-rose-400">
                        H {group.difficulty.Hard.solved}/{group.difficulty.Hard.total}
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <div
                  className="h-1.5 w-20 overflow-hidden rounded-full bg-studio"
                  aria-hidden="true"
                >
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      pct === 100 ? 'bg-emerald-500' : 'bg-accent',
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {firstUnsolvedId ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => onOpen(firstUnsolvedId)}
                    className="inline-flex items-center gap-1 rounded-md border border-edge bg-panel px-2 py-1 text-[11px] font-medium text-ink2 transition hover:border-accent/50 hover:text-ink"
                  >
                    <PlayIcon className="h-3 w-3" aria-hidden="true" />
                    Practice
                  </button>
                ) : null}
              </div>
            </div>

            {!collapsed ? (
              <ul className="divide-y divide-edge/60">
                {group.entries.map(({ item, canonicalId, status }) => (
                  <StudioLibraryGroupedRow
                    key={item.id}
                    item={item}
                    status={status}
                    verdict={verdictFor(item.id)}
                    lockHold={lockHold}
                    blindMode={blindMode}
                    isSaved={savedSet.has(item.id)}
                    memberListIds={memberListsByItem.get(canonicalId) ?? EMPTY_STUDY_LIST_IDS}
                    onOpen={onOpen}
                    {...(onSelectCompany ? { onSelectCompany } : {})}
                  />
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
