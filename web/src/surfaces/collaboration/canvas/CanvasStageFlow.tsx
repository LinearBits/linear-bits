import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ReactFlow, SelectionMode, type ColorMode, type Edge, type Node } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { EdgeOpts } from '@/lib/canvas/layoutPrefs';
import type { EdgeStyleDefaults } from '@/lib/canvas/edgeAppearance';
import { DashedConnectionLine } from './canvasFlowChrome';
import { onReactFlowError } from './canvasFlowErrors';
import { RemovableEdge } from './edges';
import { usePeerSelectionsOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  EdgeDefaultsContext,
  EdgeEditableContext,
  EdgeFocusContext,
  EdgeFocusStore,
} from './edges/edgeContext';
import { PROBLEM_BOARD_ZOOM, connectionLineType, isProblemBoard } from './layout/layout';
import { EffectNode, PanelNode } from './nodes';
import type { useCanvasStageEditing } from './useCanvasStageEditing';

type StageEditing = ReturnType<typeof useCanvasStageEditing>;

const nodeTypes: Record<string, typeof PanelNode> = {
  panel: PanelNode,
  effect: EffectNode as unknown as typeof PanelNode,
};
const edgeTypes = { removable: RemovableEdge };

// Module-scope so they keep one identity for the life of the page: React Flow
// short-circuits on prop identity, and a fresh literal per render defeated that
// on every playback frame step and every pan.
const FLOW_STYLE = { width: '100%', height: '100%' } as const;
const DEFAULT_EDGE_OPTIONS = { type: 'removable' } as const;
const SNAP_GRID: [number, number] = [16, 16];
const DELETE_KEYS = ['Delete', 'Backspace'];
const NO_DELETE_KEYS: string[] = [];

interface CanvasStageFlowProps {
  nodes: PanelFlowNode[];
  edges: Edge[];
  handlers: StageEditing['flowHandlers'];
  fitViewOptions: StageEditing['flowFitViewOptions'];
  colorMode: ColorMode;
  /** Interview console: a pinned, unpannable, unzoomable docked grid. */
  consoleMode: boolean;
  /** Lone problem workbench or problem/viz/code board: same pinned dashboard, without interview chrome. */
  docked?: boolean;
  lock: boolean;
  /** Hand tool: drags pan the board and never move a panel. Ignored on pinned boards. */
  handTool?: boolean;
  canModifyCanvas: boolean;
  scrollPan: boolean;
  snap: boolean;
  pathType: EdgeOpts['pathType'];
  /** Board-wide arrow/animation, for edges whose toolbar override is cleared. */
  edgeDefaults?: EdgeStyleDefaults;
  /** Presenting: wires keep their look but offer no edge toolbar or label editing. */
  present?: boolean;
  children: ReactNode;
}

const FALLBACK_EDGE_DEFAULTS: EdgeStyleDefaults = { arrow: false, animated: true };

/**
 * Feeds the related-wire highlight: the panel under the pointer plus the
 * selected panels light up their own wires (the hover also dims the rest).
 */
function useEdgeFocusStore(nodes: PanelFlowNode[], edges: Edge[]) {
  const [store] = useState(() => new EdgeFocusStore());
  const selectedKey = useMemo(
    () =>
      nodes
        .filter((n) => n.selected)
        .map((n) => n.id)
        .join('\u0000'),
    [nodes],
  );
  useEffect(() => {
    store.setSelected(selectedKey ? selectedKey.split('\u0000') : []);
  }, [store, selectedKey]);
  useEffect(() => {
    store.setEdges(edges);
  }, [store, edges]);
  const onNodeMouseEnter = useCallback((_e: unknown, n: Node) => store.setHovered(n.id), [store]);
  const onNodeMouseLeave = useCallback(() => store.setHovered(null), [store]);
  return { store, onNodeMouseEnter, onNodeMouseLeave };
}

/**
 * Hands teammates' selections to the edge store. Its own component, so a peer's
 * marquee re-renders this and the wires whose glow changes — not the stage.
 */
