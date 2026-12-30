import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpenTextIcon,
  BoxIcon,
  BrainIcon,
  Code2Icon,
  DoorOpenIcon,
  GitBranchIcon,
} from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { ContentMark } from '@/components/shared/ContentMark';
import { MEMORY_LANGUAGE_CHAPTERS } from '@/content/_generated/memoryLanguageChapters';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { buildMemoryLanguageSeo } from '@/lib/memory/memoryLanguageSeo';
import {
  type PalaceWorldCardMeta,
  loadMemoryHubBible,
  loadMemoryHubGrammarDrawer,
  loadMemoryHubPatternVerse,
  loadMemoryHubRooms,
} from '@/lib/memory/memoryHubHosts';
import { memoryLanguageAttached } from '@/lib/memory/memoryLanguageAttached';
import {
  decodeRoutePart,
  getAppBasePath,
  pushAppUrl,
  replaceAppUrl,
  subscribeAppUrl,
} from '@/lib/navigation/appRoute';
import {
  MEMORY_HUB_TABS,
  memoryHubPath,
  parseMemoryHubLocation,
  type MemoryHubLocation,
  type MemoryHubTab,
} from '@/lib/navigation/memoryHubRoute';
import { PALACES as STUDIO_3D_PALACES } from '@linearbits/rooms-3d/rooms';
import {
  MEMORY_HOUSE_PROMISE,
  breadcrumbNode,
  learningResourceNode,
  pageTitle,
  seoRoute,
  webPageNode,
} from '@/lib/seo';
import { buildCodeToPatternSeo } from './codeToPatternSeo';
import { buildMemoryWorldsSeo } from './memoryWorldsSeo';
import { ensureThemeShellCssLoaded } from '@/styles/ensureThemeCss';
import { useAppHeader } from '@/shell/AppHeaderContext';
import {
  DEFAULT_MIND_MAP_ATLAS_TAB_ID,
  isMindMapAtlasTabId,
  mindMapAtlasTab,
  type MindMapAtlasTabId,
} from '@/surfaces/learning/learn/mind-maps/mindMapAtlasData';
import { buildMindMapsSeo } from '@/surfaces/learning/learn/mind-maps/mindMapsSeo';
import { MemoryRecallTab } from './MemoryRecallTab';
import { MemoryWorldsTab } from './MemoryWorldsTab';

const LazyBiblePage = lazy(() => loadMemoryHubBible());
const LazyGrammarDrawer = lazy(() => loadMemoryHubGrammarDrawer());
const LazyRoomsContent = lazy(() => loadMemoryHubRooms());
const LazyPatternVerse = lazy(() => loadMemoryHubPatternVerse());
const LazyCodeToPattern = lazy(() =>
  import('./CodeToPatternTool').then((m) => ({ default: m.CodeToPatternTool })),
);

const TAB_ICONS: Readonly<Record<MemoryHubTab, typeof BookOpenTextIcon>> = {
  grammar: BookOpenTextIcon,
  rooms: DoorOpenIcon,
  worlds: BoxIcon,
  recall: GitBranchIcon,
  'code-to-pattern': Code2Icon,
};

function readLocation(): MemoryHubLocation {
  if (typeof location === 'undefined') return { tab: 'grammar' };
  return (
    parseMemoryHubLocation(location.pathname, location.search) ?? {
      tab: 'grammar',
    }
  );
}

function HubFallback({ label }: { readonly label: string }) {
  return (
    <div className="flex flex-1 items-center justify-center p-10 text-sm text-ink-2">{label}</div>
  );
}

/**
 * Unified Memory Hub at `/learn/memory`:
 * - Tab 1 (`grammar`): BigO City Decoder, 15 chapters + drawer, Code Pillars, City Cast & Grammar Spec drawer
 * - Tab 2 (`rooms`): Persistent 2-column Split Foyer & 2-bar Room Study Workspace
 * - Tab 3 (`worlds`): 3D BigO City, 3D Rooms Studio & 2D Walkable Palaces
 * - Tab 4 (`recall`): Mind Maps Atlas Grid & Memory Alphabet Peg Studio
 */
