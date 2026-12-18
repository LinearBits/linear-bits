import {
  useRef,
  type Dispatch,
  type MutableRefObject,
  type RefObject,
  type SetStateAction,
} from 'react';
import type { BoardModeId } from './boardModeRegistry';
import type { IdeaMenuTarget } from './IdeaBoardContextMenu';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point } from './ideaBoardGeometry';
import {
  FAR_ZOOM,
  GRID,
  hitSectionsOf,
  MAX_ZOOM,
  MIN_ZOOM,
  type Viewport,
} from './ideaBoardSurfaceModel';
import { useBoardFullWindow } from './useBoardFullWindow';
import { useIdeaBoardCamera, type BoardCamera } from './useIdeaBoardCamera';
import type { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { useIdeaBoardDragSnap } from './useIdeaBoardDragSnap';
import type { useIdeaBoardGestureState } from './useIdeaBoardGestures';
import {
  useIdeaBoardCardLink,
  useIdeaBoardShareLink,
  type PendingToolRequest,
} from './useIdeaBoardIntake';
import { useIdeaBoardViewportFit } from './useIdeaBoardViewportFit';

export function useIdeaBoardCameraSystem({
  active,
  board,
  boardRef,
  notesById,
  currentModeId,
  studyCanvas,
  stageRef,
  stageSize,
  viewportRef,
  setViewport,
  reducedMotion,
  snapEnabled,
  presentingRef,
  cancelShowMotionRef,
  pendingToolRef,
  followingRef,
  runActiveId,
  geomRef,
  gestureRef,
  selectedRef,
  multiRef,
  centerWorld,
  notify,
  selectNotes,
  selectedNoteIds,
  abortGesture,
  setSelectedId,
  setMulti,
  setMultiSections,
  setSelectedLink,
  setInlineEditId,
  setRenamingId,
  setPendingSource,
  setMenu,
}: {
  active: boolean;
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  notesById: ReadonlyMap<string, IdeaNote>;
  currentModeId: BoardModeId;
  studyCanvas: boolean;
  stageRef: RefObject<HTMLDivElement | null>;
  stageSize: { width: number; height: number };
  viewportRef: MutableRefObject<Viewport>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  reducedMotion: boolean;
  snapEnabled: boolean;
  presentingRef: MutableRefObject<boolean>;
  cancelShowMotionRef: MutableRefObject<() => void>;
  pendingToolRef: MutableRefObject<PendingToolRequest | null>;
  followingRef: MutableRefObject<boolean>;
  runActiveId: string | null;
  geomRef: ReturnType<typeof useIdeaBoardDerivedGeometry>['geomRef'];
  gestureRef: ReturnType<typeof useIdeaBoardGestureState>['gestureRef'];
  selectedRef: MutableRefObject<{ id: string; kind: 'note' | 'section' } | null>;
  multiRef: MutableRefObject<string[]>;
  centerWorld: () => Point;
  notify: (message: string) => void;
  selectNotes: (ids: string[]) => void;
  selectedNoteIds: () => string[];
  abortGesture: () => void;
  setSelectedId: Dispatch<SetStateAction<{ id: string; kind: 'note' | 'section' } | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  setInlineEditId: Dispatch<SetStateAction<string | null>>;
  setRenamingId: Dispatch<SetStateAction<string | null>>;
  setPendingSource: Dispatch<SetStateAction<string | null>>;
  setMenu: Dispatch<
    SetStateAction<{ position: { x: number; y: number }; target: IdeaMenuTarget } | null>
  >;
}) {
  const cameraRef = useRef<BoardCamera | null>(null);
  const { reveal, revealRef, fit, fitRef, fitOpeningRef, stepPage, zoomTo } =
    useIdeaBoardViewportFit({
      active,
      board,
      boardRef,
      currentModeId,
      hasProblemCanvas: studyCanvas,
      stageRef,
      stageSize,
      viewportRef,
      setViewport,
      cameraRef,
      presentingRef,
      pendingToolRef,
      followingRef,
      runActiveId,
      setSelectedId,
      setMulti,
      setMultiSections,
      setSelectedLink,
      setInlineEditId,
      setRenamingId,
      setPendingSource,
      setMenu,
    });

  useIdeaBoardCardLink({
    active,
    ready: board.ready,
    notesById,
    board,
    selectNotes,
    reveal,
    notify,
  });

  const { pendingShare, acceptShare, dismissShare } = useIdeaBoardShareLink({
    active,
    ready: board.ready,
    canEdit: board.canEdit,
    boardRef,
    centerWorld,
    notify,
    fit,
  });

  const camera = useIdeaBoardCamera({
    stageRef,
    viewportRef,
    setViewport,
    minZoom: MIN_ZOOM,
    maxZoom: MAX_ZOOM,
    farZoom: FAR_ZOOM,
    enabled: active,
    reducedMotion,
    isPresenting: () => presentingRef.current,
    contentRects: () => [
      ...geomRef.current.shownRects.values(),
      ...hitSectionsOf(boardRef.current.sections),
    ],
    selectionRects: () => {
      const picked = selectedRef.current;
      if (picked?.kind === 'section')
        return hitSectionsOf(boardRef.current.sections).filter((item) => item.id === picked.id);
      return selectedNoteIds().flatMap((id) => geomRef.current.shownRects.get(id) ?? []);
    },
    rectOfElement: (element) => {
      const noteId = element.getAttribute('data-note-id');
      if (noteId) return geomRef.current.shownRects.get(noteId) ?? null;
      const sectionId = element.getAttribute('data-section-id');
      return hitSectionsOf(boardRef.current.sections).find((item) => item.id === sectionId) ?? null;
    },
    onUserCamera: () => cancelShowMotionRef.current(),
    abortGesture,
  });
  cameraRef.current = camera;

  const fullWindow = useBoardFullWindow({
    enabled: active,
    canExitOnEscape: () =>
      !presentingRef.current &&
      !gestureRef.current &&
      !selectedRef.current &&
      !multiRef.current.length,
  });

  const dragSnap = useIdeaBoardDragSnap({
    rects: () => geomRef.current.shownRects,
    sections: () => hitSectionsOf(boardRef.current.sections),
    zoom: () => viewportRef.current.zoom,
    grid: () => (snapEnabled ? GRID : null),
  });

  return {
    reveal,
    revealRef,
    fit,
    fitRef,
    fitOpeningRef,
    stepPage,
    zoomTo,
    pendingShare,
    acceptShare,
    dismissShare,
    camera,
    fullWindow,
    dragSnap,
  };
}
