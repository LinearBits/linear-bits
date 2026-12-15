import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getBezierPath,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { countLabel } from '@/lib/utils/plural';
import {
  AlertTriangle,
  ArrowDownToLine,
  Check,
  CircleDot,
  Focus,
  ListOrdered,
  Network,
  Pause,
  Play,
  RefreshCw,
  StepBack,
  StepForward,
  Tally4,
  Waypoints,
  Zap,
} from 'lucide-react';
import { useWindowMetrics } from '../useWindowMetrics';
import { cn } from '@/lib/utils/cn';
import { useStepPlayer } from '@/lib/canvas/useStepPlayer';
import {
  PanelPuzzleChrome,
  type PuzzleJoint,
} from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import {
  SORT_NODES,
  buildKahnTimeline,
  getInitialIndegree,
  getSortEdges,
  isValidTopologicalOrder,
  type KahnStep,
  type SortNodeId,
  type SortTieBreak,
} from './topologicalSortData';
import '../experiments-chrome.css';
import './TopologicalSortPage.css';

type SortPanelKind = 'dag' | 'ledger' | 'frontier' | 'order';

type SurfaceMetrics = {
  compact: boolean;
  panelWidth: number;
};

type SortPanelData = Record<string, unknown> & {
  kind: SortPanelKind;
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  insight: string;
  width: number;
  height: number;
  compact: boolean;
  frame: KahnStep;
  tieBreak: SortTieBreak;
  cycleEnabled: boolean;
  snapped: boolean;
};

type SortPanelNode = Node<SortPanelData, 'sort-panel'>;

type SortLinkData = Record<string, unknown> & {
  active: boolean;
  feedback?: boolean;
  snapped: boolean;
};

type SortLinkEdge = Edge<SortLinkData, 'sort-link'>;

const PANEL_COPY: Record<
  SortPanelKind,
  Pick<SortPanelData, 'index' | 'eyebrow' | 'title' | 'description' | 'insight'>
> = {
  dag: {
    index: '01',
    eyebrow: 'Dependency canvas',
    title: 'The directed acyclic graph',
    description:
      'Each arrow means “must happen before.” Kahn’s algorithm never guesses: it only removes a node whose remaining in-degree is zero.',
    insight:
      'Direction encodes the constraint. A → C means A must appear before C in every answer.',
  },
  ledger: {
    index: '02',
    eyebrow: 'Prerequisite ledger',
    title: 'Count every in-degree',
    description:
      'In-degree is the number of unfinished prerequisites pointing into a node. Removing an edge decrements exactly one counter.',
    insight: 'A counter reaching zero is a proof that the node is safe to schedule next.',
  },
  frontier: {
    index: '03',
    eyebrow: 'Zero-degree frontier',
    title: 'Choose from the ready queue',
    description:
      'Every node in this queue has zero remaining incoming edges. Tie-breaking changes which valid answer we discover, not whether it is valid.',
    insight:
      'A queue with several choices means the DAG has more than one valid topological order.',
  },
  order: {
    index: '04',
    eyebrow: 'Certified output',
    title: 'Emit the topological order',
    description:
      'Append one ready node, remove its outgoing edges, and repeat. A complete order places every source before every target.',
    insight:
      'If nodes remain but the ready queue is empty, those nodes are blocked by a directed cycle.',
  },
};

const PANEL_ICONS = {
  dag: Network,
  ledger: Tally4,
  frontier: Waypoints,
  order: ListOrdered,
} satisfies Record<SortPanelKind, typeof Network>;

const NODE_WIDTH = 112;
const NODE_HEIGHT = 64;
const MINI_PIECE = 'M -6 -5 h 8 v 3 a 2.5 2.5 0 1 1 0 4 v 3 h -8 z';

function readSurfaceMetrics(): SurfaceMetrics {
  if (typeof window === 'undefined') return { compact: false, panelWidth: 720 };
  return window.innerWidth < 720
    ? { compact: true, panelWidth: Math.max(326, window.innerWidth - 30) }
    : { compact: false, panelWidth: 720 };
}

