/**
 * Keeps a card's or section's selection toolbar on the board's stage. The bar
 * sits above its item; when that would put it past the stage's top edge it
 * flips below (`data-place="below"`), and it slides sideways rather than run
 * off the left or right edge. It follows pans, zooms, drags and resizes
 * without the memoised card re-rendering: a frame loop measures while
 * something moves and sleeps once nothing has for a few frames, so an idle
 * board never wakes the main thread for it.
 */
import { useLayoutEffect, type RefObject } from 'react';

const EDGE_PX = 8;
const GAP_WORLD_PX = 9;
/** Frames with nothing moved before the loop sleeps until the next change. */
const SETTLE_FRAMES = 3;

export interface ToolbarPlacement {
  below: boolean;
  /** Sideways shift in screen pixels. */
  shift: number;
  /** Downward shift in screen pixels when the action island grazes the bar. */
  drop: number;
}

/** Where the bar goes, from screen rects of the stage, the item and the bar. */
export function toolbarPlacement(
  stage: { left: number; top: number; right: number; bottom: number },
  item: { left: number; top: number; bottom: number },
  bar: { left: number; width: number; height: number },
  zoom: number,
  obstacle?: { left: number; top: number; right: number; bottom: number } | null,
  gapWorld = GAP_WORLD_PX,
): ToolbarPlacement {
  const gap = gapWorld * zoom;
  const roomAbove = item.top - gap - bar.height >= stage.top + EDGE_PX;
  const roomBelow = item.bottom + gap + bar.height <= stage.bottom - EDGE_PX;
  const min = stage.left + EDGE_PX;
  const max = stage.right - EDGE_PX - bar.width;
  const left = max < min ? min : Math.min(Math.max(bar.left, min), max);
  const aboveTop = item.top - gap - bar.height;
  const overlapsIsland =
    !!obstacle &&
    left < obstacle.right &&
    left + bar.width > obstacle.left &&
    aboveTop < obstacle.bottom &&
    aboveTop + bar.height > obstacle.top;
  const neededDrop = overlapsIsland ? Math.ceil(obstacle.bottom + 2 - aboveTop) : 0;
  const canDrop = gapWorld <= GAP_WORLD_PX && neededDrop <= gap + 1;
  const blockedAbove = overlapsIsland && !canDrop;
  const below = (!roomAbove || blockedAbove) && roomBelow;
  return { below, shift: Math.round(left - bar.left), drop: below ? 0 : neededDrop };
}

export function useToolbarInStage(ref: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const bar = ref.current;
    const item = bar?.parentElement;
    const stage = bar?.closest<HTMLElement>('.idea-board__stage');
    const island = stage
      ?.closest<HTMLElement>('.idea-board')
      ?.querySelector<HTMLElement>('.idea-board__floating-actions');
    if (!bar || !item || !stage) return;
    let frame = 0;
    let still = 0;
    let seen: number[] = [];
    let applied: ToolbarPlacement = { below: false, shift: 0, drop: 0 };
    const place = () => {
      frame = 0;
      const stageRect = stage.getBoundingClientRect();
      const itemRect = item.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      const islandRect = island?.getBoundingClientRect();
      const now = [
        stageRect.left,
        stageRect.top,
        stageRect.right,
        stageRect.bottom,
        itemRect.left,
        itemRect.top,
        itemRect.bottom,
        itemRect.width,
        barRect.left,
        barRect.width,
        barRect.height,
        islandRect?.left ?? -1,
        islandRect?.top ?? -1,
        islandRect?.right ?? -1,
        islandRect?.bottom ?? -1,
      ];
      still = now.every((value, index) => value === seen[index]) ? still + 1 : 0;
      seen = now;
      if (still < SETTLE_FRAMES) frame = requestAnimationFrame(place);
      const zoom = (item.offsetWidth > 0 ? itemRect.width / item.offsetWidth : 1) || 1;
      const next = toolbarPlacement(
        stageRect,
        itemRect,
        { left: barRect.left - applied.shift, width: barRect.width, height: barRect.height },
        zoom,
        islandRect,
        Number.parseFloat(getComputedStyle(bar).getPropertyValue('--idea-toolbar-gap')) ||
          GAP_WORLD_PX,
      );
      if (
        next.below === applied.below &&
        next.shift === applied.shift &&
        next.drop === applied.drop
      )
        return;
      applied = next;
      if (next.below) bar.dataset.place = 'below';
      else delete bar.dataset.place;
      // The bar lives in the zoomed world: a world-unit margin is `shift / zoom` on screen.
      bar.style.marginLeft = next.shift ? `${next.shift / zoom}px` : '';
      bar.style.setProperty('--idea-toolbar-drop', next.drop ? `${next.drop / zoom}px` : '0px');
    };
    const wake = () => {
      still = 0;
      if (!frame) frame = requestAnimationFrame(place);
    };

    // What moves the bar: the camera (the world's transform, the stage's grid
    // offset), a drag or resize (the item's own style), and any size change.
    const moves = new MutationObserver(wake);
    for (let node: HTMLElement | null = item; node; node = node.parentElement) {
      moves.observe(node, { attributes: true, attributeFilter: ['style'] });
      if (node === stage) break;
    }
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(wake) : null;
    sizes?.observe(bar);
    sizes?.observe(item);
    sizes?.observe(stage);
    if (island) sizes?.observe(island);
    window.addEventListener('resize', wake);
    window.addEventListener('scroll', wake, { capture: true, passive: true });
    place();
    return () => {
      cancelAnimationFrame(frame);
      moves.disconnect();
      sizes?.disconnect();
      window.removeEventListener('resize', wake);
      window.removeEventListener('scroll', wake, { capture: true });
    };
  }, [ref]);
}
