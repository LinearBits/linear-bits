import { useCallback, useEffect, useMemo, useState } from 'react';
import { Brain, ChevronLeft, ChevronRight, GitFork } from 'lucide-react';
import {
  navigateToAppUrl,
  pagePath,
  pathnameRest,
  pushAppUrl,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import { useOverlayParam } from '@/lib/navigation/overlayRoute';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { seoRoute } from '@/lib/seo';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { MIND_MAPS_PROMISE } from '@/lib/seo/site';
import { useOptimisticNavKey } from '@/shell/chrome/useOptimisticNavKey';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import {
  DEFAULT_MIND_MAP_ATLAS_TAB_ID,
  MIND_MAP_ATLAS_TAB_IDS,
  isMindMapAtlasTabId,
  mindMapAtlasGroup,
  mindMapAtlasTab,
  type MindMapAtlasTabId,
} from './mindMapAtlasData';
import { MindMapBranchVisual } from './MindMapBranchVisual';
import { MindMapsDeckBar } from './MindMapsDeckBar';
import { buildMindMapsSeo } from './mindMapsSeo';
import { MindMapPuzzleBoard } from './puzzle/MindMapPuzzleBoard';
import './atlasTones.css';
import './mind-maps-page.css';
import './mind-maps-flat.css';

const EMPTY_REVEALED: ReadonlySet<string> = new Set();

const HUB_ROUTE = { tabId: DEFAULT_MIND_MAP_ATLAS_TAB_ID, hub: true, invalid: false } as const;

function routeState(): { tabId: MindMapAtlasTabId; hub: boolean; invalid: boolean } | null {
  if (typeof location === 'undefined') return HUB_ROUTE;
  const parts = pathnameRest(location.pathname).split('/');
  if (parts[0] !== 'learn' || parts[1] !== 'mind-maps') return null;
  if (parts.length === 2) return HUB_ROUTE;
  const candidate = parts[2];
  if (!candidate || !isMindMapAtlasTabId(candidate)) return { ...HUB_ROUTE, invalid: true };
  return {
    tabId: candidate,
    hub: false,
    invalid: parts.length !== 3,
  };
}

function scrollStageIntoView(): void {
  if (typeof document === 'undefined') return;
  const stage = document.querySelector('.mind-map-deck__stage');
  if (stage && typeof stage.scrollIntoView === 'function') {
    stage.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  }
}

function deckPath(tabId: MindMapAtlasTabId): string {
  const root = pagePath('mind-maps');
  const pathname = tabId === DEFAULT_MIND_MAP_ATLAS_TAB_ID ? root : `${root}/${tabId}`;
  if (typeof location === 'undefined') return pathname;
  return `${pathname}${location.search}${location.hash}`;
}

/**
 * The mind maps deck: one topic's jigsaw board per slide, stepped with
 * prev/next (or the arrow keys) and deep-linked at `/learn/mind-maps/{tabId}`.
 */
export function MindMapsPage() {
  const [{ tabId: activeTabId, hub }, setActiveRoute] = useState(() => routeState() ?? HUB_ROUTE);
  // Dot strip / select paint from pending; the board waits on `activeTabId`.
  const { activeKey: chromeTabId, select: selectTab } = useOptimisticNavKey(activeTabId);
  const [recallMode, setRecallMode] = useState(false);
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next');
  // Revealed ids belong to one slide in one mode: branch ids repeat across
  // maps, and leaving recall retires the reveals. Settled during render when
  // either changes, so the board never commits a frame of another map's
  // reveals and needs no second commit to clear them.
  const [revealedState, setRevealedState] = useState<{
    tabId: MindMapAtlasTabId;
    recallMode: boolean;
    ids: ReadonlySet<string>;
  }>(() => ({ tabId: activeTabId, recallMode, ids: EMPTY_REVEALED }));
  const sameRecallContext =
    revealedState.tabId === activeTabId && revealedState.recallMode === recallMode;
  if (!sameRecallContext) {
    setRevealedState({ tabId: activeTabId, recallMode, ids: EMPTY_REVEALED });
  }
  const revealedBranches = sameRecallContext ? revealedState.ids : EMPTY_REVEALED;

  const activeTab = mindMapAtlasTab(activeTabId);
  const sceneId = useOverlayParam('scene');
  const sceneOpeningOrOpen = activeTab.branches.some(
    (branch) => sceneId === `mind:${activeTabId}:${branch.id}`,
  );
  const chromeTab = mindMapAtlasTab(chromeTabId);
  const activeGroup = mindMapAtlasGroup(chromeTab.groupId);
  const ActiveIcon = courseIcon(chromeTab.icon);
  const slide = MIND_MAP_ATLAS_TAB_IDS.indexOf(chromeTabId);
  const slideCount = MIND_MAP_ATLAS_TAB_IDS.length;

  // Tab strip reads this title — use the open map, not a shared studio label.
  useAppHeader({ title: chromeTab.title });
  usePageSeo(
    useMemo(
      () =>
        buildMindMapsSeo({
          origin: publicAppUrl(),
          route: seoRoute('learn-mind-maps'),
          tab: activeTab,
          hub,
        }),
      [activeTab, hub],
    ),
  );

  useEffect(() => {
    const sync = () => {
      const next = routeState();
      if (!next) return;
      if (next.invalid) {
        replaceAppUrl(deckPath(next.tabId));
        return;
      }
      setActiveRoute((current) =>
        current.tabId === next.tabId && current.hub === next.hub ? current : next,
      );
    };
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    sync();
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    scrollStageIntoView();
  }, [activeTabId]);

  const goTo = useCallback(
    (next: MindMapAtlasTabId, dir?: 'next' | 'prev') => {
      if (next === chromeTabId || sceneOpeningOrOpen) return;
      if (dir) {
        setSlideDir(dir);
      } else {
        const from = MIND_MAP_ATLAS_TAB_IDS.indexOf(chromeTabId);
        const to = MIND_MAP_ATLAS_TAB_IDS.indexOf(next);
        setSlideDir(to >= from ? 'next' : 'prev');
      }
      selectTab(next, () => pushAppUrl(deckPath(next)));
    },
    [chromeTabId, sceneOpeningOrOpen, selectTab],
  );

  const step = useCallback(
    (delta: -1 | 1) => {
      // Wrap-around is deliberate here — this is a browsable deck of maps, not a
      // linear course, and `MindMapsPage.test.tsx` pins it.
      const index = MIND_MAP_ATLAS_TAB_IDS.indexOf(chromeTabId);
      goTo(
        MIND_MAP_ATLAS_TAB_IDS[(index + delta + slideCount) % slideCount]!,
        delta === 1 ? 'next' : 'prev',
      );
    },
    [chromeTabId, goTo, slideCount],
  );

  // Step the deck with the arrow keys anywhere on the page, except where the
  // arrows already mean something (form fields, open modals). event.repeat is
  // ignored so a held key can't flood browser history.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.defaultPrevented || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          'input, textarea, select, [contenteditable], [role="dialog"], [aria-modal="true"]',
        )
      ) {
        return;
      }
      // Judged from the DOM, not the target: a click on a branch scene's
      // painting leaves focus on <body>, and paging under the open dialog
      // would swap the map out from beneath it.
      if (sceneOpeningOrOpen || document.querySelector('[aria-modal="true"]')) return;
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sceneOpeningOrOpen, step]);

  const toggleBranch = (branchId: string) => {
    if (!recallMode) return;
    setRevealedState((current) => {
      const next = new Set(
        current.tabId === activeTabId && current.recallMode === recallMode ? current.ids : [],
      );
      if (next.has(branchId)) next.delete(branchId);
      else next.add(branchId);
      return { tabId: activeTabId, recallMode, ids: next };
    });
  };

  return (
    <section
      className="mind-map-deck"
      data-atlas-tone={activeTab.tone}
      data-recall={recallMode || undefined}
      data-testid="mind-maps-page"
    >
      <LearnClusterBar
        cluster="visualize"
        activeTab="mind-maps"
        extraCrumbs={[{ label: chromeTab.title }]}
        actions={
          <button
            type="button"
            onClick={() => navigateToAppUrl('/learn/map?view=flowchart')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/30 bg-accent/8 px-2.5 py-1 text-xs font-semibold text-accent transition hover:bg-accent/15"
          >
            <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
            Pattern Flowchart
          </button>
        }
      />
      <MindMapsDeckBar
        icon={ActiveIcon}
        groupLabel={activeGroup.label}
        title={chromeTab.title}
        summary={chromeTab.summary}
        tone={activeTab.tone}
        tabId={chromeTabId}
        slide={slide}
        slideCount={slideCount}
        recallMode={recallMode}
        onGoTo={goTo}
        onToggleRecall={() => setRecallMode((current) => !current)}
        onScrollToMap={scrollStageIntoView}
      />
      <p className="mind-map-deck__access">{MIND_MAPS_PROMISE}</p>

      <div className="mind-map-deck__stage">
        <button
          type="button"
          className="mind-map-deck__arrow mind-map-deck__arrow--prev"
          aria-label="Previous mind map"
          onClick={() => step(-1)}
        >
          <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>

        <div className="mind-map-deck__slide" key={activeTabId} data-dir={slideDir}>
          <MindMapPuzzleBoard
            mindMap={activeTab}
            coreHeadingLevel="h2"
            recallMode={recallMode}
            revealedBranches={revealedBranches}
            onToggleBranch={toggleBranch}
            BranchVisual={MindMapBranchVisual}
          />
        </div>

        <button
          type="button"
          className="mind-map-deck__arrow mind-map-deck__arrow--next"
          aria-label="Next mind map"
          onClick={() => step(1)}
        >
          <ChevronRight size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      <footer className="mind-map-deck__rail" {...tourAnchor(TOUR_ANCHORS.mindMapsDeck)}>
        <span className="mind-map-deck__hint">
          <Brain size={14} aria-hidden="true" />
          <span>
            {recallMode
              ? 'Recall each branch, then snap it into the core'
              : 'Say the four hook verbs, then rebuild each signal → move'}
          </span>
          <span className="mind-map-deck__keys" aria-hidden="true">
            <kbd>←</kbd>
            <kbd>→</kbd>
          </span>
        </span>

        <div className="mind-map-deck__scrub" aria-label="Mind map slides">
          <div className="mind-map-deck__dots">
            {MIND_MAP_ATLAS_TAB_IDS.map((id, index) => {
              const tab = mindMapAtlasTab(id);
              return (
                <button
                  key={id}
                  type="button"
                  className="mind-map-deck__dot"
                  data-active={id === chromeTabId || undefined}
                  aria-label={`${tab.title} — map ${index + 1}`}
                  aria-current={id === chromeTabId ? 'true' : undefined}
                  onClick={() => goTo(id)}
                />
              );
            })}
          </div>
        </div>

        <div className="mind-map-deck__pager">
          <button type="button" aria-label="Previous mind map" onClick={() => step(-1)}>
            <ChevronLeft size={14} aria-hidden="true" />
            Prev
          </button>
          <span aria-live="polite">
            <span className="sr-only">{activeTab.title}, map </span>
            {String(slide + 1).padStart(2, '0')}
            <span aria-hidden="true"> / </span>
            {slideCount}
          </span>
          <button type="button" aria-label="Next mind map" onClick={() => step(1)}>
            Next
            <ChevronRight size={14} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </section>
  );
}
