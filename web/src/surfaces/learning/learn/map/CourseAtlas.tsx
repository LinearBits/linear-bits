import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Panel } from '@xyflow/react';
import {
  ArrowLeftIcon,
  BookOpenIcon,
  ListFilterIcon,
  PlayIcon,
  SlidersHorizontalIcon,
  XIcon,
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
  matchesCourseQuery,
  pickContinueCourse,
  primaryStep,
  summarizeCourse,
  type CourseQuery,
  type CourseStateFilter,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import {
  CourseMatches,
  CourseSearch,
  useCourseSearch,
} from '@/surfaces/learning/learn/courses/CourseSearch';
import { useLastActivity } from '@/surfaces/learning/learn/courses/useLastActivity';
import { CourseSwitcher } from './CourseAtlasRail';
import { CourseCanvas } from './CourseCanvas';
import {
  CatalogGraph,
  catalogGroups,
  DSA_ROADMAP_ID,
  PATTERN_FLOWCHART_ID,
  ROADMAP_DESCRIPTION,
  PATTERN_DESCRIPTION,
} from './CatalogGraph';
import { AtlasOverview, AtlasPreview, stepActionLabel } from './AtlasOverview';
import { AtlasModeSwitcher } from './AtlasModeSwitcher';
import { AtlasStudy } from './AtlasStudy';
import { CourseChapterMap, useCompanionTopics } from './CourseChapterMap';
import { PatternFlowchartView } from './PatternFlowchartView';
import { SkillRoadmapView } from './SkillRoadmapView';
import '@/surfaces/learning/learn/courses/courses-dashboard.css';
import './course-atlas.css';
import './course-canvas.css';

const NO_LABS: readonly AtlasLabDef[] = [];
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

export function CourseAtlas({
  courses,
  inputs,
  accessLine = '',
  labs = NO_LABS,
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
  const [cameraReset, setCameraReset] = useState(0);
  const [details, setDetails] = useState(() => params.has('recall'));
  const panelRef = useRef<HTMLDivElement>(null);
  const detailTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!details) return;
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !panelRef.current?.contains(event.target) &&
        !detailTriggerRef.current?.contains(event.target)
      )
        setDetails(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !document.querySelector('dialog[open]')
      ) {
        setDetails(false);
        detailTriggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [details]);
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

  const clearFilters = useCallback(() => {
    setQuery({ text: '', state: 'all', format: 'all' });
    setCameraReset((key) => key + 1);
  }, []);

  const handleSelect = useCallback((id: string) => {
    setQuery({ text: '', state: 'all', format: 'all' });
    setRoadmapTargetNodeId(null);
    setDetails(false);
    if (id === PATTERN_FLOWCHART_ID) {
      track('learning_map_clicked', { action: 'flowchart' });
      selectMapRootView('flowchart');
    } else if (id === DSA_ROADMAP_ID) {
      track('learning_map_clicked', { action: 'roadmap' });
      selectMapRootView('roadmap');
    } else {
      if (id) track('learning_map_clicked', { action: 'topic' });
      selectMapRootView('courses', id);
    }
  }, []);

  const handleJumpToRoadmapTopic = useCallback((categoryId: string) => {
    setRoadmapTargetNodeId(categoryId);
    setDetails(false);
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

  const companions = useCompanionTopics(
    selectedTrackFocus?.companions,
    coursesById,
    inputs,
    onOpenItem,
    onOpenCourse,
  );
  const courseStep = selectedCourse ? primaryStep(selectedCourse) : null;
  const continuedStep = activeContinue ? primaryStep(activeContinue) : null;
  const dsaFallbackStep =
    continuedStep && ROADMAP_NODE_IDS.has(continuedStep.courseId) ? continuedStep : null;

  const title =
    selectedId === DSA_ROADMAP_ID
      ? 'DSA Skill Map'
      : selectedId === PATTERN_FLOWCHART_ID
        ? 'Pattern Flowchart'
        : (selectedCourse?.title ?? 'Courses');

  const atlasLabs = onOpenLab ? labs : NO_LABS;
  const groups = useMemo(
    () =>
      catalogGroups(
        visibleShelves,
        showDsaRoadmap,
        showPatternFlowchart,
        dsaStats,
        filtered ? [] : atlasLabs,
      ),
    [visibleShelves, showDsaRoadmap, showPatternFlowchart, dsaStats, filtered, atlasLabs],
  );
  const allGroups = useMemo(
    () => catalogGroups(shelves, true, true, dsaStats, atlasLabs),
    [shelves, dsaStats, atlasLabs],
  );
  const isRoadmap = selectedId === DSA_ROADMAP_ID;
  const isPattern = selectedId === PATTERN_FLOWCHART_ID;
  const unit = selectedCourse?.topics && selectedCourse.topics.length > 1 ? 'topic' : 'chapter';
  const catalogCount = countLabel(overview.total, 'course');
  const guideCount = countLabel(2, 'guide');
  const categoryCount = countLabel(
    allGroups.filter((group) => group.id !== 'labs').length,
    'category',
    'categories',
  );
  const subtitle = selectedCourse
    ? `${countLabel(selectedCourse.sections, unit)} · ${selectedCourse.requiredDone}/${selectedCourse.requiredTotal} steps`
    : isRoadmap
      ? `${countLabel(dsaStats.topicCount, 'topic')} · ${dsaStats.solved}/${dsaStats.total} solved`
      : isPattern
        ? 'Pattern decision guide'
        : `${catalogCount} · ${guideCount} · ${categoryCount}`;
  const searchCatalog = (text: string) => {
    setCameraReset((key) => key + 1);
    if (selectedId) handleSelect('');
    setQuery((prev) => ({ ...prev, text }));
  };
  const openGraph = () => {
    setCameraReset((key) => key + 1);
    setDetails(false);
    selectMapRootView('courses', selectedCourse?.id, true);
  };
  return (
    <div className="course-atlas" data-testid="course-atlas">
      <CourseCanvas resetKey={cameraReset}>
        <Panel position="top-left" className="course-canvas__toolbar">
          {selectedId && (
            <button
              tabIndex={0}
              type="button"
              className="course-canvas__back"
              aria-label="All courses"
              title="All courses"
              onClick={() => handleSelect('')}
            >
              <ArrowLeftIcon size={17} />
            </button>
          )}
          <CourseSwitcher
            groups={allGroups}
            selectedId={selectedId}
            title={title}
            subtitle={subtitle}
            onSelect={handleSelect}
            onOpenLab={onOpenLab}
          />
          <AtlasModeSwitcher selectedId={selectedId} onSelect={handleSelect} />
          <div className="course-canvas__search">
            <CourseSearch
              controls={searchControls}
              label="Search courses"
              query={query.text}
              onChange={searchCatalog}
            />
            {hasProgress && (
              <label className="course-canvas__filter">
                <ListFilterIcon size={16} />
                <select
                  tabIndex={0}
                  aria-label="Filter by progress"
                  value={query.state}
                  onChange={(event) => {
                    if (selectedId) handleSelect('');
                    setQuery((prev) => ({
                      ...prev,
                      state: event.target.value as CourseStateFilter,
                    }));
                  }}
                >
                  {(
                    [
                      ['all', 'All'],
                      ['in-progress', 'In progress'],
                      ['review-due', 'Due'],
                      ['completed', 'Done'],
                    ] as const
                  ).map(([id, name]) => (
                    <option key={id} value={id} disabled={id !== 'all' && !stateCounts[id]}>
                      {name} ({stateCounts[id]})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {selectedCourse && courseStep && !details && (
            <button
              type="button"
              tabIndex={0}
              className="atlas-btn atlas-btn--primary course-canvas__start"
              title={courseStep.title}
              aria-label={
                stepActionLabel(selectedCourse, courseStep === selectedCourse.review) +
                ' ' +
                courseStep.title
              }
              onClick={() => onOpenItem(courseStep.id, courseStep.courseId)}
            >
              <PlayIcon size={13} />
              {stepActionLabel(selectedCourse, courseStep === selectedCourse.review)}
            </button>
          )}
          <button
            ref={detailTriggerRef}
            tabIndex={0}
            type="button"
            onClick={() => setDetails((value) => !value)}
            aria-expanded={details}
            aria-controls="course-canvas-details"
            aria-label={selectedId ? 'Course details' : 'Study and review'}
            className="atlas-btn course-canvas__details-toggle"
          >
            {selectedId ? <BookOpenIcon size={16} /> : <SlidersHorizontalIcon size={16} />}
            <span>{selectedId ? 'Course details' : 'Study and review'}</span>
          </button>
        </Panel>
        {!selectedId && (
          <Panel position="top-left" className="course-canvas__matches">
            <CourseMatches
              filtered={filtered}
              count={visibleCount + Number(showDsaRoadmap) + Number(showPatternFlowchart)}
              item="course"
              controls={searchControls}
              onReset={clearFilters}
            />
            {filtered && !groups.length && <p>No courses match these filters.</p>}
          </Panel>
        )}
        {details && (
          <Panel position="top-right" className="course-canvas__details nowheel nodrag nopan">
            <div ref={panelRef} id="course-canvas-details">
              <div className="course-canvas__details-head">
                <strong>{selectedId ? 'Course details' : 'Study and review'}</strong>
                <button
                  className="course-canvas__back"
                  type="button"
                  tabIndex={0}
                  aria-label="Close details"
                  onClick={() => {
                    setDetails(false);
                    detailTriggerRef.current?.focus();
                  }}
                >
                  <XIcon size={16} />
                </button>
              </div>
              {selectedCourse ? (
                <AtlasPreview
                  course={selectedCourse}
                  catalogCourse={coursesById.get(selectedCourse.openId)}
                  inputs={inputs}
                  step={courseStep}
                  onPreviewTopic={handleSelect}
                  onOpenGraph={openGraph}
                  onOpenItem={onOpenItem}
                  onOpenCourse={onOpenCourse}
                />
              ) : selectedId ? (
                <div className="course-canvas__guide">
                  <h2>{title}</h2>
                  <p>{isRoadmap ? ROADMAP_DESCRIPTION : PATTERN_DESCRIPTION}</p>
                  <p>{subtitle}</p>
                  {isRoadmap &&
                    (dsaFallbackStep ? (
                      <button
                        type="button"
                        tabIndex={0}
                        className="atlas-btn atlas-btn--primary"
                        onClick={() => onOpenItem(dsaFallbackStep.id, dsaFallbackStep.courseId)}
                      >
                        <PlayIcon size={13} />
                        Resume {dsaFallbackStep.title}
                      </button>
                    ) : (
                      dsaStats.firstUnsolved && (
                        <button
                          type="button"
                          tabIndex={0}
                          className="atlas-btn atlas-btn--primary"
                          onClick={() => onOpenProblem(dsaStats.firstUnsolved!.itemId)}
                        >
                          <PlayIcon size={13} />
                          Start {dsaStats.firstUnsolved.title}
                        </button>
                      )
                    ))}
                  {isPattern && (
                    <button
                      className="atlas-btn"
                      tabIndex={0}
                      type="button"
                      onClick={() => handleSelect(DSA_ROADMAP_ID)}
                    >
                      DSA Skill Map
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {accessLine && <p className="course-canvas__access">{accessLine}</p>}
                  <AtlasOverview params={params} inputs={inputs} onOpenProblem={onOpenProblem} />
                  <AtlasStudy
                    summaries={summaries}
                    courses={courses}
                    inputs={inputs}
                    onOpenItem={onOpenItem}
                    onOpenProblem={onOpenProblem}
                  />
                </>
              )}
            </div>
          </Panel>
        )}
        {isRoadmap || selectedTrackFocus ? (
          <SkillRoadmapView
            key={selectedId}
            embedded
            {...(selectedTrackFocus && selectedCourse
              ? { focusNodeIds: selectedTrackFocus.nodeIds, focusLabel: selectedCourse.title }
              : {})}
            companions={companions.nodes}
            initialSelectedNodeId={roadmapTargetNodeId}
            onSelectedNodeChange={setRoadmapTargetNodeId}
            onOpenProblem={onOpenProblem}
            onOpenCourse={onOpenCourse}
          />
        ) : isPattern ? (
          <PatternFlowchartView
            embedded
            onOpenProblem={onOpenProblem}
            onJumpToRoadmapTopic={handleJumpToRoadmapTopic}
          />
        ) : selectedCourse ? (
          <CourseChapterMap
            key={selectedCourse.id}
            summary={selectedCourse}
            coursesById={coursesById}
            inputs={inputs}
            onOpenItem={onOpenItem}
            onOpenSyllabus={onOpenCourse}
          />
        ) : (
          <CatalogGraph groups={groups} onSelect={handleSelect} onOpenLab={onOpenLab} />
        )}
        {companions.drawer}
      </CourseCanvas>
    </div>
  );
}
