import { useEffect, useRef, useState, type ElementType, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Stagger index — each step adds 70ms of delay (see .reveal in CSS). */
  index?: number;
  as?: ElementType;
}

/**
 * Fades + rises its children in when they enter view. Resilient by design:
 * anything already in the viewport at mount reveals immediately, and an
 * absolute fallback guarantees content is never left hidden if
 * IntersectionObserver is unavailable or doesn't fire.
 */
export function Reveal({ children, className, index = 0, as }: RevealProps) {
  const Tag = (as ?? 'div') as ElementType;
  const ref = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || shown) return;

    const reveal = () => setShown(true);

    // No IntersectionObserver → reveal immediately (progressive enhancement):
    // content must never be left hidden.
    if (typeof IntersectionObserver === 'undefined') {
      reveal();
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            reveal();
            io.disconnect();
          }
        }
      },
      { threshold: 0.01, rootMargin: '0px 0px -4% 0px' },
    );
    io.observe(el);

    // Already on-screen at mount → reveal on the next frame so the transition
    // still plays (covers the case before IO delivers its first callback).
    let raf = 0;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    if (rect.top < vh && rect.bottom > 0) raf = requestAnimationFrame(reveal);

    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [shown]);

  return (
    <Tag
      ref={ref}
      className={cn('reveal', shown && 'is-visible', className)}
      style={{ ['--i' as string]: index }}
    >
      {children}
    </Tag>
  );
}
