import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  CircleCheck,
  CodeXml,
  Play,
  RotateCcw,
} from 'lucide-react';
import { microCodingLogo } from '@/content/microCodingLogos';
import { completionPercent } from '@/lib/utils/completionPercent';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { CourseCover } from './courseArt';
import {
  KIND_LABEL,
  MATERIAL_META,
  MaterialMeter,
  ProgressBar,
  STATE_META,
  type PathSegment,
  StatePill,
  trackAccentStyle,
} from './courseVisuals';
import {
  MATERIAL_ORDER,
  formatMinutes,
  primaryStep,
  type CourseSummary,
} from './coursesDashboardModel';

const TOPIC_CHIPS = 3;
const MATERIAL_ICON = { learn: BookOpen, practice: CodeXml, check: CircleCheck };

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
  /** Track whose hue tints the card; a topic takes its course's. */
  accentId?: string;
  /** "Topic 03" on a course page. */
  index?: number;
  onOpen: (openId: string) => void;
  onStart: (course: CourseSummary) => void;
}

export function CourseMapCard({ course, onOpen, onStart }: CardProps) {
  const step = primaryStep(course);
  const highlights =
    course.topics && course.topics.length > 1
      ? course.topics.map((topic) => topic.title)
      : course.format === 'guided'
        ? course.sectionTitles
        : null;
  const percent = completionPercent(course.progress, 1);
  return (
    <article
      className={cn(
        'courses-card bg-surface-100 border-border-default',
        `courses-card--${course.state}`,
      )}
      style={trackAccentStyle(course.id)}
    >
      <button
        type="button"
        className="courses-card__open"
        onClick={() => onOpen(course.openId)}
        aria-label={`${course.title}, ${STATE_META[course.state].label}, ${percent}% complete. Open course`}
      >
        <span className="courses-card__head">
          <span className="courses-glyph" aria-hidden="true">
            <CourseGlyph course={course} size={21} />
          </span>
          <span className="courses-card__titles">
            <span className="courses-card__title">{course.title}</span>
            <span className="courses-card__format">
              {formatLine(course)}
              {course.minutesLeft && course.state !== 'completed'
                ? ` · ${formatMinutes(course.minutesLeft)}${course.requiredDone ? ' left' : ''}`
                : ''}
            </span>
          </span>
          {course.state !== 'not-started' ? <StatePill state={course.state} /> : null}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
        {highlights?.length ? (
          <span className="courses-card__topics">
            {highlights.slice(0, TOPIC_CHIPS).map((title, index) => (
              <span key={index} className="courses-card__topic">
                {title}
              </span>
            ))}
            {highlights.length > TOPIC_CHIPS ? (
              <span className="courses-card__topic courses-card__topic--more">
                +{highlights.length - TOPIC_CHIPS}
              </span>
            ) : null}
          </span>
        ) : course.summary ? (
          <span className="courses-card__summary">{course.summary}</span>
        ) : null}
        <span className="courses-card__materials">
          {MATERIAL_ORDER.map((kind) => {
            const Icon = MATERIAL_ICON[kind];
            const tally = course.materials[kind];
            const meta = MATERIAL_META[kind];
            return (
              <span key={kind}>
                <Icon size={14} aria-hidden="true" />
                {tally.done ? `${tally.done}/` : ''}
                {tally.total} {tally.total === 1 ? meta.one : meta.many}
              </span>
            );
          })}
        </span>
        {course.requiredDone > 0 ? <ProgressBar value={course.progress} /> : null}
      </button>
      <button
        type="button"
        className="courses-card__start"
        aria-label={
          step ? `${actionLabel(course)} ${course.title}: ${step.title}` : `Open ${course.title}`
        }
        onClick={() => onStart(course)}
      >
        {step && step === course.review ? (
          <RotateCcw size={14} aria-hidden="true" />
        ) : (
          <Play size={14} aria-hidden="true" />
        )}
        <span>{step ? step.title : 'Course overview'}</span>
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </article>
  );
}

export function CourseCard({ course, accentId, index, onOpen, onStart }: CardProps) {
  const step = primaryStep(course);
  return (
    <article
      className={cn(
        'courses-card bg-surface-100 border-border-default',
        `courses-card--${course.state}`,
      )}
      style={trackAccentStyle(accentId ?? course.id)}
    >
      <button
        type="button"
        className="courses-card__open"
        onClick={() => onOpen(course.openId)}
        aria-label={`${course.title}, ${STATE_META[course.state].label}, ${completionPercent(course.progress, 1)}% complete. Open ${index !== undefined ? 'topic' : 'course'}`}
      >
        <CourseCover
          seed={course.id}
          icon={courseIcon(course.icon)}
          logo={microCodingLogo(course.id)}
          badge={<StatePill state={course.state} />}
        />
        <span className="courses-card__titles">
          {index !== undefined ? (
            <span className="courses-card__index">Topic {String(index).padStart(2, '0')}</span>
          ) : null}
          <span className="courses-card__title">{course.title}</span>
          <span className="courses-card__format">{formatLine(course)}</span>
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
          type="button"
          className="courses-btn courses-btn--sm"
          onClick={() => onStart(course)}
          title={step ? `${KIND_LABEL[step.kind]}: ${step.title}` : undefined}
          aria-label={
            step ? `${actionLabel(course)} ${course.title}: ${step.title}` : `Open ${course.title}`
          }
        >
          {actionLabel(course)}
          <ArrowRight size={13} aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}

/** The dense list form of the same card. */
export function CourseRow({ course, accentId, index, onOpen, onStart }: CardProps) {
  const step = primaryStep(course);
  return (
    <li
      className="courses-row"
      data-state={course.state}
      style={trackAccentStyle(accentId ?? course.id)}
    >
      <button type="button" className="courses-row__open" onClick={() => onOpen(course.openId)}>
        <span className="courses-glyph courses-glyph--sm" aria-hidden="true">
          <CourseGlyph course={course} size={15} />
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