function PeerEdgeSelectionFeed({ store }: { store: EdgeFocusStore }) {
  const peers = usePeerSelectionsOptional();
  useEffect(() => store.setPeerSelections(peers), [store, peers]);
  return null;
}

/** Whether a press on a panel drags it — Hand mode gives every drag to the pan. */
export function canvasNodesDraggable({
  lock,
  canModifyCanvas,
  docked,
  hand,
}: {
  lock: boolean;
  canModifyCanvas: boolean;
  docked: boolean;
  hand: boolean;
}): boolean {
  return !lock && canModifyCanvas && !docked && !hand;
}

/** The stage's React Flow instance and its interaction configuration. */
export function CanvasStageFlow({
  nodes,
  edges,
  handlers,
  fitViewOptions,
  colorMode,
  consoleMode,
  docked = false,
  lock,
  handTool = false,
  canModifyCanvas,
  scrollPan,
  snap,
  pathType,
  edgeDefaults = FALLBACK_EDGE_DEFAULTS,
  present = false,
  children,
}: CanvasStageFlowProps) {
  const focus = useEdgeFocusStore(nodes, edges);
  const pinnedZoom = docked && isProblemBoard(nodes) ? PROBLEM_BOARD_ZOOM : 1;
  const hand = handTool && !consoleMode && !docked;
  const resolvedFitViewOptions = useMemo(
    () => (docked ? { ...fitViewOptions, padding: 0 } : fitViewOptions),
    [docked, fitViewOptions],
  );
  return (
    <EdgeDefaultsContext.Provider value={edgeDefaults}>
      <EdgeEditableContext.Provider value={!present}>
        <EdgeFocusContext.Provider value={focus.store}>
          <PeerEdgeSelectionFeed store={focus.store} />
          <ReactFlow
            style={FLOW_STYLE}
            nodes={nodes}
            edges={edges}
            {...handlers}
            onNodeMouseEnter={focus.onNodeMouseEnter}
            onNodeMouseLeave={focus.onNodeMouseLeave}
            onError={onReactFlowError}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            colorMode={colorMode}
            fitView={!consoleMode && !docked}
            fitViewOptions={resolvedFitViewOptions}
            minZoom={consoleMode || docked ? pinnedZoom : 0.2}
            maxZoom={consoleMode || docked ? pinnedZoom : 1.75}
            nodeClickDistance={5}
            nodeDragThreshold={2}
            paneClickDistance={4}
            reconnectRadius={18}
            nodesConnectable={!lock && canModifyCanvas && !consoleMode && !docked && !hand}
            nodesDraggable={canvasNodesDraggable({ lock, canModifyCanvas, docked, hand })}
            edgesReconnectable={!lock && canModifyCanvas}
            elementsSelectable={!lock}
            connectOnClick={false}
            autoPanOnNodeDrag={!consoleMode && !docked}
            autoPanOnConnect
            connectionRadius={42}
            connectionLineType={connectionLineType(pathType)}
            connectionLineComponent={DashedConnectionLine}
            defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
            selectionMode={SelectionMode.Partial}
            onlyRenderVisibleElements
            elevateNodesOnSelect
            elevateEdgesOnSelect
            zoomOnDoubleClick={false}
            panOnDrag={!consoleMode && !docked}
            panOnScroll={consoleMode || docked ? false : scrollPan}
            zoomOnScroll={consoleMode || docked ? false : !scrollPan}
            zoomOnPinch={!consoleMode && !docked}
            // The board Lock pins every panel: a click still selects one, and
            // Delete removed it from a locked board.
            deleteKeyCode={canModifyCanvas && !lock ? DELETE_KEYS : NO_DELETE_KEYS}
            snapToGrid={snap}
            snapGrid={SNAP_GRID}
            noDragClassName="nodrag"
            noWheelClassName="nowheel"
            noPanClassName="nopan"
            className={
              hand ? 'algo-canvas algo-canvas--hand h-full w-full' : 'algo-canvas h-full w-full'
            }
          >
            {children}
          </ReactFlow>
        </EdgeFocusContext.Provider>
      </EdgeEditableContext.Provider>
    </EdgeDefaultsContext.Provider>
  );
}
