import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { VIZ_EASE, VIZ_FLIP_EASE, VIZ_MORPH_MS } from '@linearbits/design/easing';
import { cn } from '@/lib/utils/cn';
import type { VizTransition } from '@/core/types';

/**
 * Max `[data-flip]` elements before per-element FLIP morph is skipped.
 * Dense boards drop frames well before the old 400-element budget.
 */
export const MAX_FLIP_ELS = 120;

type Pt = { left: number; top: number };

declare global {
  interface Window {
    __FLIP_SKIP_COUNT?: number;
  }
}

function scheduleMicrotask(fn: () => void): void {
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(fn);
    return;
  }
  void Promise.resolve().then(fn);
}

function bumpFlipSkipCount(): void {
  if (!import.meta.env.DEV || typeof window === 'undefined') return;
  window.__FLIP_SKIP_COUNT = (window.__FLIP_SKIP_COUNT ?? 0) + 1;
}

function layoutPosition(element: HTMLElement): Pt {
  let left = 0;
  let top = 0;
  let current: HTMLElement | null = element;
  while (current) {
    left += current.offsetLeft;
    top += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }
  return { left, top };
}

/**
 * Drop any inline morph state. A cleanup that cancels a pending `play()` leaves
 * movers parked at their inverted start offsets; every path that returns without
 * scheduling its own play must clear them, or index-keyed cells stay frozen.
 */
function clearMorphStyles(root: HTMLElement, els?: Iterable<HTMLElement>): void {
  root.style.opacity = '';
  root.style.transform = '';
  root.style.transition = '';
  const targets = els ?? root.querySelectorAll<HTMLElement>('[data-flip]');
  for (const el of targets) {
    if (!el.style.transform && !el.style.transition) continue;
    el.style.transform = '';
    el.style.transition = '';
  }
}

function scheduleSoftTransition(root: HTMLElement, transition: 'fade' | 'scale'): () => void {
  let settle: ReturnType<typeof setTimeout> | undefined;
  let backup: ReturnType<typeof setTimeout> | undefined;
  let raf = 0;
  let cancelled = false;
  let played = false;
  root.style.transition = 'none';
  if (transition === 'fade') {
    root.style.opacity = '0.25';
    root.style.transform = '';
  } else {
    root.style.opacity = '';
    root.style.transform = 'scale(0.94)';
  }
  const play = () => {
    if (cancelled || played) return;
    played = true;
    root.style.transition = `opacity ${VIZ_MORPH_MS}ms ${VIZ_EASE}, transform ${VIZ_MORPH_MS}ms ${VIZ_EASE}`;
    root.style.opacity = '1';
    root.style.transform = 'scale(1)';
    settle = setTimeout(() => {
      root.style.transition = '';
    }, VIZ_MORPH_MS + 40);
  };
  raf = requestAnimationFrame(() => {
    raf = requestAnimationFrame(play);
  });
  backup = setTimeout(play, 120);
  return () => {
    cancelled = true;
    cancelAnimationFrame(raf);
    if (backup) clearTimeout(backup);
    if (settle) clearTimeout(settle);
  };
}

function scheduleFlipMove(moves: { el: HTMLElement; dx: number; dy: number }[]): () => void {
  let settle: ReturnType<typeof setTimeout> | undefined;
  let raf = 0;
  let backup: ReturnType<typeof setTimeout> | undefined;
  let cancelled = false;
  let played = false;
  const play = () => {
    if (played) return;
    played = true;
    for (const m of moves) {
      m.el.style.transition = VIZ_FLIP_EASE;
      m.el.style.transform = '';
    }
    // Drop the inline transition once settled — it must not keep overriding
    // the stylesheet tone transitions between frames.
    settle = setTimeout(() => {
      for (const m of moves) m.el.style.transition = '';
    }, 300);
  };
  // Apply the inverted start transforms in a microtask: after every layout
  // effect in this commit (VizFitBox measures a transform-free board — a
  // translated mover would inflate its scrollWidth), yet still before paint.
  scheduleMicrotask(() => {
    if (cancelled) return;
    for (const m of moves) {
      m.el.style.transition = 'none';
      m.el.style.transform = `translate(${m.dx}px, ${m.dy}px)`;
    }
    // Two frames let the inverted transform paint without a synchronous
    // layout barrier; the timeout backs it up so movers
    // never freeze at their start offsets while the tab is hidden.
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(play);
    });
    backup = setTimeout(play, 120);
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(raf);
    if (backup) clearTimeout(backup);
    if (settle) clearTimeout(settle);
  };
}

