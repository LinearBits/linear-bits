import type { ReactNode } from 'react';
import { ArrowLeftIcon, LockIcon, PlayIcon, RotateCcwIcon, SparklesIcon } from 'lucide-react';
import type { Course } from '@/content/types';
import { microCodingLogo } from '@/content/microCodingLogos';
import { countLabel } from '@/lib/utils/plural';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import type { MapCardData } from '@/domain/learn/mapTypes';
import { MaterialMeter, ProgressRing, StatePill } from './courseVisuals';
import {
  MATERIAL_ORDER,
  formatMinutes,
  primaryStep,
  type CourseSummary,
} from './coursesDashboardModel';

interface CourseSyllabusHeroProps {
  course: Course;
  summary: CourseSummary;
  trackTitle?: string | undefined;
  backLabel: string;
  onBack: () => void;
  onOpenCard: (card: MapCardData) => void;
  actions?: ReactNode;
  courseTopics?: readonly { id: string; title: string }[] | undefined;
  onOpenTopic?: ((topicId: string) => void) | undefined;
  step: ReturnType<typeof primaryStep>;
  nextCard: MapCardData | undefined;
  blockedCard: MapCardData | undefined;
}

export function CourseSyllabusHero({
  course,
  summary,
  trackTitle,
  backLabel,
  onBack,
  onOpenCard,
  actions,
  courseTopics,
  onOpenTopic,
  step,
  nextCard,
  blockedCard,
}: CourseSyllabusHeroProps) {
  const Logo = microCodingLogo(course.id);
  const Icon = courseIcon(course.icon);

  return (
    <header className="syllabus-hero">
      <div className="syllabus-hero__nav">
        <button tabIndex={0} type="button" className="courses-link" onClick={onBack}>
          <ArrowLeftIcon size={14} aria-hidden="true" />
          {backLabel}
        </button>
        {actions ? <div className="syllabus-hero__extra">{actions}</div> : null}
      </div>
      <div className="syllabus-hero__main">
        <span className="courses-glyph courses-glyph--xl" aria-hidden="true">
          {Logo ? <Logo className="courses-glyph__logo" /> : <Icon size={28} />}
        </span>
        <div className="syllabus-hero__titles">
          <p className="courses-dash__eyebrow">
            {trackTitle ?? 'Course'} ·{' '}
            {summary.format === 'guided' ? 'Guided course' : 'Practice set'}
          </p>
          <h1 className="syllabus-hero__title">{course.title}</h1>
          {summary.summary ? <p className="syllabus-hero__summary">{summary.summary}</p> : null}
        </div>
        <ProgressRing value={summary.progress} size={64} />
      </div>
      {courseTopics && courseTopics.length > 1 && onOpenTopic ? (
        <nav className="syllabus-topics" aria-label={`Topics in ${trackTitle ?? 'this course'}`}>
          {courseTopics.map((topic, index) => (
            <button
              tabIndex={0}
              key={topic.id}
              type="button"
              className="syllabus-topics__chip"
              aria-current={topic.id === course.id ? 'page' : undefined}
              onClick={() => {
                if (topic.id !== course.id) onOpenTopic(topic.id);
              }}
            >
              <span className="syllabus-topics__index">{String(index + 1).padStart(2, '0')}</span>
              {topic.title}
            </button>
          ))}
        </nav>
      ) : null}
      <div className="syllabus-hero__row">
        <div className="syllabus-hero__facts">
          <StatePill state={summary.state} />
          <span>{countLabel(summary.sections, 'section')}</span>
          <span>
            {summary.requiredTotal > 0
              ? `${summary.requiredDone} of ${summary.requiredTotal} required steps`
              : 'Extra practice'}
          </span>
          {summary.minutesLeft && summary.state !== 'completed' ? (
            <span>About {formatMinutes(summary.minutesLeft)} left</span>
          ) : null}
        </div>
        <div className="syllabus-hero__materials">
          {MATERIAL_ORDER.map((kind) => (
            <MaterialMeter key={kind} kind={kind} tally={summary.materials[kind]} />
          ))}
        </div>
      </div>
      {nextCard ? (
        <div className="syllabus-hero__actions">
          <button
            tabIndex={0}
            type="button"
            className="courses-btn courses-btn--primary"
            onClick={() => onOpenCard(nextCard)}
          >
            {summary.state === 'review-due' ? (
              <RotateCcwIcon size={14} aria-hidden="true" />
            ) : (
              <PlayIcon size={14} aria-hidden="true" />
            )}
            <span>
              {step === summary.review
                ? 'Review'
                : summary.state === 'not-started'
                  ? 'Start'
                  : 'Resume'}
              : <span className="syllabus-hero__next">{nextCard.title}</span>
            </span>
          </button>
        </div>
      ) : summary.state === 'completed' ? (
        <div className="syllabus-hero__actions">
          <span className="syllabus-hero__done">
            <SparklesIcon size={14} aria-hidden="true" />
            Course complete
          </span>
        </div>
      ) : blockedCard ? (
        <div className="syllabus-hero__actions">
          <p className="syllabus-hero__blocked">
            <LockIcon size={13} aria-hidden="true" />
            {blockedCard.paywallLocked
              ? `Your next step, ${blockedCard.title}, needs a plan upgrade.`
              : blockedCard.blockedBy?.length
                ? `${blockedCard.title} unlocks after ${blockedCard.blockedBy.join(', ')}.`
                : `${blockedCard.title} is locked for now.`}
          </p>
          {blockedCard.paywallLocked ? (
            <button
              tabIndex={0}
              type="button"
              className="courses-btn"
              onClick={() => onOpenCard(blockedCard)}
            >
              See how to unlock
            </button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
