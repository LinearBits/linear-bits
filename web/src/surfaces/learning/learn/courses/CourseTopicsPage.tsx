import { useMemo, useState, type KeyboardEvent } from 'react';
import {
  ArrowLeftIcon,
  LayoutGridIcon,
  ListIcon,
  PlayIcon,
  RotateCcwIcon,
  SparklesIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { safeLocal } from '@/lib/persistence/safeStorage';
import { CourseCard, CourseGlyph, CourseRow, pathOf } from './CourseCards';
import { MaterialMeter, ProgressRing, SegmentedProgress, StatePill } from './courseVisuals';
import {
  MATERIAL_ORDER,
  formatMinutes,
  matchesCourseQuery,
  primaryStep,
  sortTopics,
  type CourseQuery,
  type CourseSort,
  type CourseStateFilter,
  type CourseSummary,
} from './coursesDashboardModel';
import { CourseMatches, CourseSearch, useCourseSearch } from './CourseSearch';
import './courses-dashboard.css';

const LAYOUT_KEY = 'linearbits:course-topics:view';
type TopicsLayout = 'grid' | 'list';

function readLayout(): TopicsLayout {
  return safeLocal.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'grid';
}

const STATE_FILTERS: { id: CourseStateFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'review-due', label: 'Review due' },
  { id: 'not-started', label: 'Not started' },
  { id: 'completed', label: 'Completed' },
];

const SORTS: { id: CourseSort; label: string }[] = [
  { id: 'path', label: 'Learning path' },
  { id: 'recent', label: 'Recently studied' },
  { id: 'progress', label: 'Most progress' },
  { id: 'shortest', label: 'Least time left' },
  { id: 'title', label: 'A–Z' },
];

export interface CourseTopicsPageProps {
  /** A course made of topics (summarizeTrack), e.g. Data Structures. */
  course: CourseSummary;
  /** Sidebar section the course sits in, e.g. "Interview prep". */
  sectionLabel?: string;
  backLabel: string;
  onBack: () => void;
  onOpenTopic: (topicId: string) => void;
  onOpenItem: (itemId: string, courseId: string) => void;
}

/**
 * One course and the topics it teaches, in path order: the same hero and
 * next step as a topic page, then every topic as an illustrated card.
 */
