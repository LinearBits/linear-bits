import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon, CopyIcon, PlayIcon, TriangleAlertIcon } from 'lucide-react';
import {
  guideQuestionId,
  type TechGuide,
  type TechGuideConcept,
  type TechGuideExample,
} from '@linearbits/encyclopedia/guides';
import { Button } from '@linearbits/design/ui/formControls';
import { prefersReducedMotion } from '@linearbits/design/ui/reducedMotion';
import type { TechSkillDef } from '@/content/techSkills.data';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { toRunnableScratchLang } from '../techPrepModel';
import { useTechCopy } from '../TechSkillDrills';
import { InlineText } from './InlineText';
import {
  PREP_LEVELS,
  topicPrepQuestions,
  type PrepLevel,
  type PrepQuestion,
} from './prepQuestions';
import { RecallCard } from './RecallCard';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { openTopicScratch } from './topicScratch';
import { countRecall, type TopicReviewCards } from './topicReviewCards';
import { topicGuideSummary } from './topicGuides';

const LEVEL_HEADINGS: Readonly<Record<PrepLevel, { title: string; note: string }>> = {
  core: { title: 'Core', note: 'Asked in almost every interview on this topic.' },
  production: { title: 'Production', note: 'Asked of people who have run it for real users.' },
  staff: { title: 'Staff', note: 'Asked for senior and staff roles.' },
};

