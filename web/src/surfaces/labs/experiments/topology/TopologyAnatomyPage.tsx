import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  FocusIcon,
  Layers3Icon,
  Link2Icon,
  MousePointer2Icon,
  RefreshCwIcon,
  RouteIcon,
  ScissorsIcon,
  SparklesIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useWindowMetrics } from '../useWindowMetrics';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import {
  TOPOLOGY_CHAPTERS,
  type TopologyChapter,
  type TopologyChapterId,
} from './topologyAnatomyData';
import {
  MiniTopologyCanvas,
  TOPOLOGY_EDGE_TYPES,
  TRACED_SYSTEMS,
  sceneStatus,
  type TopologyFlowEdge,
} from './topologyAnatomyFlow';
import '../experiments-chrome.css';
import './TopologyAnatomyPage.css';

const CHAPTER_GAP = 132;

type SurfaceMetrics = {
  width: number;
  height: number;
  compact: boolean;
};

type TopologyChapterNodeData = Record<string, unknown> & {
  chapter: TopologyChapter;
  active: boolean;
  compact: boolean;
  first: boolean;
  last: boolean;
};

type TopologyChapterFlowNode = Node<TopologyChapterNodeData, 'topology-chapter'>;

function readSurfaceMetrics(): SurfaceMetrics {
  if (typeof window === 'undefined') return { width: 920, height: 520, compact: false };
  if (window.innerWidth < 640) {
    return {
      width: Math.max(304, window.innerWidth - 28),
      height: 690,
      compact: true,
    };
  }
  if (window.innerWidth < 960) {
    return {
      width: Math.max(600, window.innerWidth - 72),
      height: 570,
      compact: false,
    };
  }
  return { width: 920, height: 520, compact: false };
}

