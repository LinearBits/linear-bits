import { Fragment, useMemo, useState } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, SearchXIcon } from 'lucide-react';
import type {
  CourseStudyComparisonMatrix,
  CourseStudyIdiomTranslator,
  CourseStudyRealWorldScenario,
  CourseStudyReferenceDeck,
} from '@linearbits/sdk';
import { Badge, Button, Callout, cn, EmptyState } from '@linearbits/sdk/ui';
import { FieldSelect, FilterChips, SearchField } from './controls';
import { formatNumber, isComplexityText } from './format';
import { CardGrid, Columns, ITEM_GAP, useHeadingLevel } from './layout';
import { CodeBlock, ItemLinks, StudyText } from './studyUi';

const ALL = 'all';

export function ComparisonTool({
  matrix,
  hideSummary = false,
}: {
  readonly matrix: CourseStudyComparisonMatrix;
  readonly hideSummary?: boolean | undefined;
}) {
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState('');

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of matrix.rows) {
      counts.set(row.category, (counts.get(row.category) ?? 0) + 1);
    }
    return [...counts.entries()].map(([value, count]) => ({ value, label: value, count }));
  }, [matrix.rows]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return matrix.rows.filter((row) => {
      if (category !== ALL && row.category !== category) return false;
      if (!needle) return true;
      return [row.name, row.category, row.takeaway, ...row.values, ...(row.badges ?? [])].some(
        (text) => text.toLowerCase().includes(needle),
      );
    });
  }, [matrix.rows, category, query]);

  const showControls = matrix.rows.length > 5;

  return (
    <div className={cn('flex min-w-0 flex-col gap-4', ITEM_GAP)}>
      {!hideSummary ? (
        <p className="max-w-[70ch] text-xs leading-relaxed text-ink3">{matrix.summary}</p>
      ) : null}

      {showControls ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SearchField
              value={query}
              onChange={setQuery}
              label="Filter comparison rows"
              placeholder="Filter options, bounds, or takeaways…"
              className="w-full max-w-sm"
            />
            <span className="text-xs tabular-nums text-ink3" aria-live="polite">
              {formatNumber(rows.length)} of {formatNumber(matrix.rows.length)} options
            </span>
          </div>
          {categories.length > 1 && categories.some((c) => c.count > 1) ? (
            <FilterChips
              label="Filter by category"
              options={[{ value: ALL, label: 'All', count: matrix.rows.length }, ...categories]}
              value={category}
              onChange={setCategory}
            />
          ) : null}
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<SearchXIcon />}
          title="No matching rows"
          hint="Try clearing the search or choosing another category."
          action={
            <Button
              size="sm"
              onClick={() => {
                setQuery('');
                setCategory(ALL);
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-edge/80 bg-panel">
          <table className="w-full min-w-[44rem] border-collapse text-start text-xs">
            <caption className="sr-only">{matrix.title}</caption>
            <thead className="bg-panel2/65">
              <tr className="border-b border-edge/80 text-ink2">
                <th scope="col" className="px-3.5 py-2.5 text-start font-semibold">
                  Option
                </th>
                {matrix.columns.map((column) => (
                  <th key={column} scope="col" className="px-3 py-2.5 text-start font-semibold">
                    {column}
                  </th>
                ))}
                <th scope="col" className="px-3.5 py-2.5 text-start font-semibold">
                  Takeaway
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-edge/55">
              {rows.map((row) => (
                <tr
                  key={row.name}
                  className="align-top transition-colors duration-100 hover:bg-panel2/35"
                >
                  <th scope="row" className="px-3.5 py-3 text-start font-semibold text-ink">
                    <div className="flex flex-col items-start gap-1.5">
                      <span translate="no" className="text-[12.5px] leading-snug text-ink">
                        {row.name}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        <Badge>{row.category}</Badge>
                        {row.badges?.map((badge) => (
                          <Badge key={badge} tone="accent">
                            {badge}
                          </Badge>
                        ))}
                      </span>
                      <ItemLinks ids={row.itemId ? [row.itemId] : []} />
                    </div>
                  </th>
                  {row.values.map((value, index) => (
                    <td key={index} className="px-3 py-3 text-start text-ink2">
                      {isComplexityText(value) ? (
                        <code
                          dir="ltr"
                          translate="no"
                          className={cn(
                            'inline-block rounded-md border border-edge/60 bg-panel2/60 px-1.5 py-0.5 font-mono text-[11px] font-medium leading-snug text-ink',
                            value.length <= 18 && 'whitespace-nowrap',
                          )}
                        >
                          {value}
                        </code>
                      ) : (
                        <StudyText text={value} />
                      )}
                    </td>
                  ))}
                  <td className="max-w-[30ch] px-3.5 py-3 text-start leading-relaxed text-ink2">
                    <StudyText text={row.takeaway} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function IdiomsTool({
  translator,
  hideSummary = false,
}: {
  readonly translator: CourseStudyIdiomTranslator;
  readonly hideSummary?: boolean | undefined;
}) {
  const [pairId, setPairId] = useState(translator.pairs[0]?.id ?? '');
  const pairIndex = Math.max(
    0,
    translator.pairs.findIndex((candidate) => candidate.id === pairId),
  );
  const pair = translator.pairs[pairIndex] ?? translator.pairs[0];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!hideSummary ? (
        <p className="max-w-[70ch] text-xs leading-relaxed text-ink3">{translator.summary}</p>
      ) : null}

      {translator.pairs.length > 1 ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <FieldSelect
            label="Idiom"
            value={pair?.id ?? ''}
            options={translator.pairs.map((candidate) => ({
              value: candidate.id,
              label: `${candidate.category} · ${candidate.title}`,
            }))}
            onChange={(event) => setPairId(event.target.value)}
            wrapperClassName="w-full max-w-xl"
          />
          <div className="flex items-center gap-2">
            <span className="text-xs tabular-nums text-ink3">
              {pairIndex + 1} of {translator.pairs.length}
            </span>
            <div className="flex items-center gap-1">
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label="Previous idiom"
                disabled={pairIndex === 0}
                onClick={() => setPairId(translator.pairs[pairIndex - 1]!.id)}
              >
                <ArrowLeftIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8"
                aria-label="Next idiom"
                disabled={pairIndex >= translator.pairs.length - 1}
                onClick={() => setPairId(translator.pairs[pairIndex + 1]!.id)}
              >
                <ArrowRightIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {pair ? (
        <div className="flex min-w-0 flex-col gap-4">
          <Columns from="2xl">
            <CodeBlock
              code={pair.beforeCode}
              label={translator.beforeLabel}
              title={translator.beforeLabel}
              tone="bad"
            />
            <CodeBlock
              code={pair.afterCode}
              label={translator.afterLabel}
              title={translator.afterLabel}
              tone="good"
            />
          </Columns>

          <div className="flex max-w-3xl flex-col items-start gap-2.5 rounded-xl border border-edge/70 bg-panel2/25 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{pair.category}</Badge>
              {pair.metric ? (
                <Badge tone="accent" className="font-mono">
                  {pair.metric}
                </Badge>
              ) : null}
            </div>
            <p className="max-w-[68ch] text-[13px] leading-relaxed text-ink2">
              <StudyText text={pair.whyItMatters} />
            </p>
            <ItemLinks ids={pair.itemId ? [pair.itemId] : []} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function ReferenceDeckView({
  deck,
  nested = false,
  hideSummary = false,
}: {
  readonly deck: CourseStudyReferenceDeck;
  /** Under a deck heading: the card titles go one level down. */
  readonly nested?: boolean;
  readonly hideSummary?: boolean | undefined;
}) {
  const [category, setCategory] = useState(ALL);
  const CardHeading = `h${useHeadingLevel(nested ? 5 : 4)}` as const;

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of deck.cards) {
      counts.set(card.category, (counts.get(card.category) ?? 0) + 1);
    }
    return [...counts.entries()].map(([value, count]) => ({ value, label: value, count }));
  }, [deck.cards]);

  const activeCategory = categories.some((option) => option.value === category) ? category : ALL;
  const cards = useMemo(
    () =>
      activeCategory === ALL ? deck.cards : deck.cards.filter((c) => c.category === activeCategory),
    [deck.cards, activeCategory],
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!hideSummary ? (
        <p className="max-w-[70ch] text-xs leading-relaxed text-ink3">{deck.summary}</p>
      ) : null}

      {deck.cards.length > 3 && categories.length > 1 ? (
        <FilterChips
          label="Filter reference cards by category"
          options={[{ value: ALL, label: 'All', count: deck.cards.length }, ...categories]}
          value={activeCategory}
          onChange={setCategory}
        />
      ) : null}

      <CardGrid min="21rem">
        {cards.map((card) => (
          <article
            key={card.id}
            className="flex h-full break-inside-avoid flex-col gap-3 rounded-xl border border-edge/80 bg-panel2/20 p-4 transition-colors duration-150 hover:border-border-control"
          >
            <header className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge>{card.category}</Badge>
                {card.complexity ? (
                  <Badge tone="accent" className="font-mono">
                    {card.complexity}
                  </Badge>
                ) : null}
              </div>
              <CardHeading className="text-[14px] font-semibold leading-snug text-ink">
                {card.title}
              </CardHeading>
            </header>

            {card.signature ? (
              <div className="overflow-x-auto rounded-lg border border-edge/60 bg-[var(--code-bg,var(--surface-2))] px-2.5 py-2">
                <code
                  dir="ltr"
                  translate="no"
                  className="block whitespace-pre-wrap break-normal font-mono text-[11.5px] leading-relaxed text-[var(--code-foreground,var(--text-2))]"
                >
                  {card.signature.split('.').map((part, idx, parts) => (
                    <Fragment key={idx}>
                      {part}
                      {idx < parts.length - 1 ? (
                        <>
                          .<wbr />
                        </>
                      ) : null}
                    </Fragment>
                  ))}
                </code>
              </div>
            ) : null}

            {card.snippet ? <CodeBlock code={card.snippet} label={card.title} /> : null}

            {card.rules.length ? (
              <ul className="list-disc space-y-1 ps-4 text-xs leading-relaxed text-ink2">
                {card.rules.map((rule, index) => (
                  <li key={index}>
                    <StudyText text={rule} />
                  </li>
                ))}
              </ul>
            ) : null}

            {card.gotcha || card.itemId ? (
              <div className="mt-auto flex flex-col gap-2.5 pt-1">
                {card.gotcha ? (
                  <Callout tone="warn" title="Gotcha">
                    <StudyText text={card.gotcha} />
                  </Callout>
                ) : null}
                {card.itemId ? (
                  <div className="border-t border-edge/50 pt-2.5">
                    <ItemLinks ids={[card.itemId]} />
                  </div>
                ) : null}
              </div>
            ) : null}
          </article>
        ))}
      </CardGrid>
    </div>
  );
}

export function ScenariosTool({
  scenarios,
}: {
  readonly scenarios: readonly CourseStudyRealWorldScenario[];
}) {
  const [domain, setDomain] = useState(ALL);
  const Heading = `h${useHeadingLevel(4)}` as const;

  const domains = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of scenarios) {
      counts.set(s.domain, (counts.get(s.domain) ?? 0) + 1);
    }
    return [...counts.entries()].map(([value, count]) => ({ value, label: value, count }));
  }, [scenarios]);

  const visible = useMemo(
    () => (domain === ALL ? scenarios : scenarios.filter((s) => s.domain === domain)),
    [scenarios, domain],
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {domains.length > 1 ? (
        <FilterChips
          label="Filter scenarios by domain"
          options={[{ value: ALL, label: 'All domains', count: scenarios.length }, ...domains]}
          value={domain}
          onChange={setDomain}
        />
      ) : null}

      <CardGrid min="21rem">
        {visible.map((scenario) => (
          <article
            key={scenario.id}
            className="flex h-full break-inside-avoid flex-col gap-3 rounded-xl border border-edge/80 bg-panel2/20 p-4 text-xs text-ink2 transition-colors duration-150 hover:border-border-control"
          >
            <header className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="neutral">{scenario.system}</Badge>
                <Badge>{scenario.domain}</Badge>
              </div>
              <Heading className="text-[14px] font-semibold leading-snug text-ink">
                {scenario.title}
              </Heading>
            </header>

            <dl className="divide-y divide-edge/50 text-xs">
              <div className="pb-2.5">
                <dt className="mb-0.5 text-[11px] font-semibold text-ink3">Problem</dt>
                <dd className="leading-relaxed text-ink2">
                  <StudyText text={scenario.problem} />
                </dd>
              </div>
              <div className="py-2.5">
                <dt className="mb-0.5 text-[11px] font-semibold text-[var(--accent)]">
                  Course concept
                </dt>
                <dd className="font-medium leading-relaxed text-ink">
                  <StudyText text={scenario.courseConcept} />
                </dd>
              </div>
              <div className="pt-2.5">
                <dt className="mb-0.5 text-[11px] font-semibold text-ink3">Architecture move</dt>
                <dd className="leading-relaxed text-ink2">
                  <StudyText text={scenario.architectureMove} />
                </dd>
              </div>
            </dl>

            {scenario.metrics.length || scenario.itemIds?.length ? (
              <div className="mt-auto flex flex-col gap-2.5 pt-1">
                {scenario.metrics.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {scenario.metrics.map((metric) => (
                      <Badge key={metric} tone="accent" className="font-mono text-[10.5px]">
                        {metric}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                {scenario.itemIds?.length ? (
                  <div className="border-t border-edge/50 pt-2.5">
                    <ItemLinks ids={scenario.itemIds} />
                  </div>
                ) : null}
              </div>
            ) : null}
          </article>
        ))}
      </CardGrid>
    </div>
  );
}
