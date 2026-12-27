import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { BookmarkIcon, BookmarkCheckIcon, GraduationCapIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import type { Frame, Player, ProblemPlugin } from '@/core';
import { browseBreadcrumbForItem } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { getCategoryById, getTrackById } from '@/content/taxonomy';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { useInputFrameCounts, buildFrameContextValue } from '@/lib/canvas';
import type { CanvasActions } from '@/lib/canvas';
import { useWorkspaceNavigation } from '@/store/workspace';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { toggleBookmark, useIsBookmarked } from '@/store/persistence/bookmarks';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { microCodingLogo } from '@/content/microCodingLogos';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { trackColor } from '@/surfaces/learning/browse/trackColors';
import {
  Btn,
  CanvasFrameProvider,
  CanvasStaticProvider,
  CanvasActionsProvider,
  DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
  useCanvasStatic,
} from '@/surfaces/collaboration/canvas';
import { ProblemTagsButton } from '@/surfaces/learning/learn/marks/ProblemTagsButton';
import { OpenProblemCanvasLink } from '@/surfaces/learning/panels/problem/OpenProblemCanvasLink';
import {
  problemSaveLabel,
  useBookmarkAccountPending,
  usePersonalizationAccess,
} from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
import { ProblemSimilarButton } from '@/surfaces/learning/learn/similar/ProblemSimilarButton';
import { ScribbleExplainerButton } from '@/surfaces/learning/learn/studio/notebook/scribble/ScribbleExplainerButton';
import { glyphFor } from '@/content/problemShape';
import { ProblemGameDojoLauncher } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
import { HeaderBadge, ProblemSurfaceBar } from '@/surfaces/learning/learn/studio/ProblemSurfaceBar';
import { ProblemPanelBody } from '@/surfaces/learning/panels/problem/ProblemPanelBody';
import {
  OverviewContentColumn,
  OverviewProblemColumn,
} from '@/surfaces/learning/panels/problem/overviewColumns';
import { StudioSplitLayout } from '@/surfaces/learning/panels/problem/studioSplitLayout';
import { useOverviewView } from '@/surfaces/learning/panels/problem/useOverviewView';
import { CodeStudioProvider } from '@/surfaces/learning/learn/studio/CodeStudio';
import { useCodeStudioContent } from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { normalizePatternLessonId } from '@/content/patternLessons';
import { getStudioSpineApi } from '@/store/study/studioSpineStore';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { completeStudioStage } from '@/surfaces/learning/learn/studio/studioJourney';
import { SPINE_ORDER, spineNodeId } from '@/lib/canvas/studioTabs';

export interface ProblemPageProps {
  plugin: ProblemPlugin<any, any>;
  item: Item;
  inputId: string;
  setInputId: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  frames: Frame<any>[];
  player: Player;
  frame: Frame<any>;
}

export function ProblemPage({
  plugin,
  item,
  inputId,
  setInputId,
  customInput,
  setCustomInput,
  frames,
  player,
  frame,
}: ProblemPageProps) {
  useAppHeader({ title: item.title, variant: 'compact' });
  const { canSave: savePersonalization } = usePersonalizationAccess();
  const [selectedNode, setSelectedNode] = useState<number | null>(null);
  const runtime = useAppRuntime();
  const [selectedPatternLessonId, setSelectedPatternLessonId] = useState<string | null>(null);
  const inputFrameCounts = useInputFrameCounts(plugin, inputId);
  const openPatternLesson = useCallback((patternId: string | null) => {
    const next = patternId?.trim() ? normalizePatternLessonId(patternId) : null;
    setSelectedPatternLessonId(next);
  }, []);
  // No mosaic/RF on this surface — maximize/focus stay no-ops. When a spine is
  // registered (hub canvas), advancePractice / focusPanel mirror StudioProblemCanvas.
  const canvasActions: CanvasActions = useMemo(
    () => ({
      focusPanel: (id: string) => {
        getStudioSpineApi()?.onSelect(spineNodeId(id));
      },
      advancePractice: (fromId: string) => {
        const from = spineNodeId(fromId);
        completeStudioStage(item.id, from, savePersonalization, null, runtime);
        const spine = getStudioSpineApi();
        if (!spine) return;
        const order = SPINE_ORDER.map(spineNodeId).filter((id) => spine.presentNodeIds.has(id));
        const index = order.indexOf(from);
        if (index < 0) return;
        const next = order[index + 1];
        if (next) spine.onSelect(next);
      },
      layoutVisualizeOptions: DEFAULT_LAYOUT_VISUALIZE_OPTIONS,
      spawnConnectedPanel: () => {},
      openPatternLesson,
      toggleMaximizePanel: () => {},
      maximizePanel: () => {},
      restoreMaximizedPanel: () => {},
      toggleCollapsePanel: () => {},
      toggleLayoutLock: () => {},
      hidePanel: () => {},
    }),
    [item.id, openPatternLesson, runtime, savePersonalization],
  );
  // Kept mounted across a prefetched problem switch, so a board node picked on
  // one problem would open highlighted on the next (CanvasStage and
  // StudioProblemCanvas already reset it).
  useEffect(() => {
    setSelectedPatternLessonId(null);
    setSelectedNode(null);
  }, [item.id, plugin.meta.id]);
  const staticValue = useMemo(
    () => ({
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
      setSelectedNode,
    }),
    [
      plugin,
      item,
      inputId,
      setInputId,
      customInput,
      setCustomInput,
      selectedPatternLessonId,
      inputFrameCounts,
      selectedNode,
    ],
  );
  const frameValue = useMemo(
    () => buildFrameContextValue(frames, player, frame),
    [frames, player, frame],
  );

  return (
    <CanvasStaticProvider value={staticValue}>
      <CanvasFrameProvider value={frameValue}>
        <CanvasActionsProvider value={canvasActions}>
          <CodeStudioProvider>
            <ProblemPageShell hasAnimation={(frames?.length ?? 0) > 1} />
          </CodeStudioProvider>
        </CanvasActionsProvider>
      </CanvasFrameProvider>
    </CanvasStaticProvider>
  );
}

const ProblemPageShell = memo(function ProblemPageShell({
  hasAnimation,
}: {
  hasAnimation: boolean;
}) {
  const { item, plugin } = useCanvasStatic();
  const isMobile = useIsMobile();
  const { reference, variants } = useCodeStudioContent();
  const isStatic = !!plugin?.meta?.static;
  const hasSource = !!reference || (variants?.length ?? 0) > 0;
  const hasBoard = hasAnimation || isStatic;
  const [rawView, setView] = useOverviewView(item.id);
  const view = hasBoard ? (hasSource ? rawView : 'animate') : hasSource ? 'recall' : 'animate';
  const canToggle = hasBoard && hasSource;
  const showViz = view === 'animate';
  const [pickedMobileTab, setMobileTab] = useState<'statement' | 'visualize' | 'code'>('statement');
  // The page stays mounted across a prefetched problem switch, so a pick made
  // on the last problem can name a tab this one does not offer.
  const mobileTab =
    (pickedMobileTab === 'visualize' && !hasBoard) || (pickedMobileTab === 'code' && !hasSource)
      ? 'statement'
      : pickedMobileTab;

  if (isMobile) {
    return (
      <div className="flex h-full w-full flex-col bg-bg">
        <ProblemPageHeader />
        <div
          role="tablist"
          aria-label="Problem views"
          onKeyDown={(event) => rovingKeyDown(event, '[role="tab"]', { orientation: 'horizontal' })}
          className="flex shrink-0 items-center gap-1 border-b border-edge bg-panel/85 px-3 py-1.5 backdrop-blur"
        >
          <button
            tabIndex={mobileTab === 'statement' ? 0 : -1}
            type="button"
            role="tab"
            aria-selected={mobileTab === 'statement'}
            onClick={() => setMobileTab('statement')}
            className={cn(
              'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-[0.98] min-h-[36px]',
              mobileTab === 'statement'
                ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                : 'text-ink3 hover:bg-panel2 hover:text-ink',
            )}
          >
            Statement
          </button>
          {hasBoard ? (
            <button
              tabIndex={mobileTab === 'visualize' ? 0 : -1}
              type="button"
              role="tab"
              aria-selected={mobileTab === 'visualize'}
              onClick={() => setMobileTab('visualize')}
              className={cn(
                'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-[0.98] min-h-[36px]',
                mobileTab === 'visualize'
                  ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                  : 'text-ink3 hover:bg-panel2 hover:text-ink',
              )}
            >
              {isStatic ? 'Design' : 'Visualize'}
            </button>
          ) : null}
          {hasSource ? (
            <button
              tabIndex={mobileTab === 'code' ? 0 : -1}
              type="button"
              role="tab"
              aria-selected={mobileTab === 'code'}
              onClick={() => setMobileTab('code')}
              className={cn(
                'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-all active:scale-[0.98] min-h-[36px]',
                mobileTab === 'code'
                  ? 'bg-accent text-[var(--accent-contrast)] shadow-theme-sm'
                  : 'text-ink3 hover:bg-panel2 hover:text-ink',
              )}
            >
              Code & Recall
            </button>
          ) : null}
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {mobileTab === 'statement' ? (
            <OverviewProblemColumn
              className="h-full min-h-0 w-full"
              view={view}
              onView={setView}
              canToggle={false}
              boardLabel={isStatic ? 'Design' : 'Animate'}
            >
              <ProblemPanelBody briefArt="illustration" />
            </OverviewProblemColumn>
          ) : mobileTab === 'visualize' ? (
            <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
              <OverviewContentColumn showViz={true} />
            </div>
          ) : (
            <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
              <OverviewContentColumn showViz={false} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col bg-bg">
      <ProblemPageHeader />
      <StudioSplitLayout
        problem={
          <OverviewProblemColumn
            className={cn(isMobile && 'max-h-[min(40vh,50%)] min-h-0 border-b border-edge')}
            view={view}
            onView={setView}
            canToggle={canToggle}
            boardLabel={isStatic ? 'Design' : 'Animate'}
          >
            <ProblemPanelBody briefArt="illustration" />
          </OverviewProblemColumn>
        }
        second={<OverviewContentColumn showViz={showViz} />}
      />
    </div>
  );
});

export function ProblemPageHeader() {
  const { item } = useCanvasStatic();
  const { activeTrackId, activeCategoryId, backToBrowse, setMode } = useWorkspaceNavigation();
  const isMobile = useIsMobile();
  const bookmarkPending = useBookmarkAccountPending();
  const saved = useIsBookmarked(item.id) && !bookmarkPending;
  const saveLabel = bookmarkPending ? 'Sign in to save this problem' : problemSaveLabel(saved);
  const marksOn = useFeatureFlag('problem_marks');
  const studyCanvasOn = useFeatureFlag('study_canvas');

  useDocumentTitle(pageTitle(`${item.title} · Studio`));

  useCollabSurfaceRegistration({
    surface: 'problem',
    title: item.title,
    url:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : `/learn/studio?item=${encodeURIComponent(item.id)}`,
    itemId: item.id,
    onAddToBoard: () => navigateToAppUrl(`/interview?canvas=${encodeURIComponent(item.id)}`),
    addToBoardLabel: 'Open Study Canvas',
  });

  // Subscribe so the breadcrumb re-renders when the API catalog lands.
  const derived = browseBreadcrumbForItem(item.id, useLiveCatalog());
  const trackId = activeTrackId ?? derived.track?.id ?? null;
  const categoryId = activeCategoryId ?? derived.category?.id ?? null;
  const track = trackId ? getTrackById(trackId) : undefined;
  const category = categoryId ? getCategoryById(categoryId) : undefined;
  const color = trackId ? trackColor(trackId) : null;
  const LanguageLogo = microCodingLogo(trackId ?? undefined);
  const Icon = courseIcon(category?.icon ?? track?.icon);

  return (
    <>
      <h1 className="sr-only">{item.title}</h1>
      <ProblemSurfaceBar
        onBack={trackId || categoryId ? backToBrowse : undefined}
        backTitle="Back to category"
        badge={
          LanguageLogo ? (
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden>
              <LanguageLogo className="h-6 w-6" />
            </span>
          ) : color ? (
            <HeaderBadge gradient={color} icon={<Icon strokeWidth={1.6} />} />
          ) : undefined
        }
        actions={
          <div className="flex shrink-0 items-center gap-1">
            {marksOn ? (
              <Tooltip label={saveLabel} side="bottom">
                <Btn
                  variant={saved ? 'primary' : 'ghost'}
                  size="sm"
                  icon={
                    saved ? (
                      <BookmarkCheckIcon className="h-3.5 w-3.5" />
                    ) : (
                      <BookmarkIcon className="h-3.5 w-3.5" />
                    )
                  }
                  aria-pressed={saved}
                  aria-label={saveLabel}
                  onClick={() => {
                    if (!bookmarkPending) toggleBookmark(item.id);
                  }}
                >
                  {!isMobile && (saved ? 'Saved' : 'Save')}
                </Btn>
              </Tooltip>
            ) : null}
            <ProblemTagsButton itemId={item.id} />
            <OrbitButton
              entityType="item"
              entityId={item.id}
              title={item.title}
              nucleusGlyph={() => glyphFor(item)}
            />
            <ProblemSimilarButton item={item} />
            <ScribbleExplainerButton item={item} variant="tool" />
            <ProblemGameDojoLauncher item={item} iconOnly className="shrink-0" />
            <Btn
              variant="ghost"
              size="sm"
              icon={<GraduationCapIcon className="h-3.5 w-3.5" />}
              // The phone drops the label, which left an unnamed icon button.
              aria-label="Learn"
              onClick={() => setMode('learn')}
            >
              {!isMobile && 'Learn'}
            </Btn>
            {studyCanvasOn ? (
              <Tooltip label="Your study canvas for this problem (new tab)">
                <OpenProblemCanvasLink itemId={item.id} variant="masthead" showLabel={!isMobile} />
              </Tooltip>
            ) : null}
          </div>
        }
      />
    </>
  );
}
