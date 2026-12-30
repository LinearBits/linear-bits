import { useCallback, useDeferredValue, useId, useMemo, useRef, useState } from 'react';
import { PrinterIcon, ScrollTextIcon, SearchXIcon } from 'lucide-react';
import {
  usePlatformHost,
  type CourseStudyCheatsheet,
  type CourseStudyCheatsheetSection,
} from '@linearbits/sdk';
import { Button, cn, CopyButton, EmptyState, useModuleScreen } from '@linearbits/sdk/ui';
import { FieldSelect, SearchField } from './controls';
import { countOf, formatTermTitle } from './format';
import { normalizeName } from './glossaryTerms';
import { CardGrid, Toolbar, useHeadingLevel } from './layout';
import { ReferenceDeckView } from './referenceTools';
import { NotReady, StudyText } from './studyUi';
import { useLoad } from './useLoad';

const ALL = 'all';

const SUBTITLE = 'Definitions and rules for every topic, plus reference cards.';

interface RuleGroup {
  readonly lessonTitle: string;
  readonly texts: readonly string[];
}

/** Groups consecutive rules sharing the same lesson title so cards don't repeat it per bullet. */
function groupRulesByLesson(
  rules: readonly { readonly text: string; readonly lessonTitle: string }[],
): readonly RuleGroup[] {
  const groups: { lessonTitle: string; texts: string[] }[] = [];
  for (const rule of rules) {
    const last = groups.at(-1);
    if (last && last.lessonTitle === rule.lessonTitle) last.texts.push(rule.text);
    else groups.push({ lessonTitle: rule.lessonTitle, texts: [rule.text] });
  }
  return groups;
}

function filterSheet(
  { sections, referenceDecks }: CourseStudyCheatsheet,
  shown: string,
  needle: string,
) {
  const matches = (...fields: (string | undefined)[]) =>
    !needle || fields.some((field) => field && normalizeName(field).includes(needle));
  const visibleSections = sections.flatMap((section) => {
    if (![ALL, 'definitions', 'rules', `topic:${section.topicId}`].includes(shown)) return [];
    const wholeTopic = matches(section.topicTitle, section.summary);
    const definitions =
      shown === 'rules'
        ? []
        : section.definitions.filter(
            (term) => wholeTopic || matches(term.term, term.summary, term.lessonTitle),
          );
    const rules =
      shown === 'definitions'
        ? []
        : section.rules.filter((rule) => wholeTopic || matches(rule.text, rule.lessonTitle));
    const summaryOnly = wholeTopic && shown !== 'rules' && shown !== 'definitions';
    return definitions.length || rules.length || summaryOnly
      ? [{ ...section, definitions, rules }]
      : [];
  });
  const visibleDecks = referenceDecks.flatMap((deck) => {
    if (![ALL, 'cards', `deck:${deck.id}`].includes(shown)) return [];
    if (matches(deck.title, deck.summary)) return [deck];
    const cards = deck.cards.filter((card) =>
      matches(card.title, card.category, card.signature, card.snippet, card.gotcha, ...card.rules),
    );
    return cards.length ? [{ ...deck, cards }] : [];
  });
  return { visibleSections, visibleDecks };
}

