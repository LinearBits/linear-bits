import { useCallback, useEffect, useMemo } from 'react';
import type * as Y from 'yjs';
import type { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import { getBoardMode, type BoardModeDefinition } from './boardModeRegistry';
import { COMMENT_KINDS } from './boardSharePolicy';
import type { IdeaKind } from './ideaBoardDocument';
import { BOARD_PRESETS, hasBoardEditAccess } from './ideaBoardPresets';
import { computeBoardSaveState, EMPTY_BOARD_COPY } from './ideaBoardSurfaceParts';
import { IDEA_CATALOG, addsInterviewTool, type IdeaCatalogItem } from './ideaNodeCatalog';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { preloadNodeKinds } from './ideaNodeLoader';
import { useIdeaBoardDocument } from './useIdeaBoardDocument';
import { useLegacyToolCardMigration } from './useIdeaBoardStageEffects';
import { useBoardViewer } from './ideaBoardViewer';
import { whenIdle } from './whenIdle';

export function useIdeaBoardBoardSetup({
  propMode,
  hideInterviewTools,
  canEdit,
  showing,
  debriefBoard,
  problemCanvas,
  isolatedCanvas,
  toolRailShared,
  collab,
  notify,
}: {
  propMode: BoardModeDefinition | undefined;
  hideInterviewTools: boolean;
  canEdit: boolean;
  showing: boolean;
  debriefBoard: Y.Doc | null;
  problemCanvas: { itemId: string; doc: Y.Doc; key: string; ready: boolean } | undefined;
  isolatedCanvas: { doc: Y.Doc; key: string } | undefined;
  toolRailShared: boolean;
  collab: ReturnType<typeof useCanvasCollab>;
  notify: (message: string) => void;
}) {
  const runtime = useAppRuntime();
  const currentMode = propMode ?? getBoardMode('interview');
  const emptyBoardCopy = EMPTY_BOARD_COPY[currentMode.id];
  const viewer = useBoardViewer();
  const dockTabs = currentMode.dockTabs;
  const interviewMode = currentMode.id === 'interview';

  const catalogAllowed = useCallback(
    (item: IdeaCatalogItem) => {
      if (item.category === 'video') return false;
      if (hideInterviewTools && addsInterviewTool(item)) return false;
      if (item.action.type !== 'note' || item.action.preset.kind !== 'interview') return true;
      const panel = (item.action.preset.meta?.panel as string | undefined) ?? 'setup';
      return interviewMode && dockTabs.includes(panel);
    },
    [hideInterviewTools, dockTabs, interviewMode],
  );
  const catalogItems = useMemo(() => IDEA_CATALOG.filter(catalogAllowed), [catalogAllowed]);
  const galleryPresets = useMemo(
    () =>
      hideInterviewTools
        ? BOARD_PRESETS.filter((preset) => !preset.notes.some((note) => note.kind === 'interview'))
        : BOARD_PRESETS,
    [hideInterviewTools],
  );

  const canvasDoc = isolatedCanvas?.doc ?? problemCanvas?.doc;
  const canvasKey = isolatedCanvas?.key ?? problemCanvas?.key;
  const soloBoard = useMemo(
    () => (canvasDoc && canvasKey ? { doc: canvasDoc, key: canvasKey } : null),
    [canvasDoc, canvasKey],
  );
  const board = useIdeaBoardDocument(
    collab.self?.name || 'Teammate',
    canEdit && !showing,
    collab.self ? peerAuthorId(collab.self) : '',
    hideInterviewTools,
    debriefBoard,
    (note) =>
      viewer.role === 'guest' &&
      note.kind === 'code' &&
      (note.meta.locked === true || !viewer.policy.codeEditable),
    soloBoard,
  );
  const boardKinds = useMemo(
    () => [...new Set(board.allNotes.map((note) => note.kind))].sort().join(','),
    [board.allNotes],
  );
  useEffect(
    () => whenIdle(() => void preloadNodeKinds(boardKinds.split(',') as IdeaKind[], runtime)),
    [boardKinds, runtime],
  );

  const editAccess = hasBoardEditAccess(board);
  const commentOnly = board.guestAccess === 'comment';
  const catalogFor = useCallback(
    (item: IdeaCatalogItem) =>
      catalogAllowed(item) &&
      (!commentOnly ||
        (item.action.type === 'note' && COMMENT_KINDS.includes(item.action.preset.kind ?? 'idea'))),
    [catalogAllowed, commentOnly],
  );
  const paletteItems = useMemo(
    () => (commentOnly ? catalogItems.filter(catalogFor) : catalogItems),
    [commentOnly, catalogItems, catalogFor],
  );
  const unshared =
    collab.isCollaborating && board.isSolo && board.ready && !board.awaitingRoom && !debriefBoard;

  useLegacyToolCardMigration({
    doc: board.doc,
    ready: board.ready,
    canEdit: board.canEdit,
    notes: board.notes,
    allNotes: board.allNotes,
    debriefBoard,
    viewerRole: viewer.role,
    toolRailShared,
    isSolo: board.isSolo,
    removeItems: board.removeItems,
    notify,
  });

  const { live, saveState, offlineRetry } = computeBoardSaveState({
    status: board.status,
    awaitingRoom: board.awaitingRoom,
    isSolo: board.isSolo,
    ready: board.ready,
    persistenceError: board.persistenceError,
    unshared,
  });

  return {
    currentMode,
    emptyBoardCopy,
    viewer,
    board,
    editAccess,
    catalogFor,
    paletteItems,
    galleryPresets,
    unshared,
    live,
    saveState,
    offlineRetry,
  };
}
