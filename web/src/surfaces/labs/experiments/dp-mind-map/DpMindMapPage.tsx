import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  BinaryIcon,
  BrainCircuitIcon,
  EyeIcon,
  EyeOffIcon,
  FootprintsIcon,
  GitForkIcon,
  Grid3X3Icon,
  OrbitIcon,
  PackageOpenIcon,
  ScissorsIcon,
  SparklesIcon,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import {
  DP_MIND_MAP_BRANCHES,
  DP_MIND_MAP_FRONTIER_COUNT,
  DP_MIND_MAP_LEARN_COUNT,
  DP_MIND_MAP_SOURCES,
  learnProblemsForBranch,
  type DpMindMapAccent,
  type DpMindMapBranch,
} from './dpMindMapData';
import './DpMindMapPage.css';
import '../experiments-chrome.css';

type DpMindMapPageProps = {
  onBack: () => void;
};

type BranchNodeData = {
  branch: DpMindMapBranch;
  learnTitles: readonly string[];
  recallMode: boolean;
  revealed: boolean;
  active: boolean;
  onActivate: (id: string) => void;
};

type CoreNodeData = {
  learnCount: number;
  frontierCount: number;
};

type BranchFlowNode = Node<BranchNodeData, 'dp-branch'>;
type CoreFlowNode = Node<CoreNodeData, 'dp-core'>;
type DpMindMapNode = BranchFlowNode | CoreFlowNode;

const BRANCH_ICONS: Record<string, LucideIcon> = {
  'sequence-prefix': FootprintsIcon,
  'choice-capacity': PackageOpenIcon,
  'grid-alignment': Grid3X3Icon,
  'interval-split': ScissorsIcon,
  'dag-tree': GitForkIcon,
  'encoded-state': BinaryIcon,
  'modes-chance-games': OrbitIcon,
};

const WIDE_LAYOUT: Record<
  string,
  {
    position: { x: number; y: number };
    sourceHandle: string;
    targetHandle: string;
  }
> = {
  'sequence-prefix': {
    position: { x: 0, y: 0 },
    sourceHandle: 'left-1',
    targetHandle: 'target-right',
  },
  'choice-capacity': {
    position: { x: 0, y: 210 },
    sourceHandle: 'left-2',
    targetHandle: 'target-right',
  },
  'grid-alignment': {
    position: { x: 0, y: 420 },
    sourceHandle: 'left-3',
    targetHandle: 'target-right',
  },
  'interval-split': {
    position: { x: 690, y: 0 },
    sourceHandle: 'right-1',
    targetHandle: 'target-left',
  },
  'dag-tree': {
    position: { x: 690, y: 210 },
    sourceHandle: 'right-2',
    targetHandle: 'target-left',
  },
  'encoded-state': {
    position: { x: 690, y: 420 },
    sourceHandle: 'right-3',
    targetHandle: 'target-left',
  },
  'modes-chance-games': {
    position: { x: 340, y: 455 },
    sourceHandle: 'bottom',
    targetHandle: 'target-top',
  },
};

const EDGE_ACCENTS: Record<DpMindMapAccent, string> = {
  blue: 'is-blue',
  amber: 'is-amber',
  mint: 'is-mint',
  violet: 'is-violet',
  pink: 'is-pink',
  lime: 'is-lime',
  rose: 'is-rose',
};

function wideLayoutFor(id: string) {
  const layout = WIDE_LAYOUT[id];
  if (!layout) throw new Error(`Missing DP mind-map layout for ${id}`);
  return layout;
}

function hiddenHandleClass() {
  return 'dp-mind-map-handle';
}

