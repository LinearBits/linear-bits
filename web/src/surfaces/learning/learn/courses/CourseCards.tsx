import { ArrowRightIcon } from 'lucide-react';
import { microCodingLogo } from '@/content/microCodingLogos';
import { completionPercent } from '@/lib/utils/completionPercent';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import {
  KIND_LABEL,
  MaterialMeter,
  ProgressBar,
  STATE_META,
  type PathSegment,
  StatePill,
} from './courseVisuals';
import {
  MATERIAL_ORDER,
  formatMinutes,
  primaryStep,
  type CourseSummary,
} from './coursesDashboardModel';

/** One path segment per topic, weighted by its required steps. */
export function pathOf(topics: readonly CourseSummary[]): PathSegment[] {
  return topics.map((topic) => ({
    id: topic.id,
    title: topic.title,
    value: topic.progress,
    weight: topic.requiredTotal,
  }));
}

export function CourseGlyph({
  course,
  size = 18,
}: {
  course: Pick<CourseSummary, 'id' | 'icon'>;
  size?: number;
}) {
  const Logo = microCodingLogo(course.id);
  if (Logo) return <Logo className="courses-glyph__logo" />;
  const Icon = courseIcon(course.icon);
  return <Icon size={size} aria-hidden="true" />;
}

function actionLabel(course: CourseSummary): string {
  if (course.state === 'review-due') return 'Review';
  if (course.state === 'completed') return 'Revisit';
  if (course.state === 'not-started') return 'Start';
  return 'Continue';
}

/** "Guided · 10 topics" for a course, "Practice set · 5 sections" for a topic. */
function formatLine(course: CourseSummary): string {
  const unit = course.topics && course.topics.length > 1 ? 'topic' : 'section';
  return `${course.format === 'guided' ? 'Guided' : 'Practice set'} · ${countLabel(course.sections, unit)}`;
}

interface CardProps {
  course: CourseSummary;
  /** "Topic 03" on a course page. */
  index?: number;
  onOpen: (openId: string) => void;
  onStart: (course: CourseSummary) => void;
}

export function CourseCard({ course, index, onOpen, onStart }: CardProps) {
  const step = primaryStep(course);
  return (
    <article
      className={cn(
        'courses-card bg-surface-100 border-border-default',
        `courses-card--${course.state}`,
      )}
    >
      <button
        tabIndex={0}
        type="button"
        className="courses-card__open"
        onClick={() => onOpen(course.openId)}
        aria-label={`${course.title}, ${STATE_META[course.state].label}, ${completionPercent(course.progress, 1)}% complete. Open ${index !== undefined ? 'topic' : 'course'}`}
      >
        <span className="courses-card__head">
          <span className="courses-glyph" aria-hidden="true">
            <CourseGlyph course={course} size={17} />
          </span>
          <span className="courses-card__titles">
            {index !== undefined ? (
              <span className="courses-card__index">Topic {String(index).padStart(2, '0')}</span>
            ) : null}
            <span className="courses-card__title">{course.title}</span>
            <span className="courses-card__format">{formatLine(course)}</span>
          </span>
          <StatePill state={course.state} />
        </span>
        {course.summary ? <span className="courses-card__summary">{course.summary}</span> : null}
        <span className="courses-card__materials">
          {MATERIAL_ORDER.map((kind) => (
            <MaterialMeter key={kind} kind={kind} tally={course.materials[kind]} />
          ))}
        </span>
      </button>
      <footer className="courses-card__foot border-border-muted bg-surface-75">
        <span className="courses-card__progress">
          <ProgressBar value={course.progress} />
          <span>
            {completionPercent(course.progress, 1)}%
            {course.minutesLeft && course.state !== 'completed'
              ? ` · ${formatMinutes(course.minutesLeft)} left`
              : ''}
          </span>
        </span>
        <button
          tabIndex={0}
          type="button"
          className="courses-btn courses-btn--sm"
          onClick={() => onStart(course)}
          title={step ? `${KIND_LABEL[step.kind]}: ${step.title}` : undefined}
          aria-label={
            step ? `${actionLabel(course)} ${course.title}: ${step.title}` : `Open ${course.title}`
          }
        >
          {actionLabel(course)}
          <ArrowRightIcon size={13} aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}

/** The dense list form of the same card. */
export function CourseRow({ course, index, onOpen, onStart }: CardProps) {
  const step = primaryStep(course);
  return (
    <li className="courses-row" data-state={course.state}>
      <button
        tabIndex={0}
        type="button"
        className="courses-row__open"
        onClick={() => onOpen(course.openId)}
      >
        <span className="courses-glyph courses-glyph--sm" aria-hidden="true">
          <CourseGlyph course={course} size={14} />
        </span>
        <span className="courses-row__titles">
          <span className="courses-row__title">
            {index !== undefined ? `${String(index).padStart(2, '0')} · ` : ''}
            {course.title}
          </span>
          {step ? (
            <span className="courses-row__next">
              {step === course.review ? 'Review' : 'Next'}: {step.title}
            </span>
          ) : null}
        </span>
        <span className="courses-row__materials">
          {MATERIAL_ORDER.map((kind) => (
            <MaterialMeter key={kind} kind={kind} tally={course.materials[kind]} />
          ))}
        </span>
        <span className="courses-row__progress">
          <ProgressBar value={course.progress} />
          <span>{completionPercent(course.progress, 1)}%</span>
        </span>
        <StatePill state={course.state} />
      </button>
      <button
        tabIndex={0}
        type="button"
        className="courses-btn courses-btn--sm"
        onClick={() => onStart(course)}
        aria-label={`${actionLabel(course)} ${course.title}`}
      >
        {actionLabel(course)}
      </button>
    </li>
  );
}
