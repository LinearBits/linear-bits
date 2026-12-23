/**
 * Metric / stat-strip and key-value rail stat primitives for plugin boards.
 */
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '../utils/cn';
import { VizValue } from './vizKitPrimitives';
import { vizText } from './vizTokens';

interface StatKVProps {
  k: ReactNode;
  v: ReactNode;
  /** Optional tiny glyph before the label (see vizIcons). */
  icon?: ReactNode;
  tone?: 'accent' | 'good' | 'bad' | 'warn';
  /**
   * Widest value this stat can render, e.g. `"7 · 0b111"`. Reserves that
   * width so a value that grows mid-animation ("—" → "3 → X") never changes
   * the board's measured size.
   */
  reserve?: string;
  /**
   * Let the value wrap onto multiple lines with a hanging indent instead of
   * ellipsizing — for structured values (maps, paths, running answers) that
   * need more than one line to read intuitively.
   */
  wrap?: boolean;
}

/** Accepts explicit `undefined` for optional fields (exactOptionalPropertyTypes). */
export type StatKVInput = {
  k: ReactNode;
  v: ReactNode;
  icon?: ReactNode | undefined;
  tone?: StatKVProps['tone'] | undefined;
  reserve?: string | undefined;
  wrap?: boolean | undefined;
};

function toStatKVProps(props: StatKVInput): StatKVProps {
  const { k, v, icon, tone, reserve, wrap } = props;
  const out: StatKVProps = { k, v };
  if (icon !== undefined) out.icon = icon;
  if (tone !== undefined) out.tone = tone;
  if (reserve !== undefined) out.reserve = reserve;
  if (wrap !== undefined) out.wrap = wrap;
  return out;
}

/** Shared label / icon / mono-value anatomy for RailStat and VizStat. */
function StatKV({ k, v, icon, tone, reserve }: StatKVProps) {
  return (
    <>
      <span className={cn('viz-rail-stat-k', vizText['2xs'])}>
        {icon != null && (
          <span className={cn('viz-stat-icon', tone && `viz-rail-stat-v--${tone}`)}>{icon}</span>
        )}
        {k}
      </span>
      <span
        className={cn('viz-rail-stat-v font-mono', vizText.sm, tone && `viz-rail-stat-v--${tone}`)}
      >
        <VizValue value={v} />
      </span>
      {reserve != null && (
        <span aria-hidden className={cn('viz-stat-reserve font-mono', vizText.sm)}>
          {reserve}
        </span>
      )}
    </>
  );
}

/** Compact key / value stat for the rail — one indented tree row. */
export function RailStat(props: StatKVInput) {
  const clean = toStatKVProps(props);
  return (
    <div
      className={cn('viz-tree-row', clean.wrap && 'viz-rail-stat--wrap')}
      style={{ '--vt-depth': 1 } as CSSProperties}
    >
      <span className={cn('viz-tree-k', vizText['2xs'])}>
        {clean.icon != null && (
          <span className={cn('viz-stat-icon', clean.tone && `viz-rail-stat-v--${clean.tone}`)}>
            {clean.icon}
          </span>
        )}
        {clean.k}
      </span>
      <span
        className={cn(
          'viz-tree-v font-mono',
          vizText.sm,
          clean.tone && `viz-rail-stat-v--${clean.tone}`,
        )}
      >
        <VizValue value={clean.v} />
      </span>
      {clean.reserve != null && (
        <span aria-hidden className={cn('viz-stat-reserve font-mono', vizText.sm)}>
          {clean.reserve}
        </span>
      )}
    </div>
  );
}

/**
 * Horizontal labelled-stat strip pinned under the main animation. Keep every
 * cell mounted on every frame (use '—' placeholders) so the strip never
 * changes the board's measured size between frames.
 */
export function VizStatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('viz-statstrip', className)}>{children}</div>;
}

/** Cluster related VizStat cells with a subtle divider between groups. */
export function VizStatGroup({ children }: { children: ReactNode }) {
  return <div className="viz-statstrip-group">{children}</div>;
}

/** One labelled cell in a VizStatStrip. */
export function VizStat(props: StatKVInput) {
  const clean = toStatKVProps(props);
  return (
    <div className={cn('viz-statstrip-item', clean.wrap && 'viz-rail-stat--wrap')}>
      <StatKV {...clean} />
    </div>
  );
}
