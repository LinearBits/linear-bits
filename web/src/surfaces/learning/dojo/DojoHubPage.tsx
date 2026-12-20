import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { Dumbbell, HelpCircle, Settings, Swords } from 'lucide-react';
import { Tooltip, WorkspacePageHeader } from '@linearbits/design';
import {
  parseDojoHash,
  pushAppUrl,
  subscribeAppUrl,
  writeDojoHash,
  type DojoHashTarget,
} from '@/lib/navigation';
import { dojoTabHref, readDojoTab, type DojoTab } from '@/lib/navigation/dojoRoute';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { useDojoProgressSync } from '@/hooks/useDojoProgressSync';
import { breadcrumbNode, itemListNode, learningResourceNode, webPageNode } from '@/lib/seo';
import { DOJO_GAMES, isDojoGameAvailableOnMobile } from '@/content/dojo/dojoRegistry';
import {
  DOJO_HUB_BREADCRUMB,
  DOJO_HUB_FREE_PROMISE,
  DOJO_HUB_PROMISE,
  DOJO_HUB_TITLE,
} from './dojoHubCopy';
import { useAppHeader } from '@/shell/AppHeaderContext';
import {
  closeDojo,
  getDojoDialogState,
  openDojo,
  useDojoDialogOpen,
} from '@/store/dojo/dojoDialogStore';
import { useDojoShell } from '@/store/dojo/dojoShell';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { usePremiumFeature } from '@/surfaces/learning/learn/premium/premiumFeatures';
import { useEntitlements } from '@/hooks/useEntitlements';
import { planDisplayName } from '@/platform';
import { dojoGamePageFor } from './dojoGamePages';
import { DojoSettings } from './ui/DojoSettings';
import { useDojoMobileViewport } from './useDojoMobileViewport';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import './dojo-chrome.css';

// The pattern catalog (and its vim progress / level tables) loads in its own
// chunk, behind the hub's header.
const LazyDojoHubBrowser = lazy(() =>
  import('./DojoHubBrowser').then((module) => ({
    default: module.DojoHubBrowser,
  })),
);
const LazyDojoDuelArena = lazy(() =>
  import('./duel/DojoDuelArena').then((module) => ({
    default: module.DojoDuelArena,
  })),
);
const LazyBlindspotQuiz = lazy(() =>
  import('./quiz/BlindspotQuiz').then((module) => ({
    default: module.BlindspotQuiz,
  })),
);

function readTarget(): DojoHashTarget {
  if (typeof location === 'undefined') return {};
  return parseDojoHash(location.hash, location.pathname) ?? {};
}

