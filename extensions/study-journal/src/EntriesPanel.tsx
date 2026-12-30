import { useDeferredValue, useEffect, useMemo, useRef, useState, type Ref } from 'react';
import { LayoutGridIcon, ListIcon, NotebookPenIcon, SearchXIcon } from 'lucide-react';
import { announce, Badge, Button, cn, EmptyState, Select, Skeleton } from '@linearbits/sdk/ui';
import { JournalSwitch, SearchField, ViewToggle, type ViewOption } from './controls';
import {
  dailyActivity,
  ENTRY_SORTS,
  oldestMissingInvariant,
  visibleEntries,
  type EntrySort,
} from './entryView';
import { countOf, formatDay, formatNumber } from './format';
import { useClockTick, usePref } from './hooks';
import { JournalEntryCard, type EntryLayout } from './JournalEntryCard';
import type { JournalEntry } from './journalClient';
import { CardGrid, ITEM_GAP, LoadFailed, SectionCard, Toolbar } from './ui';

const SORT_KEY = 'pref.sort';
const SHOW_INVARIANTS_KEY = 'pref.show-invariants';
const LAYOUT_KEY = 'pref.entry-layout';

const SORT_OPTIONS: readonly { readonly value: EntrySort; readonly label: string }[] = [
  { value: 'recent', label: 'Recently updated' },
  { value: 'az', label: 'ID, A to Z' },
  { value: 'verified', label: 'Most verified solves' },
];

const LAYOUTS: readonly ViewOption<EntryLayout>[] = [
  { id: 'cards', label: 'Cards', icon: LayoutGridIcon },
  { id: 'list', label: 'List', icon: ListIcon },
];

const LAYOUT_IDS = LAYOUTS.map((option) => option.id);

function EntriesSkeleton() {
  return (
    <div role="status" aria-label="Loading entries" className={cn('flex flex-col', ITEM_GAP)}>
      <Skeleton className="h-9 w-full max-w-sm" />
      <CardGrid min="18rem">
        {[0, 1, 2].map((index) => (
          <Skeleton key={index} className="h-32 rounded-xl" />
        ))}
      </CardGrid>
    </div>
  );
}

