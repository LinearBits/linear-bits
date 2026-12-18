import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCatalog } from '@/content/catalogLive';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { seoRoute } from '@/lib/seo';
import { useTokenPriceSheet } from '@/hooks/tokenPriceSheet';
import { courseMapAccessLine } from './courseMapAccessLine';
import { buildLearnMapSeo } from './learnMapSeo';
import {
  navigateToAppUrl,
  pagePath,
  pushAppUrl,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import { useAuthOptional } from '@/platform/session/authContext';
import { useLockHold } from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { buildCourseGraph, courseProgress, type AtlasLabDef } from './courseGraph';
import { useMapGraphInputs } from './useMapGraphInputs';
import { useCourseCompletionLatch } from '@/hooks/useCourseCompletionLatch';
import { IssueTrackCredentialButton } from './IssueTrackCredentialButton';
import { AddToBoardButton } from '@/components/shared/surfaceSlots';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import type { MapCardData, MapCardFlowNode, MapGraph } from '@/domain/learn/mapTypes';
import { readMapChapterId, readMapCourseId } from '@/lib/navigation/learnMapRoute';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import { ensureLearnStudioCssLoaded } from '@/styles/ensureWorkspaceCss';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { DataStructureTopicIntroDialog } from '@/surfaces/learning/learn/data-structures/DataStructureTopicIntroDialog';
import { reopenDataStructureTopicIntroIfUnchanged } from '@/surfaces/learning/learn/data-structures/dataStructureTopicIntroRequest';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { isProOnlyProblem } from '@/content/catalogLock';
import type { Course, Item } from '@/content/types';
import { memoryHubPath } from '@/lib/navigation/memoryHubRoute';
import { useLiveTaxonomy } from '@/content/taxonomyLive';
import { useContentTracks } from '@/content/taxonomy';
import { CoursesDashboard } from '@/surfaces/learning/learn/courses/CoursesDashboard';
import { CourseSyllabus } from '@/surfaces/learning/learn/courses/CourseSyllabus';
import { CourseTopicsPage } from '@/surfaces/learning/learn/courses/CourseTopicsPage';
import { useLastActivity } from '@/surfaces/learning/learn/courses/useLastActivity';
import { splitTrackSections } from '@/shell/chrome/sidebarSections';
import { packTrackSections } from '@/lib/extensions/packTrackSections';
import {
  assignHomeTracks,
  summarizeCourse,
  summarizeTrack,
  topicsByTrack,
} from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import { ArrowLeft } from 'lucide-react';
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
import { LearnMapViewSwitcher, readMapRootView, type MapRootView } from './LearnMapViewSwitcher';
import { SkillRoadmapView } from './SkillRoadmapView';
import { PatternFlowchartView } from './PatternFlowchartView';

void ensureLearnStudioCssLoaded();

export { readMapCourseId };

/**
 * The course's "Free room" opens its first Free Practice Plan step that the
 * published catalog makes available on Free.
 */
export function freeCourseRoomItem(course: Course | undefined): Item | undefined {
  return course?.topics
    .flatMap((topic) => topic.items)
    .find(
      (item) =>
        (FREE_PRACTICE_ITEM_IDS as readonly string[]).includes(item.id) && !isProOnlyProblem(item),
    );
}

const NO_LABS: readonly AtlasLabDef[] = [];

/** A track as the Course shape SEO reads: its topics stand in as sections. */
function trackAsCourse(
  track: { id: string; title: string; summary: string; icon?: string },
  topics: readonly Course[],
): Course {
  return {
    id: track.id,
    title: track.title,
    summary: track.summary,
    ...(track.icon ? { icon: track.icon } : {}),
    topics: topics.map((topic) => ({
      id: topic.id,
      title: topic.title,
      courseId: track.id,
      items: topic.topics.flatMap((section) => section.items),
    })),
  };
}
const EMPTY_GRAPH: MapGraph = { nodes: [], edges: [], beaconNodeId: null };
const ATLAS_DEPTH = 'learnMapAtlasDepth';
/** History marker: this topic entry was opened from its course page. */
const PARENT_COURSE = 'learnMapParentCourse';
let loadedDevLabs: readonly AtlasLabDef[] | null = null;

/**
 * The Labs territories, loaded only for the enabled dev atlas. `labsCourse` maps the data
 * structure memory hub specs at module load, so a static import would ship them
 * in the production map; `import.meta.env.DEV` folds to false there and drops
 * this `import()` with them. Keep the guard and the import together.
 */
function useDevAtlasLabs(enabled: boolean): readonly AtlasLabDef[] {
  const [labs, setLabs] = useState(() => loadedDevLabs ?? NO_LABS);
  useEffect(() => {
    if (!import.meta.env.DEV || !enabled) return;
    if (loadedDevLabs) {
      setLabs(loadedDevLabs);
      return;
    }
    let cancelled = false;
    void import('./labsCourse')
      .then((module) => {
        loadedDevLabs = module.LABS;
        if (!cancelled) setLabs(module.LABS);
      })
      // A dev-only chunk that fails to load leaves the atlas without Labs, not
      // an unhandled rejection.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return enabled ? labs : NO_LABS;
}

/**
 * The Courses route: the Courses dashboard at /learn/map, and one course page
 * (the syllabus) at /learn/map/{courseId}. Opening an item goes to the studio.
 */
export function LearnMapPage() {
  const { catalog, source, loading, error, refresh } = useCatalog();
  const { health } = useBackendStatus();
  const inputs = useMapGraphInputs();
  const auth = useAuthOptional();
  const guest = Boolean(!auth?.profile || auth.isAnonymous);
  useCourseCompletionLatch(catalog.courses, inputs.isComplete, source === 'api');
  const { enterLearn, enterBrowse, enterExperiments, openProblem, openProblemFromMap } =
    useWorkspaceNavigation();
  const lockHold = useLockHold();
  const priceSheet = useTokenPriceSheet();
  const atlasSubtitle =
    lockHold === 'pending'
      ? 'Checking your plan…'
      : lockHold === 'unconfirmed'
        ? 'We could not confirm your plan just now. Nothing was charged.'
        : courseMapAccessLine(priceSheet);
  const [courseId, setCourseId] = useState<string | null | undefined>(readMapCourseId);
  const [chapterId, setChapterId] = useState(readMapChapterId);
  const [rootView, setRootView] = useState<MapRootView>(readMapRootView);
  const tracks = useContentTracks();
  const { categories } = useLiveTaxonomy();
  const labs = useDevAtlasLabs(courseId === null && isExperimentsEnabled());
  const course = typeof courseId === 'string' ? catalog.getCourse(courseId) : undefined;
  // Learner-facing, a browse track is the course and catalog courses are its
  // topics. Only a track with two or more topics gets a course page; a
  // one-topic track's URL forwards to that topic. A catalog course whose ID a
  // track shares wins the URL and serves as that course's home topic.
  const home = useMemo(
    () => assignHomeTracks(catalog.courses, tracks, categories),
    [catalog.courses, tracks, categories],
  );
  const homeTopics = useMemo(
    () => topicsByTrack(catalog.courses, tracks, categories, home),
    [catalog.courses, tracks, categories, home],
  );
  const topicsOfTrack = useCallback(
    (trackId: string) => homeTopics.get(trackId) ?? [],
    [homeTopics],
  );
  const trackCandidate =
    typeof courseId === 'string' && !course
      ? tracks.find((entry) => entry.id === courseId)
      : undefined;
  const trackTopics = useMemo(
    () => (trackCandidate ? topicsOfTrack(trackCandidate.id) : []),
    [trackCandidate, topicsOfTrack],
  );
  const track = trackTopics.length > 1 ? trackCandidate : undefined;
  // Forward only once the catalog has settled: the static fallback can list a
  // multi-topic track with one topic, and a replaced URL would not come back.
  const catalogSettled = !(loading && !error && health === 'ok');
  const forwardTopic =
    catalogSettled && trackCandidate && trackTopics.length === 1 ? trackTopics[0]?.id : undefined;
  const unresolvedCourse = typeof courseId === 'string' && !course && !track && !forwardTopic;
  const waitingForCourse = unresolvedCourse && loading && !error && health === 'ok';
  const catalogConfirmed = source === 'api' && !loading && !error && health === 'ok';
  const retryCourse = unresolvedCourse && !waitingForCourse && !catalogConfirmed;
  const missingCourse = courseId === undefined || (unresolvedCourse && catalogConfirmed);
  const courseCleared = course ? courseProgress(course, inputs) >= 1 : false;
  const courseTrack = course ? tracks.find((entry) => entry.id === home.get(course.id)) : undefined;
  const siblingTopics = useMemo(
    () => (courseTrack ? topicsOfTrack(courseTrack.id) : []),
    [courseTrack, topicsOfTrack],
  );
  // A topic's back link leads to its course page when the course has other
  // topics and its own page is not this one (a home topic shares its ID).
  const parentCourse =
    courseTrack && siblingTopics.length > 1 && courseTrack.id !== course?.id
      ? courseTrack
      : undefined;
  const seoParent = useMemo(
    () => (parentCourse ? { id: parentCourse.id, title: parentCourse.title } : undefined),
    [parentCourse],
  );
  // The structured-data listing names what the dashboard shows: courses, not topics.
  const atlasCourses = useMemo(() => {
    const listed = new Set<string>();
    const result: Course[] = [];
    for (const entry of tracks) {
      const topics = topicsOfTrack(entry.id);
      if (!topics.length) continue;
      topics.forEach((topic) => listed.add(topic.id));
      result.push(topics.length > 1 ? trackAsCourse(entry, topics) : (topics[0] as Course));
    }
    for (const topic of catalog.courses) if (!listed.has(topic.id)) result.push(topic);
    return result;
  }, [tracks, topicsOfTrack, catalog.courses]);
  const publicCourseProblem = freeCourseRoomItem(course);
  // The dashboard and each course page are separate indexable pages with
  // separate canonicals — see learnMapSeo.ts.
  usePageSeo(
    useMemo(
      () =>
        missingCourse || unresolvedCourse
          ? {
              // Keep the server-rendered course shell intact while the catalog loads.
              enabled: !waitingForCourse,
              title: missingCourse ? 'Page not found · LinearBits' : 'Course map · LinearBits',
              robots: 'noindex,nofollow' as const,
            }
          : buildLearnMapSeo({
              origin: publicAppUrl(),
              route: seoRoute('learn-map'),
              courses: atlasCourses,
              course: course ?? (track ? trackAsCourse(track, trackTopics) : undefined),
              ...(seoParent ? { parent: seoParent } : {}),
            }),
      [
        atlasCourses,
        course,
        track,
        trackTopics,
        seoParent,
        missingCourse,
        unresolvedCourse,
        waitingForCourse,
      ],
    ),
  );
  // Tab strip reads this — course name when drilled in, otherwise the map itself.
  useAppHeader({ title: course?.title?.trim() || track?.title?.trim() || 'Courses' });
  const returningToAtlas = useRef(false);

  useEffect(() => {
    const sync = () => {
      returningToAtlas.current = false;
      setCourseId(readMapCourseId());
      setChapterId(readMapChapterId());
      setRootView(readMapRootView());
    };
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  const navigate = useCallback(
    (next: string | null, parentCourse?: string) => {
      const root = pagePath('course');
      const params = new URLSearchParams(location.search);
      params.delete('chapter');
      const search = params.size ? `?${params}` : '';
      const depth: unknown = history.state?.[ATLAS_DEPTH];
      const atlasDepth =
        typeof depth === 'number' && Number.isSafeInteger(depth) && depth > 0 ? depth : 0;
      if (next) {
        // Same course already open: URL/state are unchanged, so the memory-room
        // dialog would stay dismissed without an explicit reopen.
        if (next === courseId) {
          reopenDataStructureTopicIntroIfUnchanged(true, next);
          return;
        }
        const nextDepth = courseId === null ? 1 : atlasDepth > 0 ? atlasDepth + 1 : 0;
        const state = {
          ...(nextDepth ? { [ATLAS_DEPTH]: nextDepth } : {}),
          ...(parentCourse ? { [PARENT_COURSE]: parentCourse } : {}),
        };
        pushAppUrl(
          `${root}/${encodeURIComponent(next)}${search}`,
          Object.keys(state).length ? state : null,
        );
        return;
      }
      if (atlasDepth > 0) {
        if (returningToAtlas.current) return;
        returningToAtlas.current = true;
        history.go(-atlasDepth);
        return;
      }
      replaceAppUrl(`${root}${search}`);
    },
    [courseId],
  );
  const selectChapter = useCallback((id: string) => {
    const url = new URL(location.href);
    url.searchParams.set('chapter', id);
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
  }, []);

  // The dashboard builds its own summaries; only a course page needs the graph,
  // whose item cards carry the same status, locks and up-next every surface uses.
  const graph = useMemo(
    () => (course ? buildCourseGraph(course, inputs) : EMPTY_GRAPH),
    [course, inputs],
  );

  const cardNodes = useMemo(
    () => graph.nodes.filter((n): n is MapCardFlowNode => n.type === 'mapCard'),
    [graph.nodes],
  );
  const cards = useMemo(() => cardNodes.map((n) => n.data), [cardNodes]);
  // The graph's accessible names carry the live plan-lock reason (sign in, token, Pro).
  const lockLabels = useMemo(
    () =>
      new Map(
        cardNodes.flatMap((n) =>
          n.data.paywallLocked && n.ariaLabel ? [[n.data.refId, n.ariaLabel] as const] : [],
        ),
      ),
    [cardNodes],
  );
  const onOpenCard = useCallback(
    (card: MapCardData) => {
      if (card.variant === 'course') navigate(card.refId);
      else if (card.variant === 'lab') enterExperiments(card.refId);
      else if (card.variant === 'item' && course) openProblemFromMap(card.refId, course.id);
    },
    [navigate, enterExperiments, openProblemFromMap, course],
  );

  /** Back to a topic's course page: pop the entry it came from, else swap in the course page. */
  const openParent = useCallback((parentId: string) => {
    if (history.state?.[PARENT_COURSE] === parentId) {
      // A double click or a held Escape must not pop past the course page.
      if (returningToAtlas.current) return;
      returningToAtlas.current = true;
      history.go(-1);
      return;
    }
    const depth: unknown = history.state?.[ATLAS_DEPTH];
    const search = typeof location === 'undefined' ? '' : location.search;
    replaceAppUrl(
      `${pagePath('course')}/${encodeURIComponent(parentId)}${search}`,
      typeof depth === 'number' && depth > 0 ? { [ATLAS_DEPTH]: depth } : null,
    );
  }, []);

  const lastActivity = useLastActivity();
  const courseSummary = useMemo(
    () => (course ? summarizeCourse(course, { ...inputs, lastActivity }) : null),
    [course, inputs, lastActivity],
  );
  /** Move between topics of one course in place, keeping where Back leads. */
  const switchTopic = useCallback((topicId: string) => {
    const search = typeof location === 'undefined' ? '' : location.search;
    replaceAppUrl(
      `${pagePath('course')}/${encodeURIComponent(topicId)}${search}`,
      (history.state as Record<string, unknown> | null) ?? null,
    );
  }, []);

  // A one-topic track's URL is that topic's page.
  useEffect(() => {
    if (!forwardTopic) return;
    const search = typeof location === 'undefined' ? '' : location.search;
    replaceAppUrl(
      `${pagePath('course')}/${encodeURIComponent(forwardTopic)}${search}`,
      (history.state as Record<string, unknown> | null) ?? null,
    );
  }, [forwardTopic]);
  const trackSummary = useMemo(
    () =>
      track
        ? summarizeTrack(
            track,
            trackTopics.map((topic) => summarizeCourse(topic, { ...inputs, lastActivity })),
          )
        : null,
    [track, trackTopics, inputs, lastActivity],
  );
  const trackSection = useMemo(
    () =>
      track
        ? splitTrackSections(tracks, packTrackSections).find((section) =>
            section.tracks.some((entry) => entry.id === track.id),
          )?.label
        : undefined,
    [track, tracks],
  );
  const onOpenItem = useCallback(
    (itemId: string, owningCourseId: string) => openProblemFromMap(itemId, owningCourseId),
    [openProblemFromMap],
  );

  const courseActions = course ? (
    <span className="inline-flex items-center gap-2">
      {publicCourseProblem ? (
        <a
          href={`${memoryHubPath('rooms')}#p/${encodeURIComponent(publicCourseProblem.id)}`}
          className="font-semibold text-accent hover:underline"
          onClick={(event) => {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey ||
              event.button !== 0
            )
              return;
            event.preventDefault();
            navigateToAppUrl(
              `${memoryHubPath('rooms')}#p/${encodeURIComponent(publicCourseProblem.id)}`,
            );
          }}
        >
          Free room
        </a>
      ) : null}
      <IssueTrackCredentialButton courseId={course.id} cleared={courseCleared} />
      <AddToBoardButton
        compact
        entity={{ kind: 'app', type: 'course', id: course.id, title: course.title }}
      />
      <OrbitButton entityType="course" entityId={course.id} title={course.title} />
    </span>
  ) : null;

  const selectRootView = useCallback((next: MapRootView) => {
    setRootView(next);
    const url = new URL(location.href);
    if (next === 'courses') url.searchParams.delete('view');
    else url.searchParams.set('view', next);
    replaceAppUrl(`${url.pathname}${url.search}${url.hash}`);
  }, []);

  if (missingCourse) {
    return <NotFoundPanel message="This course map does not exist." />;
  }
  if (waitingForCourse || retryCourse) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        <div className="space-y-3">
          <p role="status" className="text-sm text-ink2">
            {waitingForCourse ? 'Loading course map…' : 'Could not load this course map.'}
          </p>
          {retryCourse ? (
            <button
              type="button"
              className="text-sm font-semibold text-accent underline"
              onClick={() => void refresh()}
            >
              Try again
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (forwardTopic) return null;

  if (track && trackSummary) {
    return (
      <div className="flex h-full w-full min-h-0 flex-col bg-studio">
        <LearnClusterBar cluster="courses" activeTab="map" extraCrumbs={[{ label: track.title }]} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <CourseTopicsPage
            key={track.id}
            course={trackSummary}
            {...(trackSection ? { sectionLabel: trackSection } : {})}
            backLabel="All courses"
            onBack={() => navigate(null)}
            onOpenTopic={(topicId) => navigate(topicId, track.id)}
            onOpenItem={onOpenItem}
          />
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="flex h-full w-full min-h-0 flex-col bg-studio">
        <LearnClusterBar
          cluster="courses"
          activeTab="map"
          actions={<LearnMapViewSwitcher value={rootView} onChange={selectRootView} />}
        />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {rootView === 'roadmap' ? (
            <SkillRoadmapView
              onOpenProblem={(itemId) => openProblem(itemId, { returnToLibrary: false })}
              onOpenCourse={(id) => navigate(id)}
            />
          ) : rootView === 'flowchart' ? (
            <PatternFlowchartView
              onOpenProblem={(itemId) => openProblem(itemId, { returnToLibrary: false })}
              onJumpToRoadmapTopic={() => selectRootView('roadmap')}
            />
          ) : (
            <CoursesDashboard
              courses={catalog.courses}
              inputs={inputs}
              accessLine={atlasSubtitle}
              labs={import.meta.env.DEV && isExperimentsEnabled() ? labs : NO_LABS}
              onOpenCourse={(id) => navigate(id)}
              onOpenItem={onOpenItem}
              onOpenLab={enterExperiments}
              leading={
                <button
                  type="button"
                  className="courses-link"
                  onClick={() => (guest ? enterBrowse() : enterLearn())}
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  {guest ? 'Library' : 'My Learning'}
                </button>
              }
            />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full min-h-0 flex-col bg-studio">
      <LearnClusterBar
        cluster="courses"
        activeTab="map"
        extraCrumbs={[
          ...(parentCourse
            ? [
                {
                  label: parentCourse.title,
                  href: `${pagePath('course')}/${encodeURIComponent(parentCourse.id)}`,
                  onClick: () => openParent(parentCourse.id),
                },
              ]
            : []),
          { label: course.title },
        ]}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {courseSummary ? (
          <CourseSyllabus
            // No key per course: switching topics keeps the page (and keyboard focus on
            // the topic chip); the page resets its own filters when the topic changes.
            course={course}
            summary={courseSummary}
            cards={cards}
            {...(courseTrack ? { trackId: courseTrack.id, trackTitle: courseTrack.title } : {})}
            backLabel={parentCourse ? parentCourse.title : 'All courses'}
            onBack={() => (parentCourse ? openParent(parentCourse.id) : navigate(null))}
            onOpenCard={onOpenCard}
            chapterId={chapterId}
            onSelectChapter={selectChapter}
            actions={courseActions}
            lockLabels={lockLabels}
            {...(siblingTopics.length > 1
              ? {
                  courseTopics: siblingTopics.map((topic) => ({
                    id: topic.id,
                    title: topic.title,
                  })),
                  onOpenTopic: switchTopic,
                }
              : {})}
          />
        ) : null}
      </div>
      <DataStructureTopicIntroDialog key={course.id} courseId={course.id} label={course.title} />
    </div>
  );
}
