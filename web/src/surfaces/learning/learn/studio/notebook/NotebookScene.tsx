import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { NotebookTone } from './notebookLessonContent';

/* Hand-drawn SVG primitives for the notebook skin. Colors always go through the
   style prop (CSS var() is silently invalid in SVG presentation attributes). */

const NOTEBOOK_TONE_COLOR: Record<NotebookTone, string> = {
  pink: 'var(--nb-pink)',
  blue: 'var(--nb-blue)',
  orange: 'var(--nb-orange)',
  green: 'var(--nb-green)',
  purple: 'var(--nb-purple)',
};

export function toneColor(tone: NotebookTone | undefined, fallback = 'var(--nb-blue)'): string {
  return tone ? NOTEBOOK_TONE_COLOR[tone] : fallback;
}

/** Wobbly pencil ellipse (geometry from data-structure-memory PencilRing). */
export function PencilCircle({
  tone,
  className,
  strokeWidth = 3,
}: {
  tone?: NotebookTone;
  className?: string;
  strokeWidth?: number;
}) {
  const stroke = toneColor(tone, 'var(--nb-ink, currentColor)');
  return (
    <svg
      aria-hidden="true"
      className={['nb-pencil-circle', className].filter(Boolean).join(' ')}
      focusable="false"
      preserveAspectRatio="none"
      viewBox="0 0 100 60"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5 31C4 13 22 4 49 4C77 3 96 14 95 31C96 48 76 57 50 56C23 58 4 49 5 31Z"
        pathLength={1}
        style={{ fill: 'none', stroke, strokeWidth, strokeLinecap: 'round' }}
      />
      <path
        d="M7 29C9 11 28 6 52 5C79 6 93 16 92 33C90 50 70 54 47 55C22 54 8 46 7 29Z"
        pathLength={1}
        style={{ fill: 'none', stroke, strokeWidth, strokeLinecap: 'round', opacity: 0.55 }}
      />
    </svg>
  );
}

