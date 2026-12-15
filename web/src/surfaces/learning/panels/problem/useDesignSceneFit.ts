import { useLayoutEffect, type RefObject } from 'react';

/**
 * Fit the design boards to the card.
 *
 * A design problem's animation is a fixed-layout scene the studio draws at a
 * flat 1.25× in its wide architecture panel. The replay column is narrower (and
 * a phone is narrower still), so at that scale the scene ran past both edges
 * and lost its outer labels. Scale each scene to the space it actually has —
 * never above the studio's 1.25× — and centre its drawn extent.
 *
 * The scene loops through its own steps, so the fit only ever shrinks while
 * the box keeps its size: a scene that breathes in and out with each step is
 * worse than one sized for its widest moment.
 */
const DESIGN_SCENE_MAX_SCALE = 1.25;

export function useDesignSceneFit(hostRef: RefObject<HTMLElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!enabled || !host || typeof ResizeObserver === 'undefined') return;
    const floors = new WeakMap<HTMLElement, { w: number; h: number; scale: number }>();
    let frame = 0;

    const fitScene = (scene: HTMLElement) => {
      const w = scene.clientWidth;
      const h = scene.clientHeight;
      if (w === 0 || h === 0) return;
      const cached = floors.get(scene);
      if (cached && cached.w === w && cached.h === h) return;
      // Layout boxes, not client rects: the scenes animate parts in from off
      // stage, and a part mid-flight is not where it rests. The scene is the
      // positioned ancestor, so every offset chain ends at it.
      const offsetIn = (el: HTMLElement): [number, number] | null => {
        let x = 0;
        let y = 0;
        let node: HTMLElement | null = el;
        while (node && node !== scene) {
          x += node.offsetLeft;
          y += node.offsetTop;
          node = node.offsetParent as HTMLElement | null;
        }
        return node === scene ? [x, y] : null;
      };
      let left = Infinity;
      let top = Infinity;
      let right = -Infinity;
      let bottom = -Infinity;
      const visit = (el: Element) => {
        if (!(el instanceof HTMLElement)) return;
        const at = offsetIn(el);
        if (at && (el.offsetWidth > 0 || el.offsetHeight > 0)) {
          left = Math.min(left, at[0]);
          top = Math.min(top, at[1]);
          right = Math.max(right, at[0] + el.offsetWidth);
          bottom = Math.max(bottom, at[1] + el.offsetHeight);
        }
        // A clipping box hides whatever its children draw past it.
        if (el.style.overflowX === 'hidden' || el.style.overflowX === 'clip') return;
        const { overflowX } = getComputedStyle(el);
        if (overflowX === 'hidden' || overflowX === 'clip') return;
        for (const child of el.children) visit(child);
      };
      for (const child of scene.children) visit(child);
      if (!Number.isFinite(left)) return;
      const fit = Math.min(
        DESIGN_SCENE_MAX_SCALE,
        (w * 0.97) / Math.max(1, right - left),
        (h * 0.97) / Math.max(1, bottom - top),
      );
      const scale = fit;
      floors.set(scene, { w, h, scale });
      const dx = w / 2 - (left + right) / 2;
      const dy = h / 2 - (top + bottom) / 2;
      scene.style.transition = 'none';
      scene.style.transform = `scale(${scale}) translate(${dx}px, ${dy}px)`;
    };

    const fitAll = () => {
      frame = 0;
      for (const scene of host.querySelectorAll<HTMLElement>('.design-anim-bare .danim__art')) {
        fitScene(scene);
      }
    };
    const schedule = () => {
      if (frame === 0) frame = requestAnimationFrame(fitAll);
    };

    const resize = new ResizeObserver(schedule);
    resize.observe(host);
    let quiet = 0;
    const mutations = new MutationObserver(() => {
      window.clearTimeout(quiet);
      quiet = window.setTimeout(schedule, 120);
    });
    mutations.observe(host, { childList: true, subtree: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(quiet);
      resize.disconnect();
      mutations.disconnect();
    };
  }, [hostRef, enabled]);
}
