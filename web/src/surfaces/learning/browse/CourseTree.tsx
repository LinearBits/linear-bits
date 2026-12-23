import { Fragment, useCallback, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  LayersIcon,
} from 'lucide-react';
import { getBrowseItemsForCategory } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { getCategoriesForTrack, useContentTracks } from '@/content/taxonomy';
import type { Item } from '@/content/types';
import { readStorageJson, writeStorageJson } from '@/store/persistence';
import { useLearningStateResolver } from '@/store/study';
import { Chip, DifficultyChip, Meter } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { toggleSetMember } from '@/lib/utils/setUtils';
import { microCodingLogo } from '@/content/microCodingLogos';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { ContentFreeChip, freeAriaSuffix } from '@/surfaces/commerce/billing/cards/ContentFreeChip';
import {
  useFreeTierHighlight,
  type FreeTierHighlight,
} from '@/surfaces/learning/learn/premium/freeTier';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { chromeText } from '@/shell/chromeUi';
import {
  isLessonKind,
  isProblemKind,
  LessonMark,
  ProblemMark,
} from '@/surfaces/learning/learn/marks/LessonMark';
import { ProblemGlyph } from '@/surfaces/learning/learn/marks/ProblemGlyph';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ProblemTagChips } from '@/surfaces/learning/learn/marks/ProblemTagChips';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { trackColor } from './trackColors';
import { buildProblemRows, type ProblemRowEntry } from './problemRows';
import { groupProblemItems, type ProblemGroup } from '@/content/problemGroups';
import { canonicalItemId } from '@/lib/content/itemAliases';

/** Virtualize problem lists once a category grows past this size. */
const VIRTUALIZE_PROBLEMS_AT = 12;
const PROBLEM_ROW_ESTIMATE = 36;
const PROBLEM_ROW_WITH_SUMMARY = 56;

export interface CourseTreeProps {
  /** Click handler for a problem row. */
  onProblem: (item: Item, categoryId: string) => void;
  /** Optional trailing control per problem row (e.g. visualize / plan toggle). */
  problemAccessory?: (item: Item, categoryId: string) => ReactNode;
  /** Optional trailing control on a subtopic header (e.g. play deck). */
  subtopicAccessory?: (categoryId: string) => ReactNode;
  /** Optional trailing control on a course header (e.g. open track grid). */
  trackAccessory?: (trackId: string) => ReactNode;
  /** Show a clamped problem summary under the title (better on phones). */
  showItemSummary?: boolean;
  /** Persist open course/subtopic ids under this localStorage key. */
  storageKey?: string;
  /** Show the expand-all / collapse-all toolbar. */
  showBulkToggle?: boolean;
  /** Show the track mastery meter (hide in narrow columns so titles stay readable). */
  showTrackMeter?: boolean;
  /** Course/category to open on first mount (e.g. from a deep link). */
  initialOpen?: { trackId?: string | null; categoryId?: string | null };
  className?: string;
}

interface OpenState {
  tracks: string[];
  cats: string[];
}

const EMPTY: OpenState = { tracks: [], cats: [] };

function isOpenState(v: unknown): v is OpenState {
  return (
    typeof v === 'object' &&
    v != null &&
    Array.isArray((v as OpenState).tracks) &&
    Array.isArray((v as OpenState).cats)
  );
}

