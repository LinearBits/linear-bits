import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ComponentType,
  type RefObject,
} from 'react';
import {
  applyNodeChanges,
  Background,
  Handle,
  NodeResizer,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type NodeChange,
  type NodeMouseHandler,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import {
  replacePracticePanelView,
  type PluginViewProps,
  type ProblemPlugin,
} from '@linear-anim/runtime';
import {
  deriveAlgorithmScene,
  type AlgorithmCanvasMeta,
  type AlgorithmNode,
  type AlgorithmScene,
} from './model';
import { isAlgorithmCanvasView, markAlgorithmCanvasView } from './marker';
import './algorithm-canvas.css';

export { isAlgorithmCanvasView, markAlgorithmCanvasView } from './marker';

type NodeGeometry = {
  position: { x: number; y: number };
  width: number;
  height: number;
};

const geometryByCanvas = new Map<string, Map<string, NodeGeometry>>();
const MAX_CACHED_CANVASES = 16;
let newestGeometryKey: string | undefined;

/** Each node's size as the scene lays it out, before anyone resizes it. */
const SceneSizes = createContext<ReadonlyMap<string, SceneSize>>(new Map());
type SceneSize = { width?: number | undefined; height?: number | undefined };

const MAX_TEXT_SCALE = 4;

/**
 * How much a resized node's text grows: the smaller of its width and height
 * ratios over the scene's size for it, so the text keeps fitting; never below 1.
 */
function nodeTextScale(size: SceneSize, base: SceneSize | undefined): number {
  if (!base?.width || !base.height || !size.width || !size.height) return 1;
  const ratio = Math.min(size.width / base.width, size.height / base.height);
  if (!Number.isFinite(ratio) || ratio <= 1) return 1;
  return Math.round(Math.min(MAX_TEXT_SCALE, ratio) * 100) / 100;
}

function AlgorithmNodeView({ id, data, selected, width, height }: NodeProps<AlgorithmNode>) {
  const horizontal = data.axis === 'LR';
  const textScale = nodeTextScale({ width, height }, useContext(SceneSizes).get(id));
  return (
    <article
      className={`algorithm-node is-${data.tone}${data.variant ? ` is-${data.variant}` : ''}`}
      style={textScale > 1 ? { ['--algorithm-node-text-scale' as string]: textScale } : undefined}
      data-text-scaled={textScale > 1 || undefined}
    >
      <NodeResizer
        isVisible={selected}
        minWidth={72}
        minHeight={40}
        lineClassName="algorithm-node-resizer__line"
        handleClassName="algorithm-node-resizer__handle"
      />
      <Handle
        id={horizontal ? 'target-left' : 'target-top'}
        type="target"
        position={horizontal ? Position.Left : Position.Top}
      />
      <header>
        <span>{data.eyebrow}</span>
        {data.pointers.length > 0 ? <strong>{data.pointers.join(' · ')}</strong> : null}
      </header>
      <div className="algorithm-node__body">
        <strong>{data.label}</strong>
        <span>{data.value}</span>
      </div>
      {data.details.length > 0 ? (
        <div className="algorithm-node__details">
          {data.details.map((detail) => (
            <span key={detail}>{detail}</span>
          ))}
        </div>
      ) : null}
      <Handle
        id={horizontal ? 'source-right' : 'source-bottom'}
        type="source"
        position={horizontal ? Position.Right : Position.Bottom}
      />
    </article>
  );
}

const NODE_TYPES = { 'algorithm-node': AlgorithmNodeView } satisfies NodeTypes;

function savedGeometry(key: string, nodes: AlgorithmNode[]): AlgorithmNode[] {
  const stored = geometryByCanvas.get(key);
  if (!stored) return nodes;
  return nodes.map((item) => {
    const geometry = stored.get(item.id);
    return geometry ? { ...item, ...geometry } : item;
  });
}

function rememberGeometry(key: string, nodes: AlgorithmNode[]) {
  if (key !== newestGeometryKey) geometryByCanvas.delete(key);
  geometryByCanvas.set(
    key,
    new Map(
      nodes.map((item) => [
        item.id,
        {
          position: { ...item.position },
          width: item.width ?? item.measured?.width ?? 112,
          height: item.height ?? item.measured?.height ?? 64,
        },
      ]),
    ),
  );
  newestGeometryKey = key;
  if (geometryByCanvas.size > MAX_CACHED_CANVASES) {
    geometryByCanvas.delete(geometryByCanvas.keys().next().value!);
  }
}

function mergeNodes(
  incoming: AlgorithmNode[],
  current: AlgorithmNode[],
  selectedNode: number | null | undefined,
): AlgorithmNode[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  return incoming.map((item) => {
    const previous = byId.get(item.id);
    const selected =
      selectedNode === undefined ? (previous?.selected ?? false) : item.data.index === selectedNode;
    // Prefer scene sizes so layout bumps (cell scale) apply; keep drag position.
    const width = item.width ?? previous?.width ?? previous?.measured?.width;
    const height = item.height ?? previous?.height ?? previous?.measured?.height;
    return {
      ...item,
      position: previous?.position ?? item.position,
      ...(width === undefined ? {} : { width }),
      ...(height === undefined ? {} : { height }),
      selected,
    };
  });
}

function CanvasViewport({
  hostRef,
  scene,
  onReset,
}: {
  hostRef: RefObject<HTMLElement | null>;
  scene: AlgorithmScene;
  onReset: () => void;
}) {
  const { fitView, zoomIn, zoomOut } = useReactFlow<AlgorithmNode, Edge>();
  const fit = useCallback(
    (duration = 180) => {
      const host = hostRef.current;
      if (!host || host.clientWidth < 8 || host.clientHeight < 8) return;
      void fitView({ padding: 0.08, minZoom: 0.35, maxZoom: 2.6, duration });
    },
    [fitView, hostRef],
  );

  const resetFrame = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (resetFrame.current !== undefined) cancelAnimationFrame(resetFrame.current);
    },
    [],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let frameId = requestAnimationFrame(() => fit(0));
    if (typeof ResizeObserver === 'undefined') return () => cancelAnimationFrame(frameId);
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => fit(120));
    });
    observer.observe(host);
    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [fit, hostRef, scene.signature]);

  const reset = () => {
    onReset();
    if (resetFrame.current !== undefined) cancelAnimationFrame(resetFrame.current);
    resetFrame.current = requestAnimationFrame(() => {
      resetFrame.current = requestAnimationFrame(() => {
        resetFrame.current = undefined;
        fit(220);
      });
    });
  };

  return (
    <Panel position="bottom-left" className="algorithm-canvas__tools nodrag">
      <button
        tabIndex={0}
        type="button"
        aria-label="Zoom in"
        onClick={() => void zoomIn({ duration: 150 })}
      >
        +
      </button>
      <button
        tabIndex={0}
        type="button"
        aria-label="Zoom out"
        onClick={() => void zoomOut({ duration: 150 })}
      >
        −
      </button>
      <button tabIndex={0} type="button" onClick={() => fit(180)}>
        Fit
      </button>
      <button tabIndex={0} type="button" onClick={reset}>
        Reset
      </button>
    </Panel>
  );
}

