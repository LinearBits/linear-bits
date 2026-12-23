/**
 * Core plugin visualization kit primitives — typography wrappers, inspector
 * shells, value flash feedback, cell displays, and staged board layout.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Frame, PluginViewProps } from '../core/types';
import { cn } from '../utils/cn';
import { vizPad, vizText } from './vizTokens';

/** Standard plugin View props — use for consistent View signatures. */
export type VizBoardProps<S> = PluginViewProps<S>;

/** Caption strip from the current frame move. */
export function captionFromMove(frame: Frame | null | undefined): string {
  return frame?.move.caption ?? '';
}

/** Typed frame state with null guard for Inspector bodies. */
export function useFrameState<S>(frame: Frame<S> | null | undefined): S | null {
  return frame?.state ?? null;
}

/**
 * Collapsible `<details>` block for notes / approaches / takeaways shown under an
 * inspector. Shared by the imported and prep plugin factories (each of which used
 * to hand-roll an identical block).
 */
export function CollapsibleDetails({
  title,
  body,
  size = 'tight',
  maxHeightClass = 'max-h-[200px]',
}: {
  title: string;
  body: string;
  size?: 'tight' | 'xs';
  maxHeightClass?: string;
}) {
  const t = size === 'xs' ? vizText.xs : vizText.tight;
  return (
    <details className="mt-2 rounded-md border border-edge bg-panel2/40 px-2 py-1.5">
      <summary className={cn('cursor-pointer text-ink3', t)}>{title}</summary>
      <pre
        className={cn(
          'nodrag mt-1.5 overflow-auto whitespace-pre-wrap font-mono leading-relaxed text-ink2',
          maxHeightClass,
          t,
        )}
      >
        {body}
      </pre>
    </details>
  );
}

/** Muted helper line under viz boards. */
export function VizHint({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn(vizText.sm, 'leading-snug text-ink3', className)}>{children}</p>;
}

/** Primary caption under the board header. */
export function VizCaption({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn(vizText.base, 'leading-snug text-ink2', className)}>{children}</p>;
}

/** Inspector empty state. */
export function VizEmpty({ message = 'No frame.' }: { message?: string }) {
  return <div className={cn('py-2', vizPad, vizText.sm, 'text-ink3')}>{message}</div>;
}

/** Padded inspector wrapper — symmetric with canvas node inset. */
export function VizInspector({ children, empty }: { children?: ReactNode; empty?: string }) {
  if (!children) return <VizEmpty message={empty ?? 'No frame.'} />;
  return <div className={cn('py-2', vizPad)}>{children}</div>;
}

/**
 * Wraps a value that mutates frame-to-frame and gives it a brief flash the
 * instant it changes, so the eye is drawn straight to what just updated
 * instead of having to re-scan the whole rail/inspector each step.
 *
 * Only primitive-ish values (string/number/null/undefined) can be tracked
 * for change — richer ReactNode values render as-is with no flash.
 */
export function VizValue({ value, className }: { value: ReactNode; className?: string }) {
  const trackable = typeof value === 'string' || typeof value === 'number' || value == null;
  const key = trackable ? value : undefined;
  const prevRef = useRef(key);
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (trackable && key !== prevRef.current) {
      prevRef.current = key;
      setPulse((n) => n + 1);
    }
  }, [trackable, key]);
  if (!trackable) return <>{value}</>;
  return (
    <span key={pulse} className={cn(pulse > 0 && 'viz-value-flash', className)}>
      {value}
    </span>
  );
}

/** Key/value row for numeric or string state. */
export function VizStatRow({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px]">
      <span className={cn(vizText.sm, 'text-ink3')}>{k}</span>
      <span className={cn('text-right', vizText.base, vizText.mono, 'text-ink')}>
        <VizValue value={v} />
      </span>
    </div>
  );
}

/** Backtracking path display (parentheses, binary strings, letter combos). */
export function PathDisplay({
  value,
  tracking = 'tracking-wide',
  className,
}: {
  value: string;
  tracking?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'path-display my-2 font-mono',
        vizText.display,
        tracking,
        'text-ink',
        className,
      )}
    >
      {value || '·'}
    </div>
  );
}