export function CourseTree({
  onProblem,
  problemAccessory,
  subtopicAccessory,
  trackAccessory,
  showItemSummary = false,
  storageKey,
  showBulkToggle = false,
  showTrackMeter = true,
  initialOpen,
  className,
}: CourseTreeProps) {
  const learningStateFor = useLearningStateResolver();
  const tracks = useContentTracks();
  // Live snapshot, not the store proxy: the memos below would otherwise keep
  // boot-catalog results after the API catalog lands (an empty tree that never
  // recovers).
  const catalog = useLiveCatalog();

  const [open, setOpen] = useState<OpenState>(() => {
    const stored = storageKey ? readStorageJson<OpenState>(storageKey, EMPTY, isOpenState) : EMPTY;
    const tracks = [...stored.tracks];
    const cats = [...stored.cats];
    if (initialOpen?.trackId && !tracks.includes(initialOpen.trackId))
      tracks.push(initialOpen.trackId);
    if (initialOpen?.categoryId && !cats.includes(initialOpen.categoryId))
      cats.push(initialOpen.categoryId);
    return { tracks, cats };
  });

  const persist = useCallback(
    (next: OpenState) => {
      setOpen(next);
      if (storageKey) writeStorageJson(storageKey, next);
    },
    [storageKey],
  );

  const setOpenTracks = useCallback(
    (ids: string[]) => persist({ tracks: ids, cats: open.cats }),
    [open.cats, persist],
  );
  const setOpenCats = useCallback(
    (ids: string[]) => persist({ tracks: open.tracks, cats: ids }),
    [open.tracks, persist],
  );

  const isMastered = useCallback(
    (id: string) => {
      const item = catalog.getItem(id);
      return item ? learningStateFor(item).completed : false;
    },
    [catalog, learningStateFor],
  );

  /**
   * Problem-group stacks opened in place, keyed `${categoryId}:${groupId}` so the
   * same group stays independent per list; session-only, lifted so "Expand all"
   * reaches them.
   */
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(new Set());
  const toggleGroup = useCallback((key: string) => {
    setExpandedGroups((prev) => toggleSetMember(prev, key));
  }, []);

  /** Category → items, built once per catalog/tracks. */
  const itemsByCategory = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const track of tracks) {
      for (const cat of getCategoriesForTrack(track.id)) {
        const items = getBrowseItemsForCategory(cat.id, catalog);
        if (items.length > 0) map.set(cat.id, items);
      }
    }
    return map;
  }, [tracks, catalog]);

  const visibleTracks = useMemo(
    () =>
      tracks.filter((t) => getCategoriesForTrack(t.id).some((cat) => itemsByCategory.has(cat.id))),
    [tracks, itemsByCategory],
  );

  const trackEntries = useMemo(
    () =>
      visibleTracks.map((track) => {
        const categories = getCategoriesForTrack(track.id).filter((cat) =>
          itemsByCategory.has(cat.id),
        );
        const trackItems = categories.flatMap((cat) => itemsByCategory.get(cat.id) ?? []);
        return { track, categories, trackItems };
      }),
    [visibleTracks, itemsByCategory],
  );

  const allCatIds = useMemo(
    () => trackEntries.flatMap((e) => e.categories.map((c) => c.id)),
    [trackEntries],
  );
  const allGroupKeys = useMemo(() => {
    const keys: string[] = [];
    for (const [catId, items] of itemsByCategory) {
      for (const entry of groupProblemItems(items)) {
        if (entry.kind === 'stack') keys.push(`${catId}:${entry.group.id}`);
      }
    }
    return keys;
  }, [itemsByCategory]);

  /** Category → mastered count, so the headers stop re-filtering on every render. */
  const masteredByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [catId, items] of itemsByCategory) {
      counts.set(catId, items.filter((i) => isMastered(i.id)).length);
    }
    return counts;
  }, [itemsByCategory, isMastered]);

  const allOpen =
    visibleTracks.length > 0 &&
    visibleTracks.every((t) => open.tracks.includes(t.id)) &&
    allCatIds.every((id) => open.cats.includes(id));

  const toggleAll = useCallback(() => {
    if (allOpen) {
      persist(EMPTY);
      setExpandedGroups(new Set());
    } else {
      persist({ tracks: visibleTracks.map((t) => t.id), cats: allCatIds });
      setExpandedGroups(new Set(allGroupKeys));
    }
  }, [allOpen, persist, visibleTracks, allCatIds, allGroupKeys]);

  return (
    <div className={cn('course-tree flex flex-col gap-2', className)}>
      {showBulkToggle && (
        <div className="course-tree__toolbar flex justify-end">
          <button
            tabIndex={0}
            type="button"
            onClick={toggleAll}
            className={cn(
              'course-tree__bulk-toggle inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel/60 px-2 py-1 text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
              chromeText.xs,
            )}
          >
            {allOpen ? (
              <ChevronsDownUpIcon className="h-3.5 w-3.5" />
            ) : (
              <ChevronsUpDownIcon className="h-3.5 w-3.5" />
            )}
            {allOpen ? 'Collapse all' : 'Expand all'}
          </button>
        </div>
      )}

      <Accordion.Root
        type="multiple"
        value={open.tracks}
        onValueChange={setOpenTracks}
        className="course-tree__tracks flex flex-col gap-2"
      >
        {trackEntries.map(({ track, categories, trackItems }) => {
          const trackTotal = trackItems.length;
          const trackMastered = categories.reduce(
            (sum, cat) => sum + (masteredByCategory.get(cat.id) ?? 0),
            0,
          );
          const color = trackColor(track.id);
          const LanguageLogo = microCodingLogo(track.id);
          const Icon = courseIcon(track.icon);

          return (
            <Accordion.Item
              key={track.id}
              value={track.id}
              className="course-tree__track overflow-hidden rounded-2xl border border-edge bg-panel/70 shadow-theme-sm transition-shadow hover:shadow-theme-md"
            >
              <Accordion.Header className="flex items-center">
                <Accordion.Trigger
                  className="course-tree__track-trigger group/course flex min-w-0 flex-1 items-center gap-3 border-l-[3px] px-3 py-2.5 text-left transition-colors hover:bg-panel2"
                  style={{ borderLeftColor: color.c1 }}
                >
                  <ChevronRightIcon className="course-tree__chevron h-3.5 w-3.5 shrink-0 text-ink3 transition-transform duration-200 group-data-[state=open]/course:rotate-90" />
                  {LanguageLogo ? (
                    <span
                      className="course-tree__track-icon inline-flex h-8 w-8 shrink-0 items-center justify-center"
                      aria-hidden="true"
                    >
                      <LanguageLogo className="h-7 w-7" />
                    </span>
                  ) : (
                    <span
                      className="course-tree__track-icon grid h-8 w-8 shrink-0 place-items-center rounded-2xl text-white shadow-theme-sm [&>svg]:h-4 [&>svg]:w-4"
                      style={{ background: `linear-gradient(135deg, ${color.c1}, ${color.c2})` }}
                    >
                      <Icon strokeWidth={1.6} />
                    </span>
                  )}
                  <span className="course-tree__track-copy min-w-0 flex-1">
                    <span
                      className={cn(
                        'course-tree__track-title block font-semibold text-ink',
                        showTrackMeter ? 'truncate' : 'leading-snug',
                      )}
                    >
                      {track.title}
                    </span>
                    <span
                      className={cn(
                        'course-tree__track-summary block text-ink3',
                        showTrackMeter ? 'truncate' : 'leading-snug',
                        chromeText.sm,
                      )}
                    >
                      {track.summary}
                    </span>
                  </span>
                  {showTrackMeter ? (
                    <span className="course-tree__track-meter hidden w-24 shrink-0 sm:block">
                      <Meter
                        value={trackMastered}
                        max={Math.max(trackTotal, 1)}
                        tone="good"
                        height={4}
                      />
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      'course-tree__track-count shrink-0 font-mono tabular-nums text-ink3',
                      chromeText.xs,
                    )}
                  >
                    {trackMastered}/{trackTotal}
                  </span>
                </Accordion.Trigger>
                {trackAccessory && (
                  <span
                    className="course-tree__track-accessory shrink-0 pr-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {trackAccessory(track.id)}
                  </span>
                )}
              </Accordion.Header>

              <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                <div
                  className="course-tree__track-body border-l-[3px] pl-1"
                  style={{
                    borderLeftColor: `color-mix(in srgb, ${color.c1} 40%, transparent)`,
                  }}
                >
                  <Accordion.Root type="multiple" value={open.cats} onValueChange={setOpenCats}>
                    {categories.map((cat) => {
                      const items = itemsByCategory.get(cat.id) ?? [];
                      const mastered = masteredByCategory.get(cat.id) ?? 0;

                      return (
                        <Accordion.Item
                          key={cat.id}
                          value={cat.id}
                          className="course-tree__category border-b border-edge/60 last:border-0"
                        >
                          <Accordion.Header className="flex items-center">
                            <Accordion.Trigger className="course-tree__category-trigger group/sub flex min-w-0 flex-1 items-center gap-2 py-2 pl-2 pr-2 text-left transition-colors hover:bg-panel2">
                              <ChevronRightIcon className="course-tree__chevron h-3 w-3 shrink-0 text-ink3 transition-transform duration-200 group-data-[state=open]/sub:rotate-90" />
                              <span
                                className={cn(
                                  'course-tree__category-title min-w-0 flex-1 truncate font-medium text-ink2',
                                  chromeText.sm,
                                )}
                              >
                                {cat.title}
                              </span>
                              <span
                                className={cn(
                                  'course-tree__category-count shrink-0 font-mono tabular-nums text-ink3',
                                  chromeText.xs,
                                )}
                              >
                                {mastered}/{items.length}
                              </span>
                            </Accordion.Trigger>
                            {subtopicAccessory && (
                              <span className="course-tree__category-accessory shrink-0 pr-2">
                                {subtopicAccessory(cat.id)}
                              </span>
                            )}
                          </Accordion.Header>

                          <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
                            <ProblemList
                              items={items}
                              categoryId={cat.id}
                              isMastered={isMastered}
                              showSummary={showItemSummary}
                              expandedGroups={expandedGroups}
                              onToggleGroup={toggleGroup}
                              onProblem={onProblem}
                              {...(problemAccessory ? { accessory: problemAccessory } : {})}
                            />
                          </Accordion.Content>
                        </Accordion.Item>
                      );
                    })}
                  </Accordion.Root>
                </div>
              </Accordion.Content>
            </Accordion.Item>
          );
        })}
      </Accordion.Root>
    </div>
  );
}

