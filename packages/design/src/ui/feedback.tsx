import type { ReactNode } from 'react';
import { BannerCard } from './BannerCard';
import { cx } from './cx';
import {
  SpotIllustration,
  type SpotIllustrationName,
  type SpotIllustrationProps,
} from './SpotIllustration';
import { normalizeUiTone, TONE_BAR, type UiTone } from './tone';
import { nodeText } from './typography';

export { Chip } from './Chip';
export { GenericSkeletonLoader, ShimmeringLoader, Skeleton, SkeletonText } from './Skeleton';
export { SpotIllustration, type SpotIllustrationName, type SpotIllustrationProps };

export interface SparklineSvgProps {
  readonly values: readonly number[];
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly tone?: UiTone | undefined;
  readonly area?: boolean | undefined;
  readonly showEndpoint?: boolean | undefined;
  readonly className?: string | undefined;
}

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
        className={cx('inline-block shrink-0 align-middle opacity-35', className)}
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
      className={cx('inline-block shrink-0 overflow-visible align-middle', className)}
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
      className={cx('inline-block shrink-0 align-middle', className)}
    >
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.22}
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
        className={cx('inline-block shrink-0 align-middle', className)}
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
      className={cx('inline-block shrink-0 align-middle', className)}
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
      className={cx('inline-block shrink-0 align-middle', className)}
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

/** Designed empty / placeholder state — shared across shell, ERP, and canvas panels. */
export function EmptyState({
  icon,
  illustration,
  layout = 'stacked',
  title,
  titleAs: Title = 'p',
  hint,
  action,
  className,
}: {
  readonly icon?: ReactNode;
  readonly illustration?: SpotIllustrationName | undefined;
  readonly layout?: 'stacked' | 'inline' | undefined;
  readonly title: string;
  /** `h1` when this state is the whole page. */
  readonly titleAs?: 'p' | 'h1' | undefined;
  readonly hint?: string;
  readonly action?: ReactNode;
  readonly className?: string;
}) {
  const safeTitle = title.trim() || 'Nothing here yet';
  const safeHint = hint?.trim() ?? '';
  const visual = illustration ? (
    <SpotIllustration
      name={illustration}
      size={layout === 'inline' ? 'sm' : 'md'}
      className="design-empty-state__svg"
    />
  ) : icon ? (
    <span
      aria-hidden="true"
      className="design-empty-state__icon grid size-8 shrink-0 place-items-center rounded-md border border-edge bg-panel text-ink2 [&>*]:size-4"
    >
      {icon}
    </span>
  ) : null;

  const titleClass = cx(nodeText.sm, 'design-empty-state__title tracking-[-0.01em]');
  const actionClass =
    'design-empty-state__action min-w-0 max-w-full [&_:is(button,a)]:max-w-full [&_:is(button,a)]:whitespace-normal [&_:is(button,a)]:wrap-anywhere';
  if (layout === 'inline') {
    return (
      <div
        className={cx(
          'design-empty-state design-empty-state--inline rounded-[var(--card-radius,var(--radius))] border border-edge bg-surface-75 flex min-w-0 flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 text-start wrap-anywhere',
          className,
        )}
      >
        <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-2.5">
          {visual}
          <div className="min-w-0">
            <p className={cx(titleClass, 'font-medium text-ink2')}>{safeTitle}</p>
            {safeHint && (
              <p className={cx('design-empty-state__hint leading-snug text-ink3', nodeText.sm)}>
                {safeHint}
              </p>
            )}
          </div>
        </div>
        {action && <div className={actionClass}>{action}</div>}
      </div>
    );
  }

  return (
    <div
      className={cx(
        'design-empty-state rounded-[var(--card-radius,var(--radius))] border border-dashed border-border-strong bg-surface-75 flex min-w-0 flex-col items-center gap-2 px-4 py-6 text-center wrap-anywhere',
        className,
      )}
    >
      {visual}
      <Title className={cx(titleClass, 'm-0 font-semibold text-balance text-ink')}>
        {safeTitle}
      </Title>
      {safeHint && (
        <p
          className={cx(
            'design-empty-state__hint max-w-[52ch] leading-snug text-pretty text-ink2',
            nodeText.sm,
          )}
        >
          {safeHint}
        </p>
      )}
      {action && <div className={cx(actionClass, 'mt-1')}>{action}</div>}
    </div>
  );
}

