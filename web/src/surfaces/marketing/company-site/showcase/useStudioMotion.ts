import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';

function canUseFinePointer(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
    !readReducedMotion()
  );
}

/**
 * One-shot IntersectionObserver reveal that stays immediately visible when
 * reduced motion is requested or when IntersectionObserver is unavailable.
 */
export function useRevealOnScroll<T extends HTMLElement = HTMLDivElement>(
  threshold = 0.08,
): { ref: RefObject<T | null>; revealed: boolean } {
  const ref = useRef<T | null>(null);
  const [revealed, setRevealed] = useState(
    () =>
      readReducedMotion() ||
      typeof window === 'undefined' ||
      typeof window.IntersectionObserver !== 'function',
  );

  useEffect(() => {
    if (revealed) return;
    const node = ref.current;
    if (!node || typeof window.IntersectionObserver !== 'function') {
      setRevealed(true);
      return;
    }
    const observer = new window.IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: '0px 0px -4% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [revealed, threshold]);

  return { ref, revealed };
}

/**
 * Drives a compositor-only radial spotlight span using translate3d so hover
 * illumination never mutates parent CSS variables or triggers child recalc.
 */
export function useSpotlightGlow() {
  const glowRef = useRef<HTMLSpanElement | null>(null);
  const frameRef = useRef<number>(0);

  useEffect(
    () => () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const glow = glowRef.current;
    if (!glow || !canUseFinePointer()) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      glow.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      glow.style.opacity = '1';
    });
  }, []);

  const onPointerLeave = useCallback(() => {
    const glow = glowRef.current;
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
    if (glow) glow.style.opacity = '0';
  }, []);

  return { glowRef, onPointerMove, onPointerLeave };
}

/**
 * Subtle tactile 3D tilt for museum-framed diorama plates, gated strictly
 * behind fine pointers and reduced-motion preferences.
 */
export function useTiltPlate<T extends HTMLElement = HTMLDivElement>(maxDeg = 3.2) {
  const ref = useRef<T | null>(null);
  const frameRef = useRef<number>(0);

  useEffect(
    () => () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<T>) => {
      const node = ref.current;
      if (!node || !canUseFinePointer()) return;
      const rect = node.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = (event.clientX - rect.left) / rect.width - 0.5;
      const py = (event.clientY - rect.top) / rect.height - 0.5;
      const rotY = px * maxDeg * 2;
      const rotX = -py * maxDeg * 2;
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => {
        node.style.transform = `perspective(920px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale3d(1.012, 1.012, 1)`;
      });
    },
    [maxDeg],
  );

  const onPointerLeave = useCallback(() => {
    const node = ref.current;
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    }
    if (node) node.style.transform = '';
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}

/**
 * Ease-out count-up animation for telemetry numerals, resolving immediately
 * when reduced motion is active or target is non-positive.
 */
export function useAnimatedCount(target: number, durationMs = 760): number {
  const [value, setValue] = useState(() => (readReducedMotion() || target <= 0 ? target : 0));

  useEffect(() => {
    if (target <= 0 || readReducedMotion() || typeof window.requestAnimationFrame !== 'function') {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [durationMs, target]);

  return value;
}
