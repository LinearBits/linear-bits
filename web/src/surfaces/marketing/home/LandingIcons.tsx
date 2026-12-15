import type { ReactNode, SVGProps } from 'react';

/**
 * Hand-authored animated SVG glyphs (once the landing's; now the plan gate and profile).
 *
 * Every glyph is a 24x24 stroked icon whose parts carry motion hooks
 * (`lxp-g__draw` for the reveal/hover stroke-on, plus ambient loops such as
 * `__pulse`, `__spin`, `__blink`, `__twinkle`, `__ring`, `__travel`).
 * The motion itself lives in `landingArt.css` so it can be gated on
 * scroll-reveal, hover, and `prefers-reduced-motion`.
 *
 * Ambient loops must never take a glyph below legible: animate an *extra*
 * echo element rather than fading a structural stroke to zero.
 *
 * `pathLength={1}` normalises every drawn path so a single
 * `stroke-dashoffset: 1 -> 0` keyframe draws any shape exactly.
 */

type GlyphProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

function Glyph({
  glyph,
  className,
  children,
  ...rest
}: GlyphProps & { glyph: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
      className={`lxp-g lxp-g--${glyph}${className ? ` ${className}` : ''}`}
    >
      {children}
    </svg>
  );
}

/** A closed loop with an arrow head, rotating slowly. */
export function GlyphLoop(props: GlyphProps) {
  return (
    <Glyph glyph="loop" {...props}>
      <g className="lxp-g__spin">
        <path className="lxp-g__draw" d="M20 12 A8 8 0 1 1 12.6 4.03" pathLength={1} />
        <path d="M9.6 1.9 L12.9 4.1 L10 6.7" pathLength={1} />
      </g>
      <circle className="lxp-g__pulse" cx="12" cy="12" r="2.4" />
    </Glyph>
  );
}

/** Four-point star that twinkles with two satellites. */
export function GlyphSpark(props: GlyphProps) {
  return (
    <Glyph glyph="spark" {...props}>
      <path
        className="lxp-g__twinkle"
        d="M12 2.6 C12.8 8 15.9 11.2 21.4 12 C15.9 12.8 12.8 16 12 21.4 C11.2 16 8.1 12.8 2.6 12 C8.1 11.2 11.2 8 12 2.6 Z"
        pathLength={1}
      />
      <path
        className="lxp-g__twinkle lxp-g__d2"
        d="M19 3 L19.6 5 L21.6 5.6 L19.6 6.2 L19 8.2 L18.4 6.2 L16.4 5.6 L18.4 5 Z"
      />
      <path
        className="lxp-g__twinkle lxp-g__d3"
        d="M5 16.4 L5.4 17.8 L6.8 18.2 L5.4 18.6 L5 20 L4.6 18.6 L3.2 18.2 L4.6 17.8 Z"
      />
    </Glyph>
  );
}

/** Open book whose right page turns. */
export function GlyphBook(props: GlyphProps) {
  return (
    <Glyph glyph="book" {...props}>
      <path
        className="lxp-g__draw"
        d="M3.4 5.4 C6.4 4.1 9.4 4.3 12 6 C14.6 4.3 17.6 4.1 20.6 5.4 V18.3 C17.6 17 14.6 17.2 12 18.9 C9.4 17.2 6.4 17 3.4 18.3 Z"
        pathLength={1}
      />
      <path d="M12 6 V18.9" opacity={0.55} pathLength={1} />
      <path
        className="lxp-g__page"
        d="M12 6 C14.4 4.5 17 4.3 19.6 5.2 V17 C17 16.2 14.4 16.5 12 18"
        opacity={0.75}
      />
    </Glyph>
  );
}

/** Padlock whose shackle lifts open. */
export function GlyphLock(props: GlyphProps) {
  return (
    <Glyph glyph="lock" {...props}>
      <path
        className="lxp-g__shackle"
        d="M8.2 10.4 V7.9 A3.8 3.8 0 0 1 15.8 7.9 V10.4"
        pathLength={1}
      />
      <rect
        className="lxp-g__draw"
        x="4.8"
        y="10.4"
        width="14.4"
        height="9.6"
        rx="2.4"
        pathLength={1}
      />
      <circle cx="12" cy="15.2" r="1.4" fill="currentColor" stroke="none" />
    </Glyph>
  );
}

/** Layered stack that fans on hover — used for the data-structures track. */
export function GlyphLayers(props: GlyphProps) {
  return (
    <Glyph glyph="layers" {...props}>
      <path className="lxp-g__layer" d="M12 3 L21 7.4 L12 11.8 L3 7.4 Z" pathLength={1} />
      <path
        className="lxp-g__layer lxp-g__d2"
        d="M3 12 L12 16.4 L21 12"
        pathLength={1}
        opacity={0.8}
      />
      <path
        className="lxp-g__layer lxp-g__d3"
        d="M3 16.6 L12 21 L21 16.6"
        pathLength={1}
        opacity={0.6}
      />
    </Glyph>
  );
}