/**
 * FLIP layer for the frame player: when `frameKey` advances, descendants
 * carrying `data-flip` (a stable value identity, see board/flipKeys) slide
 * from where that identity sat last frame to where it sits now, instead of
 * teleporting. Positions are tracked by key — index-keyed React boards keep
 * their DOM in place while values move between cells, and this is exactly
 * the movement being animated.
 *
 * Coordinates are stored as root-relative layout offsets, so active transforms,
 * scrolling, and VizFitBox rescales don't register as movement. Reduced motion
 * is neutralized by the global override.
 *
 * Pass `transition="instant"` to skip morphing. `fade` / `scale` animate the
 * frame root with opacity or scale instead of per-element FLIP. Default `flip`.
 */
export function FlipFrame({
  frameKey,
  resetKey,
  transition = 'flip',
  className,
  children,
}: {
  /** Bump per frame (player.index). */
  readonly frameKey: string | number;
  /** Bump when the board identity changes (plugin/input) to forget positions. */
  readonly resetKey?: string | number;
  /** `instant` skips morph; `fade`/`scale` animate the root; default `flip`. */
  readonly transition?: VizTransition;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const rects = useRef(new Map<string, Pt>());
  const prevReset = useRef(resetKey);
  const prevFrame = useRef(frameKey);
  const warnedDense = useRef(false);
  const skipMorph = transition === 'instant';
  const softTransition = transition === 'fade' || transition === 'scale';

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || skipMorph) {
      if (root) clearMorphStyles(root);
      rects.current.clear();
      prevFrame.current = frameKey;
      return;
    }
    if (prevReset.current !== resetKey) {
      prevReset.current = resetKey;
      rects.current.clear();
      warnedDense.current = false;
      clearMorphStyles(root);
      prevFrame.current = frameKey;
      return;
    }

    if (softTransition) {
      rects.current.clear();
      const frameChanged = prevFrame.current !== frameKey;
      prevFrame.current = frameKey;
      if (!frameChanged) return;
      return scheduleSoftTransition(root, transition);
    }

    prevFrame.current = frameKey;

    const els = root.querySelectorAll<HTMLElement>('[data-flip]');
    if (els.length === 0 || els.length > MAX_FLIP_ELS) {
      if (els.length > MAX_FLIP_ELS) {
        bumpFlipSkipCount();
        if (import.meta.env.DEV && !warnedDense.current) {
          warnedDense.current = true;
          console.warn(
            `[FlipFrame] skipping morph: ${els.length} [data-flip] elements (max ${MAX_FLIP_ELS})`,
          );
        }
      }
      clearMorphStyles(root, els);
      rects.current.clear();
      return;
    }

    const rootPosition = layoutPosition(root);
    const prev = rects.current;
    const next = new Map<string, Pt>();
    const moves: { el: HTMLElement; dx: number; dy: number }[] = [];
    for (const el of els) {
      const key = el.dataset.flip;
      if (!key || next.has(key)) continue;
      const layout = layoutPosition(el);
      const pos = {
        left: layout.left - rootPosition.left,
        top: layout.top - rootPosition.top,
      };
      next.set(key, pos);
      const old = prev.get(key);
      if (!old) continue;
      const dx = old.left - pos.left;
      const dy = old.top - pos.top;
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) moves.push({ el, dx, dy });
    }
    rects.current = next;
    clearMorphStyles(root, els);
    if (moves.length === 0) return;
    return scheduleFlipMove(moves);
  }, [frameKey, resetKey, skipMorph, softTransition, transition]);

  return (
    <div ref={ref} className={cn('flip-frame', className)} data-transition={transition}>
      {children}
    </div>
  );
}
