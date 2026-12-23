import { useCallback, useEffect } from 'react';
import type { Node } from '@xyflow/react';
import {
  CrosshairIcon,
  ChevronsDownUpIcon,
  Trash2Icon,
  PaletteIcon,
  MaximizeIcon,
  Maximize2Icon,
  LayoutDashboardIcon,
  LayoutGridIcon,
  LockIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PlusIcon,
  BookOpenIcon,
  SparklesIcon,
  FilmIcon,
  GitMergeIcon,
} from 'lucide-react';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { FIT_VIEW_DURATION_MS } from '../ui/canvasTokens';
import { FIT_PADDING_VIEW, type CanvasSnapRegion } from '../layout/layout';
import type { PanelNodeData } from '../nodes';
import type { MenuItem } from '../ui';

interface Menu {
  x: number;
  y: number;
  items: MenuItem[];
}

export function useCanvasStageMenus({
  wrapperRef,
  focusNode,
  fitView,
  reset,
  consoleMode = false,
  canModify = true,
  lock,
  setLock,
  setMenu,
  setNodes,
  recolorNode,
  minimizeNode,
  removeNode,
  removeNodeKeepingFlow,
  canBridge,
  toggleNodeLock,
  onCanvasSnap,
  onFillCanvas,
  openAddAssetModal,
  screenToFlowPosition,
  addProblem,
  addScene,
  addAnimation,
}: {
  wrapperRef: React.RefObject<HTMLDivElement | null>;
  focusNode: (id: string) => void;
  fitView: (options?: { padding?: number; duration?: number }) => void;
  reset: () => void;
  /**
   * Interview console: the docked grid owns geometry, so the freeform
   * Snap/Fill/Fit items are hidden (Tidy stays — the caller wires it to a
   * re-dock there).
   */
  consoleMode?: boolean;
  /**
   * False for a seat that may not edit the board (watch-only peer, read-only
   * embed): every item that moves, restyles, adds or removes a panel is
   * withheld, since the change would never sync and the next remote op undoes it.
   */
  canModify?: boolean;
  lock: boolean;
  setLock: (updater: (locked: boolean) => boolean) => void;
  setMenu: (menu: Menu | null) => void;
  setNodes: React.Dispatch<React.SetStateAction<import('../nodes').PanelFlowNode[]>>;
  recolorNode: (id: string) => void;
  minimizeNode: (id: string) => void;
  removeNode: (id: string) => void;
  /** Remove a panel and wire its feeders straight to what it fed. */
  removeNodeKeepingFlow?: (id: string) => void;
  /** Whether a panel sits in the middle of a flow (has wires in and out). */
  canBridge?: (id: string) => boolean;
  toggleNodeLock: (id: string) => void;
  onCanvasSnap: (region: CanvasSnapRegion) => void;
  onFillCanvas: () => void;
  openAddAssetModal?: (flowPosition?: { x: number; y: number }) => void;
  screenToFlowPosition?: (position: { x: number; y: number }) => { x: number; y: number };
  addProblem?: (problemId: string, flowPosition?: { x: number; y: number }) => void;
  addScene?: (sceneId: string, flowPosition?: { x: number; y: number }) => void;
  addAnimation?: (problemId: string, flowPosition?: { x: number; y: number }) => void;
}) {
  const menuPos = useCallback(
    (e: { clientX: number; clientY: number }) => {
      const r = wrapperRef.current?.getBoundingClientRect();
      return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
    },
    [wrapperRef],
  );

  const onNodeContextMenu = useCallback(
    (e: React.MouseEvent, node: Node) => {
      e.preventDefault();
      const d = node.data as PanelNodeData;
      const { x, y } = menuPos(e);
      // Snapping targets the single selected node — select the right-clicked
      // node first so the snap applies to it regardless of prior selection.
      const snapTo = (region: CanvasSnapRegion) => {
        setNodes((nds) => nds.map((n) => ({ ...n, selected: n.id === node.id })));
        onCanvasSnap(region);
      };
      const focusItem: MenuItem = {
        label: 'Focus',
        icon: <CrosshairIcon className="h-4 w-4" />,
        onClick: () => focusNode(node.id),
      };
      if (!canModify) {
        setMenu({ x, y, items: [focusItem] });
        return;
      }
      setMenu({
        x,
        y,
        items: [
          focusItem,
          ...(consoleMode
            ? []
            : [
                {
                  label: 'Snap to left half',
                  icon: <PanelLeftIcon className="h-4 w-4" />,
                  onClick: () => snapTo('left'),
                },
                {
                  label: 'Snap to right half',
                  icon: <PanelRightIcon className="h-4 w-4" />,
                  onClick: () => snapTo('right'),
                },
                {
                  label: 'Fill view',
                  icon: <Maximize2Icon className="h-4 w-4" />,
                  onClick: () => snapTo('maximize'),
                },
              ]),
          {
            label: 'Recolor',
            icon: <PaletteIcon className="h-4 w-4" />,
            onClick: () => recolorNode(node.id),
          },
          {
            label: d.collapsed ? 'Restore' : 'Minimize',
            icon: <ChevronsDownUpIcon className="h-4 w-4" />,
            onClick: () => minimizeNode(node.id),
          },
          {
            label: d.locked ? 'Unlock panel' : 'Lock panel',
            icon: <LockIcon className="h-4 w-4" />,
            onClick: () => toggleNodeLock(node.id),
          },
          ...(d.locked
            ? []
            : [
                {
                  label: 'Remove panel',
                  icon: <Trash2Icon className="h-4 w-4" />,
                  danger: true,
                  onClick: () => removeNode(node.id),
                },
                ...(removeNodeKeepingFlow && canBridge?.(node.id)
                  ? [
                      {
                        label: 'Remove, keep connections',
                        icon: <GitMergeIcon className="h-4 w-4" />,
                        danger: true,
                        onClick: () => removeNodeKeepingFlow(node.id),
                      },
                    ]
                  : []),
              ]),
        ],
      });
    },
    [
      focusNode,
      recolorNode,
      minimizeNode,
      removeNode,
      removeNodeKeepingFlow,
      canBridge,
      toggleNodeLock,
      setMenu,
      setNodes,
      onCanvasSnap,
      consoleMode,
      canModify,
      menuPos,
    ],
  );

  const onPaneContextMenu = useCallback(
    (e: React.MouseEvent | MouseEvent) => {
      e.preventDefault();
      const { x, y } = menuPos(e);
      const flowPos = screenToFlowPosition
        ? screenToFlowPosition({ x: e.clientX, y: e.clientY })
        : undefined;
      setMenu({
        x,
        y,
        items: [
          ...(canModify && openAddAssetModal
            ? [
                {
                  label: 'Add Asset (Problem, Scene, Animation…)',
                  icon: <PlusIcon className="h-4 w-4 text-accent" />,
                  onClick: () => openAddAssetModal(flowPos),
                },
              ]
            : []),
          ...(canModify && addProblem
            ? [
                {
                  label: 'Add Problem Card',
                  icon: <BookOpenIcon className="h-4 w-4" />,
                  onClick: () => addProblem('two-sum', flowPos),
                },
              ]
            : []),
          ...(canModify && addScene
            ? [
                {
                  label: 'Add Memory Palace Scene',
                  icon: <SparklesIcon className="h-4 w-4" />,
                  onClick: () => addScene('linear-search', flowPos),
                },
              ]
            : []),
          ...(canModify && addAnimation
            ? [
                {
                  label: 'Add Algorithm Animation',
                  icon: <FilmIcon className="h-4 w-4" />,
                  onClick: () => addAnimation('two-sum', flowPos),
                },
              ]
            : []),
          ...(consoleMode
            ? []
            : [
                {
                  label: 'Fit view',
                  icon: <MaximizeIcon className="h-4 w-4" />,
                  onClick: () =>
                    fitView({ padding: FIT_PADDING_VIEW, duration: FIT_VIEW_DURATION_MS }),
                },
              ]),
          ...(canModify
            ? [
                {
                  label: 'Tidy layout',
                  icon: <LayoutGridIcon className="h-4 w-4" />,
                  onClick: () => reset(),
                },
              ]
            : []),
          ...(consoleMode || !canModify
            ? []
            : [
                {
                  label: 'Fill canvas with panels',
                  icon: <LayoutDashboardIcon className="h-4 w-4" />,
                  onClick: () => onFillCanvas(),
                },
              ]),
          {
            label: lock ? 'Unlock canvas' : 'Lock canvas',
            icon: <LockIcon className="h-4 w-4" />,
            onClick: () => setLock((l) => !l),
          },
        ],
      });
    },
    [
      fitView,
      reset,
      lock,
      setLock,
      setMenu,
      onFillCanvas,
      consoleMode,
      canModify,
      menuPos,
      openAddAssetModal,
      screenToFlowPosition,
      addProblem,
      addScene,
      addAnimation,
    ],
  );

  useEffect(() => {
    if (lock) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (e.defaultPrevented || isEditableTarget(t)) return;
      // Only while the board (or nothing) has focus: a window-wide Cmd/Ctrl+A
      // stole select-all from every dialog, sidebar and reading pane on the page.
      const wrapper = wrapperRef.current;
      const onBoard =
        t === document.body ||
        (t instanceof Element &&
          wrapper != null &&
          wrapper.contains(t) &&
          !t.closest('[aria-modal="true"]'));
      if (!onBoard) return;
      if ((e.metaKey || e.ctrlKey) && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        // A hidden panel (its module is switched off) must not ride along
        // into a Delete it cannot be seen in.
        setNodes((nds) => nds.map((n) => (n.hidden ? n : { ...n, selected: true })));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lock, setNodes, wrapperRef]);

  return { onNodeContextMenu, onPaneContextMenu };
}
