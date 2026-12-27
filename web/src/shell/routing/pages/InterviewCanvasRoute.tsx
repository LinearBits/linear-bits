import { lazy, useSyncExternalStore } from 'react';
import { useDocumentTitle } from '@/hooks/usePageSeo';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { prefetchInterviewAccountGate, prefetchWorkspace } from '@/shell/prefetchRouteChunks';
import { opensToolsPage } from '@/surfaces/career/interview/board/interviewToolQuery';

const Workspace = lazy(() => prefetchWorkspace().then((m) => ({ default: m.Workspace })));
const InterviewAccountGate = lazy(() =>
  prefetchInterviewAccountGate().then((m) => ({ default: m.InterviewAccountGate })),
);
const PokerJoinPage = lazy(() =>
  import('@/surfaces/career/interview/planning-poker/PokerJoinPage').then((m) => ({
    default: m.PokerJoinPage,
  })),
);

function readPokerCode(): string | null {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  return (
    params.get('poker') ||
    (params.get('tool') === 'poker' ? params.get('room') : null) ||
    (opensToolsPage(location) ? 'auto' : null)
  );
}

/**
 * The interview board at /interview — the console variant of the workspace,
 * opened in its own browser tab from the interview entry points. Feature flags
 * gate via the route's flags; account access is enforced before the workspace
 * can mount.
 */
export function InterviewCanvasRoute() {
  useDocumentTitle('Collaboration board');
  // Subscribed, not read once: a `?poker=` written onto this same route must
  // swap the canvas for the poker table without a reload.
  const pokerCode = useSyncExternalStore(subscribeAppLocation, readPokerCode, () => null);
  if (pokerCode) return <PokerJoinPage />;
  void prefetchWorkspace();
  // Guest invites land here too (buildInterviewInviteUrl), so the gate must
  // let a token through the way StudioRoute does for the legacy link.
  return (
    <InterviewAccountGate>
      <Workspace />
    </InterviewAccountGate>
  );
}