export function CourseTopicsPage({
  course,
  sectionLabel,
  backLabel,
  onBack,
  onOpenTopic,
  onOpenItem,
}: CourseTopicsPageProps) {
  const [query, setQuery] = useState('');
  const searchControls = useCourseSearch();
  const [state, setState] = useState<CourseStateFilter>('all');
  const [format, setFormat] = useState<CourseQuery['format']>('all');
  const [sort, setSort] = useState<CourseSort>('path');
  const [layout, setLayoutState] = useState<TopicsLayout>(readLayout);
  const topics = useMemo(() => course.topics ?? [], [course.topics]);

  const indexOf = useMemo(
    () => new Map(topics.map((topic, index) => [topic.id, index + 1])),
    [topics],
  );
  const matching = useMemo(
    () =>
      topics.filter((topic) => matchesCourseQuery(topic, { text: query, state: 'all', format })),
    [topics, query, format],
  );
  const counts = useMemo(() => {
    const result: Record<CourseStateFilter, number> = {
      all: matching.length,
      'in-progress': 0,
      'review-due': 0,
      'not-started': 0,
      completed: 0,
    };
    for (const topic of matching) result[topic.state] += 1;
    return result;
  }, [matching]);
  const visible = useMemo(
    () =>
      sortTopics(
        matching.filter((topic) => state === 'all' || topic.state === state),
        sort,
      ),
    [matching, state, sort],
  );

  const firstMatch = visible.find((topic) => primaryStep(topic));
  const step = primaryStep(course);
  const openStep = () => {
    if (step) onOpenItem(step.id, step.courseId);
  };
  const startTopic = (topic: CourseSummary) => {
    const topicStep = primaryStep(topic);
    if (topicStep) onOpenItem(topicStep.id, topicStep.courseId);
    else onOpenTopic(topic.openId);
  };
  const setLayout = (next: TopicsLayout) => {
    setLayoutState(next);
    safeLocal.setItem(LAYOUT_KEY, next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const target = event.target;
    if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
    if (target.closest('input, select, textarea, [role="dialog"]')) return;
    onBack();
  };

  return (
    <div className="course-syllabus" data-testid="course-topics" onKeyDown={onKeyDown}>
      <div className="course-syllabus__inner">
        <header className="syllabus-hero">
          <div className="syllabus-hero__nav">
            <button tabIndex={0} type="button" className="courses-link" onClick={onBack}>
              <ArrowLeftIcon size={14} aria-hidden="true" />
              {backLabel}
            </button>
            <CourseSearch
              controls={searchControls}
              label="Search topics"
              query={query}
              onChange={setQuery}
            />
          </div>
          <div className="syllabus-hero__main">
            <span className="courses-glyph courses-glyph--xl" aria-hidden="true">
              <CourseGlyph course={course} size={28} />
            </span>
            <div className="syllabus-hero__titles">
              <p className="courses-dash__eyebrow">
                {sectionLabel ?? 'Course'} · {countLabel(topics.length, 'topic')}
              </p>
              <h1 className="syllabus-hero__title">{course.title}</h1>
              {course.summary ? <p className="syllabus-hero__summary">{course.summary}</p> : null}
            </div>
            <ProgressRing value={course.progress} size={64} />
          </div>
          <div className="syllabus-hero__row">
            <div className="syllabus-hero__facts">
              <StatePill state={course.state} />
              <span>{countLabel(topics.length, 'topic')}</span>
              <span>
                {course.requiredDone} of {course.requiredTotal} required steps
              </span>
              {course.minutesLeft && course.state !== 'completed' ? (
                <span>About {formatMinutes(course.minutesLeft)} left</span>
              ) : null}
            </div>
            <div className="syllabus-hero__materials">
              {MATERIAL_ORDER.map((kind) => (
                <MaterialMeter key={kind} kind={kind} tally={course.materials[kind]} />
              ))}
            </div>
          </div>
          <SegmentedProgress
            segments={pathOf(topics)}
            label={`${course.title} topics in order`}
            onSelect={onOpenTopic}
          />
          <div className="syllabus-hero__actions">
            {step ? (
              <button
                tabIndex={0}
                type="button"
                className="courses-btn courses-btn--primary"
                onClick={openStep}
              >
                {step === course.review ? (
                  <RotateCcwIcon size={14} aria-hidden="true" />
                ) : (
                  <PlayIcon size={14} aria-hidden="true" />
                )}
                <span>
                  {step === course.review
                    ? 'Review'
                    : course.state === 'not-started'
                      ? 'Start'
                      : 'Resume'}
                  : <span className="syllabus-hero__next">{step.title}</span>
                </span>
              </button>
            ) : course.state === 'completed' ? (
              <span className="syllabus-hero__done">
                <SparklesIcon size={14} aria-hidden="true" />
                Course complete
              </span>
            ) : null}
            {step?.sectionTitle ? (
              <span className="syllabus-hero__where">in {step.sectionTitle}</span>
            ) : null}
          </div>
        </header>

        <div className="courses-toolbar" role="toolbar" aria-label="Filter topics">
          <div className="courses-chips" role="group" aria-label="Progress">
            {STATE_FILTERS.map((filter) => (
              <button
                tabIndex={0}
                key={filter.id}
                type="button"
                className="courses-chip"
                aria-pressed={state === filter.id}
                disabled={filter.id !== 'all' && counts[filter.id] === 0 && state !== filter.id}
                onClick={() => setState(filter.id)}
              >
                {filter.label}
                <span className="courses-chip__count">{counts[filter.id]}</span>
              </button>
            ))}
          </div>
          <div className="courses-toolbar__end">
            <label className="courses-select">
              <span className="sr-only">Topic format</span>
              <select
                value={format}
                onChange={(event) => setFormat(event.target.value as CourseQuery['format'])}
              >
                <option value="all">All formats</option>
                <option value="guided">Guided</option>
                <option value="practice">Practice sets</option>
              </select>
            </label>
            <label className="courses-select">
              <span className="sr-only">Sort topics</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as CourseSort)}>
                {SORTS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="courses-segment" role="group" aria-label="Layout">
              <button
                tabIndex={0}
                type="button"
                aria-pressed={layout === 'grid'}
                aria-label="Card view"
                title="Card view"
                onClick={() => setLayout('grid')}
              >
                <LayoutGridIcon size={14} aria-hidden="true" />
              </button>
              <button
                tabIndex={0}
                type="button"
                aria-pressed={layout === 'list'}
                aria-label="List view"
                title="List view"
                onClick={() => setLayout('list')}
              >
                <ListIcon size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <CourseMatches
          filtered={Boolean(query.trim()) || state !== 'all' || format !== 'all'}
          action={
            firstMatch && (
              <button
                tabIndex={0}
                type="button"
                className="courses-link"
                onClick={() => startTopic(firstMatch)}
              >
                <PlayIcon size={14} aria-hidden="true" />
                Study {firstMatch.title}
              </button>
            )
          }
          count={visible.length}
          item="topic"
          controls={searchControls}
          onReset={() => {
            setState('all');
            setFormat('all');
            setQuery('');
          }}
        />
        <section className="courses-section" aria-labelledby="course-topics-title">
          <h2 id="course-topics-title" className="courses-section__title">
            Topics in this course
          </h2>
          {visible.length === 0 ? (
            <div className="courses-empty">
              <p>No topic matches this filter.</p>
            </div>
          ) : layout === 'grid' ? (
            <div className="courses-grid">
              {visible.map((topic) => (
                <CourseCard
                  key={topic.id}
                  course={topic}
                  index={indexOf.get(topic.id) ?? 0}
                  onOpen={onOpenTopic}
                  onStart={startTopic}
                />
              ))}
            </div>
          ) : (
            <ul className="courses-list">
              {visible.map((topic) => (
                <CourseRow
                  key={topic.id}
                  course={topic}
                  index={indexOf.get(topic.id) ?? 0}
                  onOpen={onOpenTopic}
                  onStart={startTopic}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