interface ReactCanvasSurfaceProps {
  geometryKey: string;
  title: string;
  status: string;
  scene: AlgorithmScene;
  selectedNode?: number | null;
  onSelectNode?: (node: number) => void;
  snapToGrid?: boolean;
  snapGrid?: [number, number];
}

function SurfaceInner({
  geometryKey,
  title,
  status,
  scene,
  selectedNode,
  onSelectNode,
  snapToGrid = false,
  snapGrid = [22, 22],
}: ReactCanvasSurfaceProps) {
  const hostRef = useRef<HTMLElement>(null);
  const initial = savedGeometry(geometryKey, scene.nodes);
  const [nodes, setNodes] = useNodesState<AlgorithmNode>(
    mergeNodes(initial, initial, selectedNode),
  );
  const prevKeyRef = useRef(geometryKey);
  const skipPersistRef = useRef(false);

  useEffect(() => {
    const keyChanged = prevKeyRef.current !== geometryKey;
    if (keyChanged) {
      prevKeyRef.current = geometryKey;
      skipPersistRef.current = true;
    }
    setNodes((current) =>
      mergeNodes(savedGeometry(geometryKey, scene.nodes), keyChanged ? [] : current, selectedNode),
    );
  }, [geometryKey, scene, selectedNode, setNodes]);

  useEffect(() => {
    if (skipPersistRef.current) {
      skipPersistRef.current = false;
      return;
    }
    rememberGeometry(geometryKey, nodes);
  }, [geometryKey, nodes]);

  const onNodesChange = useCallback(
    (changes: NodeChange<AlgorithmNode>[]) => {
      setNodes((current) => applyNodeChanges(changes, current));
    },
    [setNodes],
  );

  const onNodeClick: NodeMouseHandler<AlgorithmNode> = useCallback(
    (_event, item) => {
      if (onSelectNode && typeof item.data.index === 'number') onSelectNode(item.data.index);
    },
    [onSelectNode],
  );

  const sceneSizes = useMemo(
    () =>
      new Map<string, SceneSize>(
        scene.nodes.map((item) => [item.id, { width: item.width, height: item.height }]),
      ),
    [scene.nodes],
  );

  const reset = useCallback(() => {
    geometryByCanvas.delete(geometryKey);
    setNodes(mergeNodes(scene.nodes, scene.nodes, selectedNode));
  }, [geometryKey, scene.nodes, selectedNode, setNodes]);

  return (
    <section
      ref={hostRef}
      className="algorithm-canvas"
      data-react-canvas="true"
      data-canvas-layout={scene.layout}
      aria-label={`${title} interactive canvas`}
    >
      <SceneSizes.Provider value={sceneSizes}>
        <ReactFlow<AlgorithmNode, Edge>
          nodes={nodes}
          edges={scene.edges}
          onNodesChange={onNodesChange}
          onNodeClick={onNodeClick}
          nodeTypes={NODE_TYPES}
          nodesDraggable
          nodesConnectable={false}
          elementsSelectable
          snapToGrid={snapToGrid}
          snapGrid={snapGrid}
          panOnDrag
          panOnScroll={false}
          zoomOnScroll={false}
          minZoom={0.35}
          maxZoom={3}
          fitView
          fitViewOptions={{ padding: 0.08, minZoom: 0.35, maxZoom: 2.6 }}
          proOptions={{ hideAttribution: true }}
          aria-label={`${title} React Flow canvas`}
        >
          <Background gap={22} size={1.15} />
          <Panel position="top-left" className="algorithm-canvas__status nodrag" aria-live="polite">
            <span>current move</span>
            <strong>{status.toLowerCase().replace(/_/g, ' ')}</strong>
          </Panel>
          <Panel position="top-right" className="algorithm-canvas__mode nodrag">
            {scene.layout}
          </Panel>
          <CanvasViewport hostRef={hostRef} scene={scene} onReset={reset} />
        </ReactFlow>
      </SceneSizes.Provider>
    </section>
  );
}

