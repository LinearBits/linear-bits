import { cn } from './cn';
import { ProgressRingSvg, SegmentedBarSvg, type SegmentedBarItem } from './MicroViz';
import { normalizeUiTone, TONE_BAR, type UiTone } from './tone';

/**
 * Animated progress bar or compact SVG ring / segmented strip.
 * `as="span"` draws it from inline elements (still a block-level bar) so it can
 * sit inside a button or other phrasing content.
 */
export function Meter({
  value,
  max = 1,
  tone = 'good',
  height = 5,
  label = 'Progress',
  variant = 'bar',
  segments,
  showValue = false,
  ringSize = 24,
  className,
  as: Tag = 'div',
}: {
  readonly value: number;
  readonly max?: number;
  readonly tone?: UiTone;
  readonly height?: number;
  readonly label?: string;
  /** `bar` (default horizontal bar) or `ring` (compact circular SVG progress ring). */
  readonly variant?: 'bar' | 'ring' | undefined;
  /** Optional multi-segment SVG distribution strip when showing part-to-whole progress. */
  readonly segments?: readonly SegmentedBarItem[] | undefined;
  /** Show a compact tabular percentage beside the meter. */
  readonly showValue?: boolean | undefined;
  /** Diameter in px when `variant="ring"`. */
  readonly ringSize?: number | undefined;
  /** Sizing in a flex row (`flex-1`, a width); the bar is full width by default. */
  readonly className?: string | undefined;
  readonly as?: 'div' | 'span' | undefined;
}) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 1;
  const safeValue = Number.isFinite(value) ? Math.max(0, Math.min(value, safeMax)) : 0;
  const safeHeight = Number.isFinite(height) ? Math.max(2, Math.round(height)) : 5;
  const safeTone = normalizeUiTone(tone, 'good');
  const pct = (safeValue / safeMax) * 100;
  const pctLabel = `${Math.round(pct)}%`;

  if (variant === 'ring') {
    return (
      <Tag
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={safeValue}
        aria-valuetext={pctLabel}
        className={cn('design-meter design-meter--ring inline-flex items-center gap-1', className)}
      >
        <ProgressRingSvg
          value={safeValue}
          max={safeMax}
          size={ringSize}
          tone={safeTone}
          showLabel={showValue && ringSize >= 24}
        />
        {showValue && ringSize < 24 ? (
          <span className="text-[10px] font-semibold tabular-nums text-ink3">{pctLabel}</span>
        ) : null}
      </Tag>
    );
  }

  if (segments && segments.length > 0) {
    return (
      <Tag
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={safeValue}
        aria-valuetext={pctLabel}
        className={cn('design-meter design-meter--segmented inline-flex items-center gap-1.5', className)}
      >
        <SegmentedBarSvg segments={segments} height={safeHeight} className="w-full" />
        {showValue ? (
          <span className="shrink-0 text-[10px] font-semibold tabular-nums text-ink3">
            {pctLabel}
          </span>
        ) : null}
      </Tag>
    );
  }

  const barEl = (
    <Tag
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={safeMax}
      aria-valuenow={safeValue}
      aria-valuetext={pctLabel}
      className={cn(
        'design-meter w-full overflow-hidden rounded-full bg-panel2',
        Tag === 'span' && 'block',
        !showValue && className,
      )}
      style={{ height: safeHeight }}
    >
      <Tag
        className={cn(
          `design-meter__bar design-meter__bar--${safeTone} h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none`,
          Tag === 'span' && 'block',
        )}
        style={{ width: `${pct}%`, background: TONE_BAR[safeTone] }}
      />
    </Tag>
  );

  if (!showValue) return barEl;

  return (
    <Tag className={cn('inline-flex w-full items-center gap-1.5', className)}>
      {barEl}
      <span className="shrink-0 text-[10px] font-semibold tabular-nums text-ink3">{pctLabel}</span>
    </Tag>
  );
}
