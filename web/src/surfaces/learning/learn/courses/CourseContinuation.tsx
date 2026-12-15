import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Route,
  Play,
  RotateCcw,
} from 'lucide-react';
import { CourseGlyph } from './CourseCards';
import { KIND_LABEL, MATERIAL_META, ProgressBar } from './courseVisuals';
import {
  MATERIAL_ORDER,
  formatMinutes,
  primaryStep,
  type CourseSummary,
} from './coursesDashboardModel';

export function CourseContinuation({
  course,
  onResume,
  onOverview,
  onOpenTopic,
}: {
  course: CourseSummary;
  onResume: () => void;
  onOverview: () => void;
  onOpenTopic: (id: string) => void;
}) {
  const next = primaryStep(course);
  if (!next) return null;
  const review = next === course.review;
  const first = course.state === 'not-started';
  const topics = course.topics ?? [];
  return (
    <article className="courses-continue">
      <div>
        <div className="courses-continue__eyebrow">
          <BookOpen size={15} aria-hidden="true" />
          <span>{review ? 'Due for review' : first ? 'Start here' : 'Continue learning'}</span>
          <h2>{course.title}</h2>
        </div>
        <p className="courses-continue__next-title">{next.title}</p>
        <p className="courses-continue__next-meta">
          {KIND_LABEL[next.kind]}
          {next.sectionTitle ? ` · ${next.sectionTitle}` : ''}
          {next.minutes ? ` · ${next.minutes} min` : ''}
        </p>
        {next.summary && next.summary !== next.title ? (
          <p className="courses-continue__lede">{next.summary}</p>
        ) : null}
        <div className="courses-continue__actions">
          <button type="button" className="courses-btn courses-btn--primary" onClick={onResume}>
            {review ? (
              <RotateCcw size={14} aria-hidden="true" />
            ) : (
              <Play size={14} aria-hidden="true" />
            )}
            {review ? 'Review' : first ? 'Start course' : 'Resume'}
          </button>
          <button type="button" className="courses-btn" onClick={onOverview}>
            Course overview <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="courses-continue__path">
        {topics.length > 1 ? (
          <TopicPath
            key={`${next.courseId}-${topics.length}`}
            topics={topics}
            current={next.courseId}
            onOpen={onOpenTopic}
          />
        ) : (
          <div className="courses-breakdown">
            {MATERIAL_ORDER.map((kind) => (
              <div key={kind}>
                <span>{MATERIAL_META[kind].label}</span>
                <strong>
                  {course.materials[kind].done} / {course.materials[kind].total}
                </strong>
                <ProgressBar
                  value={course.materials[kind].done / (course.materials[kind].total || 1)}
                />
              </div>
            ))}
          </div>
        )}
        <div className="courses-continue__facts">
          {course.requiredTotal > 0 ? (
            <span>
              <Route size={14} aria-hidden="true" />
              {course.requiredDone > 0 ? `${course.requiredDone} of ` : ''}
              {course.requiredTotal} required {course.requiredTotal === 1 ? 'step' : 'steps'}
            </span>
          ) : null}
          {course.minutesLeft ? (
            <span>
              <Clock size={14} aria-hidden="true" />
              About {formatMinutes(course.minutesLeft)}
              {course.requiredDone ? ' left' : ''}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}

const PATH_SIZE = 5;

function TopicPath({
  topics,
  current,
  onOpen,
}: {
  topics: CourseSummary[];
  current: string;
  onOpen: (id: string) => void;
}) {
  const pages = Math.ceil(topics.length / PATH_SIZE);
  const pageSize = Math.ceil(topics.length / pages);
  const [page, setPage] = useState(() =>
    Math.floor(
      Math.max(
        0,
        topics.findIndex((topic) => topic.id === current),
      ) / pageSize,
    ),
  );
  const start = page * pageSize;
  const visible = topics.slice(start, start + pageSize);
  return (
    <nav className="courses-route" aria-label="Course topics">
      <div className="courses-route__head">
        <strong>Topic path</strong>
        <span aria-live="polite">
          {start + 1}–{start + visible.length} of {topics.length}
        </span>
        {pages > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous topics"
              disabled={!start}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              aria-label="Next topics"
              disabled={page >= pages - 1}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </>
        ) : null}
      </div>
      <ol>
        {visible.map((topic, index) => (
          <li key={topic.id}>
            <button
              type="button"
              aria-current={topic.id === current ? 'step' : undefined}
              aria-label={`Topic ${start + index + 1}: ${topic.title}`}
              onClick={() => onOpen(topic.openId)}
            >
              <span className="courses-route__node">
                {topic.state === 'completed' ? (
                  <Check size={18} aria-hidden="true" />
                ) : (
                  <CourseGlyph course={topic} size={19} />
                )}
              </span>
              <span>{topic.title}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