/** Letter / digit cell in a grid (combination strings, strobogrammatic). */
export function CharCell({
  children,
  active = false,
  className,
  onClick,
}: {
  children: ReactNode;
  active?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const cls = cn(
    'flex h-9 w-9 items-center justify-center rounded border font-mono',
    vizText.cell,
    active ? 'border-accent bg-accentbg text-accent' : 'border-edge bg-panel2 text-ink',
    className,
  );
  return onClick ? (
    <button tabIndex={0} type="button" onClick={onClick} className={cn('nodrag', cls)}>
      {children}
    </button>
  ) : (
    <div className={cls}>{children}</div>
  );
}

/** DP table header cell. */
export function DpHeader({ children, width = 40 }: { children: ReactNode; width?: number }) {
  return (
    <div
      className={cn('flex h-[22px] items-center justify-center font-mono', vizText.sm, 'text-ink3')}
      style={{ width }}
    >
      {children}
    </div>
  );
}

/** DP table body cell wrapper. */
export function DpCell({
  children,
  width = 40,
  height = 40,
  tone = '',
}: {
  children: ReactNode;
  width?: number;
  height?: number;
  tone?: string;
}) {
  return (
    <div
      className={cn('flex items-center justify-center font-mono', vizText.sm, tone)}
      style={{ width, height }}
    >
      {children}
    </div>
  );
}

/** Large expression / operator token row. */
export function ExprToken({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn('my-3 flex items-center gap-2 font-mono', vizText.expr, 'text-ink', className)}
    >
      {children}
    </div>
  );
}

/** Standard board shell with symmetric padding. */
export function VizBoard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('board-area', vizPad, className)}>{children}</div>;
}

/* ------------------------------------------------------------------ *
 * Staged board: a stable main animation on the left, a subtle side
 * "state rail" on the right for the values that mutate frame-to-frame
 * (stacks, queues, sets, counters, accumulators, the running answer).
 *
 * Why: `VizFitBox` re-measures the board every frame, so any state that
 * grows/shrinks *below* the animation changes the board's natural size
 * and makes the whole board rescale ("jump"). The rail is decoupled from
 * the row height (see `.viz-rail` in theme.css), so the main animation
 * keeps a constant footprint no matter how the state evolves.
 * ------------------------------------------------------------------ */

/** Top-level board: stable main region + optional right-hand state rail. */
export function VizStage({
  children,
  rail,
  railWidth,
  minHeight,
  compact,
  className,
}: {
  children: ReactNode;
  rail?: ReactNode;
  /** Override the rail width (default `--viz-rail-w`, 150px). */
  railWidth?: number | string;
  /**
   * Override the stage's minimum height (default `--viz-stage-minh`, 132px).
   * Raise it when the rail carries more content than a short main animation
   * gives it room for — the rail's scroll layer is capped at stage height.
   */
  minHeight?: number | string;
  /**
   * Hug content height (no hollow letterboxing under a short main). Short
   * array/path mains also auto-compact via CSS `:has()`; pass true/false to
   * force either way for mixed layouts.
   */
  compact?: boolean;
  className?: string;
}) {
  const vars: Record<string, string> = {};
  if (railWidth != null)
    vars['--viz-rail-w'] = typeof railWidth === 'number' ? `${railWidth}px` : railWidth;
  if (minHeight != null)
    vars['--viz-stage-minh'] = typeof minHeight === 'number' ? `${minHeight}px` : minHeight;
  return (
    <div
      className={cn('board-area viz-stage', compact && 'viz-stage--compact', className)}
      style={Object.keys(vars).length > 0 ? (vars as CSSProperties) : undefined}
    >
      <div className="viz-stage-main">{children}</div>
      {rail != null && (
        <div className="viz-rail nodrag">
          <div className="viz-rail-scroll">{rail}</div>
        </div>
      )}
    </div>
  );
}
