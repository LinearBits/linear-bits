import { useCallback, useMemo, useState } from 'react';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  CompassIcon,
  PlayIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { getBrowseItemsForCategory } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { useContentTracks } from '@/content/taxonomy';
import { useLiveTaxonomy } from '@/content/taxonomyLive';
import type { Course } from '@/content/types';
import type { AtlasLabDef } from '@/domain/learn/courseGraphModel';
import type { GraphInputs } from '@/domain/learn/mapTypes';
import { ROADMAP_NODE_SPECS } from '@/domain/learn/skillRoadmap';
import { packTrackSections } from '@/lib/extensions/packTrackSections';
import { readMapRootView, selectMapRootView } from '@/lib/navigation/learnMapRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';
import { track } from '@/lib/analytics/track';
import { countLabel } from '@/lib/utils/plural';
import { useLearningStateResolver } from '@/store/study';
import {
  buildCourseShelves,
  coursesOverview,
  filterShelves,
  formatMinutes,
  matchesCourseQuery,
  pickContinueCourse,
  primaryStep,
  summarizeCourse,
  type CourseQuery,
  type CourseStateFilter,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import { useCourseSearch } from '@/surfaces/learning/learn/courses/CourseSearch';
import { StatePill } from '@/surfaces/learning/learn/courses/courseVisuals';
import { useLastActivity } from '@/surfaces/learning/learn/courses/useLastActivity';
import { CourseAtlasRail, DSA_ROADMAP_ID, PATTERN_FLOWCHART_ID } from './CourseAtlasRail';
import { AtlasOverview, AtlasPreview, stepActionLabel } from './AtlasOverview';
import { AtlasStudy } from './AtlasStudy';
import { CourseChapterMap } from './CourseChapterMap';
import { PatternFlowchartView } from './PatternFlowchartView';
import { SkillRoadmapView } from './SkillRoadmapView';
import '@/surfaces/learning/learn/courses/courses-dashboard.css';
import './course-atlas.css';

const ROADMAP_NODE_IDS: ReadonlySet<string> = new Set(ROADMAP_NODE_SPECS.map((spec) => spec.id));
const ROADMAP_SEARCH_TERMS = [
  'dsa',
  'skill map',
  'roadmap',
  'prerequisite',
  'tree',
  ...ROADMAP_NODE_SPECS.map((s) => s.label.toLowerCase()),
];
const FLOWCHART_SEARCH_TERMS = [
  'pattern',
  'flowchart',
  'decision',
  'complexity',
  'big-o',
  'constraint',
  'guide',
];

function matchesTerms(terms: readonly string[], query: string): boolean {
  const clean = query.trim().toLowerCase();
  if (!clean) return true;
  return terms.some((term) => term.includes(clean));
}

export interface CourseAtlasProps {
  courses: readonly Course[];
  inputs: GraphInputs;
  /** Optional plan/access note when rendered without an outer WorkspacePageHeader. */
  accessLine?: string;
  labs?: readonly AtlasLabDef[];
  onOpenCourse: (courseId: string, chapterId?: string) => void;
  onOpenItem: (itemId: string, courseId: string, stage?: 'run') => void;
  onOpenProblem: (itemId: string, stage?: 'run') => void;
  onOpenLab?: (labId: string) => void;
}

/** The same catalog expands into a grid for browsing and a rail for exploring a path. */
export function CourseAtlas({
  courses,
  inputs,
  accessLine = '',
  labs = [],
  onOpenCourse,
  onOpenItem,
  onOpenProblem,
  onOpenLab,
}: CourseAtlasProps) {
  const tracks = useContentTracks();
  const { categories } = useLiveTaxonomy();
  const liveCatalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const lastActivity = useLastActivity();
  const searchControls = useCourseSearch();

  const [query, setQuery] = useState<CourseQuery>({ text: '', state: 'all', format: 'all' });
  const search = useAppSearch();
  const initialView = readMapRootView();
  const params = new URLSearchParams(search);
  const topic = params.get('topic');
  const [mobilePane, setMobilePane] = useState<'map' | 'catalog'>('map');
  const [roadmapTargetNodeId, setRoadmapTargetNodeId] = useState<string | null>(null);

  const coursesById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const topicSummaries = useMemo(
    () => courses.map((course) => summarizeCourse(course, { ...inputs, lastActivity })),
    [courses, inputs, lastActivity],
  );

  const shelves = useMemo(
    () => buildCourseShelves(topicSummaries, tracks, categories, courses, packTrackSections),
    [topicSummaries, tracks, categories, courses],
  );
  const summaries = useMemo(() => shelves.flatMap((section) => section.courses), [shelves]);
  const summaryById = useMemo(() => {
    const result = new Map(summaries.map((course) => [course.id, course]));
    for (const summary of topicSummaries) {
      if (!result.has(summary.id)) result.set(summary.id, summary);
    }
    return result;
  }, [summaries, topicSummaries]);
  const visibleShelves = useMemo(() => filterShelves(shelves, query, 'path'), [shelves, query]);
  const overview = useMemo(() => coursesOverview(summaries), [summaries]);

  const hasProgress =
    overview.itemsDone > 0 ||
    overview.inProgress > 0 ||
    overview.reviewDue > 0 ||
    overview.completed > 0 ||
    query.state !== 'all';

  const activeContinue = useMemo(
    () => (hasProgress ? pickContinueCourse(summaries, inputs.nextUpItemId, courses) : null),
    [hasProgress, summaries, inputs.nextUpItemId, courses],
  );

  const selectedCourse = initialView === 'courses' && topic ? summaryById.get(topic) : undefined;
  const selectedId =
    initialView === 'roadmap'
      ? DSA_ROADMAP_ID
      : initialView === 'flowchart'
        ? PATTERN_FLOWCHART_ID
        : (selectedCourse?.id ?? '');
  const showOverview =
    initialView === 'courses' && (!selectedCourse || params.get('graph') !== '1');

  // Overall DSA roadmap stats for the left rail and DSA stage header.
  const dsaStats = useMemo(() => {
    const seen = new Set<string>();
    let total = 0;
    let solved = 0;
    let topicCount = 0;
    let firstUnsolved: { itemId: string; title: string } | null = null;
    for (const spec of ROADMAP_NODE_SPECS) {
      const problems = getBrowseItemsForCategory(spec.id, liveCatalog).filter(
        (item) => item.kind === 'problem',
      );
      if (problems.length > 0) topicCount += 1;
      for (const item of problems) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        total += 1;
        const st = learningStateFor(item);
        if (st.completed || st.mastered) solved += 1;
        else if (!firstUnsolved) firstUnsolved = { itemId: item.id, title: item.title };
      }
    }
    return { total, solved, topicCount, firstUnsolved };
  }, [liveCatalog, learningStateFor]);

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

  const showDsaRoadmap = query.state === 'all' && matchesTerms(ROADMAP_SEARCH_TERMS, query.text);
  const showPatternFlowchart =
    query.state === 'all' && matchesTerms(FLOWCHART_SEARCH_TERMS, query.text);

  const visibleCount = visibleShelves.reduce((sum, section) => sum + section.courses.length, 0);
  const filtered = query.text.trim() !== '' || query.state !== 'all';

  const clearFilters = useCallback(() => setQuery({ text: '', state: 'all', format: 'all' }), []);

  const handleSelect = useCallback((id: string) => {
    setRoadmapTargetNodeId(null);
    setMobilePane('map');
    if (id === PATTERN_FLOWCHART_ID) {
      track('learning_map_clicked', { action: 'flowchart' });
      selectMapRootView('flowchart');
    } else if (id === DSA_ROADMAP_ID) {
      track('learning_map_clicked', { action: 'roadmap' });
      selectMapRootView('roadmap');
    } else {
      track('learning_map_clicked', { action: 'topic' });
      selectMapRootView('courses', id);
    }
  }, []);

  const handleJumpToRoadmapTopic = useCallback((categoryId: string) => {
    setRoadmapTargetNodeId(categoryId);
    setMobilePane('map');
    selectMapRootView('roadmap');
  }, []);

  // Determine whether the selected course maps onto the DSA prerequisite graph.
  const selectedTrackFocus = useMemo(() => {
    if (!selectedCourse?.topics || selectedCourse.topics.length < 2) return null;
    const roadmapTopics = selectedCourse.topics.filter((t) => ROADMAP_NODE_IDS.has(t.id));
    if (roadmapTopics.length < 2) return null;
    const companionTopics = selectedCourse.topics.filter((t) => !ROADMAP_NODE_IDS.has(t.id));
    return {
      nodeIds: new Set(roadmapTopics.map((t) => t.id)),
      companions: companionTopics,
    };
  }, [selectedCourse]);

  const courseStep = selectedCourse ? primaryStep(selectedCourse) : null;
  const dsaFallbackStep = activeContinue ? primaryStep(activeContinue) : null;

  const mobileTitle =
    selectedId === DSA_ROADMAP_ID
      ? 'DSA Skill Map'
      : selectedId === PATTERN_FLOWCHART_ID
        ? 'Pattern Flowchart'
        : (selectedCourse?.title ?? 'Courses');

  const dsaPct = dsaStats.total > 0 ? Math.round((dsaStats.solved / dsaStats.total) * 100) : 0;

  return (
    <div className="course-atlas" data-testid="course-atlas">
      <div
        className="course-atlas__layout"
        data-mobile-pane={mobilePane}
        data-overview={showOverview}
      >
        {showOverview ? (
          <AtlasOverview params={params} inputs={inputs} onOpenProblem={onOpenProblem} />
        ) : (
          <div className="atlas-mobile-bar">
            {mobilePane === 'catalog' ? (
              <button
                tabIndex={0}
                type="button"
                className="atlas-mobile-trigger"
                onClick={() => setMobilePane('map')}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ChevronLeftIcon size={15} aria-hidden="true" />
                  Back to {mobileTitle}
                </span>
              </button>
            ) : (
              <button
                tabIndex={0}
                type="button"
                className="atlas-mobile-trigger"
                onClick={() => setMobilePane('catalog')}
              >
                <span className="truncate">{mobileTitle}</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ink3">
                  All courses
                  <ChevronDownIcon size={14} aria-hidden="true" />
                </span>
              </button>
            )}
          </div>
        )}

        <CourseAtlasRail
          shelves={visibleShelves}
          overview={overview}
          accessLine={accessLine}
          selectedId={
            summaries.find((course) => course.topics?.some((entry) => entry.id === selectedId))
              ?.id ?? selectedId
          }
          searchText={query.text}
          statusFilter={query.state}
          hasProgress={hasProgress}
          filtered={filtered}
          visibleCount={visibleCount}
          stateCounts={stateCounts}
          showDsaRoadmap={showDsaRoadmap}
          showPatternFlowchart={showPatternFlowchart}
          dsaSolved={dsaStats.solved}
          dsaTotal={dsaStats.total}
          labs={labs}
          searchControls={searchControls}
          onSearchChange={(text) => setQuery((prev) => ({ ...prev, text }))}
          onStatusChange={(state) => setQuery((prev) => ({ ...prev, state }))}
          onClearFilters={clearFilters}
          onSelect={handleSelect}
          {...(onOpenLab ? { onOpenLab } : {})}
        />

        {showOverview && !selectedCourse ? (
          <AtlasStudy
            summaries={summaries}
            courses={courses}
            inputs={inputs}
            onOpenItem={onOpenItem}
            onOpenProblem={onOpenProblem}
          />
        ) : showOverview ? (
          <AtlasPreview
            course={selectedCourse}
            catalogCourse={selectedCourse ? coursesById.get(selectedCourse.openId) : undefined}
            inputs={inputs}
            step={courseStep}
            onOpenItem={onOpenItem}
            onOpenCourse={onOpenCourse}
            onPreviewTopic={handleSelect}
            onOpenGraph={() => selectMapRootView('courses', selectedCourse?.id, true)}
          />
        ) : (
          <section className="atlas-stage" aria-label="Curriculum map">
            <button
              tabIndex={0}
              type="button"
              className="atlas-btn atlas-back"
              onClick={() => selectMapRootView('courses', selectedCourse?.id)}
            >
              <ChevronLeftIcon size={14} aria-hidden="true" />
              All courses
            </button>
            <header className="atlas-stage__bar">
              {selectedId === DSA_ROADMAP_ID ? (
                <>
                  <div className="atlas-stage__identity">
                    <div className="atlas-stage__title-row">
                      <h2 className="atlas-stage__title">DSA Skill Map</h2>
                      <span className="atlas-stage__facts">
                        <span>
                          {countLabel(dsaStats.topicCount || ROADMAP_NODE_SPECS.length, 'topic')}
                        </span>
                        {dsaStats.total > 0 ? (
                          <span>
                            · {dsaStats.solved}/{dsaStats.total} solved ({dsaPct}%)
                          </span>
                        ) : null}
                      </span>
                    </div>
                    <p className="atlas-stage__summary">
                      Trace prerequisites from Arrays through Trees, Graphs, Dynamic Programming,
                      and System Design.
                    </p>
                  </div>
                  <div className="atlas-stage__actions">
                    {dsaFallbackStep ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className="atlas-btn atlas-btn--primary"
                        onClick={() => onOpenItem(dsaFallbackStep.id, dsaFallbackStep.courseId)}
                      >
                        <PlayIcon size={13} aria-hidden="true" />
                        <span>Resume:</span>
                        <span className="atlas-btn__step">{dsaFallbackStep.title}</span>
                      </button>
                    ) : dsaStats.firstUnsolved ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className="atlas-btn atlas-btn--primary"
                        onClick={() => onOpenProblem(dsaStats.firstUnsolved!.itemId)}
                      >
                        <PlayIcon size={13} aria-hidden="true" />
                        <span>Start:</span>
                        <span className="atlas-btn__step">{dsaStats.firstUnsolved.title}</span>
                      </button>
                    ) : null}
                  </div>
                </>
              ) : selectedId === PATTERN_FLOWCHART_ID ? (
                <>
                  <div className="atlas-stage__identity">
                    <div className="atlas-stage__title-row">
                      <h2 className="atlas-stage__title">Pattern Flowchart</h2>
                    </div>
                    <p className="atlas-stage__summary">
                      Identify the right algorithmic pattern from input shape, constraints, and
                      target complexity.
                    </p>
                  </div>
                  <div className="atlas-stage__actions">
                    <button
                      tabIndex={0}
                      type="button"
                      className="atlas-btn"
                      onClick={() => handleSelect(DSA_ROADMAP_ID)}
                    >
                      <CompassIcon size={13} aria-hidden="true" />
                      <span>DSA Skill Map</span>
                    </button>
                  </div>
                </>
              ) : selectedCourse ? (
                <>
                  <div className="atlas-stage__identity">
                    <div className="atlas-stage__title-row">
                      <h2 className="atlas-stage__title">{selectedCourse.title}</h2>
                      {selectedCourse.state !== 'not-started' ? (
                        <StatePill state={selectedCourse.state} />
                      ) : null}
                      <span className="atlas-stage__facts">
                        <span>
                          {countLabel(
                            selectedCourse.sections,
                            selectedCourse.topics && selectedCourse.topics.length > 1
                              ? 'topic'
                              : 'chapter',
                          )}
                        </span>
                        {selectedCourse.requiredTotal > 0 ? (
                          <span>
                            · {selectedCourse.requiredDone}/{selectedCourse.requiredTotal} steps
                          </span>
                        ) : null}
                        {selectedCourse.minutesLeft > 0 && selectedCourse.state !== 'completed' ? (
                          <span>
                            · {formatMinutes(selectedCourse.minutesLeft)}
                            {selectedCourse.requiredDone > 0 ? ' left' : ''}
                          </span>
                        ) : null}
                      </span>
                    </div>
                    {selectedCourse.summary ? (
                      <p className="atlas-stage__summary">{selectedCourse.summary}</p>
                    ) : null}
                  </div>
                  <div className="atlas-stage__actions">
                    {courseStep ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className="atlas-btn atlas-btn--primary"
                        onClick={() => onOpenItem(courseStep.id, courseStep.courseId)}
                      >
                        {courseStep === selectedCourse.review ? (
                          <RotateCcwIcon size={13} aria-hidden="true" />
                        ) : (
                          <PlayIcon size={13} aria-hidden="true" />
                        )}
                        <span>
                          {stepActionLabel(selectedCourse, courseStep === selectedCourse.review)}:
                        </span>
                        <span className="atlas-btn__step">{courseStep.title}</span>
                      </button>
                    ) : null}
                    <button
                      tabIndex={0}
                      type="button"
                      className="atlas-btn"
                      onClick={() => onOpenCourse(selectedCourse.openId)}
                    >
                      <span>Full syllabus</span>
                      <ArrowRightIcon size={13} aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : null}
            </header>

            <div className="atlas-stage__body">
              {selectedId === DSA_ROADMAP_ID ? (
                <SkillRoadmapView
                  embedded
                  initialSelectedNodeId={roadmapTargetNodeId}
                  onSelectedNodeChange={setRoadmapTargetNodeId}
                  onOpenProblem={onOpenProblem}
                  onOpenCourse={(id) => onOpenCourse(id)}
                />
              ) : selectedId === PATTERN_FLOWCHART_ID ? (
                <PatternFlowchartView
                  embedded
                  onOpenProblem={onOpenProblem}
                  onJumpToRoadmapTopic={handleJumpToRoadmapTopic}
                />
              ) : selectedCourse && selectedTrackFocus ? (
                <>
                  {selectedTrackFocus.companions.length > 0 ? (
                    <div className="atlas-companions" aria-label="Guided courses in this track">
                      <span className="atlas-companions__label">Guided courses</span>
                      {selectedTrackFocus.companions.map((topic) => (
                        <button
                          tabIndex={0}
                          key={topic.id}
                          type="button"
                          className="atlas-companion-chip"
                          onClick={() => onOpenCourse(topic.openId)}
                        >
                          <span>{topic.title}</span>
                          <ArrowRightIcon size={12} aria-hidden="true" className="text-ink3" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <SkillRoadmapView
                    key={selectedCourse.id}
                    embedded
                    focusNodeIds={selectedTrackFocus.nodeIds}
                    focusLabel={selectedCourse.title}
                    onOpenProblem={onOpenProblem}
                    onOpenCourse={(id) => onOpenCourse(id)}
                  />
                </>
              ) : selectedCourse ? (
                <CourseChapterMap
                  key={selectedCourse.id}
                  summary={selectedCourse}
                  coursesById={coursesById}
                  inputs={inputs}
                  onOpenItem={onOpenItem}
                  onOpenSyllabus={onOpenCourse}
                />
              ) : null}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