/** Doodled brain — memory / pattern-recall surfaces (not the quiz entry). */
export function NotebookBrain({ className }: { className?: string }) {
  const stroke: CSSProperties = {
    fill: 'none',
    stroke: 'var(--nb-purple, currentColor)',
    strokeWidth: 2.2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  return (
    <svg
      aria-hidden="true"
      className={['nb-quiz-brain', className].filter(Boolean).join(' ')}
      focusable="false"
      viewBox="0 0 40 32"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M20 4c-5-3-11 0-12 5-4 1-6 6-3 10-1 5 4 9 9 8 2 3 10 3 12 0 5 1 10-3 9-8 3-4 1-9-3-10-1-5-7-8-12-5Z"
        style={stroke}
      />
      <path d="M20 5v22" style={stroke} />
      <path d="M13 12c3 1 4 4 3 7" style={stroke} />
      <path d="M27 12c-3 1-4 4-3 7" style={stroke} />
    </svg>
  );
}

/** Circled "?" — masthead / dialog mark for check-your-knowledge quizzes. */
export function NotebookQuizMark({ className }: { className?: string }) {
  const stroke: CSSProperties = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
  return (
    <svg
      aria-hidden="true"
      className={['nb-quiz-mark-icon', className].filter(Boolean).join(' ')}
      focusable="false"
      viewBox="0 0 32 32"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5.5 16.2c-.2-6.8 4.2-11.4 10.6-11.5 6.5-.2 11.2 4.2 11.4 10.8.2 6.6-4.4 11.6-10.8 11.7C10.2 27.3 5.7 22.8 5.5 16.2Z"
        style={stroke}
      />
      <path
        d="M12.4 13c.3-2.1 1.9-3.4 3.8-3.4 2.1 0 3.7 1.2 3.7 3.2 0 2-1.4 2.8-2.5 3.6-.9.7-1.5 1.3-1.5 2.6"
        style={stroke}
      />
      <path d="M16.1 22.6v.35" style={{ ...stroke, strokeWidth: 2.8 }} />
    </svg>
  );
}

/** Loose hand-drawn underline squiggle. */
export function SketchUnderline({ tone = 'orange' as NotebookTone }: { tone?: NotebookTone }) {
  return (
    <svg
      aria-hidden="true"
      className="nb-squiggle"
      focusable="false"
      preserveAspectRatio="none"
      viewBox="0 0 220 14"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M4 9q14-9 28 0t28 0 28 0 28 0 28 0 28 0 28 0 16-3"
        pathLength={1}
        style={{ fill: 'none', stroke: toneColor(tone), strokeWidth: 3.5, strokeLinecap: 'round' }}
      />
    </svg>
  );
}

/** Sketchy arrow with a hand-drawn head; angle set by the parent via transform. */
export function SketchArrow({
  tone,
  length = 60,
  className,
}: {
  tone?: NotebookTone;
  length?: number;
  className?: string;
}) {
  const stroke = toneColor(tone, 'var(--nb-ink, currentColor)');
  return (
    <svg
      aria-hidden="true"
      className={['nb-sketch-arrow', className].filter(Boolean).join(' ')}
      focusable="false"
      viewBox={`0 0 ${length} 16`}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d={`M2 9q${length / 3} -4 ${length - 12} -1`}
        pathLength={1}
        style={{ fill: 'none', stroke, strokeWidth: 2.4, strokeLinecap: 'round' }}
      />
      <path
        d={`M${length - 18} 3l8 5-9 4`}
        pathLength={1}
        style={{
          fill: 'none',
          stroke,
          strokeWidth: 2.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }}
      />
    </svg>
  );
}

type CritterMood = 'happy' | 'smug' | 'worried';

/** The margin mascot: a doodle gopher-ish critter with three moods. */
export function NotebookCritter({
  mood = 'happy',
  className,
  flip = false,
}: {
  mood?: CritterMood;
  className?: string;
  flip?: boolean;
}) {
  const ink = 'var(--nb-ink, currentColor)';
  const paper = 'var(--nb-paper, #fff)';
  const stroke: CSSProperties = {
    fill: 'none',
    stroke: ink,
    strokeWidth: 2.6,
    strokeLinecap: 'round',
  };
  return (
    <svg
      aria-hidden="true"
      className={['nb-critter', className].filter(Boolean).join(' ')}
      focusable="false"
      viewBox="0 0 64 72"
      xmlns="http://www.w3.org/2000/svg"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      {/* body — solid paper fill so the face sits in front of pink widgets */}
      <path
        d="M14 40c0-14 8-24 18-24s18 10 18 24c0 13-7 24-18 24S14 53 14 40Z"
        style={{ ...stroke, fill: paper }}
      />
      {/* ears */}
      <path d="M20 20c-2-6 1-11 5-12 2 3 3 6 2 10" style={stroke} />
      <path d="M44 20c2-6-1-11-5-12-2 3-3 6-2 10" style={stroke} />
      {/* eyes */}
      {mood === 'worried' ? (
        <>
          <path d="M24 36l6 3" style={stroke} />
          <path d="M40 36l-6 3" style={stroke} />
        </>
      ) : (
        <>
          <circle cx="26" cy="37" r="2.4" style={{ fill: ink }} />
          <circle cx="38" cy="37" r="2.4" style={{ fill: ink }} />
        </>
      )}
      {/* teeth + mouth */}
      {mood === 'smug' ? (
        <path d="M26 47q6 6 12 0" style={stroke} />
      ) : mood === 'worried' ? (
        <path d="M27 50q5-4 10 0" style={stroke} />
      ) : (
        <>
          <path d="M27 46q5 5 10 0" style={stroke} />
          <path d="M30 47h4v5h-4z" style={{ fill: paper, stroke: ink, strokeWidth: 2 }} />
        </>
      )}
      {/* sweat drop for worried */}
      {mood === 'worried' ? (
        <path d="M52 28q4 6 0 8t-4-4z" style={{ fill: 'var(--nb-blue)', opacity: 0.7 }} />
      ) : null}
      {/* arms */}
      <path d="M14 44q-6 2-8 8" style={stroke} />
      <path d="M50 44q6 2 8 8" style={stroke} />
    </svg>
  );
}

/** True when any part of the element intersects the viewport (layout fallback). */
function isInViewport(el: Element): boolean {
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  return rect.bottom > 0 && rect.right > 0 && rect.top < vh && rect.left < vw;
}

/**
 * Reveal hook for pencil draw-on animation: sets data-inked once the node scrolls
 * into view. CSS animates only on [data-inked='true'] and disables under
 * prefers-reduced-motion (elements then render in their final state).
 *
 * Uses a stable callback ref + effect (not an inline ref that rebuilds the
 * IntersectionObserver on every parent re-render). Threshold is 0 so a tall
 * figure already on-screen still inks without needing a refresh.
 */
function useInkOnReveal<T extends HTMLElement>(): {
  ref: (node: T | null) => void;
  inked: boolean;
} {
  const [inked, setInked] = useState(false);
  const [node, setNode] = useState<T | null>(null);
  const revealGenRef = useRef(0);
  const ref = useCallback((el: T | null) => {
    setNode(el);
  }, []);

  useEffect(() => {
    if (!node || inked) return;

    if (typeof IntersectionObserver === 'undefined') {
      setInked(true);
      return;
    }

    const gen = ++revealGenRef.current;
    const markInked = () => {
      if (revealGenRef.current === gen) setInked(true);
    };

    let frame = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          cancelAnimationFrame(frame);
          markInked();
          observer.disconnect();
        }
      },
      { threshold: 0, rootMargin: '48px 0px' },
    );
    observer.observe(node);
    frame = requestAnimationFrame(() => {
      if (!isInViewport(node)) return;
      markInked();
      observer.disconnect();
    });

    return () => {
      cancelAnimationFrame(frame);
      revealGenRef.current += 1;
      observer.disconnect();
    };
  }, [node, inked]);

  return { ref, inked };
}

/** Section wrapper that arms the ink-on-reveal animation for its children. */
export function InkReveal({ children, className }: { children: ReactNode; className?: string }) {
  const { ref, inked } = useInkOnReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={className} data-inked={inked ? 'true' : 'false'}>
      {children}
    </div>
  );
}
