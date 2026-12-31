import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type MouseEvent,
} from 'react';
import { DialogHeader, SectionedDialog } from '@linearbits/design';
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
  currentAppHref,
  currentAppHistoryState,
  getAppBasePath,
  pushAppUrl,
  replaceAppUrl,
} from '@/lib/navigation/appRoute';
import { openOverlay } from '@/lib/navigation/overlayRoute';
import { isRecord } from '@/lib/utils/isRecord';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { memoryHubPath, parseMemoryHubLocation } from '@/lib/navigation/memoryHubRoute';
import { PALACES as STUDIO_3D_PALACES } from '@linearbits/rooms-3d/rooms';
import {
  MEMORY_HOUSE_PROMISE,
  breadcrumbNode,
  learningResourceNode,
  pageTitle,
  seoRoute,
  webPageNode,
} from '@/lib/seo';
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
import { MemoryCatalog, memoryCatalog, memorySectionForHash } from './MemoryCatalog';
import './memoryDashboard.css';
import { MemoryRecallTab } from './MemoryRecallTab';
import { MemoryWorldsTab } from './MemoryWorldsTab';

const LazyBiblePage = lazy(() => loadMemoryHubBible());
const LazyGrammarDrawer = lazy(() => loadMemoryHubGrammarDrawer());
const LazyRoomsContent = lazy(() => loadMemoryHubRooms());
const LazyPatternVerse = lazy(() => loadMemoryHubPatternVerse());
const LazyCanvas = lazy(() => import('./MemoryCanvas').then((m) => ({ default: m.MemoryCanvas })));

function atlasDepth(key: 'memoryAtlasDepth' | 'memoryChapterDepth'): number | undefined {
  const state = currentAppHistoryState();
  const depth = isRecord(state) ? state[key] : undefined;
  return typeof depth === 'number' && Number.isSafeInteger(depth) && depth > 0 ? depth : undefined;
}

function openInAtlas(href: string, chapterDepth?: number) {
  const current = parseMemoryHubLocation(location.pathname, location.search);
  const fromOverview =
    location.pathname === memoryHubPath() &&
    !memorySectionForHash(location.hash) &&
    !current?.chapterId &&
    !current?.drawer &&
    !new URLSearchParams(location.search).has('quiz');
  const depth = fromOverview ? 0 : atlasDepth('memoryAtlasDepth');
  pushAppUrl(href, {
    ...(depth !== undefined ? { memoryAtlasDepth: depth + 1 } : {}),
    ...(chapterDepth !== undefined ? { memoryChapterDepth: chapterDepth } : {}),
  });
}

