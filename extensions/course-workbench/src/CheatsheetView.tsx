import { useCallback, useId, useMemo, useState } from 'react';
import { Printer, ScrollText } from 'lucide-react';
import { usePlatformHost, type CourseStudyCheatsheetSection } from '@linearbits/sdk';
import { Badge, Button, cn, EmptyState, useModuleScreen } from '@linearbits/sdk/ui';
import { FieldSelect } from './controls';
import { countOf, formatTermTitle } from './format';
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

function SectionView({ section }: { readonly section: CourseStudyCheatsheetSection }) {
  const headingId = useId();
  const Heading = `h${useHeadingLevel(4)}` as const;
  const ruleGroups = useMemo(() => groupRulesByLesson(section.rules), [section.rules]);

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
          <span className="shrink-0 text-[11px] tabular-nums text-ink3">
            {section.definitions.length + section.rules.length}
          </span>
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
  const visibleSections =
    shown === ALL ? sections : sections.filter((section) => `topic:${section.topicId}` === shown);
  const visibleDecks =
    shown === ALL ? referenceDecks : referenceDecks.filter((deck) => `deck:${deck.id}` === shown);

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
            icon={<ScrollText />}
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
          <CardHeading className="text-[15px] font-semibold leading-snug tracking-[-0.01em] text-ink">
            {`${courseTitle} cheatsheet`}
          </CardHeading>
          <p className="text-xs leading-relaxed text-ink3">{SUBTITLE}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2" data-print="hide">
          <Badge className="hidden tabular-nums sm:inline-flex">
            {countOf(sections.length, 'topic')}
          </Badge>
          {typeof window !== 'undefined' && typeof window.print === 'function' ? (
            <Button size="sm" variant="ghost" onClick={() => window.print()}>
              <Printer className="size-3.5" aria-hidden="true" />
              Print
            </Button>
          ) : null}
        </div>
      </header>

      <div className="flex flex-col gap-6 p-4 sm:p-6">
        <Toolbar
          label="Cheatsheet filter"
          sticky
          start={
            <FieldSelect
              label="Show"
              value={shown}
              options={[
                { value: ALL, label: 'Everything' },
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
          }
          end={
            <p className="text-xs tabular-nums text-ink3">
              {[
                countOf(sections.length, 'topic'),
                countOf(referenceDecks.length, 'reference deck'),
              ].join(' · ')}
            </p>
          }
        />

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
