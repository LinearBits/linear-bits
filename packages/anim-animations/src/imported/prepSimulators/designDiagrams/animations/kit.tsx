import type { CSSProperties, ReactNode } from 'react';
import './design-anim.css';

/**
 * Reusable primitives for bespoke per-problem design animations. Compose these
 * on top of `design-anim.css`. Each animation is a component
 * `(props: DesignAnimProps) => JSX` driven by a host `step` (0-5) / `running`
 * state, with ambient CSS motion for the idle (step 0) state so it reads as
 * alive without interaction.
 *
 * Two hosts render these from a single source of truth:
 *  - the Design Problem Atlas gallery card (~627 × 189px, `step` from its Run button)
 *  - each design problem's Architecture panel (auto-looping `DesignAnimStage`)
 */

/** Minimal problem shape; the wider Atlas `DesignProblem` is structurally assignable. */
export interface DesignAnimProblem {
  id: string;
  title: string;
}

export interface DesignAnimProps {
  /** 0 = idle, 1..5 advance the narrative. Reduced-motion jumps straight to 5. */
  step: number;
  running?: boolean;
  problem?: DesignAnimProblem;
}

export type AnimTone = 'accent' | 'good' | 'warn' | 'bad' | 'muted';
export type AnimState = 'idle' | 'visited' | 'active';

function stateClass(state: AnimState): string {
  return state === 'active' ? ' is-active' : state === 'visited' ? ' is-visited' : '';
}

