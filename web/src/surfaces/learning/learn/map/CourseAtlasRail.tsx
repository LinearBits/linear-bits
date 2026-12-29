import {
  CheckCircle2Icon,
  ChevronRightIcon,
  CompassIcon,
  FlaskConicalIcon,
  GitForkIcon,
  RotateCcwIcon,
} from 'lucide-react';
import type { AtlasLabDef } from '@/domain/learn/courseGraphModel';
import { cn } from '@/lib/utils/cn';
import { completionPercent } from '@/lib/utils/completionPercent';
import { countLabel } from '@/lib/utils/plural';
import { CourseGlyph } from '@/surfaces/learning/learn/courses/CourseCards';
import {
  CourseMatches,
  CourseSearch,
  type useCourseSearch,
} from '@/surfaces/learning/learn/courses/CourseSearch';
import type {
  CourseSectionShelf,
  CourseStateFilter,
  CourseSummary,
  CoursesOverview,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';

export const DSA_ROADMAP_ID = 'dsa-roadmap';
export const PATTERN_FLOWCHART_ID = 'pattern-flowchart';

const STATUS_FILTERS: readonly { id: CourseStateFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'review-due', label: 'Due' },
  { id: 'completed', label: 'Done' },
];

function sectionDisplayLabel(section: CourseSectionShelf): string {
  return section.id === 'mathematics' ? 'CS & Math Foundations' : section.label;
}

function courseUnitMeta(course: CourseSummary): string {
  const unit = course.topics && course.topics.length > 1 ? 'topic' : 'chapter';
  return countLabel(course.sections, unit);
}

export interface CourseAtlasRailProps {
  shelves: readonly CourseSectionShelf[];
  overview: CoursesOverview;
  accessLine: string;
  selectedId: string;
  searchText: string;
  statusFilter: CourseStateFilter;
  hasProgress: boolean;
  filtered: boolean;
  visibleCount: number;
  stateCounts: Record<CourseStateFilter, number>;
  showDsaRoadmap: boolean;
  showPatternFlowchart: boolean;
  dsaSolved: number;
  dsaTotal: number;
  labs: readonly AtlasLabDef[];
  searchControls: ReturnType<typeof useCourseSearch>;
  onSearchChange: (text: string) => void;
  onStatusChange: (state: CourseStateFilter) => void;
  onClearFilters: () => void;
  onSelect: (id: string) => void;
  onOpenLab?: (labId: string) => void;
}