const CHECKED_MONTH = new Intl.DateTimeFormat('en', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function GuideExample({ skill, example }: { skill: TechSkillDef; example: TechGuideExample }) {
  const runtime = useAppRuntime();
  const { copied, copy } = useTechCopy();
  const runnable = toRunnableScratchLang(example.lang) !== null;
  return (
    <figure className="topic-example">
      <figcaption>
        <span>{example.title}</span>
        <span className="topic-example__actions">
          {runnable ? (
            <button
              tabIndex={0}
              type="button"
              aria-label={`Run ${example.title} in Scratch`}
              onClick={() => openTopicScratch(skill, example, runtime)}
            >
              <PlayIcon className="size-3.5" aria-hidden />
              Run
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            aria-label={`Copy ${example.title}`}
            onClick={() => void copy(example.code)}
          >
            {copied ? (
              <CheckIcon className="size-3.5" aria-hidden />
            ) : (
              <CopyIcon className="size-3.5" aria-hidden />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </span>
      </figcaption>
      <HighlightedCode code={example.code} lang={example.lang} className="topic-example__code" />
      <p>
        <InlineText text={example.note} />
      </p>
    </figure>
  );
}

function GuideConcept({
  skill,
  concept,
  questions,
  cards,
  onGrade,
}: {
  skill: TechSkillDef;
  concept: TechGuideConcept;
  questions: readonly PrepQuestion[];
  cards: TopicReviewCards;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
}) {
  return (
    <section
      id={`tech-concept-${concept.id}`}
      className="topic-concept"
      aria-labelledby={`tech-concept-${concept.id}-title`}
    >
      <h4 id={`tech-concept-${concept.id}-title`} className="topic-concept__title">
        {concept.title}
      </h4>
      <p className="topic-concept__gist">
        <InlineText text={concept.gist} />
      </p>
      {concept.body.map((paragraph) => (
        <p key={paragraph.slice(0, 48)}>
          <InlineText text={paragraph} />
        </p>
      ))}
      {concept.table ? (
        <div className="topic-table" role="region" aria-label={concept.title} tabIndex={0}>
          <table>
            <thead>
              <tr>
                {concept.table.columns.map((column) => (
                  <th key={column} scope="col">
                    <InlineText text={column} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {concept.table.rows.map((row) => (
                <tr key={row[0]}>
                  {row.map((cell, index) =>
                    index === 0 ? (
                      <th key={index} scope="row">
                        <InlineText text={cell} />
                      </th>
                    ) : (
                      <td key={index}>
                        <InlineText text={cell} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {concept.example ? <GuideExample skill={skill} example={concept.example} /> : null}
      <p className="topic-trap">
        <TriangleAlertIcon className="size-4" aria-hidden />
        <span>
          <strong>Common mistake.</strong> <InlineText text={concept.trap} />
        </span>
      </p>
      <div className="topic-checks">
        {questions.map((question) => (
          <RecallCard
            key={question.id}
            question={question}
            card={cards[question.id]}
            onGrade={onGrade}
          />
        ))}
      </div>
    </section>
  );
}

function useCurrentConcept(ids: readonly string[]): string {
  const [current, setCurrent] = useState(ids[0] ?? '');
  const key = ids.join(',');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const order = key.split(',');
    // The section crossing a line a quarter of the way down is the one being read.
    const observer = new IntersectionObserver(
      (entries) => {
        const crossing = entries.find((entry) => entry.isIntersecting);
        if (crossing) setCurrent(crossing.target.id.slice('tech-concept-'.length));
      },
      { rootMargin: '-25% 0px -74% 0px' },
    );
    for (const id of order) {
      const section = document.getElementById(`tech-concept-${id}`);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [key]);
  return current;
}

function scrollToConcept(id: string, behavior: ScrollBehavior): void {
  const section = document.getElementById(`tech-concept-${id}`);
  if (!section) return;
  section.scrollIntoView?.({ block: 'start', behavior });
  section.setAttribute('tabindex', '-1');
  section.focus({ preventScroll: true });
}

/** A topic's study guide: read a concept, then answer for it before moving on. */
export function TopicGuide({
  skill,
  guide,
  cards,
  focusConceptId,
  onGrade,
  onPractice,
}: {
  skill: TechSkillDef;
  guide: TechGuide;
  cards: TopicReviewCards;
  focusConceptId?: string | undefined;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  onPractice: () => void;
}) {
  const contents = useRef<HTMLDetailsElement>(null);
  const questionsByConcept = useMemo(() => {
    const byConcept = new Map<string, PrepQuestion[]>();
    for (const question of topicPrepQuestions(skill, guide)) {
      if (!question.concept) continue;
      const list = byConcept.get(question.concept.id) ?? [];
      list.push(question);
      byConcept.set(question.concept.id, list);
    }
    return byConcept;
  }, [guide, skill]);
  const current = useCurrentConcept(guide.concepts.map((concept) => concept.id));

  useEffect(() => {
    if (focusConceptId) scrollToConcept(focusConceptId, 'instant');
  }, [focusConceptId]);

  const conceptLinks = (
    <ol>
      {guide.concepts.map((concept) => {
        const counts = countRecall(
          concept.checks.map((check) => guideQuestionId(skill.id, check.id)),
          cards,
        );
        const done =
          counts.solid === counts.total
            ? 'solid'
            : counts.fresh < counts.total
              ? 'learning'
              : 'new';
        return (
          <li key={concept.id}>
            <a
              href={`#tech-concept-${concept.id}`}
              aria-current={current === concept.id ? 'location' : undefined}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                contents.current?.removeAttribute('open');
                scrollToConcept(concept.id, prefersReducedMotion() ? 'instant' : 'smooth');
              }}
            >
              <span className="topic-contents__dot" data-strength={done} aria-hidden />
              <span>
                {concept.title}
                <span className="sr-only">
                  {done === 'solid' ? ', remembered' : done === 'learning' ? ', in progress' : ''}
                </span>
              </span>
            </a>
          </li>
        );
      })}
    </ol>
  );

  const minutes = topicGuideSummary(skill.id)?.minutes;
  return (
    <div className="topic-guide">
      <div className="topic-guide__text">
        <p className="topic-guide__meta">
          {minutes ? <span>{minutes} min read</span> : null}
          <span>{guide.scope}</span>
          <span>Checked {CHECKED_MONTH.format(new Date(`${guide.reviewed}-01T00:00:00Z`))}</span>
        </p>
        <p className="topic-guide__model">
          <InlineText text={guide.model} />
        </p>
        <details ref={contents} className="topic-contents topic-contents--inline">
          <summary>{guide.concepts.length} concepts in this guide</summary>
          {conceptLinks}
        </details>
        {PREP_LEVELS.map((level) => {
          const concepts = guide.concepts.filter((concept) => concept.level === level);
          if (concepts.length === 0) return null;
          return (
            <section key={level} className="topic-level" aria-labelledby={`tech-level-${level}`}>
              <header>
                <h3 id={`tech-level-${level}`}>{LEVEL_HEADINGS[level].title}</h3>
                <p>{LEVEL_HEADINGS[level].note}</p>
              </header>
              {concepts.map((concept) => (
                <GuideConcept
                  key={concept.id}
                  skill={skill}
                  concept={concept}
                  questions={questionsByConcept.get(concept.id) ?? []}
                  cards={cards}
                  onGrade={onGrade}
                />
              ))}
            </section>
          );
        })}
        <section className="topic-insights" aria-labelledby="tech-insights-title">
          <h3 id="tech-insights-title">What experience teaches</h3>
          <dl>
            {guide.insights.map((insight) => (
              <div key={insight.title}>
                <dt>
                  <InlineText text={insight.title} />
                </dt>
                <dd>
                  <InlineText text={insight.detail} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <div className="topic-guide__end">
          <p>Answer these without the text in front of you.</p>
          <Button variant="primary" size="md" onClick={onPractice}>
            Practice {skill.name}
          </Button>
        </div>
      </div>
      <nav className="topic-contents topic-contents--rail" aria-label={`${skill.name} concepts`}>
        <p>In this guide</p>
        {conceptLinks}
      </nav>
    </div>
  );
}