export function MemoryHubPage() {
  const attached = memoryLanguageAttached();
  const memoryLanguageEnabled = useFeatureFlag('memory_language') && attached;
  const memoryRoomsEnabled = useFeatureFlag('memory_rooms') && attached;
  const scenesEnabled = useFeatureFlag('scenes');
  const patternVerseEnabled = useFeatureFlag('pattern_verse');
  const mindMapsEnabled = useFeatureFlag('mind_maps');
  const alphabetEnabled = useFeatureFlag('memory_alphabet');
  const worldsEnabled = useFeatureFlag('rooms_studio') || attached;

  const [loc, setLoc] = useState<MemoryHubLocation>(readLocation);

  useEffect(() => {
    const sync = () => setLoc(readLocation());
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  const visibleTabs = useMemo(
    () =>
      MEMORY_HUB_TABS.filter((tab) => {
        if (tab.id === 'grammar' && !memoryLanguageEnabled && !patternVerseEnabled) return false;
        if (tab.id === 'rooms' && !memoryRoomsEnabled && !scenesEnabled) return false;
        if (tab.id === 'worlds' && !worldsEnabled) return false;
        if (tab.id === 'recall' && !mindMapsEnabled && !alphabetEnabled) return false;
        return true;
      }),
    [
      alphabetEnabled,
      memoryLanguageEnabled,
      memoryRoomsEnabled,
      mindMapsEnabled,
      patternVerseEnabled,
      scenesEnabled,
      worldsEnabled,
    ],
  );

  const activeTab: MemoryHubTab = useMemo(() => {
    if (visibleTabs.some((t) => t.id === loc.tab)) return loc.tab;
    return visibleTabs[0]?.id ?? 'grammar';
  }, [loc.tab, visibleTabs]);

  const routeMeta = seoRoute('learn-memory');
  const activeTabMeta = MEMORY_HUB_TABS.find((t) => t.id === activeTab) ?? MEMORY_HUB_TABS[0]!;
  // Reuse the stage's lazy catalog without loading the games on other tabs.
  const [palaceCards, setPalaceCards] = useState<readonly PalaceWorldCardMeta[]>();
  const hubSeo = useMemo(() => {
    const origin = publicAppUrl();
    if (activeTab === 'recall') {
      if (loc.recallView !== 'alphabet' && loc.mapId && isMindMapAtlasTabId(loc.mapId)) {
        return buildMindMapsSeo({
          origin,
          route: routeMeta,
          tab: mindMapAtlasTab(loc.mapId),
        });
      }
      return buildMindMapsSeo({
        origin,
        route: routeMeta,
        tab: mindMapAtlasTab(DEFAULT_MIND_MAP_ATLAS_TAB_ID),
        hub: true,
      });
    }
    if (activeTab === 'grammar') {
      if (loc.chapterId) {
        const chapter = MEMORY_LANGUAGE_CHAPTERS.find((entry) => entry.id === loc.chapterId);
        return buildMemoryLanguageSeo({
          origin,
          route: routeMeta,
          chapters: MEMORY_LANGUAGE_CHAPTERS,
          ...(chapter ? { chapter } : { missing: true }),
        });
      }
      return buildMemoryLanguageSeo({
        origin,
        route: routeMeta,
        chapters: MEMORY_LANGUAGE_CHAPTERS,
      });
    }
    if (activeTab === 'rooms') {
      const path = '/learn/memory/rooms';
      const title = pageTitle('Memory House & Scenes');
      const trail = [
        { name: 'Memory system', path: routeMeta.path },
        { name: 'Rooms & Scenes', path },
      ];
      return {
        title,
        description: MEMORY_HOUSE_PROMISE,
        path,
        robots: 'index,follow' as const,
        structuredData: [
          webPageNode(origin, {
            path,
            name: title,
            description: MEMORY_HOUSE_PROMISE,
            breadcrumb: trail,
          }),
          breadcrumbNode(origin, path, trail),
          learningResourceNode(origin, {
            path,
            name: 'Memory House & Scenes',
            description: MEMORY_HOUSE_PROMISE,
            teaches:
              'Using rooms and scenes to remember algorithm steps and their time and space complexity',
            accessibleForFree: true,
          }),
        ],
      };
    }
    if (activeTab === 'worlds') {
      return buildMemoryWorldsSeo({
        origin,
        route: routeMeta,
        palaces: STUDIO_3D_PALACES,
        worldId: loc.worldId,
        worldKind: loc.worldKind,
        palaceCards,
      });
    }
    return buildCodeToPatternSeo({ origin, route: routeMeta });
  }, [
    activeTab,
    loc.chapterId,
    loc.mapId,
    loc.recallView,
    loc.worldId,
    loc.worldKind,
    palaceCards,
    routeMeta,
  ]);

  usePageSeo(hubSeo);

  useEffect(() => {
    if (activeTab === 'rooms' || activeTab === 'recall') void ensureThemeShellCssLoaded();
  }, [activeTab]);

  useAppHeader({ title: 'Memory' });

  const goTab = useCallback((tab: MemoryHubTab) => {
    pushAppUrl(memoryHubPath(tab));
    setLoc({ tab });
  }, []);

  const openChapter = useCallback((chapterId: string) => {
    const url = `${getAppBasePath()}/learn/memory/grammar/${encodeURIComponent(chapterId)}`;
    pushAppUrl(url);
    setLoc({ tab: 'grammar', chapterId });
  }, []);

  const closeChapter = useCallback(() => {
    pushAppUrl(`${getAppBasePath()}/learn/memory`);
    setLoc({ tab: 'grammar' });
  }, []);

  const openGrammarSpec = useCallback(() => {
    pushAppUrl(`${getAppBasePath()}/learn/memory?drawer=grammar`);
    setLoc((current) => ({ ...current, tab: 'grammar', drawer: 'grammar' }));
  }, []);

  const closeGrammarSpec = useCallback(() => {
    pushAppUrl(`${getAppBasePath()}/learn/memory`);
    setLoc((current) => ({
      tab: 'grammar',
      ...(current.chapterId ? { chapterId: current.chapterId } : {}),
    }));
  }, []);

  const selectWorld = useCallback((worldId: string | undefined, kind?: '2d' | '3d') => {
    const base = `${getAppBasePath()}/learn/memory/worlds`;
    const path = worldId ? `${base}/${encodeURIComponent(worldId)}` : base;
    const url = kind ? `${path}?kind=${kind}` : path;
    pushAppUrl(url);
    setLoc({
      tab: 'worlds',
      ...(worldId ? { worldId } : {}),
      ...(kind ? { worldKind: kind } : {}),
    });
  }, []);

  const selectChamber = useCallback((worldId: string, chamberId: string) => {
    const url = `${getAppBasePath()}/learn/memory/worlds/${encodeURIComponent(worldId)}?chamber=${encodeURIComponent(chamberId)}`;
    replaceAppUrl(url);
    setLoc({ tab: 'worlds', worldId, chamberId });
  }, []);

  const changeRecallView = useCallback((view: 'mind-maps' | 'alphabet') => {
    const base = `${getAppBasePath()}/learn/memory/recall`;
    const url = view === 'alphabet' ? `${base}?view=alphabet` : base;
    pushAppUrl(url);
    setLoc({ tab: 'recall', recallView: view });
  }, []);

  const selectMap = useCallback((mapId: MindMapAtlasTabId | undefined) => {
    const base = `${getAppBasePath()}/learn/memory/recall`;
    const url = mapId ? `${base}/${encodeURIComponent(mapId)}` : base;
    pushAppUrl(url);
    setLoc({ tab: 'recall', recallView: 'mind-maps', ...(mapId ? { mapId } : {}) });
  }, []);

  const goRoomsFoyer = useCallback(() => {
    replaceAppUrl(`${getAppBasePath()}/learn/memory/rooms`);
    setLoc({ tab: 'rooms' });
  }, []);

  const chapterMark = useMemo(() => <ContentMark />, []);
  const hubTabs = useMemo(
    () =>
      visibleTabs.map((tab) => {
        const Icon = TAB_ICONS[tab.id];
        return {
          id: tab.id,
          label: tab.id === 'grammar' && !memoryLanguageEnabled ? 'Pattern Verse' : tab.label,
          icon: <Icon size={14} aria-hidden="true" />,
          href: memoryHubPath(tab.id),
        };
      }),
    [visibleTabs, memoryLanguageEnabled],
  );

  return (
    <div
      className="diorama-surface flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-studio text-ink"
      data-testid="memory-hub-page"
      data-pattern-verse={patternVerseEnabled ? 'on' : 'off'}
    >
      <WorkspacePageHeader
        icon={<BrainIcon />}
        title="Memory System"
        subtitle={
          activeTab === 'grammar' && !memoryLanguageEnabled && patternVerseEnabled
            ? 'Characters and their memory rooms'
            : activeTabMeta.description
        }
        tabs={hubTabs}
        activeTab={activeTab}
        onTabChange={(id, event) => {
          if (
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey ||
            event.button !== 0
          ) {
            return;
          }
          event.preventDefault();
          goTab(id as MemoryHubTab);
        }}
        tabsLabel="Memory hub sections"
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {activeTab === 'rooms' ? (
          <Suspense fallback={<HubFallback label="Opening Rooms & Scenes…" />}>
            <LazyRoomsContent
              embedded
              requestedRoomSlug={loc.roomSlug ? decodeRoutePart(loc.roomSlug) : undefined}
              onGoFoyer={goRoomsFoyer}
            />
          </Suspense>
        ) : activeTab === 'worlds' ? (
          <MemoryWorldsTab
            worldId={loc.worldId}
            chamberId={loc.chamberId}
            worldKind={loc.worldKind}
            onPalacesLoaded={setPalaceCards}
            onSelectWorld={selectWorld}
            onSelectChamber={selectChamber}
          />
        ) : activeTab === 'recall' ? (
          <MemoryRecallTab
            view={loc.recallView ?? 'mind-maps'}
            mapId={loc.mapId}
            onChangeView={changeRecallView}
            onSelectMap={selectMap}
          />
        ) : activeTab === 'code-to-pattern' ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Suspense fallback={<HubFallback label="Loading Code to Pattern…" />}>
              <LazyCodeToPattern embedded />
            </Suspense>
          </div>
        ) : memoryLanguageEnabled ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <Suspense fallback={<HubFallback label="Loading Memory Grammar…" />}>
                <LazyBiblePage
                  embedded
                  activeChapterId={loc.chapterId ?? null}
                  onOpenChapter={openChapter}
                  onCloseChapter={closeChapter}
                  onOpenGrammarSpec={openGrammarSpec}
                  onExploreRooms={() => goTab('rooms')}
                  mark={chapterMark}
                />
              </Suspense>
            </div>
            {loc.drawer === 'grammar' ? (
              <Suspense fallback={null}>
                <LazyGrammarDrawer open onClose={closeGrammarSpec} />
              </Suspense>
            ) : null}
          </>
        ) : patternVerseEnabled ? (
          <Suspense fallback={<HubFallback label="Opening Pattern Verse…" />}>
            <LazyPatternVerse />
          </Suspense>
        ) : (
          <HubFallback label="Memory Language is currently disabled for this workspace." />
        )}
      </div>
    </div>
  );
}
