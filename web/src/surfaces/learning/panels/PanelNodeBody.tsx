import { lazy, Suspense, useContext, type ReactNode } from 'react';
import { InterviewTabbedPanelNodeSlot } from '@/components/shared/surfaceSlots';
import { CanvasStaticContext, useCanvasActionsOptional } from '@/surfaces/collaboration/canvas';
import { PanelBody as PanelBodyShell } from '@/components/shared/nodeui';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { mergeCatalogItemAccess } from '@/surfaces/learning/learn/premium/practiceAccess';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { STUDIO_CHANNEL_META } from '@/shell/studioChrome';
import { useWorkspaceNavigation } from '@/store/workspace';
import { nodeIconGlyph } from '@linearbits/design/ui/typography';
import { FileQuestionIcon } from 'lucide-react';
import { PanelNodeHeader } from './PanelNodeHeader';
import { VizTransportUiProvider, useVizTransportUi } from './visualize/vizTransportUi';
import { StudioPanelIconRail } from '@/surfaces/learning/learn/studio/canvas/StudioPanelIconRail';
import { initialBuildModeFor, resolvePanelKind } from '@/core/panelAliases';
import { panelKindIcon } from '@/components/shared/nodeui/panelIcons';
import { INTERVIEW_TABBED_CHANNEL_KINDS } from './interviewPanelKinds';
import { panelTitle } from '@/core/panelRegistry';
import { panelAccessBlocksBody, practicePanelDrill, practicePanelShape } from './panelAccess';
import { preloadableLazy } from '@/shell/preloadableLazy';
import { useInterviewVisibility } from '@/surfaces/learning/learn/studio/visibility/useInterviewVisibility';

