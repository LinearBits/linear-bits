import { useEffect, useState } from 'react';
import { ArrowRightIcon, BriefcaseIcon, GraduationCapIcon, PlayIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { saveLearnProfile, useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { learningProfileWithEdit } from '@/surfaces/learning/learn/dashboard/learningInsights';
import { FREE_ROOM_HREF, requestWelcomeDock } from './freeRoom';

type GoalChoice = 'student' | 'interview';
type TimelineChoice = '2w' | '1m' | '3m';

function futureIsoDate(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * `/start` — fast 1-screen goal picker for CS students and interview-prep learners,
 * with a one-click jump straight into the free Two Sum room. Links carrying a
 * specific `#room` or `?pattern=` forward straight into the room as before.
 */
export function OnboardingPage() {
  const runtime = useAppRuntime();
  const { navigateToAppUrl, enterCourseMap, enterPlans } = useWorkspaceNavigation();
  const deviceProfile = useDeviceLearnProfile();
  const [goal, setGoal] = useState<GoalChoice>('interview');
  const [timeline, setTimeline] = useState<TimelineChoice>('1m');

  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const hasSpecificTarget =
    typeof window !== 'undefined' && (Boolean(window.location.hash) || params.has('pattern'));
  const recall = params.get('pattern') === 'two-sum' ? params.get('recallResult') : null;

  useEffect(() => {
    if (!hasSpecificTarget) return;
    requestWelcomeDock(runtime, recall === 'correct' || recall === 'wrong' ? recall : 'direct');
    navigateToAppUrl(FREE_ROOM_HREF, { replace: true });
  }, [hasSpecificTarget, navigateToAppUrl, recall, runtime]);

  if (hasSpecificTarget) return null;

  const persistAndContinue = (destination: 'room' | 'courses' | 'practice') => {
    const days = timeline === '2w' ? 14 : timeline === '1m' ? 30 : 90;
    saveLearnProfile(
      learningProfileWithEdit(deviceProfile.profile, {
        goal: goal === 'student' ? 'first' : 'loop',
        experienceLevel: goal === 'student' ? 'early' : 'mid',
        dailyMinutes: goal === 'student' ? 30 : timeline === '2w' ? 60 : 45,
        prepWindow:
          goal === 'student'
            ? 'open'
            : timeline === '2w'
              ? 'sprint'
              : timeline === '1m'
                ? 'month'
                : 'quarter',
        ...(goal === 'interview' ? { interviewDate: futureIsoDate(days) } : {}),
      }),
    );
    if (destination === 'courses') {
      enterCourseMap();
    } else if (destination === 'practice') {
      enterPlans();
    } else {
      requestWelcomeDock(runtime);
      navigateToAppUrl(FREE_ROOM_HREF, { replace: true });
    }
  };

  return (
    <section
      aria-labelledby="onboarding-goal-title"
      className="page-status-scroll flex min-h-full w-full items-center justify-center bg-studio px-4 py-10 text-ink"
    >
      <div className="w-full max-w-2xl rounded-lg border border-edge bg-panel p-6 sm:p-8">
        <h1
          id="onboarding-goal-title"
          className="text-balance text-2xl font-semibold tracking-tight text-ink"
        >
          What are you preparing for?
        </h1>
        <p className="mt-1.5 text-sm text-ink2">
          Pick a starting focus so we point you to the right courses, practice sets, and pacing. You
          can change this anytime.
        </p>

        <div
          className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2"
          role="radiogroup"
          aria-label="Learning goal"
        >
          <button
            tabIndex={0}
            type="button"
            role="radio"
            aria-checked={goal === 'student'}
            onClick={() => setGoal('student')}
            className={`flex flex-col items-start gap-2 rounded-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              goal === 'student'
                ? 'border-accent bg-accent-bg ring-1 ring-accent'
                : 'border-edge bg-bg hover:border-border-control-hover'
            }`}
          >
            <GraduationCapIcon className="size-5 text-accent" aria-hidden="true" />
            <span className="text-sm font-semibold text-ink">CS fundamentals &amp; coursework</span>
            <span className="text-xs leading-relaxed text-ink2">
              Build lasting intuition for arrays, trees, graphs, DP, and core CS systems.
            </span>
          </button>

          <button
            tabIndex={0}
            type="button"
            role="radio"
            aria-checked={goal === 'interview'}
            onClick={() => setGoal('interview')}
            className={`flex flex-col items-start gap-2 rounded-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
              goal === 'interview'
                ? 'border-accent bg-accent-bg ring-1 ring-accent'
                : 'border-edge bg-bg hover:border-border-control-hover'
            }`}
          >
            <BriefcaseIcon className="size-5 text-accent" aria-hidden="true" />
            <span className="text-sm font-semibold text-ink">Technical interview prep</span>
            <span className="text-xs leading-relaxed text-ink2">
              Drill high-signal patterns, company loops, timed mocks, and full-stack Q&amp;A.
            </span>
          </button>
        </div>

        {goal === 'interview' ? (
          <div className="mt-5">
            <span className="block text-xs font-medium text-ink2">Target timeline</span>
            <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Target timeline">
              {(
                [
                  { id: '2w', label: '2 weeks (sprint)' },
                  { id: '1m', label: '1 month (focused)' },
                  { id: '3m', label: '3 months (steady)' },
                ] as const
              ).map((opt) => (
                <button
                  tabIndex={0}
                  key={opt.id}
                  type="button"
                  aria-pressed={timeline === opt.id}
                  onClick={() => setTimeline(opt.id)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    timeline === opt.id
                      ? 'border-accent bg-accent-bg text-ink'
                      : 'border-edge bg-bg text-ink2 hover:border-border-control-hover hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col gap-2.5 border-t border-edge pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
          <button
            tabIndex={0}
            type="button"
            onClick={() => persistAndContinue(goal === 'student' ? 'courses' : 'practice')}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 sm:w-auto"
          >
            <span>{goal === 'student' ? 'Open Courses' : 'Open Practice & Company Loops'}</span>
            <ArrowRightIcon className="size-3.5" aria-hidden="true" />
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => persistAndContinue('room')}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-edge bg-bg px-4 py-2 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink sm:w-auto"
          >
            <PlayIcon className="size-3.5" aria-hidden="true" />
            <span>Skip straight to Two Sum</span>
          </button>
        </div>
      </div>
    </section>
  );
}
