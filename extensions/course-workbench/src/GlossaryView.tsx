import {
  useCallback,
  useDeferredValue,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  LayoutGridIcon,
  LibraryIcon,
  ListIcon,
  RotateCcwIcon,
  SearchXIcon,
} from 'lucide-react';
import {
  usePlatformHost,
  type CourseStudyEncyclopediaEntry,
  type CourseStudyGlossaryTerm,
} from '@linearbits/sdk';
import { Badge, Button, cn, EmptyState, focusRing, useModuleScreen } from '@linearbits/sdk/ui';
import { FilterChips, PrefSwitch, SearchField, ViewToggle, type ViewOption } from './controls';
import { countOf, formatNumber, formatTermTitle } from './format';
import { filterTerms, groupByTopic, indexEntries, normalizeName } from './glossaryTerms';
import { CardGrid, ITEM_GAP, SECTION_GAP, Toolbar, useHeadingLevel, usePref } from './layout';
import { NotReady, StudyText } from './studyUi';
import { useLoad } from './useLoad';

const GROUP_BY_TOPIC_KEY = 'pref.glossary-by-topic';
const LAYOUT_KEY = 'pref.glossary-layout';
const ALL = 'all';

type TermLayout = 'cards' | 'list';

const LAYOUTS: readonly ViewOption<TermLayout>[] = [
  { id: 'cards', label: 'Cards', icon: LayoutGridIcon },
  { id: 'list', label: 'List', icon: ListIcon },
];

const LAYOUT_IDS = LAYOUTS.map((option) => option.id);

const EMPTY_INDEX: ReadonlyMap<string, CourseStudyEncyclopediaEntry> = new Map();

function TermItem({
  term,
  entry,
  grouped,
  layout,
  recall,
}: {
  readonly term: CourseStudyGlossaryTerm;
  readonly entry: CourseStudyEncyclopediaEntry | undefined;
  /** Under a topic heading: no topic badge, one heading level down. */
  readonly grouped: boolean;
  readonly layout: TermLayout;
  readonly recall: boolean;
}) {
  const host = usePlatformHost();
  const [revealed, setRevealed] = useState(false);
  const Heading = `h${useHeadingLevel(grouped ? 5 : 4)}` as const;
  const displayTerm = formatTermTitle(term.term);

  const title = (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <Heading className="min-w-0 text-[14px] font-semibold leading-snug text-ink">
        {displayTerm}
      </Heading>
      {grouped ? null : <Badge className="shrink-0">{term.topicTitle}</Badge>}
    </div>
  );

  const linkRow = (
    <div
      className={cn(
        'flex flex-col items-start gap-1.5',
        layout === 'cards' && 'mt-auto border-t border-edge/50 pt-2.5',
        layout === 'list' && 'flex-row flex-wrap pt-0.5',
      )}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => host.navigate(host.courseStudy.itemPath(term.lessonId))}
        className={cn(
          focusRing,
          'inline-flex max-w-full items-start gap-1.5 rounded-lg border border-edge/60 bg-panel2/35 px-2 py-1 text-start text-[12px] font-medium leading-snug text-ink2 transition-[background-color,border-color,color,transform] duration-150 hover:border-border-control hover:bg-panel2 hover:text-ink active:scale-[0.98]',
        )}
      >
        <BookOpenIcon className="mt-0.5 size-3 shrink-0 text-ink3" aria-hidden="true" />
        <span className="min-w-0 break-words">Lesson: {term.lessonTitle}</span>
      </button>
      {entry ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => host.navigate(entry.path)}
          className={cn(
            focusRing,
            'inline-flex max-w-full items-start gap-1.5 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent)]/8 px-2 py-1 text-start text-[12px] font-medium leading-snug text-[var(--accent)] transition-[background-color,border-color,transform] duration-150 hover:bg-[var(--accent)]/14 active:scale-[0.98]',
          )}
        >
          <LibraryIcon className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">Tech Encyclopedia: {entry.name}</span>
          <ArrowUpRightIcon className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );

  const definition = (
    <>
      <p className="max-w-[68ch] text-[12.5px] leading-relaxed text-ink2">
        <StudyText text={term.summary} />
      </p>
      {term.examples.length ? (
        <div className="flex flex-wrap gap-1.5">
          {term.examples.map((example, index) => (
            <code
              key={index}
              dir="ltr"
              translate="no"
              className="rounded-md border border-edge/60 bg-[var(--code-bg,var(--surface-2))] px-1.5 py-0.5 font-mono text-[12px] text-[var(--code-foreground,var(--text-2))]"
            >
              {example}
            </code>
          ))}
        </div>
      ) : null}
    </>
  );

  const body = (
    <>
      {recall ? (
        <Button
          size="sm"
          variant="quiet"
          className="self-start text-accent"
          aria-expanded={revealed}
          aria-label={`${revealed ? 'Hide' : 'Reveal'} definition of ${displayTerm}`}
          onClick={() => setRevealed(!revealed)}
        >
          {revealed ? 'Hide definition' : 'Reveal definition'}
        </Button>
      ) : null}
      {!recall || revealed ? definition : null}
      {linkRow}
    </>
  );

  if (layout === 'list') {
    return (
      <li className="grid break-inside-avoid gap-x-6 gap-y-2 border-b border-edge/55 px-2 py-3.5 transition-colors last:border-b-0 hover:bg-panel2/25 @2xl:grid-cols-[minmax(12rem,17rem)_minmax(0,1fr)]">
        {title}
        <div className="flex min-w-0 flex-col gap-2">{body}</div>
      </li>
    );
  }

  return (
    <li className="flex h-full break-inside-avoid flex-col gap-2.5 rounded-xl border border-edge/80 bg-panel2/20 p-4 transition-colors duration-150 hover:border-border-control">
      {title}
      {body}
    </li>
  );
}

