import { cn } from './cn';
import { normalizeUiTone, TONE_BAR, type UiTone } from './tone';

export interface SparklineSvgProps {
  readonly values: readonly number[];
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly tone?: UiTone | undefined;
  readonly area?: boolean | undefined;
  readonly showEndpoint?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * Compact token-bound inline sparkline SVG for KPI tiles, table cells, and
 * header strips. Decorative by default (`aria-hidden="true"`).
 */
export function SparklineSvg({
  values,
  width = 64,
  height = 18,
  tone = 'accent',
  area = true,
  showEndpoint = true,
  className,
}: SparklineSvgProps) {
  const safeValues = values.filter((v) => Number.isFinite(v));
  if (safeValues.length < 2) {
    return (
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className={cn('inline-block shrink-0 align-middle opacity-35', className)}
      >
        <line
          x1={2}
          y1={height / 2}
          x2={width - 2}
          y2={height / 2}
          stroke="currentColor"
          strokeWidth={1.25}
          strokeDasharray="2 3"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  const safeTone = normalizeUiTone(tone, 'accent');
  const strokeColor = TONE_BAR[safeTone];
  const max = Math.max(...safeValues);
  const min = Math.min(...safeValues);
  const span = max - min || 1;
  const padX = 2.5;
  const padY = 2.5;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);
  const step = innerW / (safeValues.length - 1);
  const coords = safeValues.map((v, i) => ({
    x: padX + i * step,
    y: padY + (1 - (v - min) / span) * innerH,
  }));
  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(' ');
  const last = coords[coords.length - 1]!;
  const first = coords[0]!;
  const areaPath = `${linePath} L${last.x.toFixed(1)},${height} L${first.x.toFixed(1)},${height} Z`;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={cn('inline-block shrink-0 overflow-visible align-middle', className)}
    >
      {area ? <path d={areaPath} fill={strokeColor} fillOpacity={0.14} /> : null}
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      {showEndpoint ? <circle cx={last.x} cy={last.y} r={2} fill={strokeColor} /> : null}
    </svg>
  );
}

export interface ProgressRingSvgProps {
  readonly value: number;
  readonly max?: number | undefined;
  readonly size?: number | undefined;
  readonly strokeWidth?: number | undefined;
  readonly tone?: UiTone | undefined;
  readonly showLabel?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * Compact circular progress ring SVG for KPI cards, headers, and completion badges.
 */
export function ProgressRingSvg({
  value,
  max = 100,
  size = 24,
  strokeWidth = 2.6,
  tone = 'accent',
  showLabel = false,
  className,
}: ProgressRingSvgProps) {
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeVal = Number.isFinite(value) ? Math.max(0, Math.min(value, safeMax)) : 0;
  const ratio = safeVal / safeMax;
  const pct = Math.round(ratio * 100);
  const safeTone = normalizeUiTone(tone, 'accent');
  const radius = Math.max(2, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);
  const center = size / 2;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${size} ${size}`}
      width={size}
      height={size}
      className={cn('inline-block shrink-0 align-middle', className)}
    >
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke="var(--edge, currentColor)"
        strokeOpacity={0.5}
        strokeWidth={strokeWidth}
      />
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke={TONE_BAR[safeTone]}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${center} ${center})`}
        className="transition-[stroke-dashoffset] duration-300 ease-out motion-reduce:transition-none"
      />
      {showLabel && size >= 24 ? (
        <text
          x={center}
          y={center + 0.5}
          textAnchor="middle"
          dominantBaseline="central"
          fill="currentColor"
          fontSize={Math.max(7, Math.round(size * 0.28))}
          fontWeight={700}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {pct}
        </text>
      ) : null}
    </svg>
  );
}

export interface SegmentedBarItem {
  readonly value: number;
  readonly tone?: UiTone | undefined;
  readonly label?: string | undefined;
}

export interface SegmentedBarSvgProps {
  readonly segments: readonly SegmentedBarItem[];
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly gap?: number | undefined;
  readonly className?: string | undefined;
  readonly title?: string | undefined;
}

/**
 * Multi-segment horizontal proportion strip SVG for status distributions,
 * pipeline splits, and category ratios inside tight toolbars and footers.
 */
export function SegmentedBarSvg({
  segments,
  width = 88,
  height = 6,
  gap = 1.5,
  className,
  title,
}: SegmentedBarSvgProps) {
  const active = segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const rx = height / 2;

  if (active.length === 0) {
    return (
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className={cn('inline-block shrink-0 align-middle', className)}
      >
        <rect
          x={0}
          y={0}
          width={width}
          height={height}
          rx={rx}
          fill="var(--edge, currentColor)"
          fillOpacity={0.35}
        />
      </svg>
    );
  }

  const max = active.reduce((largest, segment) => Math.max(largest, segment.value), 0);
  const total = active.reduce((sum, segment) => sum + segment.value / max, 0);
  const gapCount = active.length - 1;
  const segmentGap = gapCount > 0 ? Math.min(Math.max(0, gap), width / (2 * gapCount)) : 0;
  const usableWidth = width - segmentGap * gapCount;
  let cursor = 0;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={cn('inline-block shrink-0 align-middle', className)}
    >
      {title ? <title>{title}</title> : null}
      {active.map((segment, index) => {
        const segmentWidth = (segment.value / max / total) * usableWidth;
        const x = cursor;
        cursor += segmentWidth + segmentGap;
        const safeTone = normalizeUiTone(segment.tone, 'default');
        return (
          <rect
            key={`${segment.label ?? index}-${index}`}
            x={x}
            y={0}
            width={segmentWidth}
            height={height}
            rx={rx}
            fill={TONE_BAR[safeTone]}
          >
            {segment.label ? <title>{`${segment.label}: ${segment.value}`}</title> : null}
          </rect>
        );
      })}
    </svg>
  );
}

export interface MiniBarHistogramSvgProps {
  readonly values: readonly number[];
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly tone?: UiTone | undefined;
  readonly highlightLast?: boolean | undefined;
  readonly className?: string | undefined;
}

/**
 * Tiny vertical bar histogram SVG for daily activity, workload cadence, or
 * score buckets tucked into compact headers and sidebar footers.
 */
export function MiniBarHistogramSvg({
  values,
  width = 56,
  height = 18,
  tone = 'accent',
  highlightLast = true,
  className,
}: MiniBarHistogramSvgProps) {
  const safeValues = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  if (safeValues.length === 0) return null;
  const max = safeValues.reduce((largest, value) => Math.max(largest, value), 1);
  const safeTone = normalizeUiTone(tone, 'accent');
  const fillColor = TONE_BAR[safeTone];
  const gapCount = safeValues.length - 1;
  const gap = gapCount > 0 ? Math.min(2, width / (2 * gapCount)) : 0;
  const barW = (width - gap * gapCount) / safeValues.length;

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={cn('inline-block shrink-0 align-middle', className)}
    >
      {safeValues.map((v, i) => {
        const h = Math.max(2, (v / max) * (height - 2));
        const x = i * (barW + gap);
        const y = height - h;
        const isLast = highlightLast && i === safeValues.length - 1;
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barW}
            height={h}
            rx={1}
            fill={fillColor}
            fillOpacity={v === 0 ? 0.16 : isLast ? 1 : 0.48}
          />
        );
      })}
    </svg>
  );
}
