import {
  createContext,
  memo,
  useContext,
  useCallback,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  MiniMap,
  useReactFlow,
  useStore,
  type Edge,
  type Node,
  type NodeProps,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

export type CourseFlowNode = Node<
  {
    label: ReactNode;
    ariaLabel: string;
    onActivate?: () => void;
    testId?: string;
    variant?: 'section' | 'course' | 'topic';
    dimmed?: boolean;
    tone?: 'accent' | 'good' | 'warn' | 'neutral';
    active?: boolean;
    onHover?: (hovered: boolean) => void;
  },
  'courseNode'
>;

function FlowCard({
  data,
  sourcePosition = Position.Bottom,
  targetPosition = Position.Top,
}: NodeProps<CourseFlowNode>) {
  const flow = useReactFlow();
  const Tag = data.onActivate ? 'button' : 'div';
  return (
    <>
      <Handle type="target" position={targetPosition} isConnectable={false} />
      <Tag
        {...(data.onActivate ? { type: 'button' as const, tabIndex: 0 } : {})}
        className="course-flow-node"
        data-variant={data.variant ?? 'topic'}
        data-tone={data.tone ?? 'accent'}
        data-active={data.active || undefined}
        data-dimmed={data.dimmed || undefined}
        data-testid={data.testId}
        aria-label={data.ariaLabel}
        onClick={data.onActivate}
        onMouseEnter={() => data.onHover?.(true)}
        onMouseLeave={() => data.onHover?.(false)}
        onFocus={(event) => {
          data.onHover?.(true);
          const button = event.currentTarget;
          if (!button.matches(':focus-visible')) return;
          const surface = button.closest('.react-flow');
          if (!surface) return;
          const bounds = surface.getBoundingClientRect();
          const toolbar = surface.querySelector('.course-canvas__toolbar')?.getBoundingClientRect();
          const rect = button.getBoundingClientRect();
          if (
            rect.left >= bounds.left &&
            rect.right <= bounds.right &&
            rect.top >= (toolbar?.bottom ?? bounds.top) &&
            rect.bottom <= bounds.bottom
          )
            return;
          const center = flow.screenToFlowPosition({
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
          });
          void flow.setCenter(center.x, center.y, { zoom: flow.getZoom() });
        }}
        onBlur={() => data.onHover?.(false)}
      >
        {data.label}
      </Tag>
      <Handle type="source" position={sourcePosition} isConnectable={false} />
    </>
  );
}

const nodeTypes = { courseNode: memo(FlowCard) };
interface CanvasGraph {
  nodes: CourseFlowNode[];
  edges: Edge[];
  viewKey: string;
  focusId?: string | undefined;
}
const emptyGraph: CanvasGraph = { nodes: [], edges: [], viewKey: '' };
const GraphContext = createContext<(graph: CanvasGraph) => void>(() => {});

export function useCourseCanvasColumns() {
  return useStore((state) =>
    state.width > 0 && state.width < 620 ? 1 : state.width > 0 && state.width < 880 ? 2 : 3,
  );
}

export function CourseCanvasGraph({ nodes, edges, viewKey, focusId }: CanvasGraph) {
  const publish = useContext(GraphContext);
  useLayoutEffect(() => {
    publish({ nodes, edges, viewKey, focusId });
  }, [publish, nodes, edges, viewKey, focusId]);
  return null;
}

function CanvasCamera({ nodes, viewKey, focusId, resetKey }: CanvasGraph & { resetKey: number }) {
  const { setViewport, viewportInitialized } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  const frame = useMemo(() => {
    if (!nodes.length) return null;
    const nodeWidth = (node: CourseFlowNode) => Number(node.style?.width ?? node.width ?? 220);
    const left = Math.min(...nodes.map((node) => node.position.x));
    const right = Math.max(...nodes.map((node) => node.position.x + nodeWidth(node)));
    const top = Math.min(...nodes.map((node) => node.position.y));
    const start = nodes.find((node) => node.id === focusId) ?? nodes[0]!;
    const gap = width < 560 ? 24 : 64;
    const zoom = Math.min(1.08, Math.max(0.82, (width - gap) / Math.max(1, right - left)));
    const center =
      (right - left) * zoom <= width - 16
        ? (left + right) / 2
        : start.position.x + nodeWidth(start) / 2;
    const inset = viewKey === 'catalog' ? (width < 620 ? 123 : 100) : width < 620 ? 180 : 146;
    const focusBelowScreen = focusId && (start.position.y - top + 100) * zoom > height - inset;
    return {
      x: Math.round(width / 2 - center * zoom),
      y: Math.round(inset - (focusBelowScreen ? start.position.y : top) * zoom),
      zoom,
    };
  }, [nodes, focusId, width, height, viewKey]);
  const x = frame?.x;
  const y = frame?.y;
  const zoom = frame?.zoom;
  useLayoutEffect(() => {
    if (
      viewportInitialized &&
      width &&
      height &&
      x !== undefined &&
      y !== undefined &&
      zoom !== undefined
    ) {
      void setViewport({ x, y, zoom });
    }
  }, [setViewport, viewportInitialized, width, height, viewKey, x, y, zoom, resetKey]);
  return null;
}

export function CourseCanvas({
  children,
  resetKey = 0,
}: {
  children: ReactNode;
  resetKey?: number;
}) {
  const [graph, setGraph] = useState<CanvasGraph>(emptyGraph);
  const publish = useCallback((next: CanvasGraph) => {
    setGraph((current) => {
      const measured = new Map(current.nodes.map((node) => [node.id, node.measured]));
      return {
        ...next,
        nodes: next.nodes.map((node) => {
          const size = measured.get(node.id);
          return size ? { ...node, measured: size } : node;
        }),
      };
    });
  }, []);
  const updateNodes = useCallback((changes: NodeChange<CourseFlowNode>[]) => {
    setGraph((current) => ({ ...current, nodes: applyNodeChanges(changes, current.nodes) }));
  }, []);
  return (
    <GraphContext.Provider value={publish}>
      <ReactFlow<CourseFlowNode>
        className="course-flow"
        aria-label="Course map"
        nodes={graph.nodes}
        onNodesChange={updateNodes}
        edges={graph.edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        minZoom={0.15}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.1} color="var(--border)" />
        <CanvasCamera {...graph} resetKey={resetKey} />
        {children}
        <Controls
          position="bottom-left"
          orientation="horizontal"
          showInteractive={false}
          fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
        />
        <MiniMap
          style={{ width: 128, height: 78 }}
          position="bottom-right"
          pannable
          zoomable
          ariaLabel="Course map overview"
        />
      </ReactFlow>
    </GraphContext.Provider>
  );
}