function DojoHubBrowserPage() {
  const { goHome } = useDojoShell();
  const appNavigation = useOptionalWorkspaceNavigation();
  const dialogOpen = useDojoDialogOpen();
  const mobile = useDojoMobileViewport();
  const wasOpenRef = useRef(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsToggleRef = useRef<HTMLButtonElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<DojoTab>(() => readDojoTab());
  // The hub's cards read the local stores only, and only an open game used to
  // pull the account's rows: on a new device, or after a sign-out cleared Dojo
  // progress, every game read as unplayed until one was opened.
  useDojoProgressSync();
  // The static promise names Pro, as the seeded catalog does; the live one names
  // whichever plan Billing Catalog has put the games on.
  const games = usePremiumFeature('games');
  const { catalog: plans } = useEntitlements();
  const promise = !games.resolved
    ? DOJO_HUB_PROMISE
    : games.minPlan === 'free'
      ? DOJO_HUB_FREE_PROMISE
      : `Play every published pattern game with ${planDisplayName(games.minPlan, plans)}.`;

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      // The toggle lives in the app header, outside the panel: closing on its
      // press let the click that follows reopen the panel.
      if (settingsToggleRef.current?.contains(target)) return;
      if (settingsRef.current && !settingsRef.current.contains(target)) {
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [settingsOpen]);

  useSeoRoute('learn-dojo', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: DOJO_HUB_BREADCRUMB,
    }),
    breadcrumbNode(origin, route.path, DOJO_HUB_BREADCRUMB),
    learningResourceNode(origin, {
      path: route.path,
      name: DOJO_HUB_TITLE,
      description: route.description,
      teaches: 'Recognizing coding patterns and choosing the next step under time pressure',
      accessibleForFree: games.resolved && games.minPlan === 'free',
    }),
    itemListNode(
      origin,
      route.path,
      DOJO_HUB_TITLE,
      DOJO_GAMES.map((game) => ({
        name: game.title,
        description: game.tagline,
      })),
    ),
  ]);
  useAppHeader({
    title: DOJO_HUB_TITLE,
    // The Dojo shell's goHome closes an open game; with none open it only
    // rewrote this page's own URL, so on the hub itself "Home" did nothing.
    onBack: dialogOpen || !appNavigation ? goHome : appNavigation.goHome,
    backLabel: 'Home',
  });

  // Hash deep links open every live game in the shared dialog.
  useEffect(() => {
    const openFromTarget = (target: DojoHashTarget) => {
      if (!target.gameId) return false;
      if (mobile && !isDojoGameAvailableOnMobile(target.gameId)) return false;
      if (!dojoGamePageFor(target.gameId)) return false;
      // Every level hop rewrites the hash and lands here: keep the open game's
      // identity, or a problem's arcade loses its name until it sets it again.
      const current = getDojoDialogState();
      const identity =
        current.open && current.gameId === target.gameId ? current.identity : undefined;
      openDojo({
        gameId: target.gameId,
        ...(target.levelId ? { levelId: target.levelId } : {}),
        ...(identity ? { identity } : {}),
      });
      return true;
    };

    const sync = () => {
      setActiveTab(readDojoTab());
      const target = readTarget();
      if (openFromTarget(target)) return;
      closeDojo();
      if (target.gameId) writeDojoHash(null, { replace: true });
    };
    sync();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, [mobile]);

  useEffect(() => {
    if (dialogOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    writeDojoHash(null, { replace: true });
  }, [dialogOpen]);

  const handleTabChange = (nextTabId: string, event: ReactMouseEvent<HTMLElement>) => {
    const nextTab = nextTabId as DojoTab;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (nextTab === activeTab) return;
    if (dialogOpen) closeDojo();
    setSettingsOpen(false);
    pushAppUrl(dojoTabHref(nextTab));
    setActiveTab(nextTab);
  };

  return (
    <div
      data-surface="dojo-hub"
      className="vim-dojo-page relative isolate flex h-full w-full flex-col overflow-clip bg-studio"
      aria-label={DOJO_HUB_TITLE}
    >
      <WorkspacePageHeader
        containerSize="full"
        icon={<Dumbbell className="h-4 w-4" aria-hidden />}
        title={DOJO_HUB_TITLE}
        subtitle={promise}
        tabsLabel="Dojo practice modes"
        activeTab={activeTab}
        onTabChange={handleTabChange}
        tabs={[
          {
            id: 'arcade',
            label: 'Arcade',
            href: dojoTabHref('arcade'),
            icon: <Dumbbell className="h-3.5 w-3.5" aria-hidden />,
          },
          {
            id: 'duel',
            label: 'Dojo Duel',
            href: dojoTabHref('duel'),
            icon: <Swords className="h-3.5 w-3.5" aria-hidden />,
          },
          {
            id: 'quiz',
            label: 'Recall Quiz',
            href: dojoTabHref('quiz'),
            icon: <HelpCircle className="h-3.5 w-3.5" aria-hidden />,
          },
        ]}
        actions={
          <Tooltip label="Settings">
            <button
              ref={settingsToggleRef}
              type="button"
              aria-label="Settings"
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((open) => !open)}
              className="grid h-8 w-8 place-items-center rounded-md border border-edge bg-panel text-ink2 transition hover:bg-panel2 hover:text-ink"
              {...tourAnchor(TOUR_ANCHORS.dojoSettings)}
            >
              <Settings className="h-4 w-4" aria-hidden />
            </button>
          </Tooltip>
        }
      />
      {settingsOpen ? (
        <div
          ref={settingsRef}
          className="max-h-[55vh] shrink-0 overflow-y-auto overscroll-contain border-b border-edge bg-panel/80 px-4 py-3 shadow-theme-md transition-all"
        >
          <div className="mx-auto w-full max-w-md">
            <DojoSettings />
          </div>
        </div>
      ) : null}
      <div
        id="dojo-patterns-panel"
        role="region"
        className="flex min-h-0 flex-1 flex-col overflow-y-auto"
        aria-label="Algorithm dojo catalog"
      >
        {activeTab === 'arcade' ? (
          /* Pattern games are the arcade (`games`): the admin moves them between
             plans, so the panel carries its own wall, not the hub. */
          <FeaturePlanGate feature="games">
            <Suspense
              fallback={
                <div
                  className="grid min-h-0 flex-1 place-items-center text-sm text-ink3"
                  role="status"
                  aria-busy="true"
                  data-dojo-catalog-state="loading"
                >
                  Loading pattern games…
                </div>
              }
            >
              <LazyDojoHubBrowser />
            </Suspense>
          </FeaturePlanGate>
        ) : activeTab === 'duel' ? (
          <Suspense
            fallback={
              <div
                className="grid min-h-0 flex-1 place-items-center text-sm text-ink3"
                role="status"
              >
                Loading Dojo Duel…
              </div>
            }
          >
            <LazyDojoDuelArena embedded />
          </Suspense>
        ) : (
          <Suspense
            fallback={
              <div
                className="grid min-h-0 flex-1 place-items-center text-sm text-ink3"
                role="status"
              >
                Loading Algorithm Recall Quiz…
              </div>
            }
          >
            <LazyBlindspotQuiz embedded />
          </Suspense>
        )}
      </div>
    </div>
  );
}

/**
 * `/learn/dojo` hub — every live game opens in the shared dialog.
 */
export function DojoHubPage() {
  return <DojoHubBrowserPage />;
}
