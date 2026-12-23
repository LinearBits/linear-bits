import { ScanSearchIcon } from 'lucide-react';
import { EmptyState } from '@linearbits/design/components';
import { useCanvasFrame, useCanvasStatic } from '@/surfaces/collaboration/canvas/CanvasContext';

export function InspectorPaneContent() {
  const { plugin } = useCanvasStatic();
  const { frame } = useCanvasFrame();
  const { selectedNode } = useCanvasStatic();
  const Inspector = plugin.Inspector;
  if (!Inspector) {
    return (
      <EmptyState
        icon={<ScanSearchIcon className="h-5 w-5" />}
        title="No inspector"
        hint="This problem exposes no element details."
      />
    );
  }
  return <Inspector frame={frame} selectedNode={selectedNode} />;
}
