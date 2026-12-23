import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Panel,
  ReactFlow,
  ReactFlowProvider,
} from '@xyflow/react';
import { FocusIcon, PlayIcon } from 'lucide-react';
import { AlgorithmCardNode, type AlgorithmFlowNode } from './components/AlgorithmCardNode';
import './AlgorithmMotionPage.css';
import '../experiments-chrome.css';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';

const ALGORITHM_NODE_TYPES = { 'algorithm-card': AlgorithmCardNode };

function AlgorithmMotionFlow({ onBack }: AlgorithmMotionPageProps) {
  const nodes = useMemo<AlgorithmFlowNode[]>(
    () => [
      {
        id: 'heap',
        type: 'algorithm-card',
        position: { x: 0, y: 0 },
        data: {
          kind: 'heap',
          index: '01',
          eyebrow: 'Tree structure',
          title: 'Heap Motion',
          description:
            'Insert a value and watch sift-up restore the max-heap invariant in real time.',
          complexity: ['insert O(log n)', 'peek O(1)', 'tree'],
          accent: 'amber',
        },
      },
      {
        id: 'shortest-path',
        type: 'algorithm-card',
        position: { x: 452, y: 0 },
        data: {
          kind: 'shortest-path',
          index: '02',
          eyebrow: 'Graph search',
          title: 'Shortest Path',
          description:
            'See Dijkstra settle a frontier and illuminate the cheapest route across the graph.',
          complexity: ['O((V+E) log V)', 'Dijkstra', 'weighted'],
          accent: 'violet',
        },
      },
      {
        id: 'dynamic-programming',
        type: 'algorithm-card',
        position: { x: 0, y: 350 },
        data: {
          kind: 'dynamic-programming',
          index: '03',
          eyebrow: 'State reuse',
          title: 'Dynamic Programming',
          description:
            'Watch a compact memo table reuse solved states until the final answer snaps into place.',
          complexity: ['O(rows × cols)', 'tabulation', 'memo'],
          accent: 'pink',
        },
      },
      {
        id: 'duplicate-missing',
        type: 'algorithm-card',
        position: { x: 452, y: 350 },
        data: {
          kind: 'duplicate-missing',
          index: '04',
          eyebrow: 'Bitwise algebra',
          title: 'Find Duplicate + Missing',
          description:
            'XOR the range with the array, isolate one differing bit, split both sets, then classify the surviving pair.',
          complexity: ['O(n) time', 'O(1) space', 'XOR + math'],
          accent: 'mint',
        },
      },
      {
        id: 'floyd-duplicate',
        type: 'algorithm-card',
        position: { x: 226, y: 700 },
        data: {
          kind: 'floyd-duplicate',
          index: '05',
          eyebrow: 'Jump-link cycle',
          title: 'Find Duplicate Number',
          description:
            'Treat values as jump links, race tortoise and hare until they meet, then walk to the cycle entrance — the duplicate.',
          complexity: ['O(n) time', 'O(1) space', 'Floyd'],
          accent: 'cyan',
        },
      },
    ],
    [],
  );

  return (
    <div className="algorithm-motion-page" data-testid="algorithm-motion-page">
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={ALGORITHM_NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.045, minZoom: 0.5, maxZoom: 1.02 }}
        minZoom={0.32}
        maxZoom={1.22}
        proOptions={{ hideAttribution: true }}
        aria-label="Algorithm motion canvas"
      >
        <Background variant={BackgroundVariant.Dots} gap={25} size={1.1} />
        <Panel position="top-left" className="nodrag">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Experiment Project · 02"
            title="Algorithm Motion Lab"
            spine={[
              { id: 'tokenizers', label: 'Tokenizer' },
              { id: 'algorithms', label: 'Algorithms', active: true },
            ]}
            trailing={
              <span>
                <PlayIcon size={11} /> 5 simulations
              </span>
            }
          />
        </Panel>
        <Panel position="bottom-center" className="nodrag">
          <span className="experiments-chrome-caption">
            <FocusIcon size={12} /> Play each card or step frame by frame
          </span>
        </Panel>
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}

type AlgorithmMotionPageProps = {
  onBack: () => void;
};

export function AlgorithmMotionPage(props: AlgorithmMotionPageProps) {
  return (
    <ReactFlowProvider>
      <AlgorithmMotionFlow {...props} />
    </ReactFlowProvider>
  );
}