export function CourseAtlasRail({
  shelves,
  overview,
  accessLine,
  selectedId,
  searchText,
  statusFilter,
  hasProgress,
  filtered,
  visibleCount,
  stateCounts,
  showDsaRoadmap,
  showPatternFlowchart,
  dsaSolved,
  dsaTotal,
  labs,
  searchControls,
  onSearchChange,
  onStatusChange,
  onClearFilters,
  onSelect,
  onOpenLab,
}: CourseAtlasRailProps) {
  const dsaPct = dsaTotal > 0 ? Math.round((dsaSolved / dsaTotal) * 100) : 0;
  const hasPrepShelf = shelves.some((s) => s.id === 'prep');
  const showStandaloneTools = (showDsaRoadmap || showPatternFlowchart) && !hasPrepShelf;

  const renderDsaMapItem = () => (
    <li key={DSA_ROADMAP_ID}>
      <button
        tabIndex={0}
        type="button"
        data-testid="atlas-rail-dsa-roadmap"
        aria-current={selectedId === DSA_ROADMAP_ID ? 'true' : undefined}
        onClick={() => onSelect(DSA_ROADMAP_ID)}
        className="atlas-rail__item"
      >
        <span className="atlas-rail__icon" aria-hidden="true">
          <CompassIcon size={15} />
        </span>
        <span className="atlas-rail__body">
          <span className="atlas-rail__name">DSA Skill Map</span>
          <span className="atlas-rail__meta">Prerequisite graph</span>
          {dsaSolved > 0 ? (
            <span className="atlas-rail__bar" aria-hidden="true">
              <span style={{ width: `${dsaPct}%` }} />
            </span>
          ) : null}
        </span>
        <span className="atlas-rail__trail">
          {dsaTotal > 0 ? `${dsaSolved}/${dsaTotal}` : 'Map'}
        </span>
      </button>
    </li>
  );

  const renderFlowchartItem = () => (
    <li key={PATTERN_FLOWCHART_ID}>
      <button
        tabIndex={0}
        type="button"
        data-testid="atlas-rail-pattern-flowchart"
        aria-current={selectedId === PATTERN_FLOWCHART_ID ? 'true' : undefined}
        onClick={() => onSelect(PATTERN_FLOWCHART_ID)}
        className="atlas-rail__item"
      >
        <span className="atlas-rail__icon" aria-hidden="true">
          <GitForkIcon size={15} />
        </span>
        <span className="atlas-rail__body">
          <span className="atlas-rail__name">Pattern Flowchart</span>
          <span className="atlas-rail__meta">Constraints → pattern</span>
        </span>
        <span className="atlas-rail__trail">Guide</span>
      </button>
    </li>
  );

  const renderCourseItem = (course: CourseSummary) => {
    const pct = completionPercent(course.progress, 1);
    const active = selectedId === course.id;
    return (
      <li key={course.id}>
        <button
          tabIndex={0}
          type="button"
          data-testid={`atlas-rail-course-${course.id}`}
          aria-current={active ? 'true' : undefined}
          onClick={() => onSelect(course.id)}
          className="atlas-rail__item"
        >
          <span className="atlas-rail__icon" aria-hidden="true">
            <CourseGlyph course={course} size={15} />
          </span>
          <span className="atlas-rail__body">
            <span className="atlas-rail__name">{course.title}</span>
            <span className="atlas-rail__meta">{courseUnitMeta(course)}</span>
            {course.requiredDone > 0 ? (
              <span
                className={cn(
                  'atlas-rail__bar',
                  course.state === 'completed' && 'atlas-rail__bar--done',
                )}
                aria-hidden="true"
              >
                <span style={{ width: `${pct}%` }} />
              </span>
            ) : null}
          </span>
          {course.state === 'completed' ? (
            <span className="atlas-rail__trail atlas-rail__trail--done" aria-label="Completed">
              <CheckCircle2Icon size={14} aria-hidden="true" />
            </span>
          ) : course.state === 'review-due' ? (
            <span className="atlas-rail__trail atlas-rail__trail--review" aria-label="Review due">
              <RotateCcwIcon size={13} aria-hidden="true" />
            </span>
          ) : course.requiredDone > 0 ? (
            <span className="atlas-rail__trail">{pct}%</span>
          ) : (
            <span className="atlas-rail__trail" aria-hidden="true">
              <ChevronRightIcon size={14} />
            </span>
          )}
        </button>
      </li>
    );
  };

  const hasAnyResults = shelves.length > 0 || showDsaRoadmap || showPatternFlowchart;

  return (
    <aside className="atlas-rail" aria-label="Course catalog">
      <div className="atlas-rail__head">
        <div className="atlas-rail__title-row">
          <h2 className="atlas-rail__title">Catalog</h2>
          <span className="atlas-rail__stat">
            {overview.itemsDone > 0
              ? `${overview.itemsDone}/${overview.itemsTotal} steps`
              : countLabel(overview.total, 'course')}
          </span>
        </div>
        {accessLine ? <p className="atlas-rail__access">{accessLine}</p> : null}

        <CourseSearch
          controls={searchControls}
          label="Search courses"
          query={searchText}
          onChange={onSearchChange}
        />

        {hasProgress ? (
          <div className="atlas-rail__filters" role="group" aria-label="Filter by progress">
            {STATUS_FILTERS.map((filter) => (
              <button
                tabIndex={0}
                key={filter.id}
                type="button"
                className="atlas-filter-pill"
                aria-pressed={statusFilter === filter.id}
                disabled={
                  filter.id !== 'all' && stateCounts[filter.id] === 0 && statusFilter !== filter.id
                }
                onClick={() => onStatusChange(filter.id)}
              >
                <span>{filter.label}</span>
                <span className="atlas-filter-pill__count">{stateCounts[filter.id]}</span>
              </button>
            ))}
          </div>
        ) : null}

        <CourseMatches
          filtered={filtered}
          count={visibleCount}
          item="course"
          controls={searchControls}
          onReset={onClearFilters}
        />
      </div>

      <nav className="atlas-rail__scroll" aria-label="Courses and maps">
        {!hasAnyResults ? (
          <div className="atlas-rail__empty">No courses match these filters.</div>
        ) : (
          <>
            {showStandaloneTools ? (
              <section className="atlas-rail__group" aria-labelledby="atlas-group-maps">
                <h2 id="atlas-group-maps" className="atlas-rail__group-label">
                  Maps &amp; guides
                </h2>
                <ul className="atlas-rail__list">
                  {showDsaRoadmap ? renderDsaMapItem() : null}
                  {showPatternFlowchart ? renderFlowchartItem() : null}
                </ul>
              </section>
            ) : null}

            {shelves.map((section) => {
              const isPrep = section.id === 'prep';
              return (
                <section
                  key={section.id}
                  data-shelf={section.id}
                  className="atlas-rail__group"
                  aria-labelledby={`atlas-group-${section.id}`}
                >
                  <h2 id={`atlas-group-${section.id}`} className="atlas-rail__group-label">
                    {sectionDisplayLabel(section)}
                  </h2>
                  <ul className="atlas-rail__list">
                    {isPrep && showDsaRoadmap ? renderDsaMapItem() : null}
                    {section.courses.map(renderCourseItem)}
                    {isPrep && showPatternFlowchart ? renderFlowchartItem() : null}
                  </ul>
                </section>
              );
            })}

            {labs.length > 0 && onOpenLab && !filtered ? (
              <section className="atlas-rail__group" aria-labelledby="atlas-group-labs">
                <h2 id="atlas-group-labs" className="atlas-rail__group-label">
                  Labs
                </h2>
                <ul className="atlas-rail__list">
                  {labs.map((lab) => (
                    <li key={lab.id}>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => onOpenLab(lab.id)}
                        className="atlas-rail__item"
                      >
                        <span className="atlas-rail__icon" aria-hidden="true">
                          <FlaskConicalIcon size={15} />
                        </span>
                        <span className="atlas-rail__body">
                          <span className="atlas-rail__name">{lab.title}</span>
                          {lab.subtitle ? (
                            <span className="atlas-rail__meta">{lab.subtitle}</span>
                          ) : null}
                        </span>
                        {lab.meta ? <span className="atlas-rail__trail">{lab.meta}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        )}
      </nav>
    </aside>
  );
}