function ProblemList({
  items,
  categoryId,
  isMastered,
  showSummary,
  expandedGroups,
  onToggleGroup,
  onProblem,
  accessory,
}: {
  items: Item[];
  categoryId: string;
  isMastered: (id: string) => boolean;
  showSummary: boolean;
  /** `${categoryId}:${groupId}` keys of expanded stacks across the whole tree. */
  expandedGroups: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onProblem: (item: Item, categoryId: string) => void;
  accessory?: (item: Item, categoryId: string) => ReactNode;
}) {
  const parentRef = useRef<HTMLUListElement>(null);
  // Hoisted out of ProblemRow: it chains useFreeSetConfig + usePremiumFeature
  // (four-plus context reads) and its own useMemo, and ProblemRow renders
  // once per catalog item — up to VIRTUALIZE_PROBLEMS_AT rows without even
  // counting virtualization. CategoryGrid.tsx/MobileBrowse.tsx already call
  // this once at the list level and reuse it; this brings ProblemRow in line.
  const freeTier = useFreeTierHighlight();
  // Same reason: it chains two external-store subscriptions and three effects.
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const expandedInCategory = useMemo(() => {
    const prefix = `${categoryId}:`;
    const ids = new Set<string>();
    for (const key of expandedGroups) {
      if (key.startsWith(prefix)) ids.add(key.slice(prefix.length));
    }
    return ids;
  }, [expandedGroups, categoryId]);
  const rows = useMemo(
    () => buildProblemRows(items, expandedInCategory),
    [items, expandedInCategory],
  );
  const virtualize = items.length >= VIRTUALIZE_PROBLEMS_AT;

  const virtualizer = useVirtualizer({
    count: virtualize ? rows.length : 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (showSummary ? PROBLEM_ROW_WITH_SUMMARY : PROBLEM_ROW_ESTIMATE),
    overscan: 12,
  });

  const renderRow = (row: ProblemRowEntry<Item>, posInSet?: number) => {
    // Only virtualized rows need to state their position: outside the
    // virtualizer every sibling is in the DOM and the AT counts them itself.
    const setSize = posInSet ? rows.length : undefined;
    return row.type === 'stack' ? (
      <ProblemStackRow
        group={row.group}
        items={row.items}
        expanded={expandedInCategory.has(row.group.id)}
        isMastered={isMastered}
        onToggle={() => onToggleGroup(`${categoryId}:${row.group.id}`)}
        setSize={setSize}
        posInSet={posInSet}
      />
    ) : (
      <ProblemRow
        item={row.item}
        categoryId={categoryId}
        mastered={isMastered(row.item.id)}
        showSummary={showSummary}
        nested={row.type === 'member'}
        onProblem={onProblem}
        freeTier={freeTier}
        lockVerdictFor={lockVerdictFor}
        lockHold={lockHold}
        setSize={setSize}
        posInSet={posInSet}
        {...(accessory ? { accessory } : {})}
      />
    );
  };

  const rowKey = (row: ProblemRowEntry<Item>) =>
    row.type === 'stack' ? `stack-${row.group.id}` : row.item.id;

  if (!virtualize) {
    return (
      <ul className="course-tree__problems pb-1">
        {rows.map((row) => (
          <Fragment key={rowKey(row)}>{renderRow(row)}</Fragment>
        ))}
      </ul>
    );
  }

  return (
    <ul
      ref={parentRef}
      className="course-tree__problems max-h-80 overflow-y-auto overscroll-contain pb-1"
    >
      {/* The sizing/offset wrappers sit between <ul> and <li>: drop both out of
          the a11y tree so the <li> they wrap stays the one list item, and give
          it the set position that virtualization hides. */}
      <div
        role="presentation"
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const row = rows[virtualRow.index]!;
          return (
            <div
              key={rowKey(row)}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              role="presentation"
              className="absolute left-0 top-0 w-full"
              style={{ transform: `translateY(${virtualRow.start}px)` }}
            >
              {renderRow(row, virtualRow.index + 1)}
            </div>
          );
        })}
      </div>
    </ul>
  );
}

