import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { lazyOf } from '@/shell/preloadableLazy';
import { RouteFallback } from '@/shell/RouteFallback';
import { prefetchInterviewAccountGate, prefetchWorkspace } from '@/shell/prefetchRouteChunks';
import { useWorkspaceNavigation } from '@/store/workspace';
import { FeatureDisabled } from '../FeatureDisabled';
import { prefetchLearnBoot } from '../prefetchLearnChunks';

const Workspace = lazyOf(prefetchWorkspace, (m) => m.Workspace);
const InterviewAccountGate = lazyOf(prefetchInterviewAccountGate, (m) => m.InterviewAccountGate);

export function StudioRoute({ boot }: { boot?: 'learn' | 'plans' | 'workspace' } = {}) {
  const runtime = useAppRuntime();
  // Start hub-page chunks alongside Workspace so Suspense does not wait twice.
  if (boot) void prefetchLearnBoot(boot, runtime);
  else void prefetchWorkspace();
  const interviewCanvasEnabled = useFeatureFlag('interview_canvas');
  const { settled } = useSiteConfig();
  const { canvasVariant, route } = useWorkspaceNavigation();
  // Interview chrome only on the interview path or a studio canvas share.
  // A stale canvasVariant after "My Learning" must not wrap the hub in the
  // interview account gate.
  const interviewSurface =
    canvasVariant === 'interview' && (route === 'interview' || route === 'workspace');
  // Same fail-open trap as RouteGuard: the interview canvas would boot its
  // session before the flag resolved.
  if (interviewSurface && !settled) return <RouteFallback />;
  if (interviewSurface && !interviewCanvasEnabled) {
    return <FeatureDisabled feature="Collaboration board" />;
  }
  if (interviewSurface) {
    return (
      <InterviewAccountGate>
        <Workspace />
      </InterviewAccountGate>
    );
  }
  return <Workspace />;
}

/** Distinct identity so learn/plans ↔ studio transitions remount the canvas, as the pre-table shells did. */
export function LearnStudioRoute() {
  const { route } = useWorkspaceNavigation();
  return <StudioRoute boot={route === 'plans' ? 'plans' : 'learn'} />;
}
