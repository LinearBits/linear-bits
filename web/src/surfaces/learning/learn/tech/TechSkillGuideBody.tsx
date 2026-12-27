import {
  AlertTriangleIcon,
  CircleHelpIcon,
  Code2Icon,
  ListChecksIcon,
  MessageSquareTextIcon,
  NetworkIcon,
  PlayIcon,
  SparklesIcon,
  TablePropertiesIcon,
  CheckIcon,
  CopyIcon,
} from 'lucide-react';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import { countLabel } from '@/lib/utils/plural';
import type { TechSkillDef, TechSkillRelationKind } from '@/content/techSkills.data';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { TechSkillIcon } from './TechSkillIcon';
import { TechSkillHoverTrigger } from '@/components/shared/TechSkillHoverCard';
import {
  TechSkillCourseBridges,
  TechSkillCourseLessons,
  TechSkillIncidentsSection,
  TechSkillScaleStrip,
} from './TechEncyclopediaTools';
import { InlineText } from './prep/InlineText';
import type { PrepQuestion } from './prep/prepQuestions';
import { RecallCard } from './prep/RecallCard';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { openTopicScratch } from './prep/topicScratch';
import type { TopicReviewCards } from './prep/topicReviewCards';
import { toRunnableScratchLang } from './techPrepModel';
import { useTechCopy } from './TechSkillDrills';

/** How many recall questions sit among the sections before the Interview tab takes over. */
const INLINE_QUESTIONS = 3;

function UsageExample({
  skill,
  title,
  lang,
  code,
  note,
}: {
  skill: TechSkillDef;
  title: string;
  lang?: string | undefined;
  code?: string | undefined;
  note?: string | undefined;
}) {
  const runtime = useAppRuntime();
  const { copied, copy } = useTechCopy();
  const scratchLang = toRunnableScratchLang(lang);
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold text-ink2">{title}</p>
        {lang ? (
          <span className="rounded bg-panel2 px-1.5 py-0.5 text-2xs uppercase tracking-wide text-ink3">
            {lang}
          </span>
        ) : null}
        {code && scratchLang ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => openTopicScratch(skill, { title, lang: lang ?? '', code }, runtime)}
            className="tech-run-scratch-btn"
            aria-label={`Run ${title} in Scratch`}
          >
            <PlayIcon className="h-3 w-3" aria-hidden />
            Run in Scratch
          </button>
        ) : null}
        {code ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => void copy(code)}
            className="tech-copy-code"
            aria-label={`Copy ${title} snippet`}
          >
            {copied ? <CheckIcon className="h-3 w-3" /> : <CopyIcon className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        ) : null}
      </div>
      {code && (
        <HighlightedCode code={code} lang={lang ?? 'text'} className="topic-example__code" />
      )}
      {note && (
        <p className="mt-1.5 text-xs text-ink3">
          <InlineText text={note} />
        </p>
      )}
    </div>
  );
}

function PointAndDetail({ title, detail }: { title: string; detail?: string | undefined }) {
  return (
    <>
      <span className="font-medium text-ink">
        <InlineText text={title} />
      </span>
      {detail ? (
        <span className="block text-ink2">
          <InlineText text={detail} />
        </span>
      ) : null}
    </>
  );
}

