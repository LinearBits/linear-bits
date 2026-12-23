import { LayoutDashboardIcon } from 'lucide-react';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import { cn } from '@/lib/utils/cn';
import {
  surfaceSlots,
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
  type ProblemMemoryRoomButtonSlotProps,
  type ProblemSimilarButtonSlotProps,
  type ReplayContentSlotProps,
  type RichNoteDialogSlotProps,
  type TypeAlongSnippetSlotProps,
  type TypeAlongSurfaceSlotProps,
} from './surfaceSlotRegistry';

export type {
  AddToBoardSlotProps,
  CatalogItemScenePreviewSlotProps,
  DataStructureCabinGalleryButtonSlotProps,
  FrameCommentsBlockSlotProps,
  InterviewTabbedPanelNodeSlotProps,
  LandingSiteFooterSlotProps,
  LearningHubCanvasSlotProps,
  NativeWhiteboardSurfaceSlotProps,
  OrbitDiscussionSlotProps,
  ProblemPagerSlotProps,
  ProblemMemoryRoomButtonSlotProps,
  ProblemSimilarButtonSlotProps,
  ReplayContentSlotProps,
  RichNoteDialogSlotProps,
  TypeAlongSnippetSlotProps,
} from './surfaceSlotRegistry';

/** Shared "Add to board" action slot usable from any isolated module without importing `src/shell/`. */
export function AddToBoardButton(props: AddToBoardSlotProps) {
  const Impl = surfaceSlots.AddToBoardButton;
  if (Impl) return <Impl {...props} />;
  const label = props.label ?? 'Add to board';
  return (
    <button
      tabIndex={0}
      type="button"
      className={cn('send-to-board', props.className)}
      aria-label={label}
      title={label}
      onClick={() => addToIdeaBoard(props.entity)}
    >
      <LayoutDashboardIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {!props.compact ? <span>{label}</span> : null}
    </button>
  );
}

/** Shared Orbit discussion section slot usable from any isolated module without importing `src/shell/`. */
export function OrbitDiscussion(props: OrbitDiscussionSlotProps) {
  const Impl = surfaceSlots.OrbitDiscussion;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared problem/lesson pager slot for canvas chrome without importing `learn/studio`. */
export function ProblemPagerSlot(props: ProblemPagerSlotProps) {
  const Impl = surfaceSlots.ProblemPager;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared locked-problem preview slot without importing `panels/problem`. */
export function CatalogItemScenePreviewSlot(props: CatalogItemScenePreviewSlotProps) {
  const Impl = surfaceSlots.CatalogItemScenePreview;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared marketing footer slot usable from billing without importing `marketing/home`. */
export function LandingSiteFooterSlot(props: LandingSiteFooterSlotProps) {
  const Impl = surfaceSlots.LandingSiteFooter;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared similar-problems trigger slot usable from `panels` without importing `learn/similar`. */
export function ProblemSimilarButtonSlot(props: ProblemSimilarButtonSlotProps) {
  const Impl = surfaceSlots.ProblemSimilarButton;
  return Impl ? <Impl {...props} /> : null;
}

/**
 * A problem's memory-room chip, for mastheads that must not import the room
 * dialog: it lives in the Memory Language suite and is absent when that
 * suite is not mounted.
 */
export function ProblemMemoryRoomButtonSlot(props: ProblemMemoryRoomButtonSlotProps) {
  const Impl = surfaceSlots.ProblemMemoryRoomButton;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared cabin-memory gallery trigger slot usable from `learn/studio` without importing `learn/memory-scenes`. */
export function DataStructureCabinGalleryButtonSlot(
  props: DataStructureCabinGalleryButtonSlotProps,
) {
  const Impl = surfaceSlots.DataStructureCabinGalleryButton;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared Learning hub canvas slot usable from `learn/studio` without importing `learn/hub`. */
export function LearningHubCanvasSlot(props: LearningHubCanvasSlotProps) {
  const Impl = surfaceSlots.LearningHubCanvas;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared type-along surface slot usable from `learn/memory-room` without importing `learn/studio`. */
export function TypeAlongSurfaceSlot(props: TypeAlongSurfaceSlotProps) {
  const Impl = surfaceSlots.TypeAlongSurface;
  if (Impl) return <Impl {...props} />;
  return props.fallback ?? null;
}

/** Shared type-along snippet embed slot usable from `interview` without importing `learn/studio`. */
export function TypeAlongSnippetSlot(props: TypeAlongSnippetSlotProps) {
  const Impl = surfaceSlots.TypeAlongSnippet;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared canvas header step-transport slot without importing `panels`. */
export function HeaderStepSlot() {
  const Impl = surfaceSlots.HeaderStep;
  return Impl ? <Impl /> : null;
}

/** Shared frame-comments trigger slot without importing `panels`. */
export function FrameCommentsBlockSlot(props: FrameCommentsBlockSlotProps) {
  const Impl = surfaceSlots.FrameCommentsBlock;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared replay panel widget body slot without importing `panels`. */
export function ReplayContentSlot(props: ReplayContentSlotProps) {
  const Impl = surfaceSlots.ReplayContent;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared native whiteboard canvas slot usable from `panels` without importing `interview`. */
export function NativeWhiteboardSurfaceSlot(props: NativeWhiteboardSurfaceSlotProps) {
  const Impl = surfaceSlots.NativeWhiteboardSurface;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared rich note dialog slot usable from `panels` without importing `interview`. */
export function RichNoteDialogSlot(props: RichNoteDialogSlotProps) {
  const Impl = surfaceSlots.RichNoteDialog;
  return Impl ? <Impl {...props} /> : null;
}

/** Shared interview tabbed panel slot usable from `panels` without importing `interview`. */
export function InterviewTabbedPanelNodeSlot(props: InterviewTabbedPanelNodeSlotProps) {
  const Impl = surfaceSlots.InterviewTabbedPanelNode;
  return Impl ? <Impl {...props} /> : null;
}
