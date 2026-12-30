import { useCallback, useDeferredValue, useMemo, useRef, useState, type ReactNode } from 'react';
import * as Accordion from '@radix-ui/react-accordion';
import { ChevronRightIcon, ChevronsDownUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import { getBrowseItemsForCategory } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { getCategoriesForTrack, useContentTracks } from '@/content/taxonomy';
import type { Item } from '@/content/types';
import { readStorageJson, writeStorageJson } from '@/store/persistence';
import { useLearningStateResolver } from '@/store/study';
import { Meter } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { toggleSetMember } from '@/lib/utils/setUtils';
import { matchesSearchFields } from '@/lib/search/score';
import { microCodingLogo } from '@/content/microCodingLogos';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { chromeText } from '@/shell/chromeUi';
import { trackColor } from './trackColors';
import { ProblemList } from './CourseTreeProblemList';
import { groupProblemItems } from '@/content/problemGroups';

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

function updateVisible(current: readonly string[], visible: readonly string[], expand: boolean) {
  const next = new Set(current);
  for (const id of visible) {
    if (expand) next.add(id);
    else next.delete(id);
  }
  return [...next];
}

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
  const allItemsByCategory = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const track of tracks) {
      for (const cat of getCategoriesForTrack(track.id)) {
        const items = getBrowseItemsForCategory(cat.id, catalog);
        if (items.length > 0) map.set(cat.id, items);
      }
    }
    return map;
  }, [tracks, catalog]);
  const [progress, setProgress] = useState('all');
  const [difficulty, setDifficulty] = useState('all');
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim());
  const searchRef = useRef<HTMLInputElement>(null);
  const filtering = progress !== 'all' || difficulty !== 'all' || !!search;
  const itemsByCategory = useMemo(() => {
    if (!filtering) return allItemsByCategory;
    const matches = new Map<string, Item[]>();
    for (const [categoryId, items] of allItemsByCategory) {
      const filtered = items.filter((item) => {
        if (difficulty !== 'all' && item.difficulty !== difficulty) return false;
        if (
          search &&
          !matchesSearchFields(search, item.title, item.id, item.summary, ...item.tags)
        ) {
          return false;
        }
        return progress === 'all' || learningStateFor(item).completed === (progress === 'done');
      });
      if (filtered.length > 0) matches.set(categoryId, filtered);
    }
    return matches;
  }, [allItemsByCategory, difficulty, filtering, learningStateFor, progress, search]);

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
    allCatIds.every((id) => open.cats.includes(id)) &&
    allGroupKeys.every((key) => expandedGroups.has(key));
  const visibleCount = trackEntries.reduce((total, entry) => total + entry.trackItems.length, 0);

  const toggleAll = useCallback(() => {
    const trackIds = visibleTracks.map((track) => track.id);
    if (!filtering) {
      persist(allOpen ? EMPTY : { tracks: trackIds, cats: allCatIds });
      setExpandedGroups(new Set(allOpen ? [] : allGroupKeys));
      return;
    }
    persist({
      tracks: updateVisible(open.tracks, trackIds, !allOpen),
      cats: updateVisible(open.cats, allCatIds, !allOpen),
    });
    setExpandedGroups((current) => new Set(updateVisible([...current], allGroupKeys, !allOpen)));
  }, [allOpen, filtering, open, persist, visibleTracks, allCatIds, allGroupKeys]);

  return (
    <div
      className={cn('course-tree flex flex-col gap-2', className)}
      onKeyDown={(event) => {
        if (!showBulkToggle || event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey)
          return;
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
          return;
        event.preventDefault();
        searchRef.current?.focus();
      }}
    >
      {showBulkToggle && (
        <div className="course-tree__toolbar flex flex-wrap items-center justify-end gap-2">
          <input
            ref={searchRef}
            type="search"
            aria-label="Search courses"
            aria-keyshortcuts="/"
            placeholder="Search lessons and problems"
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-edge bg-panel px-3 text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            aria-label="Course progress"
            className="min-h-11 rounded-lg border border-edge bg-panel px-2 text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            value={progress}
            onChange={(event) => setProgress(event.target.value)}
          >
            <option value="all">Any progress</option>
            <option value="todo">Incomplete</option>
            <option value="done">Completed</option>
          </select>
          <select
            aria-label="Course difficulty"
            className="min-h-11 rounded-lg border border-edge bg-panel px-2 text-xs text-ink focus-visible:outline-2 focus-visible:outline-accent"
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value)}
          >
            <option value="all">Any difficulty</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>
          {filtering ? (
            <button
              tabIndex={0}
              type="button"
              className="min-h-11 px-2 text-xs text-accent hover:underline"
              onClick={() => {
                setProgress('all');
                setDifficulty('all');
                setQuery('');
                searchRef.current?.focus();
              }}
            >
              Clear filters
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            onClick={toggleAll}
            disabled={visibleTracks.length === 0}
            className={cn(
              'course-tree__bulk-toggle inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-edge bg-panel px-2 py-1 text-ink2 transition-colors hover:bg-panel2 hover:text-ink',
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

      {filtering ? (
        <p role="status" className="py-4 text-center text-sm text-ink2">
          {visibleCount === 0
            ? 'No lessons or problems match these filters.'
            : `${visibleCount} matching ${visibleCount === 1 ? 'item' : 'items'}`}
        </p>
      ) : null}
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
                {trackAccessory && !filtering && (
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
                            {subtopicAccessory && !filtering && (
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
