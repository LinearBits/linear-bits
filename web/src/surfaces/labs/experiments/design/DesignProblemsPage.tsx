import { useMemo } from 'react';
import { Background, BackgroundVariant, Panel, ReactFlow, ReactFlowProvider } from '@xyflow/react';
import { FocusIcon } from 'lucide-react';
import { ExperimentsChromeStrip } from '../ExperimentsChromeStrip';
import '../experiments-chrome.css';
import {
  DesignProblemCardNode,
  type DesignProblemFlowNode,
} from './components/DesignProblemCardNode';
import { DESIGN_PROBLEMS } from '@/content/designProblems';
import './DesignProblemsPage.css';

const DESIGN_NODE_TYPES = { 'design-problem-card': DesignProblemCardNode };

function DesignProblemsFlow({ onBack }: DesignProblemsPageProps) {
  const nodes = useMemo<DesignProblemFlowNode[]>(
    () =>
      DESIGN_PROBLEMS.map((problem, index) => ({
        id: problem.id,
        type: 'design-problem-card',
        position: {
          x: (index % 2) * 654,
          y: Math.floor(index / 2) * 256,
        },
        data: {
          index: String(index + 1).padStart(2, '0'),
          problem,
        },
      })),
    [],
  );

  return (
    <div className="design-problems-page" data-testid="design-problems-page">
      <ReactFlow
        nodes={nodes}
        edges={[]}
        nodeTypes={DESIGN_NODE_TYPES}
        defaultViewport={{ x: 28, y: 68, zoom: 0.92 }}
        minZoom={0.32}
        maxZoom={1.18}
        nodesConnectable={false}
        onlyRenderVisibleElements
        proOptions={{ hideAttribution: true }}
        aria-label="Thirty design problem animations"
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.05} />
        <Panel position="top-left" className="nodrag">
          <ExperimentsChromeStrip
            onBack={onBack}
            backLabel="Back to experiment projects"
            meta="Design Motion · 30"
            title="Design Problem Atlas"
            trailing={<span>2 flows + 1 illustration</span>}
          />
        </Panel>
        <Panel position="bottom-center" className="nodrag">
          <span className="experiments-chrome-caption">
            <FocusIcon size={12} /> Drag the atlas · scroll to zoom · run any study
          </span>
        </Panel>
      </ReactFlow>
    </div>
  );
}

type DesignProblemsPageProps = {
  onBack: () => void;
};

export function DesignProblemsPage(props: DesignProblemsPageProps) {
  return (
    <ReactFlowProvider>
      <DesignProblemsFlow {...props} />
    </ReactFlowProvider>
  );
}