function CoreNode({ data }: NodeProps<CoreFlowNode>) {
  return (
    <section className="dp-mind-map-core" aria-label="Dynamic programming decision core">
      <Handle
        id="left-1"
        type="source"
        position={Position.Left}
        className={hiddenHandleClass()}
        style={{ top: '22%' }}
      />
      <Handle id="left-2" type="source" position={Position.Left} className={hiddenHandleClass()} />
      <Handle
        id="left-3"
        type="source"
        position={Position.Left}
        className={hiddenHandleClass()}
        style={{ top: '78%' }}
      />
      <Handle
        id="right-1"
        type="source"
        position={Position.Right}
        className={hiddenHandleClass()}
        style={{ top: '22%' }}
      />
      <Handle
        id="right-2"
        type="source"
        position={Position.Right}
        className={hiddenHandleClass()}
      />
      <Handle
        id="right-3"
        type="source"
        position={Position.Right}
        className={hiddenHandleClass()}
        style={{ top: '78%' }}
      />
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className={hiddenHandleClass()}
      />
      <div className="dp-mind-map-core__mark" aria-hidden="true">
        <BrainCircuitIcon size={24} strokeWidth={1.6} />
      </div>
      <span className="dp-mind-map-core__eyebrow">
        {data.learnCount} Learn patterns · {data.frontierCount} beyond
      </span>
      <h1>Dynamic Programming</h1>
      <p>Solve the smallest meaningful question once, then reuse it.</p>
      <ol className="dp-mind-map-core__route" aria-label="DP construction route">
        <li>
          <span>1</span>
          <strong>State</strong>
          <small>Name it</small>
        </li>
        <li>
          <span>2</span>
          <strong>Base</strong>
          <small>Small truths</small>
        </li>
        <li>
          <span>3</span>
          <strong>Move</strong>
          <small>Reuse</small>
        </li>
        <li>
          <span>4</span>
          <strong>Order</strong>
          <small>Deps first</small>
        </li>
      </ol>
    </section>
  );
}

