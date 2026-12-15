import { useEffect, type RefObject } from 'react';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';

/**
 * Mark a scroll container with which edges have content beyond them, so CSS can
 * fade that edge (`[data-scroll-cue]` in index.css).
 *
 * Console cards are fixed-height cells, so a card whose content is taller
 * scrolls — but macOS overlay scrollbars only appear while you are scrolling and
 * ignore both `scrollbar-gutter: stable` and any `::-webkit-scrollbar` width.
 * With no persistent affordance a scrollable card reads as one whose text has
 * been cut off, which was the single loudest reason these nodes looked broken.
 * A scroll-driven CSS mask does not work either (`mask-image` keyframes do not
 * animate), so the state is measured here and the paint stays in CSS.
 */
export function useScrollCue(ref: RefObject<HTMLElement | null>, axis: 'y' | 'x' = 'y'): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const sync = () => {
      // 1px of slack: fractional layout heights otherwise leave a permanent
      // 0.5px "more below" on a container that is exactly full.
      if (axis === 'x') {
        // A sideways scroller (a toolbar on a phone) marks `data-scroll-cue-x`
        // (start / end / both), so the vertical cue's styles never reach it.
        const offset = Math.abs(el.scrollLeft);
        const start = offset > 1;
        const end = el.scrollWidth - el.clientWidth - offset > 1;
        const next = start && end ? 'both' : start ? 'start' : end ? 'end' : 'none';
        if (el.dataset.scrollCueX !== next) el.dataset.scrollCueX = next;
        return;
      }
      const top = el.scrollTop > 1;
      const bottom = el.scrollHeight - el.clientHeight - el.scrollTop > 1;
      const next = top && bottom ? 'both' : top ? 'top' : bottom ? 'bottom' : 'none';
      if (el.dataset.scrollCue !== next) el.dataset.scrollCue = next;
    };

    const frame = createAnimationFrameScheduler(sync);
    frame.schedule();
    el.addEventListener('scroll', frame.schedule, { passive: true });
    // Both the port and the content can change without a scroll: the console
    // re-tiles cards on every layout change, and panel bodies grow as the host
    // types. Observe the container and its content wrapper.
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(frame.schedule);
    observer?.observe(el);
    for (const child of Array.from(el.children)) observer?.observe(child);

    return () => {
      el.removeEventListener('scroll', frame.schedule);
      observer?.disconnect();
      frame.cancel();
    };
  }, [ref, axis]);
}