const CollabCodePanel = lazy(() =>
  import('./CollabCodePanelNode').then((module) => ({ default: module.CollabCodePanelNode })),
);
const LayoutHostFrame = lazy(() =>
  import('@/surfaces/collaboration/canvas/ui/LayoutHostFrame').then((module) => ({
    default: module.LayoutHostFrame,
  })),
);
const DeferredPanelBody = lazy(() =>
  import('./PanelBodyRouter').then((module) => ({ default: module.PanelBody })),
);
const NotesSyncBoundary = lazy(async () => {
  const { SubDocSyncProvider } =
    await import('@/surfaces/collaboration/collab/sync/SubDocSyncProvider');
  function Boundary({ children }: { children: ReactNode }) {
    return <SubDocSyncProvider kind="notes">{children}</SubDocSyncProvider>;
  }
  return { default: Boundary };
});
const CodePanelNodeBody = lazy(async () => {
  const [{ CodeStudioProvider, CodeStudioBody, CodeStudioFooter, CodeStudioToolbar }, dojo] =
    await Promise.all([
      import('@/surfaces/learning/learn/studio/CodeStudio'),
      import('@/surfaces/learning/learn/problems/ProblemRecallDojo'),
    ]);
  function CodePanel({
    headerProps,
    hideHeader,
  }: Pick<PanelNodeBodyProps, 'headerProps'> & { hideHeader: boolean }) {
    return (
      <dojo.ProblemRecallDojoProvider>
        <CodeStudioProvider>
          {!hideHeader && (
            <PanelNodeHeader
              {...headerProps}
              inlineToolbar={
                <div className="panel-inline-toolbar panel-inline-toolbar--code nodrag flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
                  <CodeStudioToolbar />
                </div>
              }
            />
          )}
          <CodeStudioBody />
          <CodeStudioFooter />
        </CodeStudioProvider>
      </dojo.ProblemRecallDojoProvider>
    );
  }
  return { default: CodePanel };
});
const WorkbenchPanelNodeBody = lazy(async () => {
  const [{ CodeStudioProvider }, dojo, workbench] = await Promise.all([
    import('@/surfaces/learning/learn/studio/CodeStudio'),
    import('@/surfaces/learning/learn/problems/ProblemRecallDojo'),
    import('./workbench/WorkbenchPanelBody'),
  ]);
  function WorkbenchPanel({
    showBigO,
    onBigOOpenChange,
  }: Pick<PanelNodeBodyProps, 'headerProps' | 'showBigO' | 'onBigOOpenChange'>) {
    return (
      <dojo.ProblemRecallDojoProvider>
        <CodeStudioProvider>
          <workbench.WorkbenchPanelBody showBigO={showBigO} onBigOOpenChange={onBigOOpenChange} />
        </CodeStudioProvider>
      </dojo.ProblemRecallDojoProvider>
    );
  }
  return { default: WorkbenchPanel };
});
const BuildPanelNodeBody = lazy(async () => {
  const [dojo, build] = await Promise.all([
    import('@/surfaces/learning/learn/problems/ProblemRecallDojo'),
    import('./problem/BuildStudioBody'),
  ]);
  function BuildPanel(props: Parameters<typeof build.BuildStudioBody>[0]) {
    return (
      <dojo.ProblemRecallDojoProvider>
        <build.BuildStudioBody {...props} />
      </dojo.ProblemRecallDojoProvider>
    );
  }
  return { default: BuildPanel };
});
const RunPanelNodeBody = preloadableLazy(async () => {
  const [dojo, run] = await Promise.all([
    import('@/surfaces/learning/learn/problems/ProblemRecallDojo'),
    import('./problem/RunStudioBody'),
  ]);
  function RunPanel(props: Parameters<typeof run.RunStudioBody>[0]) {
    return (
      <dojo.ProblemRecallDojoProvider>
        <run.RunStudioBody {...props} />
      </dojo.ProblemRecallDojoProvider>
    );
  }
  return RunPanel;
});
export const preloadRunPanel = RunPanelNodeBody.preload;
const OverviewPanelNodeBody = lazy(async () => {
  const [dojo, overview] = await Promise.all([
    import('@/surfaces/learning/learn/problems/ProblemRecallDojo'),
    import('./problem/studioCanvasBodies'),
  ]);
  function OverviewPanel() {
    return (
      <dojo.ProblemRecallDojoProvider>
        <overview.OverviewCanvasBody />
      </dojo.ProblemRecallDojoProvider>
    );
  }
  return { default: OverviewPanel };
});
// Lazy for chunk shape, not just deferral: a static import here merges
// VizPanelBody — a member of DEFERRED_LEARN_PANEL_BODIES — into this chunk,
// which collapses the whole deferred learnPanelBodies set into it.
const VizPanelBody = lazy(() =>
  import('./visualize/VizPanelBody').then((module) => ({ default: module.VizPanelBody })),
);
// Design Board is a composite surface, not the default first panel — keep it,
// and the VizPanelBody it statically imports, out of the always-loaded
// registerPanelNode chunk.
const DesignBoardCanvasBody = lazy(() =>
  import('./problem/DesignBoardBody').then((module) => ({
    default: module.DesignBoardCanvasBody,
  })),
);
const ProblemCardNodeBody = lazy(() =>
  import('./problem/ProblemCardNodeBody').then((module) => ({
    default: module.ProblemCardNodeBody,
  })),
);
const SceneCardNodeBody = lazy(() =>
  import('./scene/SceneCardNodeBody').then((module) => ({
    default: module.SceneCardNodeBody,
  })),
);
const AnimationCardNodeBody = lazy(() =>
  import('./animation/AnimationCardNodeBody').then((module) => ({
    default: module.AnimationCardNodeBody,
  })),
);
const ArticleCardNodeBody = lazy(() =>
  import('./article/ArticleCardNodeBody').then((module) => ({
    default: module.ArticleCardNodeBody,
  })),
);

