import { useId } from 'react';
import { flipKeys } from './flipKeys';

export type BarTone = 'idle' | 'compare' | 'swap' | 'sorted' | 'pivot' | 'min' | 'done';

export interface ArrayBarsProps {
  values: number[];
  /** Per-index visual state → tints the bar. */
  tone?: (i: number) => BarTone;
  /** Caption under each bar (defaults to the index). */
  label?: (i: number) => string | number;
  height?: number;
  /** Override the value mapped to a full-height bar (keep stable across frames). */
  max?: number;
}

/**
 * Generic bar chart for array/sorting problems. One bar per element, height
 * proportional to the value, tinted by `tone`. Theme-safe (uses CSS vars).
 */
export function ArrayBars({ values, tone, label, height = 180, max }: ArrayBarsProps) {
  const fid = useId();
  const hi =
    max != null && Number.isFinite(max) && max > 0
      ? max
      : values.reduce((peak, value) => (Number.isFinite(value) ? Math.max(peak, value) : peak), 1);
  const keys = flipKeys(values, fid);
  const summary = `Array bars (${values.length} items): ${values
    .slice(0, 12)
    .map((v) => (Number.isFinite(v) ? v : String(v)))
    .join(', ')}${values.length > 12 ? ', …' : ''}`;
  return (
    <div
      className="bars"
      style={{ height: Number.isFinite(height) && height > 0 ? height : 180 }}
      role="img"
      aria-label={summary}
    >
      {values.map((v, i) => {
        const t = tone?.(i) ?? 'idle';
        return (
          <div key={i} className="bar-col" data-flip={keys[i]}>
            <div
              className={`bar bar-${t}`}
              style={{
                height: `${Number.isFinite(v) ? Math.min(100, Math.max(4, (v / hi) * 100)) : 4}%`,
              }}
            >
              <span className="bar-val">{Number.isFinite(v) ? v : String(v)}</span>
            </div>
            <span className="bar-idx">{label ? label(i) : i}</span>
          </div>
        );
      })}
    </div>
  );
}
