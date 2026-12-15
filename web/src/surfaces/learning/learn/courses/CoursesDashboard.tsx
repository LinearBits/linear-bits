import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  ChevronDown,
  FlaskConical,
  LayoutGrid,
  List,
  Sparkles,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import { useLiveTaxonomy } from '@/content/taxonomyLive';
import { useContentTracks } from '@/content/taxonomy';
import type { Course } from '@/content/types';
import { packTrackSections } from '@/lib/extensions/packTrackSections';
import { countLabel } from '@/lib/utils/plural';
import type { AtlasLabDef } from '@/domain/learn/courseGraphModel';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { CourseMapCard, CourseRow } from './CourseCards';
import { useLastActivity } from './useLastActivity';
import { CourseContinuation } from './CourseContinuation';
import { ProgressBar } from './courseVisuals';
import {
  buildCourseShelves,
  coursesOverview,
  filterShelves,
  matchesCourseQuery,
  pickContinueCourse,
  primaryStep,
  summarizeCourse,
  type CourseFormatFilter,
  type CourseQuery,
  type CourseSort,
  type CourseStateFilter,
  type CourseSummary,
} from './coursesDashboardModel';
import { CourseMatches, CourseSearch, useCourseSearch } from './CourseSearch';
import './courses-dashboard.css';
import './course-map.css';

const VIEW_KEY = 'linearbits:courses-dashboard:view';
type DashboardView = 'grid' | 'list';