function panelJoints(kind: SortPanelKind, compact: boolean, width: number, height: number) {
  if (compact) {
    const joints: PuzzleJoint[] = [];
    if (kind !== 'dag') joints.push({ kind: 'socket', side: 'top', offset: width / 2 });
    if (kind !== 'order') joints.push({ kind: 'tab', side: 'bottom', offset: width / 2 });
    return joints;
  }
  const map: Record<SortPanelKind, PuzzleJoint[]> = {
    dag: [
      { kind: 'tab', side: 'right', offset: height / 2 },
      { kind: 'socket', side: 'bottom', offset: width / 2 },
    ],
    ledger: [
      { kind: 'socket', side: 'left', offset: height / 2 },
      { kind: 'tab', side: 'bottom', offset: width / 2 },
    ],
    frontier: [
      { kind: 'socket', side: 'top', offset: width / 2 },
      { kind: 'tab', side: 'left', offset: height / 2 },
    ],
    order: [
      { kind: 'socket', side: 'right', offset: height / 2 },
      { kind: 'tab', side: 'top', offset: width / 2 },
    ],
  };
  return map[kind];
}

function PanelHandles({
  kind,
  compact,
  width,
  height,
}: Pick<SortPanelData, 'kind' | 'compact' | 'width' | 'height'>) {
  if (compact) {
    return (
      <>
        {kind !== 'dag' ? (
          <Handle
            type="target"
            id="target-top"
            position={Position.Top}
            className="puzzle-anchor sort-panel-handle"
            style={{ left: width / 2 }}
          />
        ) : null}
        {kind !== 'order' ? (
          <Handle
            type="source"
            id="source-bottom"
            position={Position.Bottom}
            className="puzzle-anchor sort-panel-handle"
            style={{ left: width / 2 }}
          />
        ) : null}
      </>
    );
  }
  if (kind === 'dag') {
    return (
      <>
        <Handle
          type="source"
          id="source-right"
          position={Position.Right}
          className="puzzle-anchor sort-panel-handle"
          style={{ top: height / 2 }}
        />
        <Handle
          type="target"
          id="target-bottom"
          position={Position.Bottom}
          className="puzzle-anchor sort-panel-handle"
          style={{ left: width / 2 }}
        />
      </>
    );
  }
  if (kind === 'ledger') {
    return (
      <>
        <Handle
          type="target"
          id="target-left"
          position={Position.Left}
          className="puzzle-anchor sort-panel-handle"
          style={{ top: height / 2 }}
        />
        <Handle
          type="source"
          id="source-bottom"
          position={Position.Bottom}
          className="puzzle-anchor sort-panel-handle"
          style={{ left: width / 2 }}
        />
      </>
    );
  }
  if (kind === 'frontier') {
    return (
      <>
        <Handle
          type="target"
          id="target-top"
          position={Position.Top}
          className="puzzle-anchor sort-panel-handle"
          style={{ left: width / 2 }}
        />
        <Handle
          type="source"
          id="source-left"
          position={Position.Left}
          className="puzzle-anchor sort-panel-handle"
          style={{ top: height / 2 }}
        />
      </>
    );
  }
  return (
    <>
      <Handle
        type="target"
        id="target-right"
        position={Position.Right}
        className="puzzle-anchor sort-panel-handle"
        style={{ top: height / 2 }}
      />
      <Handle
        type="source"
        id="source-top"
        position={Position.Top}
        className="puzzle-anchor sort-panel-handle"
        style={{ left: width / 2 }}
      />
    </>
  );
}

function getStepNarrative(frame: KahnStep) {
  if (frame.status === 'cycle') {
    return `The queue is empty, but ${countLabel(frame.blockedIds.length, 'node')} ${frame.blockedIds.length === 1 ? 'remains' : 'remain'}. Follow the red loop to find the cycle.`;
  }
  if (frame.status === 'complete') {
    return 'Every node was emitted. All dependency arrows point forward in the finished order.';
  }
  if (!frame.selected) {
    if (frame.queueAfter.length === 1) {
      return `${frame.queueAfter[0]} has no prerequisites, so it is the only safe starting point.`;
    }
    return `${frame.queueAfter.join(' and ')} have no prerequisites, so both are safe starting points.`;
  }
  const unlocked = frame.updates.filter((update) => update.unlocked).map((update) => update.nodeId);
  if (unlocked.length > 0) {
    return `Emit ${frame.selected}, remove its outgoing arrows, and unlock ${unlocked.join(' and ')}.`;
  }
  return `Emit ${frame.selected}. Its arrows were removed, but no new counter reached zero yet.`;
}

function shortenLine(source: { x: number; y: number }, target: { x: number; y: number }) {
  const sourceCenter = { x: source.x + NODE_WIDTH / 2, y: source.y + NODE_HEIGHT / 2 };
  const targetCenter = { x: target.x + NODE_WIDTH / 2, y: target.y + NODE_HEIGHT / 2 };
  const dx = targetCenter.x - sourceCenter.x;
  const dy = targetCenter.y - sourceCenter.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const inset = 47;
  return `M ${sourceCenter.x + (dx / length) * inset} ${sourceCenter.y + (dy / length) * inset} L ${targetCenter.x - (dx / length) * inset} ${targetCenter.y - (dy / length) * inset}`;
}