function followReaderSection(event: MouseEvent<HTMLDivElement>) {
  if (
    event.defaultPrevented ||
    event.button ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  const anchor =
    event.target instanceof Element
      ? event.target.closest<HTMLAnchorElement>('a[href^="#"]')
      : null;
  if (!anchor || anchor.hash === location.hash || !memorySectionForHash(anchor.hash)) return;
  event.preventDefault();
  openInAtlas(anchor.pathname + anchor.search + anchor.hash);
}

function openCatalogItem(href: string) {
  if (href === memoryHubPath() + '?quiz=code-guide') openOverlay('quiz', 'code-guide');
  else openInAtlas(href);
}

function closeSheet() {
  const depth = atlasDepth('memoryAtlasDepth');
  if (depth) window.history.go(-depth);
  else replaceAppUrl(memoryHubPath(), null);
}

function openChapter(chapterId: string) {
  const hash = memorySectionForHash(location.hash) ? location.hash : '';
  const depth = hash ? (atlasDepth('memoryChapterDepth') ?? 0) + 1 : undefined;
  openInAtlas(memoryHubPath() + '/grammar/' + encodeURIComponent(chapterId) + hash, depth);
}

function closeChapter() {
  const depth = atlasDepth('memoryChapterDepth');
  if (depth) window.history.go(-depth);
  else closeSheet();
}

function HubFallback({ label }: { readonly label: string }) {
  return (
    <div className="flex flex-1 items-center justify-center p-10 text-sm text-ink-2">{label}</div>
  );
}

export function MemoryHubPage() {
  const attached = memoryLanguageAttached();
  const memoryLanguageEnabled = useFeatureFlag('memory_language') && attached;
  const memoryRoomsEnabled = useFeatureFlag('memory_rooms') && attached;
  const scenesEnabled = useFeatureFlag('scenes');
  const patternVerseEnabled = useFeatureFlag('pattern_verse');
  const mindMapsEnabled = useFeatureFlag('mind_maps');
  const alphabetEnabled = useFeatureFlag('memory_alphabet');
  const studioEnabled = useFeatureFlag('rooms_studio');
  const groups = useMemo(
    () =>
      memoryCatalog({
        reader: memoryLanguageEnabled,
        cast: patternVerseEnabled,
        rooms: memoryRoomsEnabled || scenesEnabled,
        attached,
        studio: studioEnabled,
        maps: mindMapsEnabled,
        alphabet: alphabetEnabled,
      }),
    [
      alphabetEnabled,
      attached,
      memoryLanguageEnabled,
      memoryRoomsEnabled,
      mindMapsEnabled,
      patternVerseEnabled,
      scenesEnabled,
      studioEnabled,
    ],
  );

  const href = useSyncExternalStore(subscribeAppLocation, currentAppHref, memoryHubPath);
  const url = new URL(href, publicAppUrl());
  const loc = parseMemoryHubLocation(url.pathname, url.search);
  const activeTab = loc?.tab ?? 'grammar';
  const section = activeTab === 'grammar' ? memorySectionForHash(url.hash) : undefined;
  const sheetGroup = groups.find((group) => group.id === activeTab);
  const contentSheet =
    (activeTab === 'rooms' && (memoryRoomsEnabled || scenesEnabled)) ||
    (activeTab === 'worlds' && (studioEnabled || attached)) ||
    (activeTab === 'recall' && (mindMapsEnabled || alphabetEnabled)) ||
    (activeTab === 'grammar' &&
      section === 'cast' &&
      !memoryLanguageEnabled &&
      patternVerseEnabled);
  const sheetTitleId = useId();
  const routeMeta = seoRoute('learn-memory');
  // Reuse the stage's lazy catalog without loading the games on other tabs.
  const [palaceCards, setPalaceCards] = useState<readonly PalaceWorldCardMeta[]>();
  const hubSeo = useMemo(() => {
    const origin = publicAppUrl();
    if (activeTab === 'recall') {
      if (loc?.recallView !== 'alphabet' && loc?.mapId && isMindMapAtlasTabId(loc?.mapId)) {
        return buildMindMapsSeo({
          origin,
          route: routeMeta,
          tab: mindMapAtlasTab(loc?.mapId),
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
      if (loc?.chapterId) {
        const chapter = MEMORY_LANGUAGE_CHAPTERS.find((entry) => entry.id === loc?.chapterId);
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
    return buildMemoryWorldsSeo({
      origin,
      route: routeMeta,
      palaces: STUDIO_3D_PALACES,
      worldId: loc?.worldId,
      worldKind: loc?.worldKind,
      palaceCards,
    });
  }, [
    activeTab,
    loc?.chapterId,
    loc?.mapId,
    loc?.recallView,
    loc?.worldId,
    loc?.worldKind,
    palaceCards,
    routeMeta,
  ]);

  usePageSeo(hubSeo);

  useEffect(() => {
    if (activeTab === 'rooms' || activeTab === 'recall') void ensureThemeShellCssLoaded();
  }, [activeTab]);

  useAppHeader({ title: 'Memory' });

  const openGrammarSpec = useCallback(() => openInAtlas(memoryHubPath() + '?drawer=grammar'), []);
  const exploreRooms = useCallback(() => openInAtlas(memoryHubPath('rooms')), []);

  const selectWorld = useCallback((worldId: string | undefined, kind?: '2d' | '3d') => {
    const base = `${getAppBasePath()}/learn/memory/worlds`;
    const path = worldId ? `${base}/${encodeURIComponent(worldId)}` : base;
    const url = kind ? `${path}?kind=${kind}` : path;
    openInAtlas(url);
  }, []);

  const selectChamber = useCallback((worldId: string, chamberId: string) => {
    const url = `${getAppBasePath()}/learn/memory/worlds/${encodeURIComponent(worldId)}?chamber=${encodeURIComponent(chamberId)}`;
    replaceAppUrl(url);
  }, []);

  const changeRecallView = useCallback((view: 'mind-maps' | 'alphabet') => {
    const base = `${getAppBasePath()}/learn/memory/recall`;
    const url = view === 'alphabet' ? `${base}?view=alphabet` : base;
    openInAtlas(url);
  }, []);

  const selectMap = useCallback((mapId: MindMapAtlasTabId | undefined) => {
    const base = `${getAppBasePath()}/learn/memory/recall`;
    const url = mapId ? `${base}/${encodeURIComponent(mapId)}` : base;
    openInAtlas(url);
  }, []);

  const goRoomsFoyer = useCallback(() => {
    replaceAppUrl(`${getAppBasePath()}/learn/memory/rooms`);
  }, []);

  const chapterMark = useMemo(() => <ContentMark />, []);
  const canvas = (
    <Suspense fallback={<HubFallback label="Loading learning map…" />}>
      <LazyCanvas groups={groups} onOpen={openCatalogItem} />
    </Suspense>
  );

  return (
    <div
      className="mem-workspace diorama-surface"
      data-testid="memory-hub-page"
      data-pattern-verse={patternVerseEnabled ? 'on' : 'off'}
    >
      <MemoryCatalog
        groups={groups}
        href={href}
        onOpen={openCatalogItem}
        hasReader={memoryLanguageEnabled}
      />
      <div className="mem-workspace-body" role="presentation" onClick={followReaderSection}>
        {memoryLanguageEnabled ? (
          <Suspense fallback={<HubFallback label="Opening Memory…" />}>
            <LazyBiblePage
              embedded
              canvas={canvas}
              section={loc?.drawer ? undefined : section}
              onCloseSection={closeSheet}
              activeChapterId={loc?.chapterId ?? null}
              onOpenChapter={openChapter}
              onCloseChapter={closeChapter}
              onOpenGrammarSpec={openGrammarSpec}
              onExploreRooms={exploreRooms}
              mark={chapterMark}
            />
          </Suspense>
        ) : groups.length ? (
          canvas
        ) : (
          <HubFallback label="Memory is disabled for this workspace." />
        )}
      </div>
      {contentSheet && sheetGroup && (
        <SectionedDialog
          open
          onClose={closeSheet}
          labelledBy={sheetTitleId}
          className="mem-feature-sheet"
        >
          <DialogHeader
            id={sheetTitleId}
            title={sheetGroup.label}
            onClose={closeSheet}
            closeLabel="Close to Memory atlas"
          />
          <div className="mem-feature-body diorama-surface">
            {activeTab === 'rooms' && (
              <Suspense fallback={<HubFallback label="Opening Rooms & Scenes…" />}>
                <LazyRoomsContent
                  embedded
                  requestedRoomSlug={loc?.roomSlug}
                  onGoFoyer={goRoomsFoyer}
                />
              </Suspense>
            )}
            {activeTab === 'worlds' && (
              <MemoryWorldsTab
                worldId={loc?.worldId}
                chamberId={loc?.chamberId}
                worldKind={loc?.worldKind}
                onPalacesLoaded={setPalaceCards}
                onSelectWorld={selectWorld}
                onSelectChamber={selectChamber}
              />
            )}
            {activeTab === 'recall' && (
              <MemoryRecallTab
                view={loc?.recallView ?? 'mind-maps'}
                mapId={loc?.mapId}
                onChangeView={changeRecallView}
                onSelectMap={selectMap}
              />
            )}
            {activeTab === 'grammar' && (
              <Suspense fallback={<HubFallback label="Opening Pattern Verse…" />}>
                <LazyPatternVerse />
              </Suspense>
            )}
          </div>
        </SectionedDialog>
      )}
      {memoryLanguageEnabled && loc?.drawer === 'grammar' && (
        <Suspense fallback={null}>
          <LazyGrammarDrawer open onClose={closeSheet} />
        </Suspense>
      )}
    </div>
  );
}
