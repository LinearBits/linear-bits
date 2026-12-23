import { useMemo, useState } from 'react';
import { cn, vizText } from '@linear-anim/runtime';
import {
  ReactCanvasSurface,
  type AlgorithmNode,
  type AlgorithmScene,
  type CanvasTone,
} from '../../../canvas';
import type { DesignDiagramSpec, DiagramNodeKind, DiagramPage } from './types';

const NODE_TONE: Record<DiagramNodeKind, CanvasTone> = {
  io: 'idle',
  note: 'muted',
  op: 'active',
  store: 'good',
};

/** Match React Flow Background gap so dragged nodes land on the dot grid. */
const SNAP = 22;

function diagramScene(page: DiagramPage): AlgorithmScene {
  const nodes: AlgorithmNode[] = page.nodes.map((item) => {
    const kind = item.kind ?? 'store';
    const x = Math.round((item.col * 218 + 22) / SNAP) * SNAP;
    const y = Math.round((item.row * 118 + 54) / SNAP) * SNAP;
    return {
      id: item.id,
      type: 'algorithm-node',
      position: { x, y },
      width: Math.max(146, (item.w ?? 1) * 186 - 16),
      height: Math.max(76, 62 + (item.lines?.length ?? 0) * 14),
      draggable: true,
      selectable: true,
      focusable: true,
      ariaLabel: `${kind} ${item.label}`,
      data: {
        eyebrow: kind,
        label: item.label,
        value: item.lines?.[0] ?? 'component',
        details: item.lines?.slice(1) ?? [],
        pointers: [],
        tone: NODE_TONE[kind],
        axis: 'LR',
      },
    };
  });
  return {
    nodes,
    edges: [],
    layout: 'graph',
    signature: `design:${page.tab}:${nodes.map((item) => item.id).join('|')}`,
  };
}

export function DesignFlow({ spec }: { spec: DesignDiagramSpec }) {
  const [pageIdx, setPageIdx] = useState(0);
  const pages = spec.pages ?? [];
  const safeIndex = Math.min(pageIdx, Math.max(0, pages.length - 1));
  const page = pages[safeIndex];
  const scene = useMemo(() => (page ? diagramScene(page) : null), [page]);

  if (!page || !scene) {
    return (
      <div className="board-area design-flow flex flex-col gap-1">
        {spec.title ? (
          <div className={cn(vizText.sm, 'font-semibold text-ink')}>{spec.title}</div>
        ) : null}
        <div className={cn(vizText.sm, 'text-ink3')}>No diagram pages configured.</div>
      </div>
    );
  }

  return (
    <div className="board-area design-flow" data-design-page={safeIndex}>
      <div className="design-flow__chrome">
        {spec.title ? (
          <div className={cn(vizText.sm, 'font-semibold text-ink')}>{spec.title}</div>
        ) : null}
        {page.caption ? <div className={cn(vizText.sm, 'text-ink3')}>{page.caption}</div> : null}
      </div>

      <div className="design-flow__diagram">
        <ReactCanvasSurface
          geometryKey={`design:${spec.title ?? 'diagram'}:${page.tab}`}
          title={spec.title ?? page.tab}
          status={page.tab}
          scene={scene}
          snapToGrid
          snapGrid={[SNAP, SNAP]}
        />
      </div>

      <div className="design-flow__footer">
        {page.legend?.length ? (
          <div className="design-flow__legend flex flex-wrap gap-1.5">
            {page.legend.map((item) => (
              <span
                key={item}
                className="border border-edge/70 bg-panel2/60 px-2 py-0.5 text-[length:var(--fs-tight)] text-ink3"
              >
                {item}
              </span>
            ))}
          </div>
        ) : null}

        {pages.length > 1 ? (
          <div
            role="tablist"
            aria-label="Diagram variants"
            className="design-flow__tabs flex gap-1 border-t border-edge/60 pt-1.5"
          >
            {pages.map((item, index) => (
              <button
                tabIndex={0}
                key={item.tab}
                type="button"
                role="tab"
                aria-selected={index === safeIndex}
                onClick={() => setPageIdx(index)}
                className={cn(
                  'design-flow-tab px-3 py-1 text-[length:var(--fs-tight)] font-medium transition-colors',
                  index === safeIndex
                    ? 'border border-accent/30 bg-accent/10 text-accent'
                    : 'border border-transparent text-ink3 hover:border-edge hover:text-ink',
                )}
              >
                {item.tab}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