function DagCanvas({ frame, cycleEnabled }: Pick<SortPanelData, 'frame' | 'cycleEnabled'>) {
  // The graph shape only changes with the cycle toggle; the per-frame sets below are tiny.
  const { edges, initialDegree, byId } = useMemo(() => {
    const sortEdges = getSortEdges(cycleEnabled);
    return {
      edges: sortEdges,
      initialDegree: getInitialIndegree(SORT_NODES, sortEdges),
      byId: new Map(SORT_NODES.map((node) => [node.id, node])),
    };
  }, [cycleEnabled]);
  const selectedUpdates = new Set(frame.updates.map((update) => update.edgeId));
  const removed = new Set(frame.removedEdgeIds);
  const emitted = new Set(frame.output);
  const ready = new Set(frame.queueAfter);
  const blocked = new Set(frame.blockedIds);
  const cycleMembers = new Set(frame.cyclePath ?? []);

  return (
    <div
      className="sort-dag nowheel"
      aria-label="Interactive dependency graph for Kahn's algorithm"
    >
      <div className="sort-dag__stage">
        <svg viewBox="0 0 716 340" aria-hidden="true">
          <defs>
            <marker
              id="sort-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" />
            </marker>
          </defs>
          {edges.map((edge) => {
            const source = byId.get(edge.source);
            const target = byId.get(edge.target);
            if (!source || !target) return null;
            const isCycle = edge.conditional === 'cycle';
            const path = isCycle
              ? 'M 686 162 C 706 -25, 98 -42, 72 67'
              : shortenLine(source.position, target.position);
            return (
              <path
                key={edge.id}
                d={path}
                markerEnd="url(#sort-arrow)"
                className={cn(
                  'sort-dag__edge',
                  removed.has(edge.id) && 'is-removed',
                  selectedUpdates.has(edge.id) && 'is-updating',
                  isCycle && 'is-cycle',
                  frame.status === 'cycle' &&
                    cycleMembers.has(edge.source) &&
                    cycleMembers.has(edge.target) &&
                    'is-cycle-witness',
                )}
              />
            );
          })}
        </svg>
        {SORT_NODES.map((node) => {
          const incoming = edges.filter((edge) => edge.target === node.id).length;
          const outgoing = edges.filter((edge) => edge.source === node.id).length;
          const joints: PuzzleJoint[] = [];
          if (incoming > 0) joints.push({ kind: 'socket', side: 'left', offset: NODE_HEIGHT / 2 });
          if (outgoing > 0) joints.push({ kind: 'tab', side: 'right', offset: NODE_HEIGHT / 2 });
          const isCycleWitness = frame.status === 'cycle' && cycleMembers.has(node.id);
          const state =
            frame.selected === node.id
              ? 'selected'
              : emitted.has(node.id)
                ? 'emitted'
                : isCycleWitness
                  ? 'cycle'
                  : blocked.has(node.id)
                    ? 'blocked'
                    : ready.has(node.id)
                      ? 'ready'
                      : 'waiting';
          return (
            <div
              key={node.id}
              className={cn(
                'sort-dag-node',
                `is-${node.accent}`,
                `is-${state}`,
                frame.updates.some((update) => update.nodeId === node.id) && 'is-updated',
              )}
              style={{ left: node.position.x, top: node.position.y }}
              aria-label={`${node.id}, ${node.label}, in-degree ${frame.indegree[node.id]}, ${state}`}
            >
              <PanelPuzzleChrome width={NODE_WIDTH} height={NODE_HEIGHT} joints={joints} />
              <span className="sort-dag-node__id">{node.id}</span>
              <span className="sort-dag-node__copy">
                <strong>{node.label}</strong>
                <small>{node.detail}</small>
              </span>
              <span
                className="sort-dag-node__degree"
                title={`Started at ${initialDegree[node.id]}`}
              >
                {frame.indegree[node.id]}
              </span>
            </div>
          );
        })}
      </div>
      <div
        className={cn('sort-dag__readout', frame.status === 'cycle' && 'is-cycle')}
        aria-live="polite"
      >
        {frame.status === 'cycle' ? <AlertTriangle size={14} /> : <Zap size={14} />}
        <span>{getStepNarrative(frame)}</span>
      </div>
    </div>
  );
}

