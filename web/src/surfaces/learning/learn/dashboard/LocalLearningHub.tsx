import { lazy, Suspense, useMemo, useState } from 'react';
import {
  AlarmClockIcon,
  ArrowRightIcon,
  BookOpenIcon,
  CompassIcon,
  GraduationCapIcon,
  LayersIcon,
  ListChecksIcon,
  TerminalIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { isProOnlyProblem } from '@/content/catalogLock';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useProgressStats } from '@/store/persistence/progress';
import { saveLearnProfile, useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { WorkspacePageHeader } from '@linearbits/design/ui/WorkspacePageHeader';
import { PlacementDiagnosticPanel } from '@/surfaces/learning/learn/diagnostic/PlacementDiagnosticPanel';
import { ConfidenceTriageWidget } from './ConfidenceTriageWidget';
import { DashboardDioramaBanner } from './DashboardDioramaBanner';
import { InterviewCountdownBanner } from './InterviewCountdownBanner';
import {
  daysUntilInterview,
  learningProfileWithEdit,
  normalizeLearningProfile,
} from './learningInsights';
import { QuickInterviewLaunchStrip } from './QuickInterviewLaunchStrip';
import './dashboard-command-center.css';

const DashboardTopicReviewsWidget = lazy(() =>
  import('./DashboardTopicReviewsWidget').then((m) => ({
    default: m.DashboardTopicReviewsWidget,
  })),
);

type LearnerTrackGoal = 'student' | 'interview';

const STUDENT_PATH_LINKS = [
  {
    id: 'courses',
    label: 'Courses',
    desc: 'Structured syllabus from fundamentals',
    icon: GraduationCapIcon,
  },
  {
    id: 'problems',
    label: 'Problems',
    desc: 'Filterable catalog with runnable editor',
    icon: LayersIcon,
  },
  {
    id: 'practice',
    label: 'Practice',
    desc: 'Guided sets, schedules, and timed mocks',
    icon: ListChecksIcon,
  },
  {
    id: 'tech',
    label: 'Full-Stack Hub',
    desc: 'System design, theory Q&A, and incidents',
    icon: BookOpenIcon,
  },
] as const;

export function LocalLearningHub() {
  const nav = useWorkspaceNavigation();
  const catalog = useLiveCatalog();
  const stats = useProgressStats();
  const deviceProfile = useDeviceLearnProfile();
  const profile = useMemo(
    () => normalizeLearningProfile(deviceProfile.profile),
    [deviceProfile.profile],
  );
  const techEnabled = useFeatureFlag('tech');
  const plansEnabled = useFeatureFlag('plans');
  const memoryEnabled = useFeatureFlag('memory_language');

  const [diagnosticReopen, setDiagnosticReopen] = useState(0);
  const [goal, setGoal] = useState<LearnerTrackGoal>(() =>
    profile.goal === 'first' || profile.goal === 'curious' || profile.experienceLevel === 'early'
      ? 'student'
      : 'interview',
  );

  const selectGoal = (next: LearnerTrackGoal) => {
    setGoal(next);
    saveLearnProfile(
      learningProfileWithEdit(deviceProfile.profile, {
        goal: next === 'student' ? 'first' : 'loop',
        experienceLevel: next === 'student' ? 'early' : 'mid',
      }),
    );
  };

  const { config: siteConfig } = useSiteConfig();
  const freeIds = (siteConfig.freeAccess?.itemIds ?? FREE_PRACTICE_ITEM_IDS) as readonly string[];
  const recommendedItem = useMemo(() => {
    const items = catalog.items.filter(
      (item) =>
        item.kind === 'problem' &&
        item.pluginId &&
        !isProOnlyProblem(item) &&
        (freeIds.length === 0 || freeIds.includes(item.id)),
    );
    const unattempted = items.find(
      (item) => !(stats[item.id]?.runPassed || stats[item.id]?.correct),
    );
    return (
      unattempted ??
      items[0] ??
      catalog.items.find((item) => item.kind === 'problem' && !isProOnlyProblem(item)) ??
      null
    );
  }, [catalog.items, freeIds, stats]);

  const localSummary = useMemo(() => {
    const problems = catalog.items.filter((item) => item.kind === 'problem' && item.pluginId);
    let attempted = 0;
    let solved = 0;
    for (const item of problems) {
      const s = stats[item.id];
      if (!s) continue;
      if (s.attempts > 0) attempted += 1;
      if (s.runPassed || s.correct > 0) solved += 1;
    }
    return { total: problems.length, attempted, solved };
  }, [catalog.items, stats]);

  const courseRows = useMemo(() => {
    return catalog.courses.slice(0, 5).map((course) => {
      const items = course.topics
        .flatMap((topic) => topic.items)
        .filter((i) => i.kind === 'problem');
      const done = items.filter(
        (item) => stats[item.id]?.runPassed || (stats[item.id]?.correct ?? 0) > 0,
      ).length;
      const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
      return { id: course.id, title: course.title, done, total: items.length, pct };
    });
  }, [catalog.courses, stats]);

  const days = useMemo(() => daysUntilInterview(profile.interviewDate), [profile.interviewDate]);
  const localReadiness = useMemo(
    () =>
      localSummary.total > 0
        ? Math.min(100, Math.round((localSummary.solved / Math.max(24, localSummary.total)) * 100))
        : 0,
    [localSummary.solved, localSummary.total],
  );

  const openPath = (id: (typeof STUDENT_PATH_LINKS)[number]['id']) => {
    if (id === 'courses') nav.enterCourseMap();
    else if (id === 'problems') nav.enterBrowse(null, null);
    else if (id === 'practice') nav.enterPlans();
    else if (id === 'tech') nav.enterTech();
  };

  return (
    <section
      className="learn-local"
      aria-labelledby="learning-dashboard-title"
      data-testid="local-learning-hub"
    >
      <DashboardDioramaBanner
        memoryEnabled={memoryEnabled}
        onOpenMemoryHub={() => nav.navigateToAppUrl('/learn/memory')}
        onOpenMemoryHouse={() => nav.navigateToAppUrl('/learn/memory/rooms')}
        onOpenRecall={() => nav.navigateToAppUrl('/learn/memory/recall')}
        {...(recommendedItem ? { onOpenDaily: () => nav.openProblem(recommendedItem.id) } : {})}
      />
      <WorkspacePageHeader
        variant="inline"
        id="learning-dashboard-title"
        title="My learning"
        titleAccessory={
          <ul className="learn-local__telemetry" aria-label="Local progress summary">
            <li>
              <b>{localSummary.solved}</b> solved
            </li>
            <li>
              <b>{localSummary.attempted}</b> attempted
            </li>
            {localSummary.total > 0 && (
              <li>
                <b>{localSummary.total.toLocaleString()}</b> problems
              </li>
            )}
            <li>Saved on this device</li>
          </ul>
        }
        actions={
          <div className="learn-local__goal" role="group" aria-label="Primary learning goal">
            <button
              tabIndex={0}
              type="button"
              aria-pressed={goal === 'student'}
              onClick={() => selectGoal('student')}
              className="learn-local__goal-btn"
            >
              CS fundamentals
            </button>
            <button
              tabIndex={0}
              type="button"
              aria-pressed={goal === 'interview'}
              onClick={() => selectGoal('interview')}
              className="learn-local__goal-btn"
            >
              Interview prep
            </button>
          </div>
        }
      />

      <div className="mb-4 flex flex-col gap-3">
        <InterviewCountdownBanner
          compact
          targetCompanyId={profile.targetCompanyId}
          daysToInterview={days}
          dailyMinutes={profile.dailyMinutes}
          readiness={localReadiness}
          weakAreaNames={[]}
          dueReviewsCount={0}
        />
        <QuickInterviewLaunchStrip
          showMock={plansEnabled}
          onStartBlindMock={() => nav.navigateToAppUrl('/learn/plans?practiceView=sessions&mock=1')}
          onStartDuel={() => nav.navigateToAppUrl('/learn/dojo/duel')}
          onDrillWeakSpot={() => nav.navigateToAppUrl('/learn/map?view=flowchart')}
          onRetakeDiagnostic={() => setDiagnosticReopen((count) => count + 1)}
        />
      </div>

      <div className="learn-local__grid">
        <div className="learn-local__main">
          {recommendedItem ? (
            <section className="learn-local__hero" aria-label="Recommended next step">
              <div className="learn-local__hero-body">
                <div className="min-w-0">
                  <p className="learn-local__hero-kicker">
                    {goal === 'student' ? 'Next lesson & problem' : 'Next interview drill'}
                  </p>
                  <h2 className="learn-local__hero-title">{recommendedItem.title}</h2>
                  {recommendedItem.difficulty ? (
                    <span
                      className="study-difficulty learn-local__diff"
                      data-difficulty={recommendedItem.difficulty}
                    >
                      {recommendedItem.difficulty}
                    </span>
                  ) : null}
                </div>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => nav.openProblem(recommendedItem.id)}
                  className="learn-local__cta"
                >
                  <span>Start practicing</span>
                  <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              {plansEnabled ? (
                <div className="learn-local__hero-links">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => nav.navigateToAppUrl('/learn/plans?practiceView=sessions')}
                    className="learn-local__sublink"
                  >
                    <AlarmClockIcon className="size-3.5" aria-hidden="true" />
                    <span>Timed mock assessment</span>
                  </button>
                  {memoryEnabled ? (
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => nav.enterMemory()}
                      className="learn-local__sublink"
                    >
                      <CompassIcon className="size-3.5" aria-hidden="true" />
                      <span>Memory System</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}

          <Suspense fallback={null}>
            <DashboardTopicReviewsWidget onNavigate={nav.navigateToAppUrl} />
          </Suspense>

          <PlacementDiagnosticPanel
            onOpenProblem={(id) => nav.openProblem(id)}
            reopenRequest={diagnosticReopen}
          />

          <ConfidenceTriageWidget onOpenProblem={(id) => nav.openProblem(id)} />

          <section className="learn-local__section" aria-labelledby="local-paths-title">
            <div className="learn-local__section-head">
              <h2 id="local-paths-title">Explore paths</h2>
              <button
                tabIndex={0}
                type="button"
                onClick={() => nav.enterCourseMap()}
                className="lw-inline-link"
              >
                All courses
              </button>
            </div>
            <div className="learn-local__paths">
              {STUDENT_PATH_LINKS.filter((link) => {
                if (link.id === 'tech') return techEnabled;
                if (link.id === 'practice') return plansEnabled;
                return true;
              }).map(({ id, label, desc, icon: Icon }) => (
                <button
                  tabIndex={0}
                  key={id}
                  type="button"
                  onClick={() => openPath(id)}
                  className="learn-local__path"
                >
                  <span className="learn-local__path-icon" aria-hidden="true">
                    <Icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[0.875rem] font-semibold text-ink">{label}</span>
                    <span className="mt-0.5 block text-xs text-ink3">{desc}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="learn-local__side" aria-label="Course progress">
          <div className="learn-local__section-head">
            <h2>Course progress</h2>
            <span className="text-xs text-ink3">Local device</span>
          </div>
          {courseRows.length === 0 ? (
            <p className="learn-local__empty">Courses are loading from the live catalog.</p>
          ) : (
            <ul className="learn-local__courses">
              {courseRows.map((row) => (
                <li key={row.id}>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => nav.enterCourseMap(row.id)}
                    className="learn-local__course-btn"
                  >
                    <div className="learn-local__course-top">
                      <span className="truncate font-medium text-ink">{row.title}</span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-ink3">
                        {row.done}/{row.total}
                      </span>
                    </div>
                    <div className="learn-local__meter" aria-hidden="true">
                      <div style={{ width: `${row.pct}%` }} />
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <p className="learn-local__hint">
            <TerminalIcon className="mt-0.5 size-3.5 shrink-0 text-ink3" aria-hidden="true" />
            <span>Want a quick warm-up first? Expand the binary search sandbox below.</span>
          </p>
        </aside>
      </div>
    </section>
  );
}
