import { lazy, Suspense } from 'react';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { LearnArcade } from './arcade/LearnArcade';
import { ArcadeSaveStrip } from './arcade/ArcadeSaveStrip';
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

  const { canMark, needsSignIn, pending, planUnresolved, requireAccount } =
    usePersonalizationAccess({
      source: 'learn-dashboard',
      title: 'Save your learning with Pro',
      lede: 'Pro saves your progress and gives you personal recommendations and insights.',
    });

  return (
    <div
      className="learning-dashboard-body flex h-full min-h-0 flex-col overflow-y-auto"
      data-canvas="arcade"
      aria-labelledby="learning-dashboard-title"
    >
      <LearnArcade guest={needsSignIn} />
      {pending || (!canMark && planUnresolved) ? (
        <p className="learn-dash-loading" role="status">
          {pending ? 'Preparing your workspace…' : 'Checking your saved learning access…'}
        </p>
      ) : !canMark ? (
        <ArcadeSaveStrip needsSignIn={needsSignIn} onPersonalize={requireAccount} />
      ) : (
        <div
          id="learn-panel-overview"
          role="region"
          aria-label="Learning Command Center"
          className="min-h-0 flex-1"
        >
          <Suspense fallback={<p role="status">Loading your learning insights…</p>}>
            <LearnDashboardContent />
          </Suspense>
        </div>
      )}
    </div>
  );
}
