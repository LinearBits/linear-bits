import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PUZZLE_BLEED, puzzlePath, puzzleRimPath, type PuzzleJointSpec } from './puzzleGeometry';

/**
 * One jigsaw piece. The outline is generated from the measured content box,
 * so CSS keeps full control of piece width/height; the SVG chrome (fill,
 * seam stroke, accent rims) draws inside the transparent bleed that tabs
 * protrude into. Content is clipped to the piece outline.
 */
export function PuzzlePiece({
  joints,
  className,
  ghost = false,
  children,
}: {
  joints: readonly PuzzleJointSpec[];
  className?: string;
  /** Recall-mode "missing piece": dashed seam, voided fill. */
  ghost?: boolean;
  children: ReactNode;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const gradientId = useId();
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const element = contentRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    let fallback = 0;
    // Deferring the measurement keeps the observer callback free of layout
    // work (avoids "ResizeObserver loop" warnings); the timeout backs up
    // requestAnimationFrame, which can stall in a backgrounded tab.
    const measure = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(fallback);
      const read = () => {
        cancelAnimationFrame(frame);
        window.clearTimeout(fallback);
        frame = 0;
        fallback = 0;
        setSize((current) => {
          const next = { w: element.offsetWidth, h: element.offsetHeight };
          return current.w === next.w && current.h === next.h ? current : next;
        });
      };
      frame = requestAnimationFrame(read);
      fallback = window.setTimeout(read, 150);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(fallback);
      observer.disconnect();
    };
  }, []);

  const ready = size.w > 0 && size.h > 0;
  const d = ready ? puzzlePath(size.w, size.h, joints) : '';

  return (
    <div
      className={`puzzle-piece${ghost ? ' puzzle-piece--ghost' : ''}${className ? ` ${className}` : ''}`}
      style={{ padding: PUZZLE_BLEED }}
    >
      {ready ? (
        <svg
          className="puzzle-piece__chrome"
          width={size.w + PUZZLE_BLEED * 2}
          height={size.h + PUZZLE_BLEED * 2}
          viewBox={`${-PUZZLE_BLEED} ${-PUZZLE_BLEED} ${size.w + PUZZLE_BLEED * 2} ${size.h + PUZZLE_BLEED * 2}`}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0.35" y2="1">
              <stop className="puzzle-piece__fill-start" offset="0" />
              <stop className="puzzle-piece__fill-end" offset="1" />
            </linearGradient>
          </defs>
          <path className="puzzle-piece__fill" d={d} fill={`url(#${gradientId})`} />
          <path className="puzzle-piece__stroke" d={d} />
          {joints.map((joint, index) => {
            const rim = puzzleRimPath(size.w, size.h, joint);
            return (
              <g
                key={index}
                // Lets the board stagger each seam's lock-in flash to match the
                // order its pieces latch in.
                style={{ '--joint-index': index } as CSSProperties}
              >
                <path className={`puzzle-piece__rim is-${joint.state ?? 'locked'}`} d={rim} />
                {/* Separate path so the one-shot lock-in flash can never be
                    restarted by a joint changing state mid-life. */}
                <path className="puzzle-piece__seam" d={rim} />
              </g>
            );
          })}
        </svg>
      ) : null}
      <div
        className="puzzle-piece__content"
        ref={contentRef}
        style={ready ? { clipPath: `path('${d}')` } : undefined}
      >
        {children}
      </div>
    </div>
  );
}
