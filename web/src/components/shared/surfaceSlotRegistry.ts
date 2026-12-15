import type { ComponentType, ReactNode } from 'react';
import type {
  HeaderDensity,
  PanelNodeBodyProps,
  PanelNodeHeaderProps,
} from '@/core/panelNodeBodyTypes';
import type { DataStructureTopicSceneId } from '@/lib/memory/palaceMemorySceneAssets';
import type { IdeaBoardEntityRef } from '@/lib/navigation/ideaBoardInbox';
import type { OrbitEntityType } from '@/lib/orbit/reactions';
import type { WhiteboardPayload } from '@/lib/session/subdocProtocol';

export interface AddToBoardSlotProps {
  readonly entity: IdeaBoardEntityRef;
  readonly className?: string | undefined;
  readonly label?: string | undefined;
  readonly compact?: boolean | undefined;
}

export interface OrbitDiscussionSlotProps {
  readonly entityType: OrbitEntityType;
  readonly entityId: string;
  readonly className?: string | undefined;
}

export interface ProblemPagerSlotProps {
  readonly className?: string | undefined;
  readonly problemTitle?: string | undefined;
}

export interface CatalogItemScenePreviewSlotProps {
  readonly item: unknown;
}

export interface LandingSiteFooterSlotProps {
  readonly onOpenLearn: () => void;
  readonly learnHref?: string;
  readonly onOpenPlans: () => void;
  readonly onOpenPricing?: () => void;
  readonly onOpenAbout: () => void;
  readonly onOpenCanvas: () => void;
  readonly onNavigate?: (url: string) => void;
  readonly onOpenMindMaps?: () => void;
  readonly onOpenCourseMap?: () => void;
  readonly onOpenDojo?: () => void;
  readonly onOpenExperiment?: (section: string) => void;
  readonly codeStudioHref?: string;
  readonly onOpenCodeStudio?: () => void;
  readonly onOpenReviewDeck?: () => void;
  readonly onOpenBigOCity?: () => void;
  readonly onOpenPatternVerse?: () => void;
  readonly onOpenMemoryRooms?: () => void;
  readonly onOpenMemoryAlphabet?: () => void;
  readonly onOpenSceneBook?: () => void;
  readonly onOpenCertifications?: () => void;
  readonly onOpenProblems?: () => void;
  readonly onOpenJobs?: () => void;
  readonly showLearn?: boolean;
  readonly showPlans?: boolean;
  readonly showInterview?: boolean;
  readonly showSectionJumps?: boolean;
}

/** The masthead chip that opens a problem's memory room (Memory Language suite). */
export interface ProblemMemoryRoomButtonSlotProps {
  readonly itemId: string;
  readonly label: string;
  readonly pluginId?: string | undefined;
  readonly courseId?: string | undefined;
  readonly difficulty?: string | undefined;
  readonly tags?: readonly string[] | undefined;
  readonly className?: string;
}

export interface ProblemSimilarButtonSlotProps {
  readonly item: unknown;
  readonly caption?: string;
  readonly className?: string;
}

export type DataStructureCabinGalleryButtonSlotProps =
  | {
      readonly courseId: string;
      readonly sceneId?: never;
      readonly variant?: 'gallery';
    }
  | {
      readonly courseId?: never;
      readonly sceneId: DataStructureTopicSceneId;
      readonly variant: 'lesson';
    };

export interface LearningHubCanvasSlotProps {
  readonly plugin: unknown;
  readonly item: unknown;
  readonly inputId: string;
  readonly setInputId: (id: string) => void;
  readonly customInput: unknown;
  readonly setCustomInput: (v: unknown) => void;
  readonly frames: unknown[];
  readonly player: unknown;
  readonly frame: unknown;
  readonly pluginLoading: boolean;
  readonly runtimeError: string | null;
  readonly problemFocused: boolean;
  readonly backToBrowse: () => void;
}