function BranchNode({ data }: NodeProps<BranchFlowNode>) {
  const { branch, learnTitles, recallMode, revealed, active, onActivate } = data;
  const Icon = BRANCH_ICONS[branch.id] ?? SparklesIcon;
  const concealed = recallMode && !revealed;

  return (
    <button
      tabIndex={0}
      type="button"
      className="dp-mind-map-branch nodrag"
      data-accent={branch.accent}
      data-active={active || undefined}
      data-concealed={concealed || undefined}
      aria-label={`${branch.verb}: ${branch.title}`}
      aria-pressed={active}
      onClick={() => onActivate(branch.id)}
    >
      <Handle
        id="target-left"
        type="target"
        position={Position.Left}
        className={hiddenHandleClass()}
      />
      <Handle
        id="target-right"
        type="target"
        position={Position.Right}
        className={hiddenHandleClass()}
      />
      <Handle
        id="target-top"
        type="target"
        position={Position.Top}
        className={hiddenHandleClass()}
      />
      <Handle
        id="source-bottom"
        type="source"
        position={Position.Bottom}
        className={hiddenHandleClass()}
      />
      <span className="dp-mind-map-branch__head">
        <span className="dp-mind-map-branch__icon" aria-hidden="true">
          <Icon size={16} strokeWidth={1.7} />
        </span>
        <span className="dp-mind-map-branch__identity">
          <small>
            {branch.index} · {branch.verb}
          </small>
          <strong>{branch.title}</strong>
        </span>
        <span className="dp-mind-map-branch__count">
          {learnTitles.length}+{branch.frontier.length}
        </span>
      </span>
      <span className="dp-mind-map-branch__question">{branch.question}</span>
      <code>{branch.signature}</code>
      {concealed ? (
        <span className="dp-mind-map-branch__recall">
          <EyeOffIcon size={14} aria-hidden="true" />
          Name {learnTitles.length} Learn pattern{learnTitles.length === 1 ? '' : 's'} +{' '}
          {branch.frontier.length} frontier type{branch.frontier.length === 1 ? '' : 's'}
        </span>
      ) : (
        <span className="dp-mind-map-branch__chips" aria-label={`${branch.title} examples`}>
          {learnTitles.map((title) => (
            <span key={title} data-scope="learn">
              {title}
            </span>
          ))}
          {branch.frontier.map((title) => (
            <span key={title} data-scope="frontier">
              {title}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

const NODE_TYPES = {
  'dp-core': CoreNode,
  'dp-branch': BranchNode,
};

function DpMindMapFlow({ onBack }: DpMindMapPageProps) {
  const compact = useMediaQuery('(max-width: 719px)');
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [recallMode, setRecallMode] = useState(false);
  const [revealedBranches, setRevealedBranches] = useState<ReadonlySet<string>>(() => new Set());

  const activateBranch = useCallback(
    (id: string) => {
      setActiveBranchId(id);
      if (!recallMode) return;
      setRevealedBranches((current) => (current.has(id) ? current : new Set(current).add(id)));
    },
    [recallMode],
  );

  const toggleRecall = useCallback(() => {
    setRecallMode((current) => !current);
    setRevealedBranches(new Set());
    setActiveBranchId(null);
  }, []);

  const { nodes, edges } = useMemo(() => {
    const corePosition = compact ? { x: 0, y: 0 } : { x: 325, y: 205 };
    const branchNodes: BranchFlowNode[] = DP_MIND_MAP_BRANCHES.map((branch, index) => {
      const wideLayout = wideLayoutFor(branch.id);
      return {
        id: branch.id,
        type: 'dp-branch',
        position: compact ? { x: 8, y: 265 + index * 225 } : wideLayout.position,
        data: {
          branch,
          learnTitles: learnProblemsForBranch(branch).map(({ title }) => title),
          recallMode,
          revealed: revealedBranches.has(branch.id),
          active: activeBranchId === branch.id,
          onActivate: activateBranch,
        },
        draggable: false,
        selectable: false,
        focusable: false,
      };
    });

    const coreNode: CoreFlowNode = {
      id: 'dp-core',
      type: 'dp-core',
      position: corePosition,
      data: {
        learnCount: DP_MIND_MAP_LEARN_COUNT,
        frontierCount: DP_MIND_MAP_FRONTIER_COUNT,
      },
      draggable: false,
      selectable: false,
      focusable: false,
    };

    const mapEdges: Edge[] = compact
      ? DP_MIND_MAP_BRANCHES.map((branch, index) => ({
          id: `route-${branch.id}`,
          source: index === 0 ? 'dp-core' : (DP_MIND_MAP_BRANCHES[index - 1]?.id ?? 'dp-core'),
          target: branch.id,
          sourceHandle: index === 0 ? 'bottom' : 'source-bottom',
          targetHandle: 'target-top',
          type: 'smoothstep',
          animated: activeBranchId === branch.id,
          className: `dp-mind-map-edge ${EDGE_ACCENTS[branch.accent]}`,
        }))
      : DP_MIND_MAP_BRANCHES.map((branch) => {
          const layout = wideLayoutFor(branch.id);
          return {
            id: `route-${branch.id}`,
            source: 'dp-core',
            target: branch.id,
            sourceHandle: layout.sourceHandle,
            targetHandle: layout.targetHandle,
            type: 'smoothstep',
            animated: activeBranchId === branch.id,
            className: `dp-mind-map-edge ${EDGE_ACCENTS[branch.accent]}`,
          };
        });

    return { nodes: [coreNode, ...branchNodes] as DpMindMapNode[], edges: mapEdges };
  }, [activateBranch, activeBranchId, compact, recallMode, revealedBranches]);

  return (
    <div className="dp-mind-map-page" data-testid="dp-mind-map-page">
      <ReactFlow<DpMindMapNode, Edge>
        key={compact ? 'compact' : 'wide'}
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        onNodeClick={(_, node) => {
          if (node.type === 'dp-branch') activateBranch(node.id);
        }}
        fitView={!compact}
        fitViewOptions={{ padding: 0.12, minZoom: 0.52, maxZoom: 0.94 }}
        defaultViewport={compact ? { x: 42, y: 128, zoom: 1 } : { x: 0, y: 0, zoom: 0.8 }}
        minZoom={0.42}
        maxZoom={1.25}
        proOptions={{ hideAttribution: true }}
        aria-label="Dynamic programming mind map canvas"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.05} />
        <Panel position="top-left" className="dp-mind-map-page__chrome nodrag">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Experiment Project · DP"
            title="Dynamic Programming Mind Map"
            trailing={
              <span>
                {DP_MIND_MAP_BRANCHES.length} routes · {DP_MIND_MAP_LEARN_COUNT} Learn
              </span>
            }
          />
        </Panel>
        <Panel position="top-right" className="dp-mind-map-page__tools nodrag">
          <button
            tabIndex={0}
            type="button"
            className="dp-mind-map-recall-toggle"
            aria-pressed={recallMode}
            onClick={toggleRecall}
          >
            {recallMode ? <EyeIcon size={14} /> : <EyeOffIcon size={14} />}
            {recallMode ? 'Reveal by branch' : 'Recall mode'}
          </button>
        </Panel>
        <Panel position="bottom-left" className="dp-mind-map-page__sources nodrag">
          <span className="dp-mind-map-legend">
            <i data-scope="learn" /> In Learn
            <i data-scope="frontier" /> Map horizon
          </span>
          <span className="dp-mind-map-research">
            {DP_MIND_MAP_SOURCES.map((source) => (
              <a key={source.href} href={source.href} target="_blank" rel="noreferrer">
                {source.label}
              </a>
            ))}
          </span>
        </Panel>
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

export function DpMindMapPage(props: DpMindMapPageProps) {
  return (
    <ReactFlowProvider>
      <DpMindMapFlow {...props} />
    </ReactFlowProvider>
  );
}