function VizPanelShell({
  headerProps,
  headerDensity,
  hideHeader,
  collapsed,
  vizCanvas,
  flushBody,
  boardCanvas,
  narrowBody,
  showBigO,
  onBigOOpenChange,
  snapFill,
}: {
  headerProps: PanelNodeBodyProps['headerProps'];
  headerDensity: PanelNodeBodyProps['headerDensity'];
  hideHeader: boolean;
  collapsed: boolean;
  vizCanvas: boolean;
  flushBody: boolean;
  boardCanvas: boolean;
  narrowBody: boolean;
  showBigO: boolean;
  onBigOOpenChange: (open: boolean) => void;
  snapFill: boolean;
}) {
  const transportUi = useVizTransportUi();

  return (
    <div
      className="group/viz relative flex min-h-0 flex-1 flex-col"
      onMouseLeave={() => transportUi?.releaseIfIdle()}
    >
      {!hideHeader && <PanelNodeHeader {...headerProps} />}

      {!collapsed && (
        <PanelBodyShell
          density={headerDensity}
          fill={!vizCanvas || snapFill}
          flush={flushBody || boardCanvas || snapFill}
          narrow={narrowBody}
        >
          <Suspense fallback={null}>
            <VizPanelBody
              nodeId={headerProps.id}
              showBigO={showBigO}
              onBigOOpenChange={onBigOOpenChange}
            />
          </Suspense>
        </PanelBodyShell>
      )}
    </div>
  );
}

const MISSING_ITEM_ACCESS: CatalogItemAccessState = { state: 'locked', reason: 'plan' };

export function PanelNodeBody(props: PanelNodeBodyProps) {
  const itemId = useContext(CanvasStaticContext)?.item.id ?? '';
  const inheritedAccess = useContext(PracticeAccessContext);
  const keyedAccess = useCatalogItemAccess(itemId);
  const access = itemId
    ? mergeCatalogItemAccess(inheritedAccess, keyedAccess)
    : MISSING_ITEM_ACCESS;
  return (
    <PracticeAccessContext.Provider value={access}>
      <PanelNodeBodyResolved {...props} access={access} />
    </PracticeAccessContext.Provider>
  );
}

