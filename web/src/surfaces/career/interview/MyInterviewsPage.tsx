import { useEffect, useState } from 'react';
import { ArrowLeftIcon, LayoutGridIcon, UsersIcon } from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import { Button } from '@linearbits/shared/ui/formControls';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { readCurrentPage, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { isInterviewsSchedulingPath } from '@/lib/navigation/calendlyRoute';
import { useCollabBridgeStore, type CollabHubTab } from '@/store/collab';
import { useWorkspaceNavigation } from '@/store/workspace';
import { CollabBoardsPanel } from './hub/CollabBoardsPanel';

function resolveRouteHubTab(): CollabHubTab {
  if (typeof location === 'undefined') return 'overview';
  if (isInterviewsSchedulingPath(location.pathname)) return 'scheduling';
  const tab = new URLSearchParams(location.search).get('tab');
  if (tab === 'boards' || tab === 'rooms') return 'boards';
  if (tab === 'scheduling') return 'scheduling';
  if (tab === 'tools' || tab === 'toolkit') return 'tools';
  return 'overview';
}

/**
 * Unified Collaboration route shell (`/interviews` and `/interviews/scheduling`).
 * Redirects user attention straight into the single `CollabHubModal` dialog so there
 * are no competing collaboration intro pages. Keeps a quiet launcher behind the dialog
 * if the user dismisses it.
 */
export function MyInterviewsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { enterCanvas, enterLearn } = useWorkspaceNavigation();
  const openHub = useCollabBridgeStore((s) => s.openHub);
  const hubOpen = useCollabBridgeStore((s) => s.hubOpen);
  const [targetTab, setTargetTab] = useState<CollabHubTab>(resolveRouteHubTab);

  useCollabSurfaceRegistration({
    surface: 'interview',
    title: 'Collaboration',
    url: '/interviews',
  });

  useDocumentTitle(
    targetTab === 'scheduling'
      ? 'Scheduling · Collaboration · LinearBits'
      : 'Collaboration · LinearBits',
    { enabled: !embedded },
  );

  useEffect(() => {
    if (embedded) return;
    const syncAndOpen = () => {
      // Leaving for a board writes its URL first; reopening here would cover it.
      if (readCurrentPage() !== 'interviews') return;
      const nextTab = resolveRouteHubTab();
      setTargetTab(nextTab);
      openHub(nextTab);
    };
    syncAndOpen();
    window.addEventListener('popstate', syncAndOpen);
    const unsub = subscribeAppUrl(syncAndOpen);
    return () => {
      window.removeEventListener('popstate', syncAndOpen);
      unsub();
    };
  }, [embedded, openHub]);

  if (embedded) {
    return (
      <div className="flex h-full flex-col overflow-y-auto bg-bg p-4 md:p-6">
        <PageContainer className="px-0 sm:px-0">
          <h2 className="sr-only">Collaboration</h2>
          <CollabBoardsPanel onCloseHub={() => {}} />
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="grid h-full place-items-center bg-bg px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-edge bg-panel p-6 text-center shadow-sm">
        <span
          className="grid size-11 place-items-center rounded-xl bg-accentbg text-accent"
          aria-hidden
        >
          <UsersIcon className="size-5" />
        </span>
        <div className="space-y-1">
          <h1 className="m-0 text-lg font-bold tracking-tight text-ink">Collaboration Hub</h1>
          <p className="m-0 text-sm leading-relaxed text-ink3">
            Study boards, interview rooms, scheduling, live chat, comments, and the Session Toolkit
            all live in one dialog.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Button variant="primary" size="md" onClick={() => openHub(targetTab)}>
            <UsersIcon className="size-4" aria-hidden />
            {hubOpen ? 'Collaboration Hub open' : 'Open Collaboration Hub'}
          </Button>
          <Button variant="ghost" size="md" onClick={() => enterCanvas({ view: 'ideas' })}>
            <LayoutGridIcon className="size-4" aria-hidden />
            Open live board
          </Button>
        </div>
        <button
          tabIndex={0}
          type="button"
          onClick={() => enterLearn()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink3 transition-colors hover:text-ink"
        >
          <ArrowLeftIcon className="size-3.5" aria-hidden />
          Back to Learn
        </button>
      </div>
    </div>
  );
}
