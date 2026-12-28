import { lazy, Suspense, type ComponentProps } from 'react';
import { ArrowLeftIcon, HomeIcon } from 'lucide-react';
import type { Frame, Player, ProblemPlugin } from '@/core';
import type { Item } from '@/content';
import { CatalogItemGate } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LearningStudio } from '@/surfaces/learning/learn/studio/LearningStudio';
import {
  resolveWorkspaceFallbackTarget,
  resolveWorkspaceSurface,
  type ModeRouterInput,
} from './surface';
import {
  RuntimeErrorFallback,
  WorkspaceLoadingFallback,
  WorkspaceUnavailableFallback,
} from './RuntimeErrorFallback';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

const ProblemPage = lazy(() =>
  import('@/surfaces/learning/panels/problem/ProblemPage').then((m) => ({
    default: m.ProblemPage,
  })),
);
const CanvasStage = lazy(async () => {
  const [{ CanvasStage: Stage }, { ensurePanelNodeRegistered }] = await Promise.all([
    import('@/surfaces/collaboration/canvas/CanvasStage'),
    import('@/surfaces/learning/panels/registerPanelNode'),
  ]);
  function RegisteredCanvasStage(props: ComponentProps<typeof Stage>) {
    ensurePanelNodeRegistered(useAppRuntime());
    return <Stage {...props} />;
  }
  return { default: RegisteredCanvasStage };
});
// The collaboration board draws its own cards: no React Flow panel nodes, so
// no panel-node registry (CanvasStage registers it for the canvases that do).
const InterviewBoardStage = lazy(
  () => import('@/surfaces/career/interview/board/InterviewBoardStage'),
);

export interface ModeRouterProps extends Omit<
  ModeRouterInput,
  'ready' | 'runtimeError' | 'itemKind'
> {
  plugin: ProblemPlugin<any, any> | null | undefined;
  item: Item;
  inputId: string;
  selectInput: (id: string) => void;
  customInput: unknown;
  setCustomInput: (v: unknown) => void;
  frames: Frame<any>[];
  runtimeError: string | null;
  player: Player;
  frame: Frame<any> | undefined;
  backToBrowse: () => void;
  goHome: () => void;
}

export { resolveRuntimeErrorRecovery } from './RuntimeErrorFallback';

export function ModeRouter(props: ModeRouterProps) {
  const problemReady = !!props.plugin && !!props.frame;
  const surface = resolveWorkspaceSurface({
    ...props,
    itemKind: props.item.kind,
    ready: problemReady,
    runtimeError: !!props.runtimeError,
  });

  switch (surface) {
    // The Learning Studio is the single home for the whole learn journey: the
    // browse library (track/category boards) and the focused-problem canvas.
    case 'track-board':
    case 'category-board':
    case 'learn':
    case 'reading':
    case 'assessment':
      return renderLearningStudio(props);
    // Both problem surfaces below gate with CatalogItemGate so cold deep links
    // and canvas restores cannot bypass the catalog wall.
    case 'canvas':
      return (
        <Suspense fallback={<WorkspaceLoadingFallback title={props.item.title} />}>
          {props.problemFocused && problemReady && props.plugin ? (
            <CatalogItemGate item={props.item}>
              <CanvasStage
                plugin={props.plugin}
                item={props.item}
                inputId={props.inputId}
                setInputId={props.selectInput}
                customInput={props.customInput}
                setCustomInput={props.setCustomInput}
                baseFrames={props.frames}
                player={props.player}
              />
            </CatalogItemGate>
          ) : (
            <InterviewBoardStage />
          )}
        </Suspense>
      );
    case 'play': {
      if (!props.plugin || !props.frame) {
        return <WorkspaceLoadingFallback title={props.item.title} />;
      }
      return (
        <CatalogItemGate item={props.item}>
          <Suspense fallback={<WorkspaceLoadingFallback title={props.item.title} />}>
            <ProblemPage
              plugin={props.plugin}
              item={props.item}
              inputId={props.inputId}
              setInputId={props.selectInput}
              customInput={props.customInput}
              setCustomInput={props.setCustomInput}
              frames={props.frames}
              player={props.player}
              frame={props.frame}
            />
          </Suspense>
        </CatalogItemGate>
      );
    }
    case 'loading':
      return <WorkspaceLoadingFallback title={props.item.title} />;
    case 'error':
      return (
        <RuntimeErrorFallback
          runtimeError={props.runtimeError}
          customInput={props.customInput}
          setCustomInput={props.setCustomInput}
          inputId={props.inputId}
          selectInput={props.selectInput}
          firstInputId={props.plugin?.inputs[0]?.id}
        />
      );
    case 'empty': {
      const fallbackTarget = resolveWorkspaceFallbackTarget(props);
      const returnsToCatalog = fallbackTarget === 'catalog';
      return (
        <WorkspaceUnavailableFallback
          title={props.item.title}
          actionLabel={returnsToCatalog ? 'Back to catalog' : 'Go home'}
          actionIcon={
            returnsToCatalog ? (
              <ArrowLeftIcon className="h-3.5 w-3.5" />
            ) : (
              <HomeIcon className="h-3.5 w-3.5" />
            )
          }
          onAction={returnsToCatalog ? props.backToBrowse : props.goHome}
        />
      );
    }
  }
  return unreachableSurface(surface);
}

function renderLearningStudio(props: ModeRouterProps) {
  return (
    <LearningStudio
      plugin={props.plugin}
      item={props.item}
      inputId={props.inputId}
      setInputId={props.selectInput}
      customInput={props.customInput}
      setCustomInput={props.setCustomInput}
      frames={props.frames}
      player={props.player}
      frame={props.frame}
      pluginLoading={props.pluginLoading}
      runtimeError={props.runtimeError}
      activeTrackId={props.activeTrackId}
      activeCategoryId={props.activeCategoryId}
      problemFocused={props.problemFocused}
      backToBrowse={props.backToBrowse}
      goHome={props.goHome}
    />
  );
}

function unreachableSurface(surface: never): never {
  throw new Error(`Unhandled workspace surface: ${surface}`);
}
