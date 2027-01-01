import { lazy, Suspense } from 'react';
import { ChevronDownIcon, TerminalIcon } from 'lucide-react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { LearnArcade } from './arcade/LearnArcade';
import { ArcadeSaveStrip } from './arcade/ArcadeSaveStrip';
import { LocalLearningHub } from './LocalLearningHub';
// Loaded after the studio base so the console shell wins over the rules it narrows.
import './dashboard-console.css';
// After the console file: the widget deck narrows what the console leaves, and
// this codebase has no @layer, so cascade order is import order.
import './widgets/learn-widgets.css';

const LearnDashboardContent = lazy(() =>
  import('./LearnDashboardContent').then((module) => ({ default: module.LearnDashboardContent })),
);

export function LearnDashboard() {
  useDocumentTitle('My Learning Studio · LinearBits');
  const nav = useWorkspaceNavigation();
  const dojoOn = useFeatureFlag('dojo');

  const { canMark, needsSignIn, pending, planUnresolved, requireAccount } =
    usePersonalizationAccess({
      source: 'learn-dashboard',
      title: 'Save your learning with Pro',
      lede: 'Pro saves your progress and gives you personal recommendations and insights.',
    });

  return (
    <div
      className="learning-dashboard-body diorama-surface flex h-full min-h-0 flex-col overflow-y-auto bg-studio"
      data-canvas="arcade"
      aria-labelledby="learning-dashboard-title"
    >
      {pending || (!canMark && planUnresolved) ? (
        <>
          <LearnArcade guest={needsSignIn} />
          <p className="learn-dash-loading" role="status">
            {pending ? 'Preparing your workspace…' : 'Checking your saved learning access…'}
          </p>
        </>
      ) : !canMark ? (
        needsSignIn ? (
          <>
            <LearnArcade guest />
            <ArcadeSaveStrip needsSignIn onPersonalize={requireAccount} />
            <footer className="study-footer">
              <span>Every example runs in your browser. No account required to explore.</span>
              <div className="study-footer__links">
                <button
                  tabIndex={0}
                  type="button"
                  className="study-link"
                  onClick={() => nav.enterBrowse(null, null)}
                >
                  Problem library
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  className="study-link"
                  onClick={() => nav.enterCourseMap()}
                >
                  Courses
                </button>
                {dojoOn && (
                  <button
                    tabIndex={0}
                    type="button"
                    className="study-link"
                    onClick={() => nav.enterDojo()}
                  >
                    Games
                  </button>
                )}
              </div>
            </footer>
          </>
        ) : (
          <>
            <LocalLearningHub />
            <ArcadeSaveStrip needsSignIn={false} onPersonalize={requireAccount} />
            <div className="mx-auto w-full max-w-[82rem] px-0 pt-4 pb-16 sm:pb-14">
              <details className="group rounded-xl border border-edge bg-panel">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-ink2 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
                  <span className="inline-flex items-center gap-2">
                    <TerminalIcon className="size-3.5 text-ink3" aria-hidden="true" />
                    <span className="font-semibold text-ink">
                      Interactive Warm-Up Lab &amp; Binary Search Sandbox
                    </span>
                  </span>
                  <ChevronDownIcon
                    className="size-3.5 shrink-0 text-ink3 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-edge px-3 sm:px-5">
                  <LearnArcade
                    guest={false}
                    headingLevel={2}
                    headingId="learn-arcade-local-title"
                  />
                </div>
              </details>
            </div>
          </>
        )
      ) : (
        <>
          <div
            id="learn-panel-overview"
            role="region"
            aria-label="Learning Command Center"
            className="min-h-0 flex-none"
          >
            <Suspense
              fallback={
                <p className="p-4 text-xs text-ink3" role="status">
                  Loading your learning insights…
                </p>
              }
            >
              <LearnDashboardContent />
            </Suspense>
          </div>

          <div className="mx-auto w-full max-w-[82rem] px-0 pb-16 sm:pb-14">
            <details className="group rounded-xl border border-edge bg-panel">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-ink2 transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
                <span className="inline-flex items-center gap-2">
                  <TerminalIcon className="size-3.5 text-ink3" aria-hidden="true" />
                  <span className="font-semibold text-ink">
                    Interactive Warm-Up Lab &amp; Binary Search Sandbox
                  </span>
                  <span className="hidden text-ink3 sm:inline">
                    Step live binary search and pattern drills
                  </span>
                </span>
                <ChevronDownIcon
                  className="size-3.5 shrink-0 text-ink3 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="border-t border-edge px-3 sm:px-5">
                <LearnArcade guest={false} headingLevel={2} headingId="learn-arcade-title" />
              </div>
            </details>
          </div>
        </>
      )}
    </div>
  );
}