function readView(): DashboardView {
  try {
    return globalThis.localStorage?.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function writeView(view: DashboardView) {
  try {
    globalThis.localStorage?.setItem(VIEW_KEY, view);
  } catch {
    // Private windows can refuse storage; the toggle still works for this visit.
  }
}

const STATE_FILTERS: { id: CourseStateFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'review-due', label: 'Review due' },
  { id: 'not-started', label: 'Not started' },
  { id: 'completed', label: 'Completed' },
];

const FORMAT_FILTERS: { id: CourseFormatFilter; label: string; hint: string }[] = [
  { id: 'all', label: 'Any format', hint: 'Every course' },
  { id: 'guided', label: 'Guided', hint: 'Lesson-led courses that teach step by step' },
  { id: 'practice', label: 'Practice sets', hint: 'Problem banks with a short primer' },
];

const SORTS: { id: CourseSort; label: string }[] = [
  { id: 'path', label: 'Learning path' },
  { id: 'recent', label: 'Recently studied' },
  { id: 'progress', label: 'Most progress' },
  { id: 'title', label: 'A–Z' },
];

export interface CoursesDashboardProps {
  courses: readonly Course[];
  inputs: GraphInputs;
  /** Plan/access sentence under the title (token prices, plan hold). */
  accessLine: string;
  labs?: readonly AtlasLabDef[];
  onOpenCourse: (courseId: string) => void;
  onOpenItem: (itemId: string, courseId: string) => void;
  onOpenLab?: (labId: string) => void;
  /** Leading control in the header row, e.g. back to My Learning. */
  leading?: ReactNode;
}

/**
 * The learner's Courses home: what to resume, how far along every course is,
 * and every course by section. A course is a browse track (Data Structures)
 * made of topics (Arrays, Trees, …); each card splits its material into
 * Learn · Practice · Check so lesson-led classes and problem banks read alike.
 */
export function CoursesDashboard({
  courses,
  inputs,
  accessLine,
  labs = [],
  onOpenCourse,
  onOpenItem,
  onOpenLab,
  leading,
}: CoursesDashboardProps) {
  const tracks = useContentTracks();
  const { categories } = useLiveTaxonomy();
  const lastActivity = useLastActivity();
  const searchControls = useCourseSearch();

  const [query, setQuery] = useState<CourseQuery>({ text: '', state: 'all', format: 'all' });
  const [sort, setSort] = useState<CourseSort>('path');
  const [view, setView] = useState<DashboardView>(readView);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [foundationsOpen, setFoundationsOpen] = useState(false);

  const topicSummaries = useMemo(
    () => courses.map((course) => summarizeCourse(course, { ...inputs, lastActivity })),
    [courses, inputs, lastActivity],
  );

  const shelves = useMemo(
    () => buildCourseShelves(topicSummaries, tracks, categories, courses, packTrackSections),
    [topicSummaries, tracks, categories, courses],
  );
  const summaries = useMemo(() => shelves.flatMap((section) => section.courses), [shelves]);
  const visibleShelves = useMemo(() => filterShelves(shelves, query, sort), [shelves, query, sort]);
  const overview = useMemo(() => coursesOverview(summaries), [summaries]);
  const resume = useMemo(
    () => pickContinueCourse(summaries, inputs.nextUpItemId, courses),
    [summaries, inputs.nextUpItemId, courses],
  );

  // Each progress chip counts what it would show with the other filters kept.
  const stateCounts = useMemo(() => {
    const counts: Record<CourseStateFilter, number> = {
      all: 0,
      'in-progress': 0,
      'review-due': 0,
      'not-started': 0,
      completed: 0,
    };
    for (const course of summaries) {
      if (!matchesCourseQuery(course, { ...query, state: 'all' })) continue;
      counts.all += 1;
      counts[course.state] += 1;
    }
    return counts;
  }, [summaries, query]);

  const visibleCount = visibleShelves.reduce((sum, section) => sum + section.courses.length, 0);
  const filtered = query.text.trim() !== '' || query.state !== 'all' || query.format !== 'all';
  const clearFilters = useCallback(() => setQuery({ text: '', state: 'all', format: 'all' }), []);
  const changeView = (next: DashboardView) => {
    setView(next);
    writeView(next);
  };

  const startCourse = (course: CourseSummary) => {
    const step = primaryStep(course);
    if (step) onOpenItem(step.id, step.courseId);
    else onOpenCourse(course.openId);
  };
  const allDone = overview.total > 0 && overview.completed === overview.total;
  const emptyHero = allDone
    ? { title: 'Every course complete', lede: 'Revisit any course below to keep it fresh.' }
    : overview.inProgress + overview.completed + overview.reviewDue > 0
      ? {
          title: 'Nothing open to resume',
          lede: 'Your remaining steps are locked or optional. Pick a course below to keep going.',
        }
      : {
          title: 'Pick your first course',
          lede: 'Each course moves from lessons to practice to a checkpoint.',
        };

  const hasProgress = overview.total > overview.notStarted || query.state !== 'all';
  const sectionLinks =
    !filtered && shelves.length > 1 ? (
      <nav className="courses-jump" aria-label="Course sections">
        {shelves.map((section) => (
          <a
            key={section.id}
            href={`#courses-section-${section.id}`}
            onClick={section.id === 'mathematics' ? () => setFoundationsOpen(true) : undefined}
          >
            {section.id === 'mathematics' ? 'CS & Math Foundations' : section.label}
            <span>{section.courses.length}</span>
          </a>
        ))}
      </nav>
    ) : null;
  const activeFilters = Number(query.state !== 'all') + Number(query.format !== 'all');

  return (
    <div className="courses-dash" data-testid="courses-dashboard">
      <div className="courses-dash__inner">
        <header className="courses-dash__header">
          <div className="courses-dash__titles">
            <h1 className="courses-dash__title">Course map</h1>
            <p className="courses-dash__subtitle">{accessLine}</p>
          </div>
          {leading}
          <CourseSearch
            controls={searchControls}
            label="Search courses"
            query={query.text}
            onChange={(text) => setQuery((q) => ({ ...q, text }))}
          />
        </header>

        {!query.text.trim() ? (
          <section className="courses-hero" aria-label="Continue learning">
            {resume ? (
              <CourseContinuation
                key={resume.id}
                course={resume}
                onOpenTopic={onOpenCourse}
                onResume={() => startCourse(resume)}
                onOverview={() => onOpenCourse(resume.openId)}
              />
            ) : (
              <div className="courses-continue courses-continue--empty">
                <span className="courses-continue__badge" aria-hidden="true">
                  {allDone ? <Trophy size={22} /> : <Sparkles size={22} />}
                </span>
                <div>
                  <p className="courses-continue__eyebrow">{emptyHero.title}</p>
                  <p className="courses-continue__lede">{emptyHero.lede}</p>
                </div>
              </div>
            )}
          </section>
        ) : null}

        <div className="courses-toolbar" role="toolbar" aria-label="Filter courses">
          <button
            type="button"
            className="courses-filter-button"
            aria-label={activeFilters ? `Filters (${activeFilters})` : 'Filters'}
            aria-expanded={filtersOpen}
            aria-controls="courses-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal size={15} aria-hidden="true" />
            <span>Filters</span>
            {activeFilters ? activeFilters : null}
          </button>
          <div id="courses-filters" className="courses-filters" data-open={filtersOpen}>
            {hasProgress ? (
              <div className="courses-chips" role="group" aria-label="Progress">
                {STATE_FILTERS.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    className="courses-chip"
                    aria-pressed={query.state === filter.id}
                    disabled={
                      filter.id !== 'all' &&
                      stateCounts[filter.id] === 0 &&
                      query.state !== filter.id
                    }
                    onClick={() => setQuery((q) => ({ ...q, state: filter.id }))}
                  >
                    {filter.label}
                    <span className="courses-chip__count">{stateCounts[filter.id]}</span>
                  </button>
                ))}
              </div>
            ) : (
              sectionLinks
            )}
            <div className="courses-chips" role="group" aria-label="Format">
              {FORMAT_FILTERS.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  className="courses-chip"
                  title={filter.hint}
                  aria-pressed={query.format === filter.id}
                  onClick={() => setQuery((q) => ({ ...q, format: filter.id }))}
                >
                  {filter.label}
                </button>
              ))}
            </div>
          </div>
          <div className="courses-toolbar__end">
            <label className="courses-select">
              <span className="sr-only">Sort courses</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as CourseSort)}>
                {SORTS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <div className="courses-segment" role="group" aria-label="Layout">
              <button
                type="button"
                aria-pressed={view === 'grid'}
                aria-label="Card view"
                title="Card view"
                onClick={() => changeView('grid')}
              >
                <LayoutGrid size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={view === 'list'}
                aria-label="List view"
                title="List view"
                onClick={() => changeView('list')}
              >
                <List size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {hasProgress && !filtered ? (
          <div className="courses-directory">
            {sectionLinks}
            {overview.itemsDone > 0 ? (
              <section className="courses-progress" aria-label="Your progress">
                <ProgressBar value={overview.itemsDone / overview.itemsTotal} />
                <span>
                  {overview.itemsDone} of {overview.itemsTotal} steps
                </span>
                <span>
                  {overview.completed} of {countLabel(overview.total, 'course')} complete
                </span>
              </section>
            ) : null}
          </div>
        ) : null}

        <CourseMatches
          filtered={filtered}
          count={visibleCount}
          item="course"
          controls={searchControls}
          onReset={clearFilters}
        />

        {visibleShelves.length === 0 ? (
          <div className="courses-empty">
            <p>No course matches these filters.</p>
          </div>
        ) : (
          visibleShelves.map((section) => {
            const isFoundationShelf = section.id === 'mathematics';
            const sectionBody =
              view === 'grid' ? (
                <div className="courses-grid">
                  {section.courses.map((course) => (
                    <CourseMapCard
                      key={course.id}
                      course={course}
                      onOpen={onOpenCourse}
                      onStart={startCourse}
                    />
                  ))}
                </div>
              ) : (
                <ul className="courses-list">
                  {section.courses.map((course) => (
                    <CourseRow
                      key={course.id}
                      course={course}
                      onOpen={onOpenCourse}
                      onStart={startCourse}
                    />
                  ))}
                </ul>
              );

            if (isFoundationShelf && !filtered) {
              return (
                <section
                  key={section.id}
                  id={`courses-section-${section.id}`}
                  className="courses-section courses-foundations"
                  aria-labelledby={`courses-section-${section.id}-title`}
                >
                  <button
                    type="button"
                    aria-expanded={foundationsOpen}
                    onClick={() => setFoundationsOpen((open) => !open)}
                    className="flex w-full items-center gap-2 text-start"
                  >
                    <h2
                      id={`courses-section-${section.id}-title`}
                      className="courses-section__title !mb-0"
                    >
                      CS &amp; Math Foundations <span className="sr-only">({section.label})</span>
                    </h2>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className={`shrink-0 text-ink3 transition-transform ${
                        foundationsOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {foundationsOpen ? <div className="mt-4">{sectionBody}</div> : null}
                </section>
              );
            }

            return (
              <section
                key={section.id}
                id={`courses-section-${section.id}`}
                className="courses-section"
                aria-labelledby={`courses-section-${section.id}-title`}
              >
                <h2 id={`courses-section-${section.id}-title`} className="courses-section__title">
                  {section.label}
                </h2>
                {sectionBody}
              </section>
            );
          })
        )}

        {labs.length && onOpenLab && !filtered ? (
          <section className="courses-section" aria-labelledby="courses-labs-title">
            <h2 id="courses-labs-title" className="courses-section__title">
              Labs
            </h2>
            <div className="courses-grid">
              {labs.map((lab) => (
                <button
                  key={lab.id}
                  type="button"
                  className="courses-card courses-card--lab"
                  onClick={() => onOpenLab(lab.id)}
                >
                  <span className="courses-card__head">
                    <span className="courses-glyph" aria-hidden="true">
                      <FlaskConical size={18} />
                    </span>
                    <span className="courses-card__titles">
                      <span className="courses-card__title">{lab.title}</span>
                      <span className="courses-card__summary">{lab.subtitle}</span>
                    </span>
                  </span>
                  <span className="courses-card__meta">{lab.meta}</span>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
