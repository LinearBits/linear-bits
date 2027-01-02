import { useMemo, useState } from 'react';
import { BookmarkPlusIcon, CheckIcon, ClockIcon, LockIcon } from 'lucide-react';
import { Button } from '@linearbits/design/ui/formControls';
import { ToggleGroup, ToggleGroupItem } from '@linearbits/design/ui/ToggleGroup';
import type { TechGuide } from '@linearbits/encyclopedia/guides';
import type { TechSkillDef } from '@/content/techSkills.data';
import type { TechPrepRating } from '@/platform/api/techPrepApi';
import { cn } from '@/lib/utils/cn';
import { InlineText } from './prep/InlineText';
import {
  interviewPrepQuestions,
  PREP_LEVEL_LABELS,
  PREP_LEVELS,
  topicPrepQuestions,
  type PrepLevelFilter,
  type PrepQuestion,
} from './prep/prepQuestions';
import { RecallCard } from './prep/RecallCard';
import type { TopicReviewCards } from './prep/topicReviewCards';
import { flattenInterviewQuestions } from './techInterviewQuestions';
import { AddToInterviewSet } from './InterviewerSet';
import { SkillInterviewCheatCard } from './SkillInterviewCheatCard';
import { TechTimedDrill } from './TechTimedDrill';
import type { ResumeSkillMatch } from './useResumeSkillOverlay';
import type { TechPrepController } from './useTechPrepController';

function PackButton({
  question,
  controller,
}: {
  question: PrepQuestion;
  controller: TechPrepController;
}) {
  const id = `interview:${question.skillId}:${question.id}`;
  const inPack = controller.studyPackItems.some((item) => item.id === id);
  return (
    <button
      tabIndex={0}
      type="button"
      className="topic-recall__action"
      aria-pressed={inPack}
      aria-label={inPack ? 'Remove from Study Pack' : 'Add to Study Pack'}
      title={inPack ? 'In Study Pack' : 'Add to Study Pack'}
      onClick={() =>
        controller.toggleStudyPackItem({
          id,
          skillId: question.skillId,
          kind: 'interview',
          label: `${question.skillName}: ${question.question.slice(0, 80)}`,
        })
      }
    >
      {inPack ? (
        <CheckIcon className="size-4" aria-hidden />
      ) : (
        <BookmarkPlusIcon className="size-4" aria-hidden />
      )}
    </button>
  );
}

/** Everything an interviewer may ask about the topic, with answers hidden until tried. */
export function TechInterviewTab({
  skill,
  guide,
  cards,
  controller,
  resumeMatch,
  focusQuestionId,
  onGrade,
  onPractice,
}: {
  skill: TechSkillDef;
  guide: TechGuide | null;
  cards: TopicReviewCards;
  controller: TechPrepController;
  resumeMatch?: ResumeSkillMatch | undefined;
  focusQuestionId?: string | undefined;
  onGrade: (question: PrepQuestion, rating: TechPrepRating) => void;
  onPractice: () => void;
}) {
  const [level, setLevel] = useState<PrepLevelFilter>('all');
  const [drillOpen, setDrillOpen] = useState(false);

  const questions = useMemo(() => {
    const list = topicPrepQuestions(skill, guide);
    if (!focusQuestionId || list.some((question) => question.id === focusQuestionId)) return list;
    const linked = interviewPrepQuestions(skill).find((item) => item.id === focusQuestionId);
    return linked ? [linked, ...list] : list;
  }, [focusQuestionId, guide, skill]);
  const aboutYou = useMemo(
    () => flattenInterviewQuestions([skill]).filter((item) => item.kind === 'resume_verify'),
    [skill],
  );
  const levels = PREP_LEVELS.filter((id) => questions.some((question) => question.level === id));

  return (
    <div className="topic-interview">
      <div className="topic-interview__bar">
        {levels.length > 1 ? (
          <ToggleGroup
            type="single"
            aria-label="Level"
            value={level}
            onValueChange={(value) => setLevel(value as PrepLevelFilter)}
          >
            <ToggleGroupItem value="all">All {questions.length}</ToggleGroupItem>
            {levels.map((id) => (
              <ToggleGroupItem key={id} value={id}>
                {PREP_LEVEL_LABELS[id]}{' '}
                {questions.filter((question) => question.level === id).length}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
        <span className="topic-interview__actions">
          <Button
            variant="outline"
            size="sm"
            aria-expanded={drillOpen}
            onClick={() => setDrillOpen((open) => !open)}
          >
            <ClockIcon className="size-3.5" aria-hidden />
            Timed drill
            {controller.proDrillsLocked ? <LockIcon className="size-3" aria-label="Pro" /> : null}
          </Button>
          <Button variant="primary" size="sm" onClick={onPractice}>
            Practice one by one
          </Button>
        </span>
      </div>

      <SkillInterviewCheatCard skill={skill} />

      {drillOpen ? (
        <TechTimedDrill skill={skill} questions={questions} controller={controller} />
      ) : null}

      {levels
        .filter((id) => level === 'all' || level === id)
        .map((id) => (
          <section key={id} aria-labelledby={`tech-ask-${id}`} className="topic-interview__level">
            <h3 id={`tech-ask-${id}`}>{PREP_LEVEL_LABELS[id]}</h3>
            {questions
              .filter((question) => question.level === id)
              .map((question) => (
                <RecallCard
                  key={question.id}
                  question={question}
                  card={cards[question.id]}
                  onGrade={onGrade}
                  focused={focusQuestionId === question.id}
                  action={
                    question.source === 'guide' ? null : (
                      <div className="flex flex-wrap gap-1">
                        <AddToInterviewSet skillId={skill.id} question={question} />
                        <PackButton question={question} controller={controller} />
                      </div>
                    )
                  }
                />
              ))}
          </section>
        ))}

      {aboutYou.length > 0 && (level === 'all' || focusQuestionId) ? (
        <section aria-labelledby="tech-ask-you" className="topic-interview__level">
          <h3 id="tech-ask-you">About your own work</h3>
          {resumeMatch?.evidence[0] ? (
            <p className="topic-evidence">
              <strong>Your resume says</strong> {resumeMatch.evidence[0].snippet}
            </p>
          ) : null}
          {aboutYou.map((question) => (
            <article
              key={question.id}
              id={`tech-q-${question.id}`}
              className={cn('topic-recall', focusQuestionId === question.id && 'is-focused')}
            >
              <h4 className="topic-recall__question">
                <InlineText text={question.question} />
              </h4>
              <AddToInterviewSet skillId={skill.id} question={question} />
              <p className="topic-story__label">Have one real story ready that covers</p>
              <ul className="topic-story">
                {question.keyPoints.map((point) => (
                  <li key={point}>
                    <InlineText text={point} />
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}