function degreeState(frame: KahnStep, id: SortNodeId) {
  if (frame.output.includes(id)) return 'emitted';
  if (frame.queueAfter.includes(id)) return 'ready';
  if (frame.blockedIds.includes(id)) return 'blocked';
  return 'waiting';
}

function LedgerCanvas({ frame, cycleEnabled }: Pick<SortPanelData, 'frame' | 'cycleEnabled'>) {
  const initial = getInitialIndegree(SORT_NODES, getSortEdges(cycleEnabled));
  const updates = new Map(frame.updates.map((update) => [update.nodeId, update]));
  return (
    <div className="sort-ledger" aria-label="Current in-degree ledger" aria-live="polite">
      <div className="sort-ledger__formula">
        <span>in-degree(v)</span>
        <strong>= unfinished incoming arrows</strong>
      </div>
      <div className="sort-ledger__rows">
        {SORT_NODES.map((node) => {
          const current = frame.indegree[node.id];
          const update = updates.get(node.id);
          const state = degreeState(frame, node.id);
          return (
            <div
              key={node.id}
              className={cn('sort-ledger-row', `is-${state}`, update && 'is-updated')}
            >
              <span className="sort-ledger-row__node">{node.id}</span>
              <span className="sort-ledger-row__name">{node.label}</span>
              <span className="sort-ledger-row__track" aria-hidden="true">
                <span
                  style={{
                    width: `${initial[node.id] === 0 ? 0 : (current / initial[node.id]) * 100}%`,
                  }}
                />
              </span>
              <strong>{update ? `${update.before}→${update.after}` : current}</strong>
              <small>{state === 'waiting' ? `${current} left` : state}</small>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FrontierCanvas({ frame, tieBreak }: Pick<SortPanelData, 'frame' | 'tieBreak'>) {
  const emptyLabel =
    frame.status === 'cycle'
      ? 'No zero-degree node exists'
      : frame.status === 'complete'
        ? 'Queue empty · work complete'
        : 'Waiting for a counter to reach zero';
  return (
    <div className={cn('sort-frontier', frame.status === 'cycle' && 'is-cycle')} aria-live="polite">
      <div className="sort-frontier__rule">
        <span>
          <CircleDot size={12} /> ready
        </span>
        <strong>
          {tieBreak === 'alphabetical' ? 'smallest letter first' : 'largest letter first'}
        </strong>
      </div>
      {frame.queueAfter.length > 0 ? (
        <div
          className="sort-frontier__queue nowheel"
          aria-label={`Ready queue: ${frame.queueAfter.join(', ')}`}
        >
          <span className="sort-frontier__front">
            <ArrowDownToLine size={11} /> next
          </span>
          {frame.queueAfter.map((id, index) => (
            <span key={id} className={cn('sort-frontier__item', index === 0 && 'is-next')}>
              <b>{id}</b>
              <small>{SORT_NODES.find((node) => node.id === id)?.label}</small>
            </span>
          ))}
        </div>
      ) : (
        <div className="sort-frontier__empty">
          {frame.status === 'cycle' ? <AlertTriangle size={18} /> : <Check size={18} />}
          <span>{emptyLabel}</span>
        </div>
      )}
    </div>
  );
}

function OrderCanvas({ frame, cycleEnabled }: Pick<SortPanelData, 'frame' | 'cycleEnabled'>) {
  const valid =
    frame.status === 'complete' &&
    isValidTopologicalOrder(SORT_NODES, getSortEdges(cycleEnabled), frame.output);
  return (
    <div className={cn('sort-order', frame.status === 'cycle' && 'is-cycle')} aria-live="polite">
      <div
        className="sort-order__slots"
        aria-label={`Output order: ${frame.output.join(', ') || 'empty'}`}
      >
        {SORT_NODES.map((node, index) => {
          const id = frame.output[index];
          const emittedNode = SORT_NODES.find((candidate) => candidate.id === id);
          return (
            <span key={node.id} className={cn('sort-order__slot', emittedNode && 'is-filled')}>
              <small>{index + 1}</small>
              <strong>{emittedNode?.id ?? '·'}</strong>
              <em>{emittedNode?.label ?? 'open'}</em>
            </span>
          );
        })}
      </div>
      <div
        className={cn(
          'sort-order__certificate',
          valid && 'is-valid',
          frame.status === 'cycle' && 'is-cycle',
        )}
      >
        {valid ? (
          <Check size={13} />
        ) : frame.status === 'cycle' ? (
          <AlertTriangle size={13} />
        ) : (
          <ListOrdered size={13} />
        )}
        <span>
          {valid
            ? 'Certified: every source appears before its target.'
            : frame.status === 'cycle'
              ? `Partial order only · cycle ${frame.cyclePath?.join(' → ') ?? 'detected'}`
              : `${frame.output.length} of ${SORT_NODES.length} nodes emitted`}
        </span>
      </div>
    </div>
  );
}

// Memoized so a React Flow node-wrapper re-render with unchanged props skips the panel body.
const SortPanel = memo(function SortPanel({ data }: NodeProps<SortPanelNode>) {
  const Icon = PANEL_ICONS[data.kind];
  const joints = panelJoints(data.kind, data.compact, data.width, data.height);
  return (
    <article
      className={cn(
        'sort-panel-card',
        `is-${data.kind}`,
        data.snapped && 'is-snapped',
        data.frame.status === 'cycle' && 'has-cycle',
      )}
      style={{ width: data.width, height: data.height }}
      aria-label={`${data.title} canvas`}
    >
      <PanelPuzzleChrome
        width={data.width}
        height={data.height}
        joints={joints}
        parted={!data.snapped}
      />
      <PanelHandles
        kind={data.kind}
        compact={data.compact}
        width={data.width}
        height={data.height}
      />
      <header className="sort-panel-card__header">
        <span className="sort-panel-card__index">{data.index}</span>
        <span className="sort-panel-card__icon">
          <Icon size={15} />
        </span>
        <span className="sort-panel-card__heading">
          <small>{data.eyebrow}</small>
          <strong>{data.title}</strong>
        </span>
        <span
          className={cn('sort-panel-card__status', data.frame.status === 'cycle' && 'is-cycle')}
        >
          <i /> {data.frame.status}
        </span>
      </header>
      <div className="sort-panel-card__canvas nodrag">
        {data.kind === 'dag' ? (
          <DagCanvas frame={data.frame} cycleEnabled={data.cycleEnabled} />
        ) : null}
        {data.kind === 'ledger' ? (
          <LedgerCanvas frame={data.frame} cycleEnabled={data.cycleEnabled} />
        ) : null}
        {data.kind === 'frontier' ? (
          <FrontierCanvas frame={data.frame} tieBreak={data.tieBreak} />
        ) : null}
        {data.kind === 'order' ? (
          <OrderCanvas frame={data.frame} cycleEnabled={data.cycleEnabled} />
        ) : null}
      </div>
      <footer className="sort-panel-card__footer">
        <p>{data.description}</p>
        <div>
          <span>Key idea</span>
          <strong>{data.insight}</strong>
        </div>
      </footer>
    </article>
  );
});

function SortJigsawEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  label,
  data,
}: EdgeProps<SortLinkEdge>) {
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    curvature: data?.feedback ? 0.26 : 0.34,
  });
  return (
    <>
      <g
        className={cn(
          'sort-jigsaw-edge',
          data?.active && 'is-active',
          data?.snapped && 'is-snapped',
          data?.feedback && 'is-feedback',
        )}
      >
        <path d={path} className="sort-jigsaw-edge__glow" />
        <path d={path} className="sort-jigsaw-edge__line" markerEnd={markerEnd} />
        <path d={MINI_PIECE} className="sort-jigsaw-edge__piece">
          <animateMotion
            dur={data?.feedback ? '4s' : '3s'}
            repeatCount="indefinite"
            rotate="auto"
            path={path}
          />
        </path>
      </g>
      {label ? (
        <EdgeLabelRenderer>
          <span
            className={cn(
              'sort-jigsaw-edge__label nodrag nopan',
              data?.active && 'is-active',
              data?.snapped && 'is-snapped',
            )}
            style={{
              transform: `translate(-50%, -100%) translate(${labelX}px,${labelY - 9}px)`,
            }}
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

const NODE_TYPES = { 'sort-panel': SortPanel };
const EDGE_TYPES = { 'sort-link': SortJigsawEdge };

function buildPanelNodes(
  surface: SurfaceMetrics,
  frame: KahnStep,
  tieBreak: SortTieBreak,
  cycleEnabled: boolean,
  snapped: boolean,
): SortPanelNode[] {
  const compact = surface.compact;
  const dimensions: Record<SortPanelKind, { width: number; height: number }> = compact
    ? {
        dag: { width: surface.panelWidth, height: 520 },
        ledger: { width: surface.panelWidth, height: 510 },
        frontier: { width: surface.panelWidth, height: 310 },
        order: { width: surface.panelWidth, height: 340 },
      }
    : {
        dag: { width: 720, height: 520 },
        ledger: { width: 330, height: 520 },
        frontier: { width: 330, height: 300 },
        order: { width: 720, height: 300 },
      };
  const positions: Record<SortPanelKind, { x: number; y: number }> = compact
    ? snapped
      ? {
          dag: { x: 0, y: 0 },
          ledger: { x: 0, y: 520 },
          frontier: { x: 0, y: 1030 },
          order: { x: 0, y: 1340 },
        }
      : {
          dag: { x: 0, y: 0 },
          ledger: { x: 0, y: 650 },
          frontier: { x: 0, y: 1290 },
          order: { x: 0, y: 1730 },
        }
    : snapped
      ? {
          dag: { x: 0, y: 0 },
          ledger: { x: 720, y: 0 },
          frontier: { x: 720, y: 520 },
          order: { x: 0, y: 520 },
        }
      : {
          dag: { x: 0, y: 0 },
          ledger: { x: 850, y: 0 },
          frontier: { x: 850, y: 580 },
          order: { x: 0, y: 580 },
        };

  return (Object.keys(PANEL_COPY) as SortPanelKind[]).map((kind) => ({
    id: kind,
    type: 'sort-panel',
    position: positions[kind],
    width: dimensions[kind].width,
    height: dimensions[kind].height,
    draggable: false,
    connectable: false,
    selectable: false,
    data: {
      kind,
      ...PANEL_COPY[kind],
      ...dimensions[kind],
      compact,
      frame,
      tieBreak,
      cycleEnabled,
      snapped,
    },
  }));
}

function buildPanelEdges(compact: boolean, frame: KahnStep, snapped: boolean): SortLinkEdge[] {
  const markerEnd = { type: MarkerType.ArrowClosed, width: 14, height: 14 };
  if (compact) {
    return [
      {
        id: 'count',
        type: 'sort-link',
        source: 'dag',
        target: 'ledger',
        sourceHandle: 'source-bottom',
        targetHandle: 'target-top',
        label: 'count incoming arrows',
        markerEnd,
        data: { active: frame.index === 0, snapped },
      },
      {
        id: 'unlock',
        type: 'sort-link',
        source: 'ledger',
        target: 'frontier',
        sourceHandle: 'source-bottom',
        targetHandle: 'target-top',
        label: 'counter reaches zero',
        markerEnd,
        data: { active: frame.queueAfter.length > 0, snapped },
      },
      {
        id: 'emit',
        type: 'sort-link',
        source: 'frontier',
        target: 'order',
        sourceHandle: 'source-bottom',
        targetHandle: 'target-top',
        label: 'emit the next node',
        markerEnd,
        data: { active: frame.selected !== null, snapped },
      },
    ];
  }
  return [
    {
      id: 'count',
      type: 'sort-link',
      source: 'dag',
      target: 'ledger',
      sourceHandle: 'source-right',
      targetHandle: 'target-left',
      label: 'count incoming arrows',
      markerEnd,
      data: { active: frame.index === 0, snapped },
    },
    {
      id: 'unlock',
      type: 'sort-link',
      source: 'ledger',
      target: 'frontier',
      sourceHandle: 'source-bottom',
      targetHandle: 'target-top',
      label: 'counter reaches zero',
      markerEnd,
      data: { active: frame.queueAfter.length > 0, snapped },
    },
    {
      id: 'emit',
      type: 'sort-link',
      source: 'frontier',
      target: 'order',
      sourceHandle: 'source-left',
      targetHandle: 'target-right',
      label: 'emit the next node',
      markerEnd,
      data: { active: frame.selected !== null, snapped },
    },
    {
      id: 'remove',
      type: 'sort-link',
      source: 'order',
      target: 'dag',
      sourceHandle: 'source-top',
      targetHandle: 'target-bottom',
      label: 'remove outgoing arrows · repeat',
      markerEnd,
      data: { active: frame.updates.length > 0, feedback: true, snapped },
    },
  ];
}

type TransportProps = {
  step: number;
  stepCount: number;
  playing: boolean;
  tieBreak: SortTieBreak;
  cycleEnabled: boolean;
  onPrevious: () => void;
  onPlay: () => void;
  onNext: () => void;
  onReset: () => void;
  onTieBreak: (tieBreak: SortTieBreak) => void;
  onCycle: () => void;
};

function SortTransport(props: TransportProps) {
  const {
    step,
    stepCount,
    playing,
    tieBreak,
    cycleEnabled,
    onPrevious,
    onPlay,
    onNext,
    onReset,
    onTieBreak,
    onCycle,
  } = props;
  return (
    <div
      className="sort-transport nodrag nowheel"
      role="toolbar"
      aria-label="Topological sort controls"
    >
      <div className="sort-transport__mode" aria-label="Tie breaker">
        <button
          type="button"
          className={tieBreak === 'alphabetical' ? 'is-active' : undefined}
          aria-pressed={tieBreak === 'alphabetical'}
          onClick={() => onTieBreak('alphabetical')}
        >
          A → Z
        </button>
        <button
          type="button"
          className={tieBreak === 'reverse' ? 'is-active' : undefined}
          aria-pressed={tieBreak === 'reverse'}
          onClick={() => onTieBreak('reverse')}
        >
          Z → A
        </button>
      </div>
      <button
        type="button"
        className="sort-transport__tie-toggle"
        aria-label={`Switch tie breaker to ${tieBreak === 'alphabetical' ? 'reverse alphabetical' : 'alphabetical'}`}
        onClick={() => onTieBreak(tieBreak === 'alphabetical' ? 'reverse' : 'alphabetical')}
      >
        {tieBreak === 'alphabetical' ? 'A→Z' : 'Z→A'}
      </button>
      <button
        type="button"
        className={cn('sort-transport__cycle', cycleEnabled && 'is-active')}
        aria-pressed={cycleEnabled}
        onClick={onCycle}
      >
        <AlertTriangle size={13} /> {cycleEnabled ? 'Cycle on' : 'Add cycle'}
      </button>
      <span className="sort-transport__progress" aria-label={`Step ${step + 1} of ${stepCount}`}>
        <i style={{ width: `${((step + 1) / stepCount) * 100}%` }} />
        <b>{String(step + 1).padStart(2, '0')}</b>
        <small>/ {String(stepCount).padStart(2, '0')}</small>
      </span>
      <div className="sort-transport__buttons">
        <button type="button" onClick={onReset} aria-label="Reset topological sort">
          <RefreshCw size={14} />
        </button>
        <button type="button" onClick={onPrevious} disabled={step === 0} aria-label="Previous step">
          <StepBack size={14} />
        </button>
        <button
          type="button"
          onClick={onPlay}
          className="is-primary"
          aria-label={playing ? 'Pause animation' : 'Play animation'}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={step >= stepCount - 1}
          aria-label="Next step"
        >
          <StepForward size={14} />
        </button>
      </div>
    </div>
  );
}

type TopologicalSortFlowProps = {
  onBack: () => void;
};

function TopologicalSortFlow({ onBack }: TopologicalSortFlowProps) {
  const surface = useWindowMetrics(readSurfaceMetrics);
  const { fitView } = useReactFlow();
  const [tieBreak, setTieBreak] = useState<SortTieBreak>('alphabetical');
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [snapped, setSnapped] = useState(false);
  const timeline = useMemo(
    () => buildKahnTimeline(SORT_NODES, getSortEdges(cycleEnabled), tieBreak),
    [cycleEnabled, tieBreak],
  );
  const lastStep = timeline.length - 1;
  const frame = timeline[Math.min(step, lastStep)] ?? timeline[0];
  const playerTick = useStepPlayer(timeline.length, { intervalMs: 1750, playing });
  const lastTickRef = useRef(playerTick);
  const snapTimerRef = useRef<number | null>(null);

  const releasePanels = useCallback(() => {
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = null;
    setSnapped(false);
  }, []);

  const pulsePanels = useCallback(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      releasePanels();
      return;
    }
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    setSnapped(true);
    snapTimerRef.current = window.setTimeout(() => {
      snapTimerRef.current = null;
      setSnapped(false);
    }, 1100);
  }, [releasePanels]);

  useEffect(
    () => () => {
      if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (lastTickRef.current === playerTick) return;
    lastTickRef.current = playerTick;
    if (!playing) return;
    pulsePanels();
    // The stop is decided here rather than inside the `setStep` updater: React may
    // run an updater more than once or discard the call, so it is not a supported
    // place for a side effect like pausing playback.
    const next = Math.min(lastStep, step + 1);
    setStep(next);
    if (next === lastStep) setPlaying(false);
  }, [lastStep, playerTick, playing, pulsePanels, step]);

  const focusPanel = useCallback(
    (id: SortPanelKind) => {
      void fitView({
        nodes: [{ id }],
        padding: surface.compact ? 0.06 : 0.12,
        minZoom: 0.35,
        maxZoom: surface.compact ? 0.98 : 1.08,
        duration: 480,
      });
    },
    [fitView, surface.compact],
  );

  useEffect(() => {
    const request = window.requestAnimationFrame(() => {
      if (surface.compact) focusPanel('dag');
      else void fitView({ padding: 0.055, minZoom: 0.32, maxZoom: 0.68, duration: 0 });
    });
    return () => window.cancelAnimationFrame(request);
  }, [fitView, focusPanel, surface.compact]);

  const resetForMode = useCallback(
    (nextTie: SortTieBreak) => {
      setPlaying(false);
      releasePanels();
      setTieBreak(nextTie);
      setStep(0);
    },
    [releasePanels],
  );

  const toggleCycle = useCallback(() => {
    setPlaying(false);
    releasePanels();
    setCycleEnabled((enabled) => !enabled);
    setStep(0);
  }, [releasePanels]);

  const play = useCallback(() => {
    if (playing) {
      setPlaying(false);
      releasePanels();
      return;
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      releasePanels();
      setStep(lastStep);
      return;
    }
    setStep(step >= lastStep ? 0 : Math.min(lastStep, step + 1));
    pulsePanels();
    setPlaying(true);
  }, [lastStep, playing, pulsePanels, releasePanels, step]);

  const previous = useCallback(() => {
    setPlaying(false);
    pulsePanels();
    setStep((current) => Math.max(0, current - 1));
  }, [pulsePanels]);

  const next = useCallback(() => {
    setPlaying(false);
    pulsePanels();
    setStep((current) => Math.min(lastStep, current + 1));
  }, [lastStep, pulsePanels]);

  const reset = useCallback(() => {
    setPlaying(false);
    releasePanels();
    setStep(0);
  }, [releasePanels]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (target.closest('button, input, textarea, select')) return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        next();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        previous();
      } else if (event.key === ' ') {
        event.preventDefault();
        play();
      }
    },
    [next, play, previous],
  );

  // Stable node/edge arrays: rebuilt only when the frame or layout changes, not on
  // every render, so React Flow does not diff (and re-render) all four panels.
  const nodes = useMemo(
    () => (frame ? buildPanelNodes(surface, frame, tieBreak, cycleEnabled, snapped) : []),
    [surface, frame, tieBreak, cycleEnabled, snapped],
  );
  const edges = useMemo(
    () => (frame ? buildPanelEdges(surface.compact, frame, snapped) : []),
    [surface.compact, frame, snapped],
  );

  if (!frame) return null;

  return (
    <div
      className="topological-sort-page"
      data-testid="topological-sort-page"
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnScroll
        panOnDrag
        zoomOnScroll={false}
        zoomOnPinch
        minZoom={0.25}
        maxZoom={1.25}
        proOptions={{ hideAttribution: true }}
        aria-label="Topological sort canvas of connected algorithm canvases"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.05} />
        <Panel position="top-left" className="nodrag">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Experiment Project · 05"
            title="Topological Sort Studio"
            spine={(
              [
                ['dag', 'DAG'],
                ['ledger', 'In-degree'],
                ['frontier', 'Ready queue'],
                ['order', 'Order'],
              ] as const
            ).map(([id, label]) => ({ id, label, onClick: () => focusPanel(id) }))}
            trailing={
              <span>
                <Network size={11} /> Kahn · O(V+E)
              </span>
            }
          />
        </Panel>
        <Panel position="top-center" className="nodrag topological-sort-page__mobile-nav-panel">
          <nav className="sort-mobile-nav" aria-label="Focus an algorithm canvas">
            {(
              [
                ['dag', 'DAG'],
                ['ledger', 'Degrees'],
                ['frontier', 'Queue'],
                ['order', 'Order'],
              ] as const
            ).map(([id, label], index) => (
              <button key={id} type="button" onClick={() => focusPanel(id)}>
                <span>{String(index + 1).padStart(2, '0')}</span> {label}
              </button>
            ))}
          </nav>
        </Panel>
        <Panel position="bottom-center" className="nodrag topological-sort-page__transport-panel">
          <SortTransport
            step={step}
            stepCount={timeline.length}
            playing={playing}
            tieBreak={tieBreak}
            cycleEnabled={cycleEnabled}
            onPrevious={previous}
            onPlay={play}
            onNext={next}
            onReset={reset}
            onTieBreak={resetForMode}
            onCycle={toggleCycle}
          />
        </Panel>
        <Panel position="bottom-left" className="nodrag topological-sort-page__hint">
          <span className="experiments-chrome-caption">
            <Focus size={12} /> ← → step · Space plays · scroll or drag to explore
          </span>
        </Panel>
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

type TopologicalSortPageProps = {
  onBack: () => void;
};

export function TopologicalSortPage(props: TopologicalSortPageProps) {
  return (
    <ReactFlowProvider>
      <TopologicalSortFlow {...props} />
    </ReactFlowProvider>
  );
}