export function TechSkillGuideBody({
  skill,
  related,
  questions,
  cards,
  onGrade,
  onNavigate,
  onSelectRelated,
  onOpenQuestions,
}: {
  skill: TechSkillDef;
  related: readonly { kind: TechSkillRelationKind; target: TechSkillDef }[];
  questions: readonly PrepQuestion[];
  cards: TopicReviewCards;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  onNavigate: (href: string) => void;
  onSelectRelated: (id: string) => void;
  onOpenQuestions: () => void;
}) {
  return (
    <>
      <p className="tech-skill-detail__lede mt-4">
        <InlineText text={skill.description || skill.summary} />
      </p>
      <TechSkillScaleStrip skill={skill} />

      {((skill.whenToUse?.length ?? 0) > 0 || (skill.whenNot?.length ?? 0) > 0) && (
        <section id="tech-when" className="tech-skill-section">
          <div className="tech-skill-split">
            {(skill.whenToUse?.length ?? 0) > 0 && (
              <div className="tech-skill-panel tech-skill-panel--good">
                <h3 className="tech-skill-section__title">
                  <SparklesIcon className="h-4 w-4 text-accent" />
                  When to use
                </h3>
                <ul className="tech-skill-list">
                  {skill.whenToUse!.map((item) => (
                    <li key={item}>
                      <span className="tech-skill-list__dot" />
                      <span>
                        <InlineText text={item} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(skill.whenNot?.length ?? 0) > 0 && (
              <div className="tech-skill-panel tech-skill-panel--muted">
                <h3 className="tech-skill-section__title">
                  <CircleHelpIcon className="h-4 w-4 text-ink3" />
                  When not
                </h3>
                <ul className="tech-skill-list">
                  {skill.whenNot!.map((item) => (
                    <li key={item}>
                      <span className="tech-skill-list__dot tech-skill-list__dot--muted" />
                      <span>
                        <InlineText text={item} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      )}

      {(skill.reviewPoints?.length ?? 0) > 0 && (
        <section id="tech-remember" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <ListChecksIcon className="h-4 w-4 text-accent" />
            Points to remember
          </h3>
          <ul className="tech-skill-list">
            {skill.reviewPoints!.map((rp) => (
              <li key={rp.point}>
                <span className="tech-skill-list__dot" />
                <span>
                  <PointAndDetail title={rp.point} detail={rp.detail} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(skill.pitfalls?.length ?? 0) > 0 && (
        <section id="tech-pitfalls" className="tech-skill-section">
          <div className="tech-skill-panel tech-skill-panel--warn">
            <h3 className="tech-skill-section__title">
              <AlertTriangleIcon className="h-4 w-4 text-warn" />
              Pitfalls
            </h3>
            <ul className="tech-skill-list">
              {skill.pitfalls!.map((p) => (
                <li key={p.title}>
                  <span className="tech-skill-list__dot tech-skill-list__dot--warn" />
                  <span>
                    <PointAndDetail title={p.title} detail={p.detail} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {questions.length > 0 && (
        <section id="tech-interview" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <MessageSquareTextIcon className="h-4 w-4 text-accent" aria-hidden />
            Check yourself
          </h3>
          <div className="topic-checks">
            {questions.slice(0, INLINE_QUESTIONS).map((question) => (
              <RecallCard
                key={question.id}
                question={question}
                card={cards[question.id]}
                onGrade={onGrade}
              />
            ))}
          </div>
          {questions.length > INLINE_QUESTIONS ? (
            <button tabIndex={0} type="button" className="topic-link" onClick={onOpenQuestions}>
              See all {countLabel(questions.length, 'question')}
            </button>
          ) : null}
        </section>
      )}

      {(skill.cheatSheet?.length ?? 0) > 0 && (
        <section id="tech-cheatsheet" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <TablePropertiesIcon className="h-4 w-4 text-accent" />
            Cheat sheet
          </h3>
          <dl className="tech-cheatsheet">
            {skill.cheatSheet!.map((row) => (
              <div key={row.term}>
                <dt>
                  <InlineText text={row.term} />
                </dt>
                <dd>
                  <InlineText text={row.meaning} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(skill.usageExamples?.length ?? 0) > 0 && (
        <section id="tech-usage" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <Code2Icon className="h-4 w-4 text-accent" />
            Usage
          </h3>
          <div className="space-y-3">
            {skill.usageExamples!.map((ex) => (
              <UsageExample
                key={ex.title}
                skill={skill}
                title={ex.title}
                lang={ex.lang}
                code={ex.code}
                note={ex.note}
              />
            ))}
          </div>
        </section>
      )}

      {(skill.productionChecklist?.length ?? 0) > 0 && (
        <section id="tech-checklist" className="tech-skill-section">
          <div className="tech-skill-panel tech-skill-panel--good">
            <h3 className="tech-skill-section__title">
              <ListChecksIcon className="h-4 w-4 text-accent" />
              Production readiness checklist
            </h3>
            <ul className="tech-skill-list">
              {skill.productionChecklist!.map((item) => (
                <li key={item}>
                  <span className="tech-skill-list__dot" />
                  <span>
                    <InlineText text={item} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <TechSkillIncidentsSection skill={skill} />
      <TechSkillCourseBridges skill={skill} onNavigate={onNavigate} />
      <TechSkillCourseLessons skillId={skill.id} onNavigate={onNavigate} />

      {related.length > 0 && (
        <section id="tech-related" className="tech-skill-section">
          <h3 className="tech-skill-section__title">
            <NetworkIcon className="h-4 w-4 text-accent" />
            Related tech
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {related.map(({ kind, target }) => (
              <TechSkillHoverTrigger
                key={`${target.id}:${kind}`}
                skill={target}
                icon={<TechSkillIcon skillId={target.id} lucideName={target.icon} size="xs" />}
                onNavigate={onSelectRelated}
                onOpenQuestions={() => {
                  onSelectRelated(target.id);
                  onOpenQuestions();
                }}
              >
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onSelectRelated(target.id)}
                  className="tech-related-chip"
                >
                  <TechSkillIcon
                    skillId={target.id}
                    lucideName={target.icon}
                    size="xs"
                    className="!h-4 !w-4 !rounded"
                  />
                  {target.name}
                  <span className="text-2xs text-ink3">· {kind.replace('_', ' ')}</span>
                </button>
              </TechSkillHoverTrigger>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