/** Animated progress bar or compact SVG ring / segmented strip. */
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
  readonly variant?: 'bar' | 'ring' | undefined;
  readonly segments?: readonly SegmentedBarItem[] | undefined;
  readonly showValue?: boolean | undefined;
  readonly ringSize?: number | undefined;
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
        className={cx('design-meter design-meter--ring inline-flex items-center gap-1', className)}
      >
        <ProgressRingSvg
          value={safeValue}
          max={safeMax}
          size={ringSize}
          tone={safeTone}
          showLabel={showValue && ringSize >= 24}
        />
        {showValue && ringSize < 24 ? (
          <span className="text-[12px] font-semibold tabular-nums text-ink3">{pctLabel}</span>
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
        className={cx(
          'design-meter design-meter--segmented inline-flex items-center gap-1.5',
          className,
        )}
      >
        <SegmentedBarSvg segments={segments} height={safeHeight} className="w-full" />
        {showValue ? (
          <span className="shrink-0 text-[12px] font-semibold tabular-nums text-ink3">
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
      className={cx(
        'design-meter w-full overflow-hidden rounded-full bg-panel2',
        Tag === 'span' && 'block',
        !showValue && className,
      )}
      style={{ height: safeHeight }}
    >
      <Tag
        className={cx(
          `design-meter__bar design-meter__bar--${safeTone} h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none`,
          Tag === 'span' && 'block',
        )}
        style={{ width: `${pct}%`, background: TONE_BAR[safeTone] }}
      />
    </Tag>
  );

  if (!showValue) return barEl;

  return (
    <Tag className={cx('inline-flex w-full items-center gap-1.5', className)}>
      {barEl}
      <span className="shrink-0 text-[12px] font-semibold tabular-nums text-ink3">{pctLabel}</span>
    </Tag>
  );
}

type NoticeBadgeTone = 'success' | 'warning' | 'default';

const BADGE_TONE: Record<NoticeBadgeTone, string> = {
  success: 'bg-good/15 text-good',
  warning: 'bg-warnbg text-warn',
  default: 'bg-muted text-muted-foreground',
};

export interface NoticeProps {
  badge?: string;
  badgeTone?: NoticeBadgeTone;
  media?: ReactNode;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  onDismiss?: () => void;
  className?: string;
  children?: ReactNode;
  compact?: boolean;
}

export function Notice({
  badge,
  badgeTone = 'success',
  media,
  title,
  description,
  actions,
  onDismiss,
  className,
  children,
  compact = false,
}: NoticeProps) {
  return (
    <BannerCard
      compact={compact}
      {...(onDismiss ? { onDismiss } : {})}
      {...(className ? { className } : {})}
    >
      <div className={cx('flex flex-col', compact ? 'gap-y-2.5' : 'gap-y-4')}>
        {(badge || media) && (
          <div className={cx('flex flex-col items-start', compact ? 'gap-y-1.5' : 'gap-y-2')}>
            {badge ? (
              <span
                data-badge-tone={badgeTone}
                className={cx(
                  'inline-flex items-center rounded-full px-2 py-0.5 text-[12px] font-semibold uppercase tracking-wide',
                  compact ? '-ms-0.5' : '-ms-0.5 mb-1',
                  BADGE_TONE[badgeTone],
                )}
              >
                {badge}
              </span>
            ) : null}
            {media}
          </div>
        )}

        <div className={cx('flex flex-col gap-y-0.5', !compact && 'mb-1')}>
          <p className="text-sm font-medium text-ink">{title}</p>
          {description ? (
            <div className="text-balance text-xs leading-snug text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>

        {children}

        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </BannerCard>
  );
}