/** Stage wrapper: a full-body flex column with a pinned caption / op line. */
export function DesignAnimShell({
  children,
  op,
  caption,
  className,
}: {
  children: ReactNode;
  op?: string;
  caption?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`danim${className ? ` ${className}` : ''}`}>
      <div className="danim__stage">
        <div className="danim__art">{children}</div>
      </div>
      {op || caption ? (
        <div className="danim__cap">
          {op ? <span className={`danim__op${op === 'idle' ? ' is-idle' : ''}`}>{op}</span> : null}
          {caption ? <span className="danim__caption-text">{caption}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** A labelled node box (component / data structure / operation). */
export function AnimNode({
  tag,
  label,
  sub,
  tone = 'accent',
  state = 'idle',
  className,
  style,
}: {
  tag?: ReactNode;
  label: ReactNode;
  sub?: ReactNode;
  tone?: AnimTone;
  state?: AnimState;
  className?: string;
  style?: CSSProperties;
}) {
  const toneClass = tone === 'accent' ? '' : ` is-${tone}`;
  return (
    <article
      className={`danim-node${toneClass}${stateClass(state)}${className ? ` ${className}` : ''}`}
      style={style}
    >
      {tag ? <span className="danim-node__tag">{tag}</span> : null}
      <span className="danim-node__label">{label}</span>
      {sub ? <span className="danim-node__sub">{sub}</span> : null}
    </article>
  );
}

/** A compact square cell (array slot, hash bucket, board square). */
export function AnimCell({
  children,
  tone = 'accent',
  fill = false,
  state = 'idle',
  className,
  style,
}: {
  children?: ReactNode;
  tone?: 'accent' | 'good' | 'warn' | 'bad';
  fill?: boolean;
  state?: AnimState;
  className?: string;
  style?: CSSProperties;
}) {
  const toneClass = tone === 'accent' ? '' : ` is-${tone}`;
  return (
    <span
      className={`danim-cell${toneClass}${fill ? ' is-fill' : ''}${stateClass(state)}${
        className ? ` ${className}` : ''
      }`}
      style={style}
    >
      {children}
    </span>
  );
}

/** A small pill/chip. */
export function AnimChip({
  children,
  tone,
  className,
}: {
  children: ReactNode;
  tone?: 'accent' | 'good' | 'warn' | 'bad' | 'muted';
  className?: string;
}) {
  return (
    <span className={`danim-chip${tone ? ` is-${tone}` : ''}${className ? ` ${className}` : ''}`}>
      {children}
    </span>
  );
}

/** High-contrast contextual status badge (e.g. O(1), HIT, MISS, EVICT, CAP, SYNC). */
export function AnimBadge({
  children,
  tone = 'accent',
  variant = 'pill',
  className,
  style,
}: {
  children: ReactNode;
  tone?: AnimTone;
  variant?: 'pill' | 'subtle' | 'glow';
  className?: string;
  style?: CSSProperties;
}) {
  const toneClass = tone === 'accent' ? '' : ` is-${tone}`;
  const variantClass = variant === 'pill' ? '' : ` is-${variant}`;
  return (
    <span
      className={`danim-badge${toneClass}${variantClass}${className ? ` ${className}` : ''}`}
      style={style}
    >
      {children}
    </span>
  );
}

/** A slotted queue, buffer, or stream container. */
export function AnimQueue({
  children,
  label,
  direction = 'row',
  tone = 'accent',
  className,
  style,
}: {
  children: ReactNode;
  label?: ReactNode;
  direction?: 'row' | 'col';
  tone?: AnimTone;
  className?: string;
  style?: CSSProperties;
}) {
  const toneClass = tone === 'accent' ? '' : ` is-${tone}`;
  return (
    <div
      className={`danim-queue${toneClass} is-${direction}${className ? ` ${className}` : ''}`}
      style={style}
    >
      {label ? <span className="danim-queue__label">{label}</span> : null}
      <div className="danim-queue__track">{children}</div>
    </div>
  );
}

/** Key-value lookup table for hash maps, registries, and routing tables. */
export function AnimTable({
  headers,
  children,
  caption,
  className,
  style,
}: {
  headers?: string[];
  children: ReactNode;
  caption?: ReactNode;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div className={`danim-table${className ? ` ${className}` : ''}`} style={style}>
      {caption ? <div className="danim-table__caption">{caption}</div> : null}
      {headers?.length ? (
        <div className="danim-table__head">
          {headers.map((h, i) => (
            <span key={i} className="danim-table__th">
              {h}
            </span>
          ))}
        </div>
      ) : null}
      <div className="danim-table__body">{children}</div>
    </div>
  );
}

/** Row item inside an AnimTable. */
export function AnimRow({
  children,
  active = false,
  tone,
  className,
  style,
}: {
  children: ReactNode;
  active?: boolean;
  tone?: AnimTone;
  className?: string;
  style?: CSSProperties;
}) {
  const toneClass = tone && tone !== 'accent' ? ` is-${tone}` : '';
  return (
    <div
      className={`danim-row${active ? ' is-active' : ''}${toneClass}${className ? ` ${className}` : ''}`}
      style={style}
    >
      {children}
    </div>
  );
}

/** A static directional arrow. */
export function AnimArrow({
  active = false,
  vertical = false,
  len,
  className,
}: {
  active?: boolean;
  vertical?: boolean;
  len?: number;
  className?: string;
}) {
  return (
    <span
      className={`danim-arrow${vertical ? ' is-vert' : ''}${active ? ' is-active' : ''}${
        className ? ` ${className}` : ''
      }`}
      style={len ? ({ '--len': `${len}px` } as CSSProperties) : undefined}
      aria-hidden="true"
    />
  );
}

/** An animated connector — a pulse travels along it while `live`. */
export function AnimFlow({
  vertical = false,
  live = true,
  style,
  className,
}: {
  vertical?: boolean;
  live?: boolean;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <span
      className={`danim-flow${vertical ? ' is-vert' : ''}${live ? ' is-live' : ''}${
        className ? ` ${className}` : ''
      }`}
      style={style}
      aria-hidden="true"
    />
  );
}

/** Floating energy packet / pulse dot. */
export function AnimPulseDot({
  active = true,
  tone = 'accent',
  className,
  style,
}: {
  active?: boolean;
  tone?: AnimTone;
  className?: string;
  style?: CSSProperties;
}) {
  const toneClass = tone === 'accent' ? '' : ` is-${tone}`;
  return (
    <span
      className={`danim-pulse-dot${active ? ' is-active' : ''}${toneClass}${
        className ? ` ${className}` : ''
      }`}
      style={style}
      aria-hidden="true"
    />
  );
}

/** A vertical bar (heap element, histogram, balance scale). */
export function AnimBar({
  h,
  tone,
  active = false,
  style,
}: {
  h: number;
  tone?: 'good' | 'bad';
  active?: boolean;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`danim-bar${tone ? ` is-${tone}` : ''}${active ? ' is-active' : ''}`}
      style={{ height: `${h}px`, ...style }}
      aria-hidden="true"
    />
  );
}
