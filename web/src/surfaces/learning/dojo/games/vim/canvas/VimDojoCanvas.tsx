import { useRef } from 'react';
import { ReactFlow, ReactFlowProvider, Background, BackgroundVariant, Panel } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { cn } from '@/lib/utils/cn';
import { KeyboardHud } from '../ui/KeyboardHud';
import { onVimFlowError } from './canvasFlowErrors';
import { vimNodeTypes } from './nodes';
import { useVimGame } from './VimGameProvider';
import { useStudioLayout } from './hooks/useStudioLayout';
import { VimLayoutProvider } from './VimLayoutContext';

const proOptions = { hideAttribution: true };
const flowStyle = { width: '100%', height: '100%' } as const;

function VimDojoFlow() {
  const containerRef = useRef<HTMLDivElement>(null);
  const { grid } = useVimGame();

  const { nodes, onNodesChange, cellSize } = useStudioLayout(grid, containerRef);

  return (
    <VimLayoutProvider cellSize={cellSize}>
      <div ref={containerRef} className="size-full min-h-0">
        <ReactFlow
          nodes={nodes}
          onNodesChange={onNodesChange}
          nodeTypes={vimNodeTypes}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          preventScrolling
          minZoom={1}
          maxZoom={1}
          proOptions={proOptions}
          onError={onVimFlowError}
          className="vim-dojo-canvas"
          style={flowStyle}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--edge)" />
          <Panel position="bottom-right" className="!mb-4 !mr-4">
            <KeyboardHud />
          </Panel>
        </ReactFlow>
      </div>
    </VimLayoutProvider>
  );
}

export function VimDojoCanvas({ className }: { className?: string }) {
  return (
    <div className={cn('size-full min-h-0', className)}>
      <ReactFlowProvider>
        <VimDojoFlow />
      </ReactFlowProvider>
    </div>
  );
}
