import { useViewport } from '@xyflow/react';
import { cn } from '@/lib/utils/cn';
import type { AlignmentGuides } from '../layout/alignmentGuides';

/**
 * Draws the live alignment guides emitted while a node is dragged. Rendered as a
 * ReactFlow child in screen space (using the viewport transform) so the lines
 * stay crisp at 1px regardless of zoom. Center alignments render dashed so they
 * read apart from edge alignments.
 */
export function AlignmentGuideLayer({ guides }: { guides: AlignmentGuides | null }) {
  // Gate first, subscribe second: useViewport re-renders its caller on every
  // pan/zoom transform frame, and guides exist only during a single-node drag,
  // so the subscription lives in the inner layer that mounts with them.
  if (!guides || (guides.vertical.length === 0 && guides.horizontal.length === 0)) return null;
  return <GuideLines guides={guides} />;
}

function GuideLines({ guides }: { guides: AlignmentGuides }) {
  const { x: tx, y: ty, zoom } = useViewport();

  return (
    <div className="alignment-guides pointer-events-none absolute inset-0 z-[6] overflow-hidden">
      {guides.vertical.map((g, i) => (
        <div
          key={`v-${i}`}
          className={cn(
            'alignment-guide alignment-guide--v absolute',
            g.kind === 'center' && 'alignment-guide--center',
          )}
          style={{
            left: g.x * zoom + tx,
            top: g.y1 * zoom + ty,
            height: (g.y2 - g.y1) * zoom,
          }}
        />
      ))}
      {guides.horizontal.map((g, i) => (
        <div
          key={`h-${i}`}
          className={cn(
            'alignment-guide alignment-guide--h absolute',
            g.kind === 'center' && 'alignment-guide--center',
          )}
          style={{
            top: g.y * zoom + ty,
            left: g.x1 * zoom + tx,
            width: (g.x2 - g.x1) * zoom,
          }}
        />
      ))}
    </div>
  );
}