/** Saved entries: search, sort and two layouts, with loading, empty and failed states. */
export function EntriesPanel({
  headingRef,
  status,
  entries,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: {
  /** The panel heading, which takes focus after a delete. */
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly status: 'loading' | 'ready' | 'error';
  readonly entries: readonly JournalEntry[];
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (entry: JournalEntry) => void;
  readonly onDelete: (entry: JournalEntry) => void;
}) {
  const [query, setQuery] = useState('');
  const [language, setLanguage] = useState('');
  const [missingOnly, setMissingOnly] = useState(false);
  const [day, setDay] = useState('');
  useClockTick(entries.length > 0);
  const today = new Date().toDateString();
  const activity = useMemo(() => dailyActivity(entries, new Date(today)), [entries, today]);
  const activeDay = activity.some((row) => row.key === day) ? day : '';
  const activeDays = activity.filter((row) => row.count > 0).length;
  const languages = useMemo(
    () => [...new Set(entries.map((entry) => entry.language).filter(Boolean))].sort(),
    [entries],
  );
  const selectedLanguage = languages.includes(language) ? language : '';
  const searchedFor = useDeferredValue(query);
  const [sort, setSort] = usePref<EntrySort>(SORT_KEY, 'recent', ENTRY_SORTS);
  const [showInvariants, setShowInvariants] = usePref(SHOW_INVARIANTS_KEY, true);
  const [layout, setLayout] = usePref<EntryLayout>(LAYOUT_KEY, 'cards', LAYOUT_IDS);
  const searchRef = useRef<HTMLInputElement>(null);
  const shown = useMemo(
    () => visibleEntries(entries, searchedFor, sort, selectedLanguage, missingOnly, activeDay),
    [entries, searchedFor, sort, selectedLanguage, missingOnly, activeDay],
  );
  const oldest = oldestMissingInvariant(shown);
  const noMatches = status === 'ready' && entries.length > 0 && shown.length === 0;
  const needle = searchedFor.trim();
  const filtered = Boolean(selectedLanguage || missingOnly || activeDay);
  const noMatchHint = filtered
    ? 'Try a different day, language or invariant filter.'
    : `Nothing matches “${needle}”. Try a shorter search.`;

  useEffect(() => {
    if (noMatches) announce(filtered ? noMatchHint : `No entries match “${needle}”.`);
  }, [noMatches, noMatchHint, filtered, needle]);

  const clearSearch = () => {
    setQuery('');
    setLanguage('');
    setMissingOnly(false);
    setDay('');
    searchRef.current?.focus();
  };

  const body = () => {
    if (status === 'loading') return <EntriesSkeleton />;
    if (status === 'error') {
      return (
        <LoadFailed
          title="Entries could not be loaded"
          hint="Check your connection, then try again."
          onRetry={onRetry}
        />
      );
    }
    if (entries.length === 0) {
      return (
        <EmptyState
          icon={<NotebookPenIcon />}
          title="No journal entries yet"
          hint="Save an invariant here or from the Journal button inside Problem and Lesson Studio."
          action={
            <Button size="sm" variant="primary" onClick={onCreate}>
              Record a takeaway
            </Button>
          }
        />
      );
    }
    const items = shown.map((entry) => (
      <JournalEntryCard
        key={entry.itemId}
        entry={entry}
        layout={layout}
        showInvariant={showInvariants}
        onEdit={() => onEdit(entry)}
        onDelete={() => onDelete(entry)}
      />
    ));
    return (
      <div className={cn('flex flex-col', ITEM_GAP)}>
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-panel2/20 p-3"
          data-print="hide"
        >
          <div className="space-y-1">
            <p className="text-xs font-medium text-ink">Last 7 days</p>
            <p className="text-xs tabular-nums text-ink3">
              {countOf(activeDays, 'active day')} ·{' '}
              {countOf(
                activity.reduce((sum, row) => sum + row.count, 0),
                'note',
              )}{' '}
              updated
            </p>
          </div>
          <div
            role="group"
            aria-label="Filter by update day"
            className="grid w-full grid-cols-7 gap-1 sm:w-auto"
          >
            {activity.map(({ date, key, count }) => (
              <Button
                key={key}
                size="sm"
                variant={activeDay === key ? 'primary' : 'quiet'}
                aria-pressed={activeDay === key}
                aria-label={`${formatDay(date.toISOString())}, ${countOf(count, 'note')}`}
                disabled={count === 0 && activeDay !== key}
                className="h-auto min-w-0 flex-col gap-0 px-1 py-1 tabular-nums sm:min-w-11"
                onClick={() => setDay(activeDay === key ? '' : key)}
              >
                <span className="text-[11px]">
                  {date.toLocaleDateString(undefined, { weekday: 'short' })}
                </span>
                <span
                  className={cn('font-semibold', count > 0 && activeDay !== key && 'text-accent')}
                >
                  {count}
                </span>
              </Button>
            ))}
          </div>
          {oldest ? (
            <Button
              variant="quiet"
              size="sm"
              title={`Edit ${oldest.itemId}`}
              onClick={() => onEdit(oldest)}
            >
              Review oldest missing invariant
            </Button>
          ) : null}
        </div>
        <Toolbar
          label="Entry view"
          sticky
          start={
            <SearchField
              inputRef={searchRef}
              value={query}
              onChange={setQuery}
              label="Search entries"
              placeholder="Search IDs, takeaways and invariants"
              className="w-full sm:max-w-sm"
            />
          }
          end={
            <>
              {languages.length > 0 ? (
                <Select
                  aria-label="Filter entries by language"
                  value={selectedLanguage}
                  options={[
                    { value: '', label: 'All languages' },
                    ...languages.map((value) => ({ value, label: value })),
                  ]}
                  className="w-auto"
                  onChange={(event) => setLanguage(event.target.value)}
                />
              ) : null}
              <JournalSwitch
                label="Missing invariant"
                checked={missingOnly}
                onChange={setMissingOnly}
              />
              <Select
                aria-label="Sort entries"
                value={sort}
                options={SORT_OPTIONS}
                className="w-auto"
                onChange={(event) => {
                  const next = ENTRY_SORTS.find((option) => option === event.target.value);
                  if (next) setSort(next);
                }}
              />
              <JournalSwitch
                label="Invariants"
                checked={showInvariants}
                onChange={setShowInvariants}
              />
              <ViewToggle
                label="Entry layout"
                options={LAYOUTS}
                value={layout}
                onChange={setLayout}
              />
            </>
          }
        />
        {noMatches ? (
          <EmptyState
            icon={<SearchXIcon />}
            title="No matching entries"
            hint={noMatchHint}
            action={
              <Button size="sm" onClick={clearSearch}>
                {filtered ? 'Clear filters' : 'Clear search'}
              </Button>
            }
          />
        ) : layout === 'list' ? (
          <ul className="flex flex-col">{items}</ul>
        ) : (
          <CardGrid as="ul" min="18rem">
            {items}
          </CardGrid>
        )}
      </div>
    );
  };

  return (
    <SectionCard
      headingRef={headingRef}
      title="Entries"
      subtitle="Saved takeaways and the invariants behind them."
      className="min-w-0 lg:col-start-1 lg:row-start-1"
      actions={
        status === 'ready' ? (
          <Badge className="tabular-nums">
            {shown.length === entries.length
              ? formatNumber(entries.length)
              : `${formatNumber(shown.length)} of ${formatNumber(entries.length)}`}
          </Badge>
        ) : null
      }
    >
      {body()}
    </SectionCard>
  );
}