export interface TypeAlongSurfaceSlotProps {
  readonly sessionId: string;
  readonly onNext?: (() => void) | undefined;
  readonly nextLabel?: string | undefined;
  readonly showSummary?: boolean;
  readonly fitContent?: boolean;
  readonly embed?: boolean;
  readonly className?: string;
  readonly memoryNotesOverride?: ReadonlyMap<number, unknown> | undefined;
  readonly lineNumbers?: boolean | undefined;
  readonly fallback?: ReactNode;
}

export interface TypeAlongSnippetSlotProps {
  readonly code: string;
  readonly lang?: string;
  readonly itemId?: string;
  readonly curriculumItemId?: string;
  readonly langIdx?: number;
  readonly showSummary?: boolean;
  readonly fill?: boolean;
  readonly runLauncher?: boolean;
  readonly run?: unknown;
  readonly onOpenRunPage?: () => void;
  readonly dock?: ReactNode;
  readonly languageSelect?: boolean;
  readonly codeShape?: boolean;
  readonly enlargeable?: boolean;
  readonly saveProgress?: boolean;
  readonly lineNumbers?: boolean | undefined;
  readonly onLineNumbersChange?: ((enabled: boolean) => void) | undefined;
  readonly className?: string;
}

export interface FrameCommentsBlockSlotProps {
  readonly className?: string;
}

export interface ReplayContentSlotProps {
  readonly columns?: 1 | 2;
}

interface NativeWhiteboardCollaboratorPointer {
  username?: string;
  pointer?: { x: number; y: number; tool: 'pointer' };
}

export interface NativeWhiteboardSurfaceSlotProps {
  readonly className?: string;
  readonly dark?: boolean;
  readonly readOnly?: boolean;
  readonly isCollaborating?: boolean;
  readonly initialData?: WhiteboardPayload | Partial<WhiteboardPayload>;
  readonly remoteRev?: number;
  readonly applyRemoteViewport?: boolean;
  readonly collaborators?: Map<string, NativeWhiteboardCollaboratorPointer>;
  readonly currentUserName?: string | undefined;
  readonly onChange?: (payload: WhiteboardPayload) => void;
  readonly onPointerUpdate?: (payload: {
    readonly pointer: { readonly x: number; readonly y: number };
    readonly button: 'up' | 'down';
  }) => void;
  readonly flushOnUnmount?: boolean;
}

export interface RichNoteDialogSlotProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description: string;
  readonly readOnly?: boolean;
  readonly value: string;
  readonly onChange: (json: string, baseJson?: string) => void;
}

export interface InterviewTabbedPanelNodeSlotProps {
  readonly channelKind: string;
  readonly headerProps: PanelNodeBodyProps['headerProps'];
  readonly headerDensity: HeaderDensity;
  readonly narrowBody: boolean;
  readonly renderHeader: (
    headerProps: PanelNodeHeaderProps,
    inlineToolbar?: ReactNode,
  ) => ReactNode;
  readonly renderBody: (kind: string) => ReactNode;
}

export interface ShellSurfaceSlots {
  AddToBoardButton: ComponentType<AddToBoardSlotProps> | null;
  OrbitDiscussion: ComponentType<OrbitDiscussionSlotProps> | null;
  ProblemPager: ComponentType<ProblemPagerSlotProps> | null;
  CatalogItemScenePreview: ComponentType<CatalogItemScenePreviewSlotProps> | null;
  LandingSiteFooter: ComponentType<LandingSiteFooterSlotProps> | null;
  ProblemSimilarButton: ComponentType<ProblemSimilarButtonSlotProps> | null;
  ProblemMemoryRoomButton: ComponentType<ProblemMemoryRoomButtonSlotProps> | null;
  DataStructureCabinGalleryButton: ComponentType<DataStructureCabinGalleryButtonSlotProps> | null;
  LearningHubCanvas: ComponentType<LearningHubCanvasSlotProps> | null;
  TypeAlongSurface: ComponentType<TypeAlongSurfaceSlotProps> | null;
  TypeAlongSnippet: ComponentType<TypeAlongSnippetSlotProps> | null;
  HeaderStep: ComponentType | null;
  FrameCommentsBlock: ComponentType<FrameCommentsBlockSlotProps> | null;
  ReplayContent: ComponentType<ReplayContentSlotProps> | null;
  NativeWhiteboardSurface: ComponentType<NativeWhiteboardSurfaceSlotProps> | null;
  RichNoteDialog: ComponentType<RichNoteDialogSlotProps> | null;
  InterviewTabbedPanelNode: ComponentType<InterviewTabbedPanelNodeSlotProps> | null;
}

