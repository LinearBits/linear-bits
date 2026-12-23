import { lazy, Suspense } from 'react';
import { registerScribbleHost } from '@/lib/memory/scribbleHost';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { LearningHubCanvas } from '@/shell/prefetchFrameChunks';
import type { DataStructureMemoryHubCourseId } from '@/content/dataStructureMemoryHubSpecs';
import type { Item } from '@/content/types';
import type { HubCanvasBodyProps } from '@/surfaces/learning/learn/hub/HubCanvasContext';
import type { LessonCodeRun } from '@/content/lessons/types';
import { registerInterviewPanelBodiesLoader } from '@/core/panelNodeBodyTypes';
import type { MemoryRoomNote } from '@/surfaces/learning/learn/studio/components/typealong/memoryRoomNotes';
import {
  registerSurfaceSlots,
  type AddToBoardSlotProps,
  type CatalogItemScenePreviewSlotProps,
  type DataStructureCabinGalleryButtonSlotProps,
  type FrameCommentsBlockSlotProps,
  type InterviewTabbedPanelNodeSlotProps,
  type LandingSiteFooterSlotProps,
  type LearningHubCanvasSlotProps,
  type NativeWhiteboardSurfaceSlotProps,
  type OrbitDiscussionSlotProps,
  type ProblemPagerSlotProps,
  type ProblemSimilarButtonSlotProps,
  type ReplayContentSlotProps,
  type RichNoteDialogSlotProps,
  type TypeAlongSnippetSlotProps,
  type TypeAlongSurfaceSlotProps,
} from '@/components/shared/surfaceSlotRegistry';

const LazyAddToBoardButton = lazy(() =>
  import('@/shell/chrome/AddToBoardButton').then((m) => ({ default: m.AddToBoardButton })),
);

const LazyOrbitDiscussion = lazy(() =>
  import('@/surfaces/learning/learn/orbit/OrbitDiscussion').then((m) => ({
    default: m.OrbitDiscussion,
  })),
);

const LazyProblemPager = lazy(() =>
  import('@/surfaces/learning/learn/studio/chrome/ProblemPager').then((m) => ({
    default: m.ProblemPager,
  })),
);

const LazyCatalogItemScenePreview = lazy(() =>
  import('@/surfaces/learning/panels/problem/CatalogItemScenePreview').then((m) => ({
    default: m.CatalogItemScenePreview,
  })),
);

const LazyLandingSiteFooter = lazy(() =>
  import('@/surfaces/marketing/home/LandingSiteFooter').then((m) => ({
    default: m.LandingSiteFooter,
  })),
);

const LazyProblemSimilarButton = lazy(() =>
  import('@/surfaces/learning/learn/similar/ProblemSimilarButton').then((m) => ({
    default: m.ProblemSimilarButton,
  })),
);

const LazyDataStructureCabinGalleryButton = lazy(() =>
  import('@/surfaces/learning/learn/memory-scenes/DataStructureCabinGallery').then((m) => ({
    default: m.DataStructureCabinGalleryButton,
  })),
);

const LazyTypeAlongSurface = lazy(() =>
  import('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSurface').then((m) => ({
    default: m.TypeAlongSurface,
  })),
);

const LazyTypeAlongSnippet = lazy(() =>
  import('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet').then((m) => ({
    default: m.TypeAlongSnippet,
  })),
);

const LazyHeaderStep = lazy(() =>
  import('@/surfaces/learning/panels/PanelHeaderControls').then((m) => ({
    default: m.HeaderStep,
  })),
);

const LazyFrameCommentsBlock = lazy(() =>
  import('@/surfaces/learning/panels/shared/FrameCommentsBlock').then((m) => ({
    default: m.FrameCommentsBlock,
  })),
);

const LazyReplayContent = lazy(() =>
  import('@/surfaces/learning/panels/visualize/ReplayPanelBody').then((m) => ({
    default: m.ReplayContent,
  })),
);

const LazyNativeWhiteboardSurface = lazy(() =>
  import('@/surfaces/career/interview/board/NativeWhiteboardSurface').then((m) => ({
    default: m.NativeWhiteboardSurface,
  })),
);

const LazyRichNoteDialog = lazy(() =>
  import('@/surfaces/career/interview/board/RichNoteDialog').then((m) => ({
    default: m.RichNoteDialog,
  })),
);

const LazyInterviewTabbedPanelNode = lazy(() =>
  import('@/surfaces/career/interview/console/InterviewTabbedPanelNode').then((m) => ({
    default: m.InterviewTabbedPanelNode,
  })),
);

function AddToBoardSlot(props: AddToBoardSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyAddToBoardButton {...props} />
    </Suspense>
  );
}

function OrbitDiscussionSlot({ entityType, entityId, className }: OrbitDiscussionSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyOrbitDiscussion
        entityType={entityType}
        entityId={entityId}
        {...(className !== undefined ? { className } : {})}
      />
    </Suspense>
  );
}

function ProblemPagerSlot({ className, problemTitle }: ProblemPagerSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyProblemPager
        {...(className !== undefined ? { className } : {})}
        {...(problemTitle !== undefined ? { problemTitle } : {})}
      />
    </Suspense>
  );
}