function TopologyChapterNode({ data }: NodeProps<TopologyChapterFlowNode>) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cycleEnabled, setCycleEnabled] = useState(false);
  const [bridgeEnabled, setBridgeEnabled] = useState(true);
  const selected = data.chapter.nodes.find((node) => node.id === selectedId);
  const selectNode = useCallback((id: string) => {
    setSelectedId((current) => (current === id ? null : id));
  }, []);
  const status = sceneStatus(data.chapter, cycleEnabled, bridgeEnabled);
  const insight =
    data.chapter.id === 'structures' && cycleEnabled
      ? 'The new F → C back-edge closes a loop. No vertex inside that loop can reach in-degree zero, so topological ordering stops.'
      : data.chapter.id === 'components' && !bridgeEnabled
        ? 'With C — D removed, no route crosses between the two regions. The graph now has two connected components.'
        : (selected?.teaching ?? data.chapter.takeaway);
  const traceSystem = () => {
    const index = TRACED_SYSTEMS.indexOf(selectedId as (typeof TRACED_SYSTEMS)[number]);
    setSelectedId(index < TRACED_SYSTEMS.length - 1 ? (TRACED_SYSTEMS[index + 1] ?? null) : null);
  };

  return (
    <article
      className={cn(
        'topology-chapter-node',
        `is-${data.chapter.accent}`,
        data.active && 'is-current',
      )}
      data-chapter={data.chapter.id}
      data-testid={`topology-chapter-${data.chapter.id}`}
    >
      {!data.first ? <span className="topology-chapter-node__socket" aria-hidden="true" /> : null}
      {!data.last ? <span className="topology-chapter-node__tab" aria-hidden="true" /> : null}
      {!data.first ? (
        <Handle id="chapter-in" type="target" position={Position.Top} className="puzzle-anchor" />
      ) : null}
      {!data.last ? (
        <Handle
          id="chapter-out"
          type="source"
          position={Position.Bottom}
          className="puzzle-anchor"
        />
      ) : null}

      <header className="topology-chapter-node__header">
        <span className="topology-chapter-node__index">{data.chapter.index}</span>
        <span className="topology-chapter-node__heading">
          <small>{data.chapter.eyebrow}</small>
          <strong>{data.chapter.title}</strong>
        </span>
        <span className="topology-chapter-node__metrics">
          {data.chapter.metrics.map((metric) => (
            <span key={metric}>{metric}</span>
          ))}
        </span>
      </header>

      <div className="topology-chapter-node__canvas nodrag nowheel nopan">
        <MiniTopologyCanvas
          chapter={data.chapter}
          compact={data.compact}
          selectedId={selectedId}
          cycleEnabled={cycleEnabled}
          bridgeEnabled={bridgeEnabled}
          onSelect={selectNode}
        />
        <span
          className={cn(
            'topology-chapter-node__status',
            data.chapter.id === 'structures' && cycleEnabled && 'is-danger',
          )}
          aria-live="polite"
        >
          <span /> {status}
        </span>
        <div className="topology-chapter-node__actions">
          {data.chapter.id === 'structures' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setCycleEnabled((current) => !current);
                setSelectedId(cycleEnabled ? null : 'structure-f');
              }}
            >
              {cycleEnabled ? <RefreshCwIcon size={12} /> : <Link2Icon size={12} />}
              {cycleEnabled ? 'Repair the DAG' : 'Add a back-edge'}
            </button>
          ) : null}
          {data.chapter.id === 'components' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setBridgeEnabled((current) => !current);
                setSelectedId(bridgeEnabled ? 'component-c' : null);
              }}
            >
              {bridgeEnabled ? <ScissorsIcon size={12} /> : <Link2Icon size={12} />}
              {bridgeEnabled ? 'Cut the bridge' : 'Join the regions'}
            </button>
          ) : null}
          {data.chapter.id === 'systems' ? (
            <button tabIndex={0} type="button" onClick={traceSystem}>
              <RouteIcon size={12} />
              {selectedId === 'system-deliver' ? 'Reset trace' : 'Trace the system'}
            </button>
          ) : null}
          {selectedId ? (
            <button tabIndex={0} type="button" onClick={() => setSelectedId(null)}>
              <MousePointer2Icon size={12} /> Clear focus
            </button>
          ) : null}
        </div>
      </div>

      <footer className="topology-chapter-node__footer">
        <div className="topology-chapter-node__description">
          <p>{data.chapter.description}</p>
          <div aria-label={`${data.chapter.title} vocabulary`}>
            {data.chapter.terms.map((term) => (
              <span key={term}>{term}</span>
            ))}
          </div>
        </div>
        <aside className="topology-chapter-node__insight" aria-live="polite">
          <span>
            <SparklesIcon size={12} /> Look here
          </span>
          <p>{insight}</p>
        </aside>
      </footer>
    </article>
  );
}

const ATLAS_NODE_TYPES = { 'topology-chapter': TopologyChapterNode };

function atlasNodes(
  surface: SurfaceMetrics,
  activeChapter: TopologyChapterId,
): TopologyChapterFlowNode[] {
  return TOPOLOGY_CHAPTERS.map((chapter, index) => ({
    id: `topology-chapter:${chapter.id}`,
    type: 'topology-chapter',
    position: { x: 0, y: index * (surface.height + CHAPTER_GAP) },
    width: surface.width,
    height: surface.height,
    style: { width: surface.width, height: surface.height },
    draggable: false,
    connectable: false,
    selectable: true,
    focusable: false,
    data: {
      chapter,
      active: activeChapter === chapter.id,
      compact: surface.compact,
      first: index === 0,
      last: index === TOPOLOGY_CHAPTERS.length - 1,
    },
  }));
}

function atlasEdges(): TopologyFlowEdge[] {
  return TOPOLOGY_CHAPTERS.slice(0, -1).map((chapter, index) => {
    const next = TOPOLOGY_CHAPTERS[index + 1];
    return {
      id: `topology-chapter-link:${chapter.id}`,
      type: 'topology-link',
      source: `topology-chapter:${chapter.id}`,
      target: `topology-chapter:${next?.id ?? chapter.id}`,
      sourceHandle: 'chapter-out',
      targetHandle: 'chapter-in',
      label: `${chapter.title} → ${next?.eyebrow ?? ''}`,
      selectable: false,
      data: {
        accent: next?.accent ?? chapter.accent,
        active: false,
        muted: false,
        outer: true,
      },
    };
  });
}

