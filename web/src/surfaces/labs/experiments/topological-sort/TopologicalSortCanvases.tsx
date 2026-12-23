import { useMemo } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  AlertTriangleIcon,
  ArrowDownToLineIcon,
  CheckIcon,
  CircleDotIcon,
  ListOrderedIcon,
  ZapIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  PanelPuzzleChrome,
  type PuzzleJoint,
} from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import {
  SORT_NODES,
  getInitialIndegree,
  getSortEdges,
  isValidTopologicalOrder,
  type KahnStep,
  type SortNodeId,
} from './topologicalSortData';
import {
  type SortPanelData,
  NODE_WIDTH,
  NODE_HEIGHT,
  getStepNarrative,
} from './topologicalSortTypes';

export function PanelHandles({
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

function shortenLine(source: { x: number; y: number }, target: { x: number; y: number }) {
  const sourceCenter = { x: source.x + NODE_WIDTH / 2, y: source.y + NODE_HEIGHT / 2 };
  const targetCenter = { x: target.x + NODE_WIDTH / 2, y: target.y + NODE_HEIGHT / 2 };
  const dx = targetCenter.x - sourceCenter.x;
  const dy = targetCenter.y - sourceCenter.y;
  const length = Math.max(1, Math.hypot(dx, dy));
  const inset = 47;
  return `M ${sourceCenter.x + (dx / length) * inset} ${sourceCenter.y + (dy / length) * inset} L ${targetCenter.x - (dx / length) * inset} ${targetCenter.y - (dy / length) * inset}`;
}

export function DagCanvas({ frame, cycleEnabled }: Pick<SortPanelData, 'frame' | 'cycleEnabled'>) {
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
        {frame.status === 'cycle' ? <AlertTriangleIcon size={14} /> : <ZapIcon size={14} />}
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

export function LedgerCanvas({
  frame,
  cycleEnabled,
}: Pick<SortPanelData, 'frame' | 'cycleEnabled'>) {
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

export function FrontierCanvas({ frame, tieBreak }: Pick<SortPanelData, 'frame' | 'tieBreak'>) {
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
          <CircleDotIcon size={12} /> ready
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
            <ArrowDownToLineIcon size={11} /> next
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
          {frame.status === 'cycle' ? <AlertTriangleIcon size={18} /> : <CheckIcon size={18} />}
          <span>{emptyLabel}</span>
        </div>
      )}
    </div>
  );
}

export function OrderCanvas({
  frame,
  cycleEnabled,
}: Pick<SortPanelData, 'frame' | 'cycleEnabled'>) {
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
          <CheckIcon size={13} />
        ) : frame.status === 'cycle' ? (
          <AlertTriangleIcon size={13} />
        ) : (
          <ListOrderedIcon size={13} />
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