function CatalogItemScenePreviewSlot({ item }: CatalogItemScenePreviewSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyCatalogItemScenePreview item={item as Item} />
    </Suspense>
  );
}

function LandingSiteFooterSlot(props: LandingSiteFooterSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyLandingSiteFooter {...props} />
    </Suspense>
  );
}

function ProblemSimilarButtonSlot({ item, caption, className }: ProblemSimilarButtonSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyProblemSimilarButton
        item={item as Item}
        {...(caption !== undefined ? { caption } : {})}
        {...(className !== undefined ? { className } : {})}
      />
    </Suspense>
  );
}

function DataStructureCabinGalleryButtonSlot(props: DataStructureCabinGalleryButtonSlotProps) {
  return (
    <Suspense fallback={null}>
      {props.variant === 'lesson' ? (
        <LazyDataStructureCabinGalleryButton variant="lesson" sceneId={props.sceneId} />
      ) : (
        <LazyDataStructureCabinGalleryButton
          courseId={props.courseId as DataStructureMemoryHubCourseId}
        />
      )}
    </Suspense>
  );
}

function LearningHubCanvasSlot(props: LearningHubCanvasSlotProps) {
  return (
    <Suspense fallback={null}>
      <LearningHubCanvas {...(props as HubCanvasBodyProps)} />
    </Suspense>
  );
}

function TypeAlongSurfaceSlot({
  fallback = null,
  memoryNotesOverride,
  ...rest
}: TypeAlongSurfaceSlotProps) {
  return (
    <Suspense fallback={fallback}>
      <LazyTypeAlongSurface
        {...rest}
        {...(memoryNotesOverride !== undefined
          ? { memoryNotesOverride: memoryNotesOverride as ReadonlyMap<number, MemoryRoomNote> }
          : {})}
      />
    </Suspense>
  );
}

function TypeAlongSnippetSlot({ run, ...rest }: TypeAlongSnippetSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyTypeAlongSnippet
        {...rest}
        {...(run !== undefined ? { run: run as LessonCodeRun } : {})}
      />
    </Suspense>
  );
}

function HeaderStepSlot() {
  return (
    <Suspense fallback={null}>
      <LazyHeaderStep />
    </Suspense>
  );
}

function FrameCommentsBlockSlot({ className }: FrameCommentsBlockSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyFrameCommentsBlock {...(className !== undefined ? { className } : {})} />
    </Suspense>
  );
}

function ReplayContentSlot({ columns }: ReplayContentSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyReplayContent {...(columns !== undefined ? { columns } : {})} />
    </Suspense>
  );
}

function NativeWhiteboardSurfaceSlot(props: NativeWhiteboardSurfaceSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyNativeWhiteboardSurface {...props} />
    </Suspense>
  );
}

function RichNoteDialogSlot(props: RichNoteDialogSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyRichNoteDialog {...props} />
    </Suspense>
  );
}

function InterviewTabbedPanelNodeSlot(props: InterviewTabbedPanelNodeSlotProps) {
  return (
    <Suspense fallback={null}>
      <LazyInterviewTabbedPanelNode {...props} />
    </Suspense>
  );
}

registerSurfaceSlots({
  AddToBoardButton: AddToBoardSlot,
  OrbitDiscussion: OrbitDiscussionSlot,
  ProblemPager: ProblemPagerSlot,
  CatalogItemScenePreview: CatalogItemScenePreviewSlot,
  LandingSiteFooter: LandingSiteFooterSlot,
  ProblemSimilarButton: ProblemSimilarButtonSlot,
  DataStructureCabinGalleryButton: DataStructureCabinGalleryButtonSlot,
  LearningHubCanvas: LearningHubCanvasSlot,
  TypeAlongSurface: TypeAlongSurfaceSlot,
  TypeAlongSnippet: TypeAlongSnippetSlot,
  HeaderStep: HeaderStepSlot,
  FrameCommentsBlock: FrameCommentsBlockSlot,
  ReplayContent: ReplayContentSlot,
  NativeWhiteboardSurface: NativeWhiteboardSurfaceSlot,
  RichNoteDialog: RichNoteDialogSlot,
  InterviewTabbedPanelNode: InterviewTabbedPanelNodeSlot,
});

export function registerShellSurfaceHosts(runtime: AppRuntime): void {
  registerScribbleHost(
    {
      loadRegistry: () =>
        import('@/surfaces/learning/learn/studio/notebook/scribble/scribbleExplainers'),
      loadLayout: async () => {
        await import('@/surfaces/learning/learn/studio/notebook/scribble/scribble-explainer.css');
        return import('@/surfaces/learning/learn/studio/notebook/scribble/ScribbleStepLayout');
      },
    },
    runtime,
  );

  registerInterviewPanelBodiesLoader(
    () =>
      import('@/surfaces/career/interview/interviewPanelBodies').then(
        (m) => m.INTERVIEW_PANEL_BODIES,
      ),
    runtime,
  );
}
