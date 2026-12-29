import { useState } from 'react';
import { countLabel } from '@/lib/utils/plural';
import {
  ArrowRightIcon,
  CircleCheckIcon,
  MessageSquareQuoteIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Course, Item } from '@/content/types';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { schedulableSrsCards, useMinuteTick, useReviewQueue } from '@/store/study';
import { useSrsData } from '@/store/persistence/srs';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';
import { useInterviewQuestions } from '@/hooks/techPrep/useInterviewQuestions';
import { useTopicReviews } from '@/hooks/techPrep/useTopicReviews';
import { isTopicCardDue } from '@/hooks/techPrep/topicReviewCards';
import { navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { interviewQuestionPath } from '@/lib/navigation/interviewQuestionRoute';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { KIND_LABEL } from '../courses/courseVisuals';
import type { CourseSummary } from '../courses/coursesDashboardModel';
import { kindIcon } from './statusMeta';

const VISIBLE_REVIEWS = 3;

function useAtlasReviews(inputs: GraphInputs) {
  const catalog = useLiveCatalog();
  const queue = useReviewQueue();
  const srs = useSrsData();
  const cards = schedulableSrsCards(srs.cards, catalog);
  const gate = useFeatureGate();
  const tech = gate(['tech']);
  const topics = useTopicReviews();
  const minute = useMinuteTick();
  const now = Math.max(Date.now(), minute * 60_000);
  const due = tech ? Object.values(topics.cards).filter((card) => isTopicCardDue(card, now)) : [];
  const { questions, skills, loading, failed } = useInterviewQuestions(due.length > 0);
  const problems = queue.flatMap((id) => {
    const item = catalog.getItem(id);
    const access = inputs.lockVerdict(id);
    if (!item || access.locked || access.reason) return [];
    return [{ type: 'item' as const, item, due: cards[id]?.due ?? 0 }];
  });
  const interview = due.flatMap((card) => {
    const skill = skills?.find((entry) => entry.id === card.skillId);
    if (!skill) return [];
    const question = questions.find(
      (entry) => entry.id === card.questionId && entry.skill.id === skill.id,
    );
    const guide = card.questionId.startsWith(`${skill.id}-guide-`);
    if (!question && !guide) return [];
    const href = guide
      ? `${pagePath('tech')}/${encodeURIComponent(skill.id)}?tab=theory&question=${encodeURIComponent(card.questionId)}`
      : interviewQuestionPath(skill.id, card.questionId, true);
    return [
      {
        type: 'question' as const,
        id: card.questionId,
        title: question?.question ?? `${skill.name} guide question`,
        skill: skill.name,
        due: card.due,
        href,
      },
    ];
  });
  return {
    reviews: [...problems, ...interview].sort((a, b) => a.due - b.due),
    loading: tech && (!topics.settled || loading),
    unavailable:
      tech && (failed || topics.saveStatus === 'error' || topics.saveStatus === 'unconfirmed'),
  };
}

function QuestionReview({ title, skill, href }: { title: string; skill: string; href: string }) {
  return (
    <button
      tabIndex={0}
      type="button"
      className="atlas-preview-step"
      data-kind="question"
      onClick={() => navigateToAppUrl(href)}
    >
      <span className="atlas-preview-step__icon">
        <MessageSquareQuoteIcon size={18} aria-hidden="true" />
      </span>
      <span className="atlas-preview-step__body">
        <span className="atlas-preview-step__title">{title}</span>
        <span className="atlas-preview-step__facts">
          <span>{skill}</span>
          <span>Interview question</span>
        </span>
      </span>
      <span className="atlas-study__action">
        Review <ArrowRightIcon size={14} aria-hidden="true" />
      </span>
    </button>
  );
}

function StudyItem({
  item,
  course,
  action,
  onOpen,
}: {
  item: Item;
  course: string;
  action: string;
  onOpen: () => void;
}) {
  const Icon = action === 'Review' ? RotateCcwIcon : kindIcon(item.kind);
  return (
    <button
      tabIndex={0}
      type="button"
      className="atlas-preview-step"
      data-kind={item.kind}
      onClick={onOpen}
    >
      <span className="atlas-preview-step__icon">
        <Icon size={18} aria-hidden="true" />
      </span>
      <span className="atlas-preview-step__body">
        <span className="atlas-preview-step__title">{item.title}</span>
        <span className="atlas-preview-step__facts">
          {course && <span>{course}</span>}
          <span>{KIND_LABEL[item.kind]}</span>
          {item.estimatedMinutes && <span>{item.estimatedMinutes} min</span>}
        </span>
      </span>
      <span className="atlas-study__action">
        {action}
        <ArrowRightIcon size={14} aria-hidden="true" />
      </span>
    </button>
  );
}

export function AtlasStudy({
  summaries,
  courses,
  inputs,
  onOpenItem,
  onOpenProblem,
}: {
  summaries: readonly CourseSummary[];
  courses: readonly Course[];
  inputs: GraphInputs;
  onOpenItem: (id: string, courseId: string, stage?: 'run') => void;
  onOpenProblem: (id: string, stage?: 'run') => void;
}) {
  const auth = useAuthOptional();
  const { reviews, loading, unavailable } = useAtlasReviews(inputs);
  const [expanded, setExpanded] = useState(false);
  const byId = new Map(courses.map((course) => [course.id, course]));
  const dueIds = new Set(
    reviews.flatMap((review) => (review.type === 'item' ? [review.item.id] : [])),
  );
  const next = summaries
    .flatMap((summary) => {
      const step = summary.next;
      if (!step || dueIds.has(step.id)) return [];
      const course = byId.get(step.courseId);
      const item = course?.topics
        .flatMap((topic) => topic.items)
        .find((entry) => entry.id === step.id);
      if (!item || !course) return [];
      const access = inputs.lockVerdict(item.id);
      if (access.locked || access.reason) return [];
      return [{ item, course, lastActivity: summary.lastActivity }];
    })
    .sort(
      (a, b) =>
        b.lastActivity - a.lastActivity ||
        Number(b.item.id === inputs.nextUpItemId) - Number(a.item.id === inputs.nextUpItemId),
    )
    .slice(0, 3);
  const guest = auth?.configured && !auth.loading && !auth.authUnavailable && auth.isAnonymous;
  return (
    <div className="atlas-study">
      <section className="atlas-preview-path__section" aria-label="Study next">
        <h3>Study next</h3>
        {next.map(({ item, course, lastActivity }) => (
          <StudyItem
            key={item.id}
            item={item}
            course={course.title}
            action={lastActivity || inputs.attempted(item.id) ? 'Resume' : 'Start'}
            onOpen={() => onOpenItem(item.id, course.id)}
          />
        ))}
        {!next.length && (
          <p className="atlas-study__note">
            Choose a course above to explore its lessons and problems.
          </p>
        )}
      </section>
      <section
        className="atlas-preview-path__section atlas-study__reviews"
        aria-label="Due for review"
      >
        <h3>
          Due for review{' '}
          {(!guest || reviews.length > 0) && !loading && <span>{reviews.length}</span>}
        </h3>
        {reviews.slice(0, expanded ? reviews.length : VISIBLE_REVIEWS).map((review) => {
          if (review.type === 'question') {
            return (
              <QuestionReview
                key={`question:${review.id}`}
                title={review.title}
                skill={review.skill}
                href={review.href}
              />
            );
          }
          const item = review.item;
          const course = byId.get(item.courseId);
          const stage = item.kind === 'problem' ? 'run' : undefined;
          return (
            <StudyItem
              key={item.id}
              item={item}
              course={course?.title ?? ''}
              action="Review"
              onOpen={() =>
                course ? onOpenItem(item.id, course.id, stage) : onOpenProblem(item.id, stage)
              }
            />
          );
        })}
        {reviews.length > VISIBLE_REVIEWS && (
          <button
            tabIndex={0}
            type="button"
            className="atlas-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Show fewer reviews' : `Show all ${countLabel(reviews.length, 'review')}`}
          </button>
        )}
        {loading && (
          <p role="status" className="atlas-study__note">
            Checking interview reviews…
          </p>
        )}
        {unavailable && (
          <p role="status" className="atlas-study__note">
            Interview reviews are unavailable right now.
          </p>
        )}
        {!reviews.length && !loading && !unavailable && (
          <div className="atlas-study__note">
            {guest ? (
              <>
                <span>Review problems and interview questions when they’re due.</span>
                <button
                  tabIndex={0}
                  type="button"
                  className="atlas-btn"
                  onClick={() => openAuthDialog({ source: 'learning-map' })}
                >
                  Sign in to see your reviews
                </button>
              </>
            ) : (
              <>
                <CircleCheckIcon size={18} aria-hidden="true" />
                <span>No reviews due right now.</span>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
