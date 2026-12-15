import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useReducedMotion } from '@/surfaces/marketing/company-site/lib/useReducedMotion';
import { companyScrollRoot, onAnyScroll } from '@/surfaces/marketing/company-site/lib/scrollRoot';

/**
 * Fixed reading-progress bar across the very top of the page plus a
 * back-to-top button that fades in once the reader is a screenful down.
 * Progress mutates the bar's CSS transform directly via ref on rAF-throttled
 * scroll so scrolling never triggers 60fps React re-renders.
 */
export function ScrollProgress() {
  const reduced = useReducedMotion();
  const barRef = useRef<HTMLDivElement | null>(null);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const root = companyScrollRoot();
      const max = root.scrollHeight - root.clientHeight;
      const y = root.scrollTop;
      const ratio = max > 0 ? Math.max(0, Math.min(1, y / max)) : 0;
      if (barRef.current) barRef.current.style.transform = `scaleX(${ratio})`;
      const nextShow = y > 640;
      setShowTop((prev) => (prev === nextShow ? prev : nextShow));
    };
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(update);
    };
    update();
    const offScroll = onAnyScroll(onScroll);
    window.addEventListener('resize', onScroll, { passive: true });
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      const root = companyScrollRoot();
      ro = new ResizeObserver(onScroll);
      ro.observe(root);
      if (root.firstElementChild) ro.observe(root.firstElementChild);
    }
    return () => {
      offScroll();
      window.removeEventListener('resize', onScroll);
      ro?.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-0 z-[55] h-[3px] bg-transparent"
      >
        <div
          ref={barRef}
          className="scroll-progress h-full bg-gradient-to-r from-primaryBright via-accent to-gold"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>

      <button
        type="button"
        aria-label="Back to top"
        // Hidden state is visual only — also drop it from the tab order and the
        // a11y tree so keyboard users don't land on an invisible control.
        tabIndex={showTop ? 0 : -1}
        aria-hidden={!showTop}
        onClick={() =>
          companyScrollRoot().scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
        }
        className={cn(
          'fixed bottom-6 right-6 z-40 grid h-11 w-11 place-items-center rounded-full border border-edge bg-surface text-ink shadow-glass backdrop-blur-xl transition-all duration-300 hover:border-edgeStrong hover:text-accent',
          showTop ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-3 opacity-0',
        )}
      >
        <ArrowUp className="h-5 w-5" aria-hidden="true" />
      </button>
    </>
  );
}