function ProblemStackRow({
  group,
  items,
  expanded,
  isMastered,
  onToggle,
  setSize,
  posInSet,
}: {
  group: ProblemGroup;
  items: Item[];
  expanded: boolean;
  isMastered: (id: string) => boolean;
  onToggle: () => void;
  setSize?: number | undefined;
  posInSet?: number | undefined;
}) {
  const companyDescriptionId = useId();
  const representativeId = canonicalItemId(group.memberIds[0] ?? '');
  const canonical = items.find((i) => i.id === representativeId) ?? items[0]!;
  const masteredCount = items.filter((i) => isMastered(i.id)).length;
  return (
    <li
      aria-setsize={setSize}
      aria-posinset={posInSet}
      className="course-tree__problem course-tree__problem--stack group/row flex items-center gap-2 pl-4 pr-2 transition-colors hover:bg-panel/60"
    >
      <button
        tabIndex={0}
        type="button"
        onClick={onToggle}
        aria-label={`${group.title} — ${group.idea}`}
        aria-describedby={companyDescriptionId}
        aria-expanded={expanded}
        className="course-tree__problem-button flex min-w-0 flex-1 items-start gap-2.5 py-1.5 text-left"
      >
        <ProblemMark className="course-tree__problem-mark course-tree__problem-glyph course-tree__stack-glyph mt-0.5 h-5 w-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'course-tree__problem-title flex items-center gap-1.5 truncate text-ink2 group-hover/row:text-ink',
              chromeText.sm,
            )}
          >
            <span className="truncate">{group.title}</span>
            {masteredCount === items.length && (
              <CheckIcon className="h-3.5 w-3.5 shrink-0 text-good" />
            )}
          </span>
          <span id={companyDescriptionId}>
            <CompanyInterviewTags problem={canonical} compact maxVisible={2} className="mt-1" />
          </span>
        </span>
      </button>
      <span className={cn('shrink-0 font-mono tabular-nums text-ink3', chromeText.xs)}>
        {masteredCount}/{items.length}
      </span>
      <Chip
        mono
        icon={<LayersIcon className="h-3 w-3" />}
        className="!px-1.5 !py-0 shrink-0 text-[length:var(--fs-2xs)]"
      >
        {items.length}
      </Chip>
      {expanded ? (
        <ChevronUpIcon className="h-3.5 w-3.5 shrink-0 text-ink3" />
      ) : (
        <ChevronDownIcon className="h-3.5 w-3.5 shrink-0 text-ink3" />
      )}
    </li>
  );
}

