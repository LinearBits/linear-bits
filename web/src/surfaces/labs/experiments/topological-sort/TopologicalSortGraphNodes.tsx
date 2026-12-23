import { memo } from 'react';
import {
  EdgeLabelRenderer,
  MarkerType,
  getBezierPath,
  type EdgeProps,
  type NodeProps,
} from '@xyflow/react';
import {
  AlertTriangleIcon,
  PauseIcon,
  PlayIcon,
  RefreshCwIcon,
  StepBackIcon,
  StepForwardIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { PanelPuzzleChrome } from '@/surfaces/collaboration/canvas/nodes/puzzleChrome';
import type { KahnStep, SortTieBreak } from './topologicalSortData';
import {
  type SortPanelKind,
  type SurfaceMetrics,
  type SortPanelNode,
  type SortLinkEdge,
  PANEL_COPY,
  PANEL_ICONS,
  MINI_PIECE,
  panelJoints,
} from './topologicalSortTypes';
import {
  PanelHandles,
  DagCanvas,
  LedgerCanvas,
  FrontierCanvas,
  OrderCanvas,
} from './TopologicalSortCanvases';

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

export const NODE_TYPES = { 'sort-panel': SortPanel };
export const EDGE_TYPES = { 'sort-link': SortJigsawEdge };

export function buildPanelNodes(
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

export function buildPanelEdges(
  compact: boolean,
  frame: KahnStep,
  snapped: boolean,
): SortLinkEdge[] {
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

export function SortTransport(props: TransportProps) {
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
          tabIndex={0}
          type="button"
          className={tieBreak === 'alphabetical' ? 'is-active' : undefined}
          aria-pressed={tieBreak === 'alphabetical'}
          onClick={() => onTieBreak('alphabetical')}
        >
          A → Z
        </button>
        <button
          tabIndex={0}
          type="button"
          className={tieBreak === 'reverse' ? 'is-active' : undefined}
          aria-pressed={tieBreak === 'reverse'}
          onClick={() => onTieBreak('reverse')}
        >
          Z → A
        </button>
      </div>
      <button
        tabIndex={0}
        type="button"
        className="sort-transport__tie-toggle"
        aria-label={`Switch tie breaker to ${tieBreak === 'alphabetical' ? 'reverse alphabetical' : 'alphabetical'}`}
        onClick={() => onTieBreak(tieBreak === 'alphabetical' ? 'reverse' : 'alphabetical')}
      >
        {tieBreak === 'alphabetical' ? 'A→Z' : 'Z→A'}
      </button>
      <button
        tabIndex={0}
        type="button"
        className={cn('sort-transport__cycle', cycleEnabled && 'is-active')}
        aria-pressed={cycleEnabled}
        onClick={onCycle}
      >
        <AlertTriangleIcon size={13} /> {cycleEnabled ? 'Cycle on' : 'Add cycle'}
      </button>
      <span className="sort-transport__progress" aria-label={`Step ${step + 1} of ${stepCount}`}>
        <i style={{ width: `${((step + 1) / stepCount) * 100}%` }} />
        <b>{String(step + 1).padStart(2, '0')}</b>
        <small>/ {String(stepCount).padStart(2, '0')}</small>
      </span>
      <div className="sort-transport__buttons">
        <button tabIndex={0} type="button" onClick={onReset} aria-label="Reset topological sort">
          <RefreshCwIcon size={14} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onPrevious}
          disabled={step === 0}
          aria-label="Previous step"
        >
          <StepBackIcon size={14} />
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onPlay}
          className="is-primary"
          aria-label={playing ? 'Pause animation' : 'Play animation'}
        >
          {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={onNext}
          disabled={step >= stepCount - 1}
          aria-label="Next step"
        >
          <StepForwardIcon size={14} />
        </button>
      </div>
    </div>
  );
}