function SectionView({ section }: { readonly section: CourseStudyCheatsheetSection }) {
  const headingId = useId();
  const Heading = `h${useHeadingLevel(4)}` as const;
  const ruleGroups = useMemo(() => groupRulesByLesson(section.rules), [section.rules]);
  const copyText = [
    section.topicTitle,
    section.summary,
    ...section.definitions.map(
      (definition) => `${formatTermTitle(definition.term)} — ${definition.summary}`,
    ),
    ...ruleGroups.flatMap((group) => [
      group.lessonTitle,
      ...group.texts.map((text) => `• ${text}`),
    ]),
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <section
      aria-labelledby={headingId}
      className="flex h-full break-inside-avoid flex-col gap-3 rounded-xl border border-edge/80 bg-panel2/20 p-4"
    >
      <header className="flex flex-col gap-1 border-b border-edge/60 pb-2.5">
        <div className="flex items-start justify-between gap-2">
          <Heading id={headingId} className="text-[14px] font-semibold leading-snug text-ink">
            {section.topicTitle}
          </Heading>
          <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums text-ink3">
            {section.definitions.length + section.rules.length}
            <span data-print="hide">
              <CopyButton
                text={copyText}
                iconOnly
                variant="quiet"
                size="xs"
                aria-label={`Copy ${section.topicTitle} topic`}
              />
            </span>
          </div>
        </div>
        {section.summary ? (
          <p className="text-xs leading-relaxed text-ink3">{section.summary}</p>
        ) : null}
      </header>

      {section.definitions.length ? (
        <dl className="flex flex-col gap-2 text-xs">
          {section.definitions.map((definition) => (
            <div key={definition.id} className="space-y-0.5">
              <dt className="font-semibold text-ink">{formatTermTitle(definition.term)}</dt>
              <dd className="leading-relaxed text-ink2">
                <StudyText text={definition.summary} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {ruleGroups.length ? (
        <div
          className={cn(
            'flex flex-col gap-2.5',
            section.definitions.length > 0 && 'border-t border-edge/50 pt-2.5',
          )}
        >
          {ruleGroups.map((group, groupIndex) => (
            <div key={`${group.lessonTitle}-${groupIndex}`} className="flex flex-col gap-1">
              {group.lessonTitle ? (
                <p className="text-[11px] font-medium text-[var(--accent)]">{group.lessonTitle}</p>
              ) : null}
              <ul className="list-disc space-y-1 ps-4 text-xs leading-relaxed text-ink2">
                {group.texts.map((text, idx) => (
                  <li key={idx}>
                    <StudyText text={text} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function CheatsheetView({ kitId }: { readonly kitId: string }) {
  const { courseStudy } = usePlatformHost();
  const onModulePage = useModuleScreen() !== null;
  const load = useCallback(() => courseStudy.load(kitId, 'cheatsheet'), [courseStudy, kitId]);
  const [cheatsheet, retry] = useLoad(load);
  const [shown, setShown] = useState(ALL);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const needle = normalizeName(useDeferredValue(query));
  const { visibleSections, visibleDecks } = useMemo(
    () =>
      cheatsheet.status === 'ready'
        ? filterSheet(cheatsheet.data, shown, needle)
        : { visibleSections: [], visibleDecks: [] },
    [cheatsheet, shown, needle],
  );
  const deckHeadingId = useId();
  const CardHeading = `h${useHeadingLevel(3)}` as const;
  const DeckHeading = `h${useHeadingLevel(4)}` as const;

  const shellClass = cn(
    'min-w-0 overflow-hidden border border-edge bg-panel text-ink print:border-0 print:shadow-none',
    onModulePage ? 'rounded-2xl shadow-xs' : 'rounded-xl',
  );

  if (cheatsheet.status !== 'ready') {
    return (
      <section className={shellClass}>
        <header className="space-y-0.5 border-b border-edge/80 px-4 py-3.5 sm:px-5">
          <CardHeading className="text-[15px] font-semibold leading-snug text-ink">
            Cheatsheet
          </CardHeading>
          <p className="text-xs text-ink3">{SUBTITLE}</p>
        </header>
        <div className="p-4 sm:p-6">
          <NotReady loaded={cheatsheet} what="cheatsheet" onRetry={retry} />
        </div>
      </section>
    );
  }

  const { courseTitle, sections, referenceDecks } = cheatsheet.data;

  if (!sections.length && !referenceDecks.length) {
    return (
      <section className={shellClass}>
        <header className="space-y-0.5 border-b border-edge/80 px-4 py-3.5 sm:px-5">
          <CardHeading className="text-[15px] font-semibold leading-snug text-ink">
            {`${courseTitle} cheatsheet`}
          </CardHeading>
          <p className="text-xs text-ink3">{SUBTITLE}</p>
        </header>
        <div className="p-4 sm:p-6">
          <EmptyState
            icon={<ScrollTextIcon />}
            title="This cheatsheet is empty"
            hint="Topics and reference cards appear here once the course pack exports them."
          />
        </div>
      </section>
    );
  }

  return (
    <section className={shellClass}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-edge/80 px-4 py-3.5 sm:px-5">
        <div className="min-w-0 space-y-0.5">
          <CardHeading
            className={cn(
              'font-semibold leading-snug tracking-[-0.015em] text-ink',
              onModulePage ? 'text-[17px]' : 'text-[15px]',
            )}
          >
            {`${courseTitle} cheatsheet`}
          </CardHeading>
          <p className="text-xs leading-relaxed text-ink3">{SUBTITLE}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2" data-print="hide">
          {typeof window !== 'undefined' && typeof window.print === 'function' ? (
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <PrinterIcon className="size-3.5" aria-hidden="true" />
              Print
            </Button>
          ) : null}
        </div>
      </header>

      <div className="flex flex-col gap-6 p-4 sm:p-6">
        <Toolbar
          label="Cheatsheet filters"
          sticky
          start={
            <SearchField
              inputRef={searchRef}
              value={query}
              onChange={setQuery}
              label="Search cheatsheet"
              placeholder="Search definitions, rules or cards…"
              slashFocus={onModulePage}
              className="w-full @md:max-w-md"
            />
          }
          end={
            <>
              <FieldSelect
                label="Show"
                value={shown}
                options={[
                  { value: ALL, label: 'Everything' },
                  { value: 'definitions', label: 'Definitions only' },
                  { value: 'rules', label: 'Rules only' },
                  { value: 'cards', label: 'Reference cards only' },
                  ...sections.map((section) => ({
                    value: `topic:${section.topicId}`,
                    label: section.topicTitle,
                  })),
                  ...referenceDecks.map((deck) => ({
                    value: `deck:${deck.id}`,
                    label: deck.title,
                  })),
                ]}
                onChange={(event) => setShown(event.target.value)}
                wrapperClassName="w-full max-w-xs"
              />
              <p className="text-xs tabular-nums text-ink3" aria-live="polite">
                {[
                  countOf(visibleSections.length, 'topic'),
                  countOf(visibleDecks.length, 'reference deck'),
                ].join(' · ')}
              </p>
            </>
          }
        />

        {!visibleSections.length && !visibleDecks.length ? (
          <EmptyState
            icon={<SearchXIcon />}
            title="No matching cheatsheet items"
            hint="Try a shorter search or show everything."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setQuery('');
                  setShown(ALL);
                  searchRef.current?.focus();
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : null}

        {visibleSections.length ? (
          <CardGrid min="22rem">
            {visibleSections.map((section) => (
              <SectionView key={section.topicId} section={section} />
            ))}
          </CardGrid>
        ) : null}

        {visibleDecks.map((deck) => (
          <section
            key={deck.id}
            aria-labelledby={`${deckHeadingId}-${deck.id}`}
            className={cn(
              'flex flex-col gap-4',
              visibleSections.length > 0 && 'border-t border-edge/70 pt-6',
            )}
          >
            <DeckHeading
              id={`${deckHeadingId}-${deck.id}`}
              className="text-base font-semibold tracking-[-0.01em] text-ink"
            >
              {deck.title}
            </DeckHeading>
            <ReferenceDeckView deck={deck} nested />
          </section>
        ))}
      </div>
    </section>
  );
}
