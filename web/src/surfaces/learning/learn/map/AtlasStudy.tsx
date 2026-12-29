import { useState } from 'react';
import { ArrowRightIcon, CircleCheckIcon, RotateCcwIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Course, Item } from '@/content/types';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { useReviewQueue } from '@/store/study';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { KIND_LABEL } from '../courses/courseVisuals';
import type { CourseSummary } from '../courses/coursesDashboardModel';
import { kindIcon } from './statusMeta';

const VISIBLE_REVIEWS = 3;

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
    <button type="button" className="atlas-preview-step" data-kind={item.kind} onClick={onOpen}>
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
  const catalog = useLiveCatalog();
  const auth = useAuthOptional();
  const queue = useReviewQueue();
  const [expanded, setExpanded] = useState(false);
  const byId = new Map(courses.map((course) => [course.id, course]));
  const reviews = queue.flatMap((id) => {
    const item = catalog.getItem(id);
    const access = inputs.lockVerdict(id);
    return item && !access.locked && !access.reason ? [item] : [];
  });
  const dueIds = new Set(reviews.map((item) => item.id));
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
        <h3>Due for review {!guest && <span>{reviews.length}</span>}</h3>
        {reviews.slice(0, expanded ? reviews.length : VISIBLE_REVIEWS).map((item) => {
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
            type="button"
            className="atlas-btn"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Show fewer reviews' : `Show all ${reviews.length} reviews`}
          </button>
        )}
        {!reviews.length && (
          <div className="atlas-study__note">
            {guest ? (
              <>
                <span>Review problems from memory when they’re due.</span>
                <button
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
