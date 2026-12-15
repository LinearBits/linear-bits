import { useCallback, useMemo, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab';
import { browseMenuAnchor } from './canvasStageModel';
import type { useCanvasCommandPalette } from './hooks';
import { FIT_PADDING } from './layout/layout';

type CommandPalette = ReturnType<typeof useCanvasCommandPalette>;
type FlowViewport = { x: number; y: number; zoom: number };

interface UseCanvasStageFlowHandlersOptions {
  consoleMode: boolean;
  fitViewDuration: number;
  collab: CanvasCollabApi;
  wrapperRef: RefObject<HTMLDivElement | null>;
  focusNode: (id: string) => void;
  persistViewport: (vp: FlowViewport) => void;
  applyConsoleLayout: () => void;
  setLock: Dispatch<SetStateAction<boolean>>;
  setMenu: CommandPalette['setMenu'];
  setCmdMenu: CommandPalette['setCmdMenu'];
  openCommandMenu: CommandPalette['openCommandMenu'];
}

/**
 * Stable handlers for the React Flow instance and the memoized console chrome.
 * Stabilized for the same reason as the stage's module-scope literals — `onMove`
 * in particular fires on every pan frame, so its identity churn was the most
 * expensive of them.
 */
export function useCanvasStageFlowHandlers({
  consoleMode,
  fitViewDuration,
  collab,
  wrapperRef,
  focusNode,
  persistViewport,
  applyConsoleLayout,
  setLock,
  setMenu,
  setCmdMenu,
  openCommandMenu,
}: UseCanvasStageFlowHandlersOptions) {
  const onFlowNodeDoubleClick = useCallback(
    (_e: unknown, n: { id: string }) => {
      // Console bodies own double-click (whiteboard text, code word-select);
      // a focus pan would break the pinned grid.
      if (!consoleMode) focusNode(n.id);
    },
    [consoleMode, focusNode],
  );
  const onFlowPaneClick = useCallback(() => {
    setMenu(null);
    setCmdMenu(null);
  }, [setCmdMenu, setMenu]);
  const { isCollaborating, broadcastViewport } = collab;
  const onFlowMove = useCallback(
    (_e: unknown, vp: FlowViewport) => {
      setMenu(null);
      setCmdMenu(null);
      if (isCollaborating) broadcastViewport({ x: vp.x, y: vp.y, zoom: vp.zoom });
    },
    [isCollaborating, broadcastViewport, setCmdMenu, setMenu],
  );
  const onFlowMoveEnd = useCallback(
    (_e: unknown, vp: FlowViewport) => {
      // The console viewport is fixed — never persist a pan for it.
      if (!consoleMode) persistViewport(vp);
    },
    [consoleMode, persistViewport],
  );
  const flowFitViewOptions = useMemo(
    () => ({ padding: FIT_PADDING, maxZoom: 1.0, duration: fitViewDuration }),
    [fitViewDuration],
  );

  const stageRect = useCallback(() => wrapperRef.current?.getBoundingClientRect(), [wrapperRef]);
  const onConsoleBarBrowse = useCallback(
    (rect?: DOMRect) => {
      const anchor = browseMenuAnchor('consoleBar', rect, stageRect);
      if (anchor) openCommandMenu(anchor, 'right');
    },
    [openCommandMenu, stageRect],
  );
  const onStudioSidebarBrowse = useCallback(
    (rect?: DOMRect) => {
      const anchor = browseMenuAnchor('studioSidebar', rect, stageRect);
      if (anchor) openCommandMenu(anchor, 'left');
    },
    [openCommandMenu, stageRect],
  );
  const onStudioSidebarChange = useCallback(() => applyConsoleLayout(), [applyConsoleLayout]);
  const onToggleLock = useCallback(() => setLock((l) => !l), [setLock]);

  return {
    onFlowNodeDoubleClick,
    onFlowPaneClick,
    onFlowMove,
    onFlowMoveEnd,
    flowFitViewOptions,
    onConsoleBarBrowse,
    onStudioSidebarBrowse,
    onStudioSidebarChange,
    onToggleLock,
  };
}