export function GlossaryView({ kitId }: { readonly kitId: string }) {
  const { courseStudy } = usePlatformHost();
  const onModulePage = useModuleScreen() !== null;
  const loadGlossary = useCallback(() => courseStudy.load(kitId, 'glossary'), [courseStudy, kitId]);
  const loadEntries = useCallback(() => courseStudy.loadEncyclopediaEntries(), [courseStudy]);
  const [glossary, retry] = useLoad(loadGlossary);
  const [entries, retryEntries] = useLoad(loadEntries);
  const [query, setQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState(ALL);
  const [recall, setRecall] = useState(false);
  const [linkedOnly, setLinkedOnly] = useState(false);
  const [alphabetical, setAlphabetical] = usePref('pref.glossary-az', false);
  const searchedFor = useDeferredValue(query);
  const searchRef = useRef<HTMLInputElement>(null);
  const [byTopic, setByTopic] = usePref(GROUP_BY_TOPIC_KEY, false);
  const [layout, setLayout] = usePref<TermLayout>(LAYOUT_KEY, 'cards', LAYOUT_IDS);
  const headingId = useId();
  const CardHeading = `h${useHeadingLevel(3)}` as const;
  const TopicHeading = `h${useHeadingLevel(4)}` as const;

  const entryByName = useMemo(
    () => (entries.status === 'ready' ? indexEntries(entries.data) : EMPTY_INDEX),
    [entries],
  );

  const topicOptions = useMemo(() => {
    if (glossary.status !== 'ready') return [];
    const counts = new Map<string, { label: string; count: number }>();
    for (const term of glossary.data) {
      const key = normalizeName(term.topicTitle);
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { label: term.topicTitle, count: 1 });
    }
    return [...counts.entries()].map(([value, meta]) => ({
      value,
      label: meta.label,
      count: meta.count,
    }));
  }, [glossary]);

  const terms = useMemo(() => {
    if (glossary.status !== 'ready') return [];
    const filtered = filterTerms(glossary.data, searchedFor).filter(
      (term) =>
        (topicFilter === ALL || normalizeName(term.topicTitle) === topicFilter) &&
        (!linkedOnly || entries.status !== 'ready' || entryByName.has(normalizeName(term.term))),
    );
    return alphabetical
      ? filtered.sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }))
      : filtered;
  }, [glossary, searchedFor, topicFilter, linkedOnly, entries.status, entryByName, alphabetical]);

  const topics = useMemo(() => (byTopic ? groupByTopic(terms) : null), [byTopic, terms]);

  const shellClass = cn(
    'min-w-0 overflow-hidden border border-edge bg-panel text-ink',
    onModulePage ? 'rounded-2xl shadow-xs' : 'rounded-xl',
  );

  const headerNode = (total?: number) => (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-edge/80 px-4 py-3.5 sm:px-5">
      <div className="min-w-0 space-y-0.5">
        <CardHeading
          className={cn(
            'font-semibold leading-snug tracking-[-0.015em] text-ink',
            onModulePage ? 'text-[17px]' : 'text-[15px]',
          )}
        >
          Glossary
        </CardHeading>
        <p className="max-w-[74ch] text-xs leading-relaxed text-ink3">
          Course terms with their lessons. A term that names a Tech Encyclopedia entry links to it.
        </p>
      </div>
      {total !== undefined ? (
        <Badge className="tabular-nums">{countOf(total, 'term')}</Badge>
      ) : null}
    </header>
  );

  if (glossary.status !== 'ready') {
    return (
      <section className={shellClass}>
        {headerNode()}
        <div className="p-4 sm:p-6">
          <NotReady loaded={glossary} what="glossary" onRetry={retry} />
        </div>
      </section>
    );
  }

  const total = glossary.data.length;
  if (total === 0) {
    return (
      <section className={shellClass}>
        {headerNode(0)}
        <div className="p-4 sm:p-6">
          <EmptyState
            icon={<LibraryIcon />}
            title="This course has no glossary yet"
            hint="Terms appear here once the course pack exports ./glossary."
          />
        </div>
      </section>
    );
  }

  const termList = (list: readonly CourseStudyGlossaryTerm[], grouped: boolean): ReactNode => {
    const items = list.map((term) => (
      <TermItem
        key={`${term.id}-${recall}`}
        term={term}
        recall={recall}
        entry={entryByName.get(normalizeName(term.term))}
        grouped={grouped}
        layout={layout}
      />
    ));
    return layout === 'list' ? (
      <ul className="flex flex-col divide-y divide-edge/50 rounded-xl border border-edge/70 bg-panel2/10">
        {items}
      </ul>
    ) : (
      <CardGrid as="ul" min="20rem">
        {items}
      </CardGrid>
    );
  };

  return (
    <section className={shellClass}>
      {headerNode(total)}
      <div className={cn('flex flex-col p-4 sm:p-6', ITEM_GAP)}>
        <Toolbar
          label="Glossary filters"
          sticky
          start={
            <SearchField
              inputRef={searchRef}
              value={query}
              onChange={setQuery}
              label="Search the glossary"
              placeholder="Search terms, examples, or lessons…"
              slashFocus={onModulePage}
              className="w-full @md:max-w-md"
            />
          }
          end={
            <>
              <p className="text-xs tabular-nums text-ink3" aria-live="polite">
                {`${formatNumber(terms.length)} of ${countOf(total, 'term')}`}
              </p>
              <div data-print="hide" className="contents">
                <PrefSwitch label="Recall practice" checked={recall} onChange={setRecall} />
                <PrefSwitch label="A to Z" checked={alphabetical} onChange={setAlphabetical} />
                {entries.status === 'ready' && entryByName.size > 0 ? (
                  <PrefSwitch
                    label="Encyclopedia links only"
                    checked={linkedOnly}
                    onChange={setLinkedOnly}
                  />
                ) : null}
                <PrefSwitch label="Group by topic" checked={byTopic} onChange={setByTopic} />
                <ViewToggle
                  label="Glossary layout"
                  options={LAYOUTS}
                  value={layout}
                  onChange={setLayout}
                />
              </div>
            </>
          }
        />

        {topicOptions.length > 1 && total > 6 ? (
          <FilterChips
            label="Filter glossary by topic"
            options={[{ value: ALL, label: 'All topics', count: total }, ...topicOptions]}
            value={topicFilter}
            onChange={setTopicFilter}
          />
        ) : null}

        {entries.status === 'error' ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-edge bg-panel2/30 px-3.5 py-2.5 text-xs text-ink2"
          >
            <p>Encyclopedia links couldn’t load. Course definitions and lessons are available.</p>
            <Button
              size="sm"
              variant="quiet"
              onClick={() => {
                searchRef.current?.focus();
                retryEntries();
              }}
            >
              <RotateCcwIcon className="size-3.5" aria-hidden="true" />
              Retry encyclopedia
            </Button>
          </div>
        ) : null}

        {!terms.length ? (
          <EmptyState
            icon={<SearchXIcon />}
            title="No matching terms"
            hint={
              searchedFor.trim()
                ? `Nothing matches “${searchedFor.trim()}”. Try a shorter search.`
                : 'No terms match the selected filters.'
            }
            action={
              <Button
                size="sm"
                onClick={() => {
                  setQuery('');
                  setTopicFilter(ALL);
                  setLinkedOnly(false);
                  searchRef.current?.focus();
                }}
              >
                {topicFilter === ALL && !linkedOnly ? 'Clear search' : 'Clear filters'}
              </Button>
            }
          />
        ) : topics ? (
          <div className={cn('flex flex-col gap-6', SECTION_GAP)}>
            {topics.map((topic) => (
              <section
                key={topic.topicId}
                aria-labelledby={`${headingId}-${topic.topicId}`}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-edge/60 pb-2">
                  <TopicHeading
                    id={`${headingId}-${topic.topicId}`}
                    className="text-[13px] font-semibold text-ink"
                  >
                    {topic.topicTitle}
                  </TopicHeading>
                  <Badge className="tabular-nums">{countOf(topic.terms.length, 'term')}</Badge>
                </div>
                {termList(topic.terms, true)}
              </section>
            ))}
          </div>
        ) : (
          termList(terms, false)
        )}
      </div>
    </section>
  );
}