function TopologyAtlasFlow({ onBack }: TopologyAnatomyPageProps) {
  const surface = useWindowMetrics(readSurfaceMetrics);
  const [activeChapter, setActiveChapter] = useState<TopologyChapterId>('primitives');
  const { fitView } = useReactFlow<TopologyChapterFlowNode, TopologyFlowEdge>();
  const nodes = useMemo(() => atlasNodes(surface, activeChapter), [activeChapter, surface]);
  const edges = useMemo(atlasEdges, []);

  const focusChapter = useCallback(
    (id: TopologyChapterId, duration = 420) => {
      setActiveChapter(id);
      void fitView({
        nodes: [{ id: `topology-chapter:${id}` }],
        padding: surface.compact ? 0.06 : 0.14,
        minZoom: 0.34,
        maxZoom: 1,
        duration,
      });
    },
    [fitView, surface.compact],
  );

  // Re-frame on mount and resize only. Keyed on `activeChapter` too, every
  // chapter change re-ran this a frame later with duration 0 and cut off the
  // animated pan `focusChapter` had just started.
  const activeChapterRef = useRef(activeChapter);
  activeChapterRef.current = activeChapter;
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => focusChapter(activeChapterRef.current, 0));
    return () => window.cancelAnimationFrame(frame);
  }, [focusChapter, surface.height, surface.width]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest('button')) return;
    const index = TOPOLOGY_CHAPTERS.findIndex((chapter) => chapter.id === activeChapter);
    if (event.key === 'ArrowDown' || event.key === 'PageDown') {
      const next = TOPOLOGY_CHAPTERS[Math.min(TOPOLOGY_CHAPTERS.length - 1, index + 1)];
      if (next) focusChapter(next.id);
      event.preventDefault();
    } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
      const previous = TOPOLOGY_CHAPTERS[Math.max(0, index - 1)];
      if (previous) focusChapter(previous.id);
      event.preventDefault();
    } else if (event.key.toLowerCase() === 'f') {
      focusChapter(activeChapter);
      event.preventDefault();
    } else if (event.key === 'Escape') {
      onBack();
    }
  };

  return (
    <div
      className="topology-anatomy-page"
      data-testid="topology-anatomy-page"
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <ReactFlow<TopologyChapterFlowNode, TopologyFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={ATLAS_NODE_TYPES}
        edgeTypes={TOPOLOGY_EDGE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        minZoom={0.22}
        maxZoom={1.14}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_, node) => focusChapter(node.data.chapter.id)}
        aria-label="Graph topology anatomy — canvas of nested canvases"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.1} />
        <Panel position="top-left" className="nodrag topology-anatomy-page__chrome">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Experiment Project · 04"
            title="Graph Topology Anatomy"
            spine={TOPOLOGY_CHAPTERS.map((chapter) => ({
              id: chapter.id,
              label: chapter.eyebrow,
              active: chapter.id === activeChapter,
              onClick: () => focusChapter(chapter.id),
            }))}
            trailing={
              <span>
                <Layers3Icon size={11} /> 5 nested canvases
              </span>
            }
          />
        </Panel>
        <Panel position="bottom-center" className="nodrag">
          <span className="experiments-chrome-caption topology-anatomy-page__caption">
            <FocusIcon size={12} /> Select a node for its anatomy · use ↑ ↓ to move between canvases
          </span>
        </Panel>
        <MiniMap
          position="bottom-left"
          pannable
          zoomable
          nodeColor="var(--panel2)"
          maskColor="color-mix(in srgb, var(--bg) 64%, transparent)"
        />
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

type TopologyAnatomyPageProps = {
  onBack: () => void;
};

export function TopologyAnatomyPage(props: TopologyAnatomyPageProps) {
  return (
    <ReactFlowProvider>
      <TopologyAtlasFlow {...props} />
    </ReactFlowProvider>
  );
}
