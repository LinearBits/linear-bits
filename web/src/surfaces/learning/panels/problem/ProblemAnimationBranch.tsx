import { lazy, Suspense } from 'react';
import { FilmIcon } from 'lucide-react';
import { useCanvasFrame, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import { useDesignHybridHidesTransport } from '@/shell/design/designHybridState';
import { AnimationTransport } from './AnimationTransport';
import { ProblemTreeNode } from './ProblemTree';

// Lazy so the problem chunk doesn't absorb the deferred viz body.
const VizPanelBody = lazy(() =>
  import('../visualize/VizPanelBody').then((module) => ({ default: module.VizPanelBody })),
);

/** The live animation for the problem, played from inside the problem node. */
export function ProblemAnimationBranch({ depth = 0, last }: { depth?: number; last: boolean }) {
  return (
    <ProblemTreeNode
      id="animation"
      label="Animation"
      depth={depth}
      icon={FilmIcon}
      defaultOpen
      last={last}
      leaf={<ProblemAnimation />}
    />
  );
}

function ProblemAnimation() {
  const { plugin } = useCanvasStatic();
  const { player } = useCanvasFrame();
  const hybridHidesTransport = useDesignHybridHidesTransport(plugin.meta.designHybrid);
  const hidesTransport = Boolean(plugin.meta.static) || hybridHidesTransport;

  return (
    <div
      className="problem-animation nodrag flex min-w-0 flex-col gap-2"
      data-testid="problem-animation"
    >
      <div className="flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-md">
        <Suspense fallback={null}>
          <VizPanelBody showTransport={false} />
        </Suspense>
      </div>
      {hidesTransport ? null : <AnimationTransport player={player} compact />}
    </div>
  );
}