export function ReactCanvasSurface(props: ReactCanvasSurfaceProps) {
  return (
    <ReactFlowProvider>
      <SurfaceInner {...props} />
    </ReactFlowProvider>
  );
}

export function makeAlgorithmCanvasView<S>(
  meta: AlgorithmCanvasMeta,
): ComponentType<PluginViewProps<S>> {
  function AlgorithmCanvasView({ frame, selectedNode, onSelectNode }: PluginViewProps<S>) {
    const scene = useMemo(
      () => deriveAlgorithmScene(meta, frame.state, frame.move.type),
      [frame.move.type, frame.state],
    );
    return (
      <ReactCanvasSurface
        geometryKey={meta.id}
        title={meta.title}
        status={frame.move.type}
        scene={scene}
        {...(selectedNode !== undefined ? { selectedNode } : {})}
        {...(onSelectNode ? { onSelectNode } : {})}
      />
    );
  }
  AlgorithmCanvasView.displayName = `AlgorithmCanvas(${meta.id})`;
  return markAlgorithmCanvasView(AlgorithmCanvasView);
}

export function canvasifyPlugin<I, S>(plugin: ProblemPlugin<I, S>): ProblemPlugin<I, S> {
  const View = isAlgorithmCanvasView(plugin.View)
    ? plugin.View
    : makeAlgorithmCanvasView<S>({
        id: plugin.meta.id,
        title: plugin.meta.title,
        tags: plugin.meta.tags,
        pattern: plugin.meta.summary,
      });
  const tabs = plugin.tabs?.map((tab) => ({
    ...tab,
    Panel: replacePracticePanelView(tab.Panel, View),
  }));
  return {
    ...plugin,
    View,
    meta: { ...plugin.meta, selfFitCanvas: true },
    ...(tabs ? { tabs } : {}),
  };
}
