/**
 * Snapping for the Ideas board's drags and resizes, and the hints it draws:
 * alignment guides to nearby cards' edges and centres, equal-gap markers, the
 * grid when grid snap is on, and a card dropped in a section kept inside its
 * content box. ⌥ moves freely; Shift's axis lock keeps the other axis put.
 */
import { memo, useEffect, useRef, useState } from 'react';
import type { Guides, Rect } from './ideaBoardGeometry';
import type { IdeaSection } from './ideaBoardDocument';
import { SECTION_INSET, sectionInsetTop } from './ideaSectionActions';
import { clampInto, nearbyRects, snapMove, snapResize, type SpacingHint } from './ideaBoardSnap';
import './idea-board-nav.css';

/** Alignment guides plus equal-spacing markers. */
export type SnapGuides = Guides & { spacing?: SpacingHint[] };

/** Screen px within which a moving edge snaps. */
const SNAP_PX = 6;
/** World units around the moving rect searched for neighbours (rows can be long). */
const NEIGHBOURHOOD = 1600;

export type SnapKind = 'note' | 'section' | 'group';

export function useIdeaBoardDragSnap({
  rects,
  sections,
  zoom,
  grid,
}: {
  /** Cards on screen with their live rects. */
  rects: () => ReadonlyMap<string, Rect>;
  /** Section frames as drawn (folded ones are their strip). */
  sections: () => readonly IdeaSection[];
  zoom: () => number;
  /** Grid size when grid snap is on. */
  grid: () => number | null;
}) {
  const [guides, setGuides] = useState<SnapGuides | null>(null);
  const keyRef = useRef('');
  // Guides land in the same frame as the drag's draft (one board render per
  // frame, not one for the pointer event and another for the frame).
  const pendingRef = useRef<SnapGuides | null>(null);
  const frameRef = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);
  const show = (next: SnapGuides | null) => {
    const visible =
      next && (next.vertical.length || next.horizontal.length || next.spacing?.length)
        ? next
        : null;
    const key = visible ? JSON.stringify(visible) : '';
    if (key === keyRef.current) return;
    keyRef.current = key;
    pendingRef.current = visible;
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      setGuides(pendingRef.current);
    });
  };

  const othersFor = (moving: Rect, exclude: ReadonlySet<string>, withSections: boolean) => {
    const list: Rect[] = [];
    for (const [id, rect] of rects()) if (!exclude.has(id)) list.push(rect);
    if (withSections)
      for (const section of sections()) if (!exclude.has(section.id)) list.push(section);
    return nearbyRects(moving, list, NEIGHBOURHOOD);
  };

  /** Where a dragged card / section / selection lands. */
  const move = (
    rect: Rect,
    exclude: readonly string[],
    {
      free = false,
      lock = null,
      kind,
    }: { free?: boolean; lock?: 'x' | 'y' | null; kind: SnapKind },
  ): { x: number; y: number } => {
    if (free) {
      show(null);
      return { x: rect.x, y: rect.y };
    }
    const skip = new Set(exclude);
    const hit = snapMove(rect, othersFor(rect, skip, true), {
      threshold: SNAP_PX / Math.max(0.05, zoom()),
      grid: grid(),
    });
    let { x, y } = hit;
    // Shift's axis lock: the locked axis stays where the lock put it.
    if (lock === 'x') x = rect.x;
    else if (lock === 'y') y = rect.y;
    const shown: SnapGuides = {
      vertical: lock === 'x' ? [] : hit.guides.vertical,
      horizontal: lock === 'y' ? [] : hit.guides.horizontal,
      spacing: hit.spacing.filter((hint) => hint.axis !== lock),
    };
    // A card over a section lands inside its content box.
    if (kind === 'note') {
      const centre = { x: x + rect.width / 2, y: y + rect.height / 2 };
      const section = [...sections()]
        .reverse()
        .find(
          (item) =>
            !item.collapsed &&
            centre.x >= item.x &&
            centre.x <= item.x + item.width &&
            centre.y >= item.y &&
            centre.y <= item.y + item.height,
        );
      if (section) {
        const top = sectionInsetTop(section);
        const box = {
          x: section.x + SECTION_INSET.left,
          y: section.y + top,
          width: section.width - SECTION_INSET.left - SECTION_INSET.right,
          height: section.height - top - SECTION_INSET.bottom,
        };
        if (box.width > 0 && box.height > 0) ({ x, y } = clampInto({ ...rect, x, y }, box));
      }
    }
    show(shown);
    return { x, y };
  };

  /** The size a bottom-right resize lands on. */
  const resize = (
    rect: Rect,
    exclude: readonly string[],
    {
      free = false,
      min,
      kind,
    }: { free?: boolean; min: { width: number; height: number }; kind: 'note' | 'section' },
  ): { width: number; height: number } => {
    const width = Math.max(min.width, rect.width);
    const height = Math.max(min.height, rect.height);
    if (free) {
      show(null);
      return { width, height };
    }
    const sized = { ...rect, width, height };
    const hit = snapResize(sized, othersFor(sized, new Set(exclude), kind === 'section'), {
      threshold: SNAP_PX / Math.max(0.05, zoom()),
      grid: grid(),
      min,
    });
    show({ vertical: hit.guides.vertical, horizontal: hit.guides.horizontal });
    return { width: hit.width, height: hit.height };
  };

  /** Drop the guides now (a drag ended or was cancelled). */
  const clear = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    keyRef.current = '';
    pendingRef.current = null;
    setGuides(null);
  };

  return { guides, move, resize, clear };
}

/** Equal-gap markers in world space: a bracket per gap with its size. */
export const IdeaBoardSpacingHints = memo(function IdeaBoardSpacingHints({
  spacing,
}: {
  spacing: readonly SpacingHint[] | undefined;
}) {
  if (!spacing?.length) return null;
  return (
    <svg className="idea-snap-hints" width={1} height={1} aria-hidden>
      {spacing.flatMap((hint, h) =>
        hint.gaps.map((gap, g) => {
          const size = Math.round(gap.to - gap.from);
          const mid = (gap.from + gap.to) / 2;
          const [x1, y1, x2, y2] =
            hint.axis === 'x'
              ? [gap.from, gap.at, gap.to, gap.at]
              : [gap.at, gap.from, gap.at, gap.to];
          const tick = hint.axis === 'x' ? 'M 0 -5 L 0 5' : 'M -5 0 L 5 0';
          return (
            <g key={`${h}-${g}`} className="idea-snap-hints__gap">
              <line x1={x1} y1={y1} x2={x2} y2={y2} />
              {/* Ticks stay the same size on screen at any zoom. */}
              <path
                d={tick}
                style={{
                  transform: `translate(${x1}px, ${y1}px) scale(calc(1 / var(--idea-zoom, 1)))`,
                }}
              />
              <path
                d={tick}
                style={{
                  transform: `translate(${x2}px, ${y2}px) scale(calc(1 / var(--idea-zoom, 1)))`,
                }}
              />
              <text
                x={hint.axis === 'x' ? mid : gap.at}
                y={hint.axis === 'x' ? gap.at : mid}
                dy={hint.axis === 'x' ? '-0.6em' : '0.35em'}
                dx={hint.axis === 'x' ? 0 : '0.6em'}
                textAnchor={hint.axis === 'x' ? 'middle' : 'start'}
              >
                {size}
              </text>
            </g>
          );
        }),
      )}
    </svg>
  );
});
