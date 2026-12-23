import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import { useTopoGame } from '../TopoGameProvider';

interface ChipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Pt {
  x: number;
  y: number;
}

function sameChipRects(left: ChipRect[] | null, right: ChipRect[]): boolean {
  return (
    left?.length === right.length &&
    right.every((rect, index) => {
      const previous = left[index];
      return (
        previous?.x === rect.x &&
        previous.y === rect.y &&
        previous.w === rect.w &&
        previous.h === rect.h
      );
    })
  );
}

function edgeGeometry(s: ChipRect, t: ChipRect): { d: string; arrow: string } {
  const sameRow = Math.abs(t.y - s.y) < Math.max(s.h, t.h) * 0.6;
  let p1: Pt;
  let p2: Pt;
  let c: Pt;
  if (sameRow && t.x > s.x) {
    p1 = { x: s.x + s.w / 2 + 2, y: s.y };
    p2 = { x: t.x - t.w / 2 - 5, y: t.y };
    c = { x: (p1.x + p2.x) / 2, y: p1.y - 8 };
  } else if (sameRow) {
    p1 = { x: s.x, y: s.y + s.h / 2 + 2 };
    p2 = { x: t.x, y: t.y + t.h / 2 + 6 };
    c = { x: (p1.x + p2.x) / 2, y: p1.y + 30 };
  } else if (t.y > s.y) {
    p1 = { x: s.x, y: s.y + s.h / 2 + 1 };
    p2 = { x: t.x, y: t.y - t.h / 2 - 5 };
    c = { x: (p1.x + p2.x) / 2 + (p2.x - p1.x) * 0.18, y: (p1.y + p2.y) / 2 };
  } else {
    p1 = { x: s.x, y: s.y - s.h / 2 - 1 };
    p2 = { x: t.x, y: t.y + t.h / 2 + 5 };
    c = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
  }
  const angle = Math.atan2(p2.y - c.y, p2.x - c.x);
  const ax = Math.cos(angle);
  const ay = Math.sin(angle);
  const px = -ay;
  const py = ax;
  const tip: Pt = { x: p2.x + ax * 4, y: p2.y + ay * 4 };
  const base: Pt = { x: p2.x - ax * 3, y: p2.y - ay * 3 };
  const arrow = `${tip.x},${tip.y} ${base.x + px * 3.5},${base.y + py * 3.5} ${base.x - px * 3.5},${base.y - py * 3.5}`;
  return { d: `M ${p1.x} ${p1.y} Q ${c.x} ${c.y} ${p2.x} ${p2.y}`, arrow };
}

export function GraphBoard() {
  const { level, layers, lockedSet, readySet, indegs, shake, complete, handleKey } = useTopoGame();

  const boardRef = useRef<HTMLDivElement | null>(null);
  const [chips] = useState(() => new Map<number, HTMLButtonElement>());
  const [rects, setRects] = useState<ChipRect[] | null>(null);

  const rows = useMemo(() => {
    const byLayer = new Map<number, number[]>();
    level.nodes.forEach((_, i) => {
      const layer = layers[i] ?? 0;
      const row = byLayer.get(layer) ?? [];
      row.push(i);
      byLayer.set(layer, row);
    });
    return [...byLayer.entries()].sort((a, b) => a[0] - b[0]).map(([, idxs]) => idxs);
  }, [level, layers]);

  const measure = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const base = board.getBoundingClientRect();
    const next: ChipRect[] = [];
    for (let i = 0; i < level.nodes.length; i += 1) {
      const el = chips.get(i);
      if (!el) {
        setRects(null);
        return;
      }
      const r = el.getBoundingClientRect();
      next.push({
        x: r.left - base.left + r.width / 2,
        y: r.top - base.top + r.height / 2,
        w: r.width,
        h: r.height,
      });
    }
    setRects((current) => (sameChipRects(current, next) ? current : next));
  }, [chips, level]);

  useEffect(() => {
    const board = boardRef.current;
    const frame = createAnimationFrameScheduler(measure);
    frame.schedule();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(frame.schedule);
    if (board && observer) observer.observe(board);
    window.addEventListener('resize', frame.schedule);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', frame.schedule);
      frame.cancel();
    };
  }, [measure]);

  const measured = rects != null && rects.length === level.nodes.length;

  return (
    // The edges are drawn from the chips' measured boxes, which a zoomed board
    // would report already scaled, so the arena's fit leaves this board alone.
    <div ref={boardRef} className={cn('topo-board', level.cyclic && 'pb-8')} data-dojo-fit="none">
      {measured ? (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden
        >
          {level.edges.map(([from, to], ei) => {
            const s = rects[from];
            const t = rects[to];
            if (!s || !t) return null;
            const faded = lockedSet.has(from);
            const flashing = !faded && shake != null && shake.idx === to;
            const color = flashing
              ? 'var(--bad)'
              : 'color-mix(in srgb, var(--accent) 45%, var(--ink3))';
            const { d, arrow } = edgeGeometry(s, t);
            return (
              <g
                key={ei}
                className="topo-board__edge transition-opacity duration-500"
                style={{ opacity: faded ? 0.12 : flashing ? 1 : 0.65 }}
              >
                <path d={d} fill="none" stroke={color} strokeWidth={flashing ? 2.5 : 1.5} />
                <polygon points={arrow} fill={color} />
              </g>
            );
          })}
        </svg>
      ) : null}
      <div className="relative flex flex-col gap-9 min-[480px]:gap-12">
        {rows.map((row, ri) => (
          <div key={ri} className="flex items-center justify-center gap-3 min-[480px]:gap-8">
            {row.map((i) => {
              const node = level.nodes[i]!;
              const isLocked = lockedSet.has(i);
              const isReady = !isLocked && readySet.has(i);
              return (
                <button
                  tabIndex={complete ? -1 : 0}
                  key={i}
                  ref={(el) => {
                    if (el) chips.set(i, el);
                    else chips.delete(i);
                  }}
                  type="button"
                  disabled={complete}
                  onClick={(event) => {
                    // A focused chip would replay itself on the next Space or Enter.
                    if (event.detail > 0) event.currentTarget.blur();
                    handleKey(node.key);
                  }}
                  aria-label={
                    isLocked
                      ? `${node.label} — locked into the melody`
                      : isReady
                        ? `${node.label} — ready, press ${node.key}`
                        : `${node.label} — waiting on ${indegs[i]} prerequisite(s)`
                  }
                  className={cn(
                    'topo-board__node-chip',
                    isLocked && 'topo-board__node-chip--locked',
                    isReady && 'topo-board__node-chip--ready',
                    !isLocked && !isReady && 'topo-board__node-chip--waiting',
                    shake?.idx === i && 'vim-maze-cursor--shake',
                  )}
                >
                  <kbd className="vim-kbd min-w-[1.375rem] justify-center">{node.key}</kbd>
                  <span className="max-w-[3.75rem] truncate text-sm font-semibold text-ink min-[480px]:max-w-[7rem] min-[480px]:text-base">
                    {node.label}
                  </span>
                  <span
                    className={cn(
                      'topo-board__indeg-badge',
                      isReady && 'topo-board__indeg-badge--ready',
                      isLocked && 'topo-board__indeg-badge--locked',
                    )}
                    aria-hidden
                  >
                    {isLocked ? <CheckIcon className="h-2.5 w-2.5 text-ink3" /> : indegs[i]}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
