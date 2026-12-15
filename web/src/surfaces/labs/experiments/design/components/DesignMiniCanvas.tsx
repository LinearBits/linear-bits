import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import type { DesignLayout, DesignProblem } from '@/content/designProblems';

type MotionNodeData = {
  label: string;
  lane: 'signal' | 'state';
  status: 'idle' | 'visited' | 'active';
};

type MotionNode = Node<MotionNodeData, 'design-motion'>;
type Point = { x: number; y: number };
type MotionLink = readonly [number, number];

const POSITIONS: Record<DesignLayout, readonly [Point, Point, Point, Point, Point, Point]> = {
  pipeline: [
    { x: 6, y: 18 },
    { x: 106, y: 69 },
    { x: 6, y: 120 },
    { x: 252, y: 120 },
    { x: 352, y: 69 },
    { x: 252, y: 18 },
  ],
  tree: [
    { x: 56, y: 10 },
    { x: 4, y: 108 },
    { x: 108, y: 108 },
    { x: 302, y: 10 },
    { x: 250, y: 108 },
    { x: 354, y: 108 },
  ],
  balance: [
    { x: 4, y: 25 },
    { x: 108, y: 25 },
    { x: 56, y: 117 },
    { x: 250, y: 117 },
    { x: 354, y: 117 },
    { x: 302, y: 25 },
  ],
  cycle: [
    { x: 56, y: 8 },
    { x: 4, y: 112 },
    { x: 108, y: 112 },
    { x: 302, y: 8 },
    { x: 250, y: 112 },
    { x: 354, y: 112 },
  ],
  fanout: [
    { x: 4, y: 68 },
    { x: 108, y: 14 },
    { x: 108, y: 120 },
    { x: 250, y: 14 },
    { x: 250, y: 120 },
    { x: 354, y: 68 },
  ],
  grid: [
    { x: 5, y: 15 },
    { x: 109, y: 15 },
    { x: 57, y: 118 },
    { x: 251, y: 118 },
    { x: 355, y: 118 },
    { x: 303, y: 15 },
  ],
};

const LINKS: Record<DesignLayout, readonly MotionLink[]> = {
  pipeline: [
    [0, 1],
    [1, 2],
  ],
  tree: [
    [0, 1],
    [0, 2],
  ],
  balance: [
    [0, 2],
    [1, 2],
  ],
  cycle: [
    [0, 1],
    [1, 2],
    [2, 0],
  ],
  fanout: [
    [0, 1],
    [0, 2],
  ],
  grid: [
    [0, 1],
    [1, 2],
    [0, 2],
  ],
};

function DesignMotionNode({ data }: NodeProps<MotionNode>) {
  return (
    <div className={`design-motion-node is-${data.lane} is-${data.status}`}>
      <Handle id="target-top" type="target" position={Position.Top} />
      <Handle id="target-left" type="target" position={Position.Left} />
      <span aria-hidden="true" />
      <strong>{data.label}</strong>
      <Handle id="source-right" type="source" position={Position.Right} />
      <Handle id="source-bottom" type="source" position={Position.Bottom} />
    </div>
  );
}

const MOTION_NODE_TYPES = { 'design-motion': DesignMotionNode };

function laneStatus(index: number, active: number, step: number): MotionNodeData['status'] {
  if (index === active) return 'active';
  if (step > 0 && index < active) return 'visited';
  return 'idle';
}

function buildMotionScene(problem: DesignProblem, step: number, running: boolean) {
  const positions = POSITIONS[problem.layout];
  const activeSignal = step % 3;
  const activeState = (step + 1) % 3;
  const nodes = problem.labels.map<MotionNode>((label, index) => {
    const lane = index < 3 ? 'signal' : 'state';
    const laneIndex = index % 3;
    return {
      id: `${lane}-${laneIndex}`,
      type: 'design-motion',
      position: positions[index]!,
      data: {
        label,
        lane,
        status: laneStatus(laneIndex, lane === 'signal' ? activeSignal : activeState, step),
      },
    };
  });

  const links = LINKS[problem.layout];
  const activeLink = step % links.length;
  const edges: Edge[] = [];
  for (const lane of ['signal', 'state'] as const) {
    links.forEach(([from, to], index) => {
      const source = `${lane}-${from}`;
      const target = `${lane}-${to}`;
      const sourcePosition = positions[from + (lane === 'state' ? 3 : 0)]!;
      const targetPosition = positions[to + (lane === 'state' ? 3 : 0)]!;
      const vertical = targetPosition.y > sourcePosition.y + 30;
      const active = index === activeLink;
      edges.push({
        id: `${lane}-${from}-${to}`,
        source,
        target,
        sourceHandle: vertical ? 'source-bottom' : 'source-right',
        targetHandle: vertical ? 'target-top' : 'target-left',
        type: 'default',
        animated: running && active,
        className: `design-motion-edge is-${lane}${active ? ' is-active' : ''}`,
        style: { strokeWidth: active ? 1.8 : 1.05, strokeDasharray: active ? '6 5' : '3 7' },
      });
    });
  }
  return { nodes, edges };
}

function DesignMiniCanvasInner({
  problem,
  step,
  running,
}: {
  problem: DesignProblem;
  step: number;
  running: boolean;
}) {
  const scene = useMemo(() => buildMotionScene(problem, step, running), [problem, running, step]);
  return (
    <ReactFlow
      nodes={scene.nodes}
      edges={scene.edges}
      nodeTypes={MOTION_NODE_TYPES}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      zoomOnScroll={false}
      zoomOnPinch={false}
      panOnDrag={false}
      preventScrolling={false}
      fitView
      fitViewOptions={{ padding: 0.055, maxZoom: 1.08 }}
      proOptions={{ hideAttribution: true }}
      aria-label={`${problem.title} dual motion canvas`}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} size={0.85} />
    </ReactFlow>
  );
}

export function DesignMiniCanvas(props: {
  problem: DesignProblem;
  step: number;
  running: boolean;
}) {
  return (
    <ReactFlowProvider>
      <DesignMiniCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