function PanelNodeBodyResolved({
  data,
  headerProps,
  headerDensity,
  flushBody,
  vizCanvas,
  boardCanvas,
  narrowBody,
  bodyCap,
  showBigO,
  onBigOOpenChange,
  collapsed,
  layoutHostMode,
  access,
}: PanelNodeBodyProps & { access: CatalogItemAccessState }) {
  const hideHeader = !!data.hideHeader;
  const { mode } = useWorkspaceNavigation();
  const actions = useCanvasActionsOptional();
  const learnStudio = mode === 'learn';
  const interviewVisibility = useInterviewVisibility(
    resolvePanelKind(data.kind) || data.kind || '',
  );

  if (collapsed) {
    if (learnStudio && actions?.toggleCollapsePanel) {
      const kind = data.kind ?? '';
      // The panel's OWN name first. `STUDIO_CHANNEL_META` is the interview
      // console's channel vocabulary and disagrees with the learn studio's panel
      // titles, so collapsing a panel renamed it (Progress → "MASTERY",
      // Reference → "Pattern").
      const label =
        (typeof data.title === 'string' && data.title ? data.title : '') ||
        panelTitle(kind, STUDIO_CHANNEL_META[kind] ?? (kind || 'Panel'));
      const orientation = data.flowAxis === 'TB' ? 'horizontal' : 'vertical';
      return (
        <StudioPanelIconRail
          label={label}
          icon={panelKindIcon(kind) ?? <FileQuestionIcon className={nodeIconGlyph} />}
          orientation={orientation}
          onExpand={() => actions.toggleCollapsePanel?.(headerProps.id)}
        />
      );
    }
    return hideHeader ? null : <PanelNodeHeader {...headerProps} />;
  }

  // Saved boards and direct panel links can mount without CatalogItemGate.
  // Resolve access here before any panel body or lazy chunk is rendered.
  const panelDrill = practicePanelDrill(data.kind);
  if (panelAccessBlocksBody(access, data.kind, layoutHostMode)) {
    return (
      <>
        {!hideHeader && <PanelNodeHeader {...headerProps} />}
        <PanelBodyShell density={headerDensity} narrow={narrowBody}>
          {access.state === 'locked' ? (
            <LockedDrillStage
              drill={panelDrill ?? 'Content'}
              shape={practicePanelShape(data.kind)}
              className="flex min-h-[12rem]"
            />
          ) : (
            <div
              className="min-h-[3rem] flex-1 rounded-lg bg-panel2/20"
              data-testid="catalog-panel-resolving"
              aria-hidden
            />
          )}
        </PanelBodyShell>
      </>
    );
  }

  if (layoutHostMode) {
    return (
      <>
        {!hideHeader && <PanelNodeHeader {...headerProps} />}
        <Suspense fallback={null}>
          <LayoutHostFrame
            hostId={headerProps.id}
            {...(data.layoutSlots !== undefined ? { slots: data.layoutSlots } : {})}
          />
        </Suspense>
      </>
    );
  }

  const kind = resolvePanelKind(data.kind) || data.kind || '';
  const isViz = kind === 'viz';
  // Only the legacy Code Studio shell (code/scratch). Build / Structure / Recall
  // resolve to BuildStudioBody below — do not swallow them here.
  const isCode = kind === 'code' || kind === 'scratch';
  const isCollabCode = kind === 'collab-code';
  const isWorkbench = kind === 'workbench';
  const interviewChannel =
    (data.kind && INTERVIEW_TABBED_CHANNEL_KINDS.has(data.kind) && data.kind) ||
    (INTERVIEW_TABBED_CHANNEL_KINDS.has(kind) ? kind : '');

  // The studio surfaces below never reach PanelBody, which is where the interview
  // rule runs for every other panel. A candidate kept from solutions still gets
  // the workbench's problem prompt, and nothing built on the reference solution.
  if (
    interviewVisibility === 'hidden' &&
    (isWorkbench || isCode || kind === 'build' || kind === 'run' || kind === 'overview')
  ) {
    return (
      <>
        {!hideHeader && <PanelNodeHeader {...headerProps} />}
        <PanelBodyShell density={headerDensity} narrow={narrowBody}>
          {isWorkbench ? (
            <Suspense fallback={null}>
              <DeferredPanelBody kind="problem" />
            </Suspense>
          ) : null}
        </PanelBodyShell>
      </>
    );
  }

  if (isWorkbench) {
    return (
      <Suspense fallback={<PanelNodeHeader {...headerProps} />}>
        <WorkbenchPanelNodeBody
          headerProps={headerProps}
          showBigO={showBigO}
          onBigOOpenChange={onBigOOpenChange}
        />
      </Suspense>
    );
  }

  if (isCode) {
    return (
      <Suspense fallback={hideHeader ? null : <PanelNodeHeader {...headerProps} />}>
        <CodePanelNodeBody headerProps={headerProps} hideHeader={hideHeader} />
      </Suspense>
    );
  }

  if (isCollabCode) {
    return (
      <Suspense fallback={null}>
        <CollabCodePanel headerProps={headerProps} />
      </Suspense>
    );
  }

  if (kind === 'problem-card') {
    return (
      <Suspense fallback={<PanelNodeHeader {...headerProps} />}>
        <ProblemCardNodeBody id={headerProps.id} data={data} headerProps={headerProps} />
      </Suspense>
    );
  }

  if (kind === 'scene-card') {
    return (
      <Suspense fallback={<PanelNodeHeader {...headerProps} />}>
        <SceneCardNodeBody id={headerProps.id} data={data} headerProps={headerProps} />
      </Suspense>
    );
  }

  if (kind === 'animation-card') {
    return (
      <Suspense fallback={<PanelNodeHeader {...headerProps} />}>
        <AnimationCardNodeBody id={headerProps.id} data={data} headerProps={headerProps} />
      </Suspense>
    );
  }

  if (kind === 'article-card') {
    return (
      <Suspense fallback={<PanelNodeHeader {...headerProps} />}>
        <ArticleCardNodeBody id={headerProps.id} data={data} headerProps={headerProps} />
      </Suspense>
    );
  }

  if (interviewChannel) {
    return (
      <InterviewTabbedPanelNodeSlot
        channelKind={interviewChannel}
        headerProps={headerProps}
        headerDensity={headerDensity}
        narrowBody={narrowBody}
        renderHeader={(hp, inlineToolbar) => (
          <PanelNodeHeader {...hp} {...(inlineToolbar !== undefined ? { inlineToolbar } : {})} />
        )}
        renderBody={(kind) => (
          <Suspense fallback={null}>
            <DeferredPanelBody kind={kind} />
          </Suspense>
        )}
      />
    );
  }

  // Learning Studio composite surfaces. Dispatched here (not via PanelBodyRouter)
  // to avoid an import cycle with PanelBody / CodeStudio stage bodies.
  // Each wraps its own CodeStudioProvider, so they stand alone as canvas nodes.

  // build (⊃ assemble / reassemble / recall) and run (⊃ typing / practice) are
  // drills. The item gate above keeps their lazy chunks out of locked views.
  if (practicePanelDrill(kind)) {
    const buildMode = data.initialBuildMode ?? initialBuildModeFor(data.kind);
    return (
      <Suspense fallback={hideHeader ? null : <PanelNodeHeader {...headerProps} />}>
        {kind === 'build' ? (
          <BuildPanelNodeBody
            headerProps={headerProps}
            hideHeader={hideHeader}
            headerDensity={headerDensity}
            narrowBody={narrowBody}
            {...(buildMode ? { initialBuildMode: buildMode } : {})}
          />
        ) : (
          <RunPanelNodeBody
            headerProps={headerProps}
            hideHeader={hideHeader}
            headerDensity={headerDensity}
            narrowBody={narrowBody}
          />
        )}
      </Suspense>
    );
  }

  if (data.kind === 'design-board') {
    return (
      <Suspense fallback={null}>
        <DesignBoardCanvasBody
          headerProps={headerProps}
          hideHeader={hideHeader}
          headerDensity={headerDensity}
          narrowBody={narrowBody}
        />
      </Suspense>
    );
  }

  if (data.kind === 'overview') {
    return (
      <>
        {!hideHeader && <PanelNodeHeader {...headerProps} />}
        <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
          <Suspense fallback={null}>
            <OverviewPanelNodeBody />
          </Suspense>
        </PanelBodyShell>
      </>
    );
  }

  if (isViz) {
    return (
      <VizTransportUiProvider>
        <VizPanelShell
          headerProps={headerProps}
          headerDensity={headerDensity}
          hideHeader={hideHeader}
          collapsed={collapsed}
          vizCanvas={vizCanvas}
          flushBody={flushBody}
          boardCanvas={boardCanvas}
          narrowBody={narrowBody}
          showBigO={showBigO}
          onBigOOpenChange={onBigOOpenChange}
          snapFill={!!data.snapFill}
        />
      </VizTransportUiProvider>
    );
  }

  const body = (
    <>
      {!hideHeader && <PanelNodeHeader {...headerProps} />}

      {!collapsed && (
        <PanelBodyShell
          density={headerDensity}
          fill={!!data.snapFill}
          flush={flushBody || boardCanvas || !!data.snapFill}
          narrow={narrowBody}
          {...(bodyCap ? { style: { maxWidth: bodyCap } } : {})}
        >
          <Suspense fallback={null}>
            <DeferredPanelBody kind={kind || data.kind} />
          </Suspense>
        </PanelBodyShell>
      )}
    </>
  );

  if (data.kind === 'notes') {
    return (
      <Suspense fallback={hideHeader ? null : <PanelNodeHeader {...headerProps} />}>
        <NotesSyncBoundary>{body}</NotesSyncBoundary>
      </Suspense>
    );
  }

  return body;
}
