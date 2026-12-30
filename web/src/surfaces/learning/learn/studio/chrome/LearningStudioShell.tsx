import { type ReactNode } from 'react';
import { useWorkspaceChrome, useWorkspaceNavigation } from '@/store/workspace';
import { cn } from '@/lib/utils/cn';
import { AppHeaderActions, useAppHeader } from '@/shell/AppHeaderContext';
import { usePlanRunState } from '@/surfaces/learning/learn/plans/PlanContext';
import { ProblemPagerKeys } from './ProblemPager';
import { StudioStageKeys } from './StudioStageKeys';
import { StudioTopBar } from './StudioTopBar';
import { StudioStatusBar } from './StudioStatusBar';

export interface LearningStudioShellProps {
  title?: string;
  onBack?: (() => void) | undefined;
  backTitle?: string;
  actions?: ReactNode;
  coursePath?: ReactNode;
  /** Hide the studio chrome in present / focus modes. */
  hideChrome?: boolean;
  problemFocused?: boolean;
  children: ReactNode;
}

/** Persistent Learning Studio frame: main stage + contextual top bar. */
export function LearningStudioShell({
  title,
  onBack,
  backTitle,
  actions,
  coursePath,
  hideChrome = false,
  problemFocused: problemFocusedProp,
  children,
}: LearningStudioShellProps) {
  const { present, focusCanvas } = useWorkspaceChrome();
  const { problemFocused: workspaceProblemFocused, hubPage } = useWorkspaceNavigation();
  const { isRunning } = usePlanRunState();
  const problemFocused = problemFocusedProp ?? workspaceProblemFocused;

  // Present/focus hide the top bar — but only while a lesson/problem is
  // focused. Hub pages (My Learn, gallery, plans) keep chrome; these modes are
  // opt-in, not sticky full-screen defaults.
  const presentationActive = present && problemFocused;
  const focusActive = focusCanvas && problemFocused;
  const chromeHidden = hideChrome || presentationActive || focusActive;
  // The contextual pager sub-bar only ever applies to a focused problem/lesson —
  // hub browse relies solely on the global AppHeader for title/back/nav.
  const topBarHidden = chromeHidden || isRunning || !problemFocused;

  useAppHeader({
    ...(title ? { title } : {}),
    ...(onBack ? { onBack } : {}),
    ...(backTitle ? { backLabel: backTitle } : {}),
    variant: presentationActive || focusActive ? 'compact' : 'full',
  });

  return (
    <div
      className={cn(
        'learn-studio learning-studio-shell relative flex h-full w-full min-h-0 flex-col bg-bg',
        chromeHidden && 'learning-studio-shell--present',
      )}
      data-present={chromeHidden || undefined}
      data-problem-focused={problemFocused || undefined}
      data-hub-page={hubPage}
      data-plan-running={isRunning || undefined}
    >
      {/* Page actions sit in the global header so they stay reachable during
          present / focus when the contextual studio bar is hidden. */}
      {problemFocused ? <AppHeaderActions>{actions}</AppHeaderActions> : null}
      {/* Keys stay live in present / focus even when the top bar is hidden. */}
      {problemFocused ? <ProblemPagerKeys /> : null}
      {problemFocused ? <StudioStageKeys /> : null}
      {!topBarHidden && coursePath}
      <div className="relative flex min-h-0 flex-1">
        <div className="relative flex min-h-0 min-w-0 flex-1">
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="relative min-h-0 min-w-0 flex-1 overflow-clip">{children}</div>
            {!chromeHidden && !problemFocused && hubPage === 'gallery' && <StudioStatusBar />}
          </div>
        </div>
      </div>
      {/* Catalog pager closes the surface — you page to the next lesson after
          reading, not before. */}
      {!topBarHidden && <StudioTopBar {...(title ? { title } : {})} />}
    </div>
  );
}