function ProblemRow({
  item,
  categoryId,
  mastered,
  showSummary,
  nested = false,
  onProblem,
  accessory,
  freeTier,
  lockVerdictFor,
  lockHold,
  setSize,
  posInSet,
}: {
  item: Item;
  categoryId: string;
  mastered: boolean;
  showSummary: boolean;
  nested?: boolean;
  onProblem: (item: Item, categoryId: string) => void;
  accessory?: (item: Item, categoryId: string) => ReactNode;
  /** Hoisted to the list level by ProblemList — see the call site there. */
  freeTier: FreeTierHighlight;
  lockVerdictFor: ReturnType<typeof useCatalogItemVerdict>;
  lockHold: ReturnType<typeof useLockHold>;
  setSize?: number | undefined;
  posInSet?: number | undefined;
}) {
  const lock = catalogLockPresentation(item, lockVerdictFor(item.id), lockHold);
  const showFree = !lock.locked && freeTier.showBadges && freeTier.isFree(item);
  return (
    <li
      aria-setsize={setSize}
      aria-posinset={posInSet}
      className={cn(
        'course-tree__problem group/row flex items-center gap-2 rounded-lg pl-4 pr-2 transition-[background-color,color] hover:bg-panel2/70',
        nested && 'course-tree__problem--nested',
      )}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => onProblem(item, categoryId)}
        className="course-tree__problem-button flex min-w-0 flex-1 items-start gap-2.5 py-1.5 text-left"
      >
        {/* Appended to the name rather than an aria-label, so the title and
            summary already inside the button keep announcing. */}
        {lock.locked ? <span className="sr-only">{lock.ariaSuffix}</span> : null}
        {showFree ? <span className="sr-only">{freeAriaSuffix(true)}</span> : null}
        {isLessonKind(item.kind) ? (
          <LessonMark className="course-tree__lesson-mark course-tree__problem-glyph mt-0.5 h-5 w-5 shrink-0" />
        ) : isProblemKind(item.kind) ? (
          <ProblemMark className="course-tree__problem-mark course-tree__problem-glyph mt-0.5 h-5 w-5 shrink-0" />
        ) : (
          <ProblemGlyph
            item={item}
            className="course-tree__problem-glyph mt-0.5 h-5 w-5 shrink-0 rounded-lg text-ink3"
          />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              'course-tree__problem-title flex items-center gap-1.5 truncate text-ink2 group-hover/row:text-ink',
              chromeText.sm,
            )}
          >
            <span className="truncate">{item.title}</span>
            {mastered && <CheckIcon className="h-3.5 w-3.5 shrink-0 text-good" />}
          </span>
          {showSummary && item.summary && (
            <span
              className={cn(
                'course-tree__problem-summary mt-0.5 block line-clamp-2 leading-snug text-ink3',
                chromeText.xs,
              )}
            >
              {item.summary}
            </span>
          )}
          <CompanyInterviewTags problem={item} compact maxVisible={2} className="mt-1" />
        </span>
      </button>
      {lock.locked ? (
        <ContentLockChip data-testid="course-tree-lock" unlock={lock.unlock} itemKind={item.kind} />
      ) : null}
      {showFree ? <ContentFreeChip data-testid="course-tree-free" /> : null}
      <ProblemTagChips itemId={item.id} max={2} className="pmk-tags--rowwide" />
      {item.difficulty && <DifficultyChip difficulty={item.difficulty} />}
      <ProblemSaveButton itemId={item.id} variant="row" />
      {accessory?.(item, categoryId)}
    </li>
  );
}
