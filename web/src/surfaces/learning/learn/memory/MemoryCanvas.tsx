import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  useStore,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import { ArrowUpRightIcon } from 'lucide-react';
import '@xyflow/react/dist/style.css';
import { followMemoryLink, type MemoryCatalogGroup } from './MemoryCatalog';

type MemoryNode = Node<{ group: MemoryCatalogGroup; open: (href: string) => void }, 'collection'>;

function CollectionLink({ group, open }: MemoryNode['data']) {
  return (
    <a
      className="mem-collection nodrag nopan"
      data-family={group.id}
      href={group.href}
      aria-label={'Explore ' + group.label}
      onClick={(event) => followMemoryLink(event, open)}
    >
      <div className="mem-collection-plate">
        <img src={group.image} alt="" draggable={false} />
        <span>
          <group.icon size={16} aria-hidden="true" />
        </span>
      </div>
      <div className="mem-collection-caption">
        <strong>{group.label}</strong>
        <ArrowUpRightIcon size={14} aria-hidden="true" />
        <small>{group.summary}</small>
      </div>
    </a>
  );
}

function CollectionNode({ data }: NodeProps<MemoryNode>) {
  return (
    <>
      <Handle type="target" id="left" position={Position.Left} />
      <Handle type="target" id="top" position={Position.Top} />
      <Handle type="target" id="right" position={Position.Right} />
      <CollectionLink {...data} />
      <Handle type="source" id="out-right" position={Position.Right} />
      <Handle type="source" id="out-bottom" position={Position.Bottom} />
      <Handle type="source" id="out-left" position={Position.Left} />
    </>
  );
}

const nodeTypes = { collection: CollectionNode };
const slots = [
  { x: 0, y: 0 },
  { x: 242, y: 0 },
  { x: 242, y: 166 },
  { x: 0, y: 166 },
];
const connections = [
  ['out-right', 'left'],
  ['out-bottom', 'top'],
  ['out-left', 'right'],
] as const;
const fitOptions = { padding: 0.2, maxZoom: 1.3 };

function FitCollections({ groups }: { groups: MemoryCatalogGroup[] }) {
  const { fitView } = useReactFlow();
  const width = useStore((state) => state.width);
  const height = useStore((state) => state.height);
  useEffect(() => {
    if (width && height) void fitView(fitOptions);
  }, [groups, fitView, width, height]);
  return null;
}

export function MemoryCanvas({
  groups,
  onOpen,
}: {
  groups: MemoryCatalogGroup[];
  onOpen: (href: string) => void;
}) {
  const [graphVisible, setGraphVisible] = useState(false);
  const measureGraph = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const sync = () => setGraphVisible(element.clientWidth > 0 && element.clientHeight > 0);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const nodes = useMemo<MemoryNode[]>(
    () =>
      groups.map((group, index) => ({
        id: group.id,
        type: 'collection',
        data: { group, open: onOpen },
        width: 204,
        height: 132,
        position: slots[index]!,
      })),
    [groups, onOpen],
  );
  const edges = useMemo<Edge[]>(
    () =>
      groups.slice(1).map((group, index) => ({
        id: groups[index]!.id + '-' + group.id,
        source: groups[index]!.id,
        target: group.id,
        sourceHandle: connections[index]![0],
        targetHandle: connections[index]![1],
        type: 'smoothstep',
      })),
    [groups],
  );

  return (
    <section className="mem-map" aria-label="Memory learning map">
      <header className="mem-map-header">
        <h2>Learning map</h2>
        <span>{groups.length} collections</span>
      </header>
      <div className="mem-map-graph" ref={measureGraph}>
        {graphVisible && (
          <ReactFlow<MemoryNode>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={fitOptions}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            deleteKeyCode={null}
            minZoom={0.35}
            maxZoom={2.2}
            zoomOnScroll={false}
            preventScrolling={false}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={17}
              size={1.1}
              color="var(--mem-map-dot)"
            />
            <FitCollections groups={groups} />
            <Controls
              position="bottom-left"
              orientation="horizontal"
              showInteractive={false}
              fitViewOptions={fitOptions}
            />
          </ReactFlow>
        )}
      </div>
      <div className="mem-map-list">
        {groups.map((group) => (
          <CollectionLink key={group.id} group={group} open={onOpen} />
        ))}
      </div>
    </section>
  );
}
