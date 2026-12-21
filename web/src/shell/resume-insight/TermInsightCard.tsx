import { useState, type ReactNode } from 'react';
import { ArrowUpRightIcon, CheckIcon, PlusIcon } from 'lucide-react';
import { pagePath } from '@/lib/navigation/appRoute';
import type { ResumeMapping } from '@/platform/api/resumesApi';
import { TechSkillIcon } from '@/surfaces/learning/learn/tech/TechSkillIcon';
import {
  termInsight,
  usageLine,
  type InsightAudience,
  type TermInsight,
  type TermQuestion,
} from './termInsight';
import type { TermFinder } from './terms';
import { skillIdFor } from './vocabulary';
import './resumeInsight.css';

/** Questions shown before "Show more": enough to start, few enough to read at a glance. */
const FIRST_QUESTIONS = 3;

const QUESTION_HEADING: Record<InsightAudience, string> = {
  candidate: 'Be ready to answer',
  interviewer: 'Questions to ask',
};

export function TermHeader({ insight, children }: { insight: TermInsight; children?: ReactNode }) {
  return (
    <header className="term-card__header">
      <span className="term-card__icon">
        <TechSkillIcon
          skillId={skillIdFor(insight.key) ?? insight.encyclopediaId ?? undefined}
          lucideName={insight.icon}
          size="md"
        />
      </span>
      <div className="min-w-0 flex-1">
        <p className="term-card__name">{insight.name}</p>
        {insight.kind ? <p className="term-card__kind">{insight.kind}</p> : null}
      </div>
      {children}
    </header>
  );
}

export function TermAbout({ insight }: { insight: TermInsight }) {
  return (
    <p className="term-card__about">
      {insight.about || `There is no explanation of ${insight.name} yet.`}
    </p>
  );
}

/** Where this résumé uses the term, with the line that says so; `quoted` when a question has it. */
export function TermUsage({ insight, quoted = false }: { insight: TermInsight; quoted?: boolean }) {
  const usage = usageLine(insight);
  if (!usage) return null;
  return (
    <section className="term-card__section">
      <h4>On this résumé</h4>
      <p>{usage}</p>
      {insight.mentions[0] && !quoted ? (
        <blockquote dir="auto">{insight.mentions[0].text}</blockquote>
      ) : null}
    </section>
  );
}

function QuestionDetail({
  question,
  audience,
}: {
  question: TermQuestion;
  audience: InsightAudience;
}) {
  const preparing = audience === 'candidate';
  return (
    <dl className="term-card__detail">
      {preparing && question.why ? (
        <>
          <dt>Why they ask</dt>
          <dd>{question.why}</dd>
        </>
      ) : null}
      {question.answer ? (
        <>
          <dt>{preparing ? 'A good answer' : 'In short'}</dt>
          <dd>{question.answer}</dd>
        </>
      ) : null}
      {question.listenFor.length > 0 ? (
        <>
          <dt>{preparing ? 'Cover' : 'Listen for'}</dt>
          <dd>
            <ul>
              {question.listenFor.slice(0, 4).map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </dd>
        </>
      ) : null}
      {question.redFlags[0] ? (
        <>
          <dt>{preparing ? 'Avoid' : 'Red flag'}</dt>
          <dd>{question.redFlags[0]}</dd>
        </>
      ) : null}
      {question.followUps[0] ? (
        <>
          <dt>Follow-up</dt>
          <dd>{question.followUps[0]}</dd>
        </>
      ) : null}
    </dl>
  );
}

function hasDetail(question: TermQuestion): boolean {
  return Boolean(question.answer || question.why || question.listenFor.length);
}

export function TermQuestions({
  insight,
  audience,
  onAddQuestion,
  isAdded,
}: {
  insight: TermInsight;
  audience: InsightAudience;
  /** Puts a question in the interviewer's own list; absent where there is no list. */
  onAddQuestion?: ((question: string) => void) | undefined;
  isAdded?: ((question: string) => boolean) | undefined;
}) {
  const [showAll, setShowAll] = useState(false);
  if (insight.questions.length === 0) return null;
  const shown = showAll ? insight.questions : insight.questions.slice(0, FIRST_QUESTIONS);
  const rest = insight.questions.length - shown.length;
  return (
    <section className="term-card__section">
      <h4>{QUESTION_HEADING[audience]}</h4>
      <ul className="term-card__questions">
        {shown.map((question) => {
          const added = isAdded?.(question.question) ?? false;
          return (
            <li key={question.id}>
              {hasDetail(question) ? (
                <details>
                  <summary>
                    {question.question}
                    {question.level ? (
                      <span className="term-card__level">{question.level}</span>
                    ) : null}
                  </summary>
                  <QuestionDetail question={question} audience={audience} />
                </details>
              ) : (
                <p dir="auto">{question.question}</p>
              )}
              {onAddQuestion ? (
                <button
                  tabIndex={0}
                  type="button"
                  disabled={added}
                  onClick={() => onAddQuestion(question.question)}
                  aria-label={
                    added ? `Added: ${question.question}` : `Add question: ${question.question}`
                  }
                >
                  {added ? <CheckIcon aria-hidden /> : <PlusIcon aria-hidden />}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {rest > 0 ? (
        <button
          type="button"
          tabIndex={0}
          className="term-card__more"
          onClick={() => setShowAll(true)}
        >
          Show {rest} more
        </button>
      ) : null}
    </section>
  );
}

export function EncyclopediaLink({ insight }: { insight: TermInsight }) {
  if (!insight.encyclopediaId) return null;
  return (
    <a
      className="term-card__link"
      href={`${pagePath('tech')}/${encodeURIComponent(insight.encyclopediaId)}`}
      target="_blank"
      rel="noreferrer"
    >
      More about {insight.name}
      <ArrowUpRightIcon aria-hidden />
    </a>
  );
}

/** What a term is, the questions it raises, and where this résumé uses it. */
export function TermInsightCard({
  termKey,
  resume,
  finder,
  audience,
  onAddQuestion,
  isAdded,
}: {
  termKey: string;
  resume: Partial<ResumeMapping>;
  finder: TermFinder;
  audience: InsightAudience;
  onAddQuestion?: ((question: string) => void) | undefined;
  isAdded?: ((question: string) => boolean) | undefined;
}) {
  const insight = termInsight(termKey, resume, finder);
  return (
    <div className="term-card">
      <TermHeader insight={insight} />
      <div className="term-card__body">
        <TermAbout insight={insight} />
        <TermQuestions
          insight={insight}
          audience={audience}
          onAddQuestion={onAddQuestion}
          isAdded={isAdded}
        />
        <TermUsage insight={insight} quoted />
        <EncyclopediaLink insight={insight} />
      </div>
    </div>
  );
}