/**
 * The shell's implementations of the shared surface slots. A leaf, so the boot
 * graph that registers them never loads the slot components' fallbacks.
 */
export const surfaceSlots: ShellSurfaceSlots = {
  AddToBoardButton: null,
  OrbitDiscussion: null,
  ProblemPager: null,
  CatalogItemScenePreview: null,
  LandingSiteFooter: null,
  ProblemSimilarButton: null,
  ProblemMemoryRoomButton: null,
  DataStructureCabinGalleryButton: null,
  LearningHubCanvas: null,
  TypeAlongSurface: null,
  TypeAlongSnippet: null,
  HeaderStep: null,
  FrameCommentsBlock: null,
  ReplayContent: null,
  NativeWhiteboardSurface: null,
  RichNoteDialog: null,
  InterviewTabbedPanelNode: null,
};

/** Called once by the host shell at startup to wire platform chrome into shared module slots. */
export function registerSurfaceSlots(impl: Partial<ShellSurfaceSlots>): void {
  if (impl.AddToBoardButton !== undefined) surfaceSlots.AddToBoardButton = impl.AddToBoardButton;
  if (impl.OrbitDiscussion !== undefined) surfaceSlots.OrbitDiscussion = impl.OrbitDiscussion;
  if (impl.ProblemPager !== undefined) surfaceSlots.ProblemPager = impl.ProblemPager;
  if (impl.CatalogItemScenePreview !== undefined) {
    surfaceSlots.CatalogItemScenePreview = impl.CatalogItemScenePreview;
  }
  if (impl.LandingSiteFooter !== undefined) {
    surfaceSlots.LandingSiteFooter = impl.LandingSiteFooter;
  }
  if (impl.ProblemSimilarButton !== undefined) {
    surfaceSlots.ProblemSimilarButton = impl.ProblemSimilarButton;
  }
  if (impl.ProblemMemoryRoomButton !== undefined) {
    surfaceSlots.ProblemMemoryRoomButton = impl.ProblemMemoryRoomButton;
  }
  if (impl.DataStructureCabinGalleryButton !== undefined) {
    surfaceSlots.DataStructureCabinGalleryButton = impl.DataStructureCabinGalleryButton;
  }
  if (impl.LearningHubCanvas !== undefined) {
    surfaceSlots.LearningHubCanvas = impl.LearningHubCanvas;
  }
  if (impl.TypeAlongSurface !== undefined) surfaceSlots.TypeAlongSurface = impl.TypeAlongSurface;
  if (impl.TypeAlongSnippet !== undefined) surfaceSlots.TypeAlongSnippet = impl.TypeAlongSnippet;
  if (impl.HeaderStep !== undefined) surfaceSlots.HeaderStep = impl.HeaderStep;
  if (impl.FrameCommentsBlock !== undefined) {
    surfaceSlots.FrameCommentsBlock = impl.FrameCommentsBlock;
  }
  if (impl.ReplayContent !== undefined) surfaceSlots.ReplayContent = impl.ReplayContent;
  if (impl.NativeWhiteboardSurface !== undefined) {
    surfaceSlots.NativeWhiteboardSurface = impl.NativeWhiteboardSurface;
  }
  if (impl.RichNoteDialog !== undefined) surfaceSlots.RichNoteDialog = impl.RichNoteDialog;
  if (impl.InterviewTabbedPanelNode !== undefined) {
    surfaceSlots.InterviewTabbedPanelNode = impl.InterviewTabbedPanelNode;
  }
}
