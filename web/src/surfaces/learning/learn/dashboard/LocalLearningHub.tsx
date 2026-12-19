import { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  BookOpen,
  Compass,
  GraduationCap,
  Layers,
  ListChecks,
  Terminal,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { isProOnlyProblem } from '@/content/catalogLock';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useProgressStats } from '@/store/persistence/progress';
import { saveLearnProfile, useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { PlacementDiagnosticPanel } from '@/surfaces/learning/learn/diagnostic/PlacementDiagnosticPanel';
import { learningProfileWithEdit, normalizeLearningProfile } from './learningInsights';

type LearnerTrackGoal = 'student' | 'interview';

const STUDENT_PATH_LINKS = [
  {
    id: 'courses',
    label: 'Courses',
    desc: 'Structured syllabus from fundamentals',
    icon: GraduationCap,
  },
  {
    id: 'problems',
    label: 'Problems',
    desc: 'Filterable catalog with runnable editor',
    icon: Layers,
  },
  {
    id: 'practice',
    label: 'Practice',
    desc: 'Guided sets, schedules & timed mocks',
    icon: ListChecks,
  },
  {
    id: 'tech',
    label: 'Full-Stack Hub',
    desc: 'System design, theory Q&A & incidents',
    icon: BookOpen,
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

  const freeIds = FREE_PRACTICE_ITEM_IDS as readonly string[];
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
    return catalog.courses.slice(0, 4).map((course) => {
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

  const openPath = (id: (typeof STUDENT_PATH_LINKS)[number]['id']) => {
    if (id === 'courses') nav.enterCourseMap();
    else if (id === 'problems') nav.enterBrowse(null, null);
    else if (id === 'practice') nav.enterPlans();
    else if (id === 'tech') nav.enterTech();
  };

  return (
    <section
      className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-4 sm:px-6"
      aria-labelledby="learning-dashboard-title"
      data-testid="local-learning-hub"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-edge pb-4">
        <div className="min-w-0">
          <h1
            id="learning-dashboard-title"
            className="text-xl font-semibold tracking-tight text-ink"
          >
            My Learning
          </h1>
          <p className="mt-1 text-sm text-ink2">
            Progress saved on this device — {localSummary.solved} solved · {localSummary.attempted}{' '}
            attempted
            {localSummary.total > 0 ? ` across ${localSummary.total} problems` : ''}.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-0.5 rounded-md border border-edge bg-panel2 p-0.5"
          role="group"
          aria-label="Primary learning goal"
        >
          <button
            type="button"
            aria-pressed={goal === 'student'}
            onClick={() => selectGoal('student')}
            className="rounded px-3 py-1.5 text-xs font-medium text-ink2 transition-colors aria-pressed:bg-panel aria-pressed:text-ink aria-pressed:shadow-xs"
          >
            CS fundamentals
          </button>
          <button
            type="button"
            aria-pressed={goal === 'interview'}
            onClick={() => selectGoal('interview')}
            className="rounded px-3 py-1.5 text-xs font-medium text-ink2 transition-colors aria-pressed:bg-panel aria-pressed:text-ink aria-pressed:shadow-xs"
          >
            Interview prep
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          {recommendedItem ? (
            <div className="rounded-lg border border-edge bg-panel p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-ink">
                    {goal === 'student' ? 'Next lesson & problem' : 'Next interview drill'}
                  </h2>
                  <p className="mt-1 text-sm text-ink2">{recommendedItem.title}</p>
                  {recommendedItem.difficulty ? (
                    <p className="mt-1 text-xs text-ink3">{recommendedItem.difficulty}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => nav.openProblem(recommendedItem.id)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                >
                  <span>Start practicing</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
              {plansEnabled ? (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-edge pt-3">
                  <button
                    type="button"
                    onClick={() => nav.navigateToAppUrl('/learn/plans?practiceView=sessions')}
                    className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-bg px-3 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
                  >
                    <AlarmClock className="size-3.5 text-accent" aria-hidden="true" />
                    <span>Timed mock assessment</span>
                  </button>
                  {memoryEnabled ? (
                    <button
                      type="button"
                      onClick={() => nav.enterMemory()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-bg px-3 py-1.5 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink"
                    >
                      <Compass className="size-3.5 text-accent" aria-hidden="true" />
                      <span>Memory System</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <PlacementDiagnosticPanel onOpenProblem={(id) => nav.openProblem(id)} />

          <div className="rounded-lg border border-edge bg-panel p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Explore paths</h2>
              <button
                type="button"
                onClick={() => nav.enterCourseMap()}
                className="text-xs font-medium text-accent hover:underline"
              >
                All courses
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {STUDENT_PATH_LINKS.filter((link) => {
                if (link.id === 'tech') return techEnabled;
                if (link.id === 'practice') return plansEnabled;
                return true;
              }).map(({ id, label, desc, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => openPath(id)}
                  className="flex items-start gap-3 rounded-md border border-edge bg-bg p-3 text-left transition-colors hover:border-border-control-hover hover:bg-panel2"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-ink">{label}</span>
                    <span className="mt-0.5 block text-xs text-ink3">{desc}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-5 lg:col-span-5">
          <div className="rounded-lg border border-edge bg-panel p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink">Course progress</h2>
              <span className="text-xs text-ink3">Local device</span>
            </div>
            {courseRows.length === 0 ? (
              <p className="text-xs text-ink3">Courses are loading from the live catalog.</p>
            ) : (
              <ul className="divide-y divide-edge">
                {courseRows.map((row) => (
                  <li key={row.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => nav.enterCourseMap(row.id)}
                      className="flex w-full flex-col gap-1.5 text-left"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-ink">{row.title}</span>
                        <span className="shrink-0 font-mono tabular-nums text-ink3">
                          {row.done}/{row.total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel2">
                        <div
                          className="h-full rounded-full bg-accent transition-[width]"
                          style={{ width: `${row.pct}%` }}
                        />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-edge bg-panel p-4">
            <div className="flex items-start gap-2.5 text-xs text-ink2">
              <Terminal className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
              <p className="m-0 leading-relaxed">
                Want a quick warm-up before jumping into code? Open the interactive binary search
                sandbox and guided practice puzzles below.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
