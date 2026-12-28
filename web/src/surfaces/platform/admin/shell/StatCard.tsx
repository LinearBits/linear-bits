import { useId, type ReactNode } from 'react';
import {
  AlertTriangleIcon,
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  MinusIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';

export type StatTone = 'accent' | 'good' | 'warn' | 'bad' | 'neutral' | 'info';

const TONE_VAR: Record<StatTone, string> = {
  accent: 'var(--accent)',
  good: 'var(--good)',
  warn: 'var(--warn)',
  bad: 'var(--bad)',
  neutral: 'var(--text-3)',
  info: 'color-mix(in srgb, var(--accent) 60%, var(--good))',
};

/**
 * A smooth inline-SVG trend with a soft gradient fill and an end-point dot.
 * Empty and single-point series render nothing — the card's value already
 * says everything one number can.
 */
export function TrendLine({
  data,
  tone = 'accent',
  className = 'h-9 w-full',
  label = 'Trend',
}: {
  data: readonly number[];
  tone?: StatTone;
  className?: string;
  label?: string;
}) {
  const gradientId = useId();
  if (data.length < 2) return null;
  const width = 120;
  const height = 36;
  const pad = 3;
  const max = Math.max(...data);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const step = width / (data.length - 1);
  const points = data.map((value, index) => ({
    x: index * step,
    y: pad + (height - pad * 2) * (1 - (value - min) / range),
  }));
  // Catmull-Rom → cubic Bézier: a gentle curve that still passes every point.
  let line = `M ${points[0]!.x.toFixed(1)},${points[0]!.y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    line += ` C ${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  const area = `${line} L ${width},${height} L 0,${height} Z`;
  const last = points[points.length - 1]!;
  const color = TONE_VAR[tone];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}: ${data.map((value) => value.toLocaleString()).join(', ')}`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={last.x} cy={last.y} r="2.4" fill={color} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/**
 * A small mini-bar strip — distributions, per-day counts. Bars share the width
 * whatever the count (a 90-day series used to run off the right edge once the
 * fixed gap no longer fit), and each carries its own hover title.
 */
export function BarStrip({
  data,
  tone = 'accent',
  className = 'h-9 w-full',
  label = 'Distribution',
  labels,
}: {
  data: readonly number[];
  tone?: StatTone;
  className?: string;
  label?: string;
  /** One label per bar (a date), shown on hover. */
  labels?: readonly string[];
}) {
  if (data.length === 0) return null;
  const width = 120;
  const height = 36;
  const max = Math.max(...data, 1);
  const slot = width / data.length;
  const gap = Math.min(2, slot * 0.25);
  const bar = Math.max(0.2, slot - gap);
  const color = TONE_VAR[tone];
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}: ${data.map((value) => value.toLocaleString()).join(', ')}`}
    >
      {data.map((value, index) => {
        const h = Math.max(1.5, (value / max) * (height - 2));
        return (
          <rect
            key={index}
            x={index * slot + gap / 2}
            y={height - h}
            width={bar}
            height={h}
            rx={Math.min(2, bar / 2)}
            fill={color}
            opacity={index === data.length - 1 ? 0.95 : 0.45}
          >
            <title>
              {labels?.[index] ? `${labels[index]}: ` : ''}
              {value.toLocaleString()}
            </title>
          </rect>
        );
      })}
    </svg>
  );
}

/** A progress ring with its percentage in the middle. */
export function ProgressRing({
  value,
  max,
  tone = 'accent',
  size = 44,
  label,
}: {
  value: number;
  max: number;
  tone?: StatTone;
  size?: number;
  label: string;
}) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const stroke = 4.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const color = TONE_VAR[tone];
  const percent = Math.round(ratio * 100);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${label}: ${percent}%`}
      className="shrink-0"
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="color-mix(in srgb, var(--border) 80%, transparent)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${(circumference * ratio).toFixed(2)} ${circumference.toFixed(2)}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        className="text-[10px] font-bold tabular-nums"
        style={{ fill: 'var(--text)' }}
      >
        {percent}%
      </text>
    </svg>
  );
}

/** Corner flourish: two concentric arcs in the tone, behind the icon tile. */
function CardFlourish({ tone }: { tone: StatTone }) {
  const color = TONE_VAR[tone];
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 80 80"
      className="pointer-events-none absolute -right-5 -top-5 size-24 opacity-60"
    >
      <circle
        cx="56"
        cy="24"
        r="30"
        fill="none"
        stroke={color}
        strokeOpacity="0.14"
        strokeWidth="1"
      />
      <circle
        cx="56"
        cy="24"
        r="20"
        fill="none"
        stroke={color}
        strokeOpacity="0.2"
        strokeWidth="1"
      />
      <circle cx="56" cy="24" r="10" fill={color} fillOpacity="0.08" />
    </svg>
  );
}

export type StatDelta = {
  /** Signed change, already in display units (percent points, count). */
  value: number;
  /** e.g. "vs last week". */
  label?: string;
  /** Formats the number; defaults to a signed integer. */
  format?: (value: number) => string;
  /** Which direction is good news. */
  goodWhen?: 'up' | 'down';
};

/**
 * The console's metric card: a toned icon tile, the number, what it means, and
 * — when the module has them — a trend line, a ring or a delta chip. The whole
 * card is the link when `to` is set, and an eye button explains the metric.
 */
export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'accent',
  trend,
  bars,
  ring,
  delta,
  alarm = false,
  to,
  info,
  loading = false,
  className,
  wrapperClassName,
  children,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  trend?: readonly number[];
  bars?: readonly number[];
  ring?: { value: number; max: number; label?: string };
  delta?: StatDelta;
  /** Paints the card in the bad tone — a threshold crossed, not a trend. */
  alarm?: boolean;
  to?: string;
  info?: AdminInfo;
  loading?: boolean;
  className?: string;
  /** Grid placement (`col-span-full`): the outer element is the grid item. */
  wrapperClassName?: string;
  children?: ReactNode;
}) {
  const effectiveTone: StatTone = alarm ? 'bad' : tone;
  const color = TONE_VAR[effectiveTone];
  const deltaTone =
    delta && delta.value !== 0
      ? delta.value > 0 === ((delta.goodWhen ?? 'up') === 'up')
        ? 'border-border-brand bg-goodbg/45 text-good'
        : 'border-border-destructive bg-badbg/45 text-bad'
      : 'border-border-muted bg-surface-200 text-foreground-lighter';
  const DeltaIcon =
    !delta || delta.value === 0
      ? MinusIcon
      : delta.value > 0
        ? ArrowUpRightIcon
        : ArrowDownRightIcon;
  const formattedDelta = delta
    ? (delta.format ?? ((v: number) => `${v > 0 ? '+' : ''}${v.toLocaleString()}`))(delta.value)
    : '';

  const body = (
    <>
      {alarm ? <CardFlourish tone={effectiveTone} /> : null}
      <div className="relative flex items-center gap-1.5">
        <span
          aria-hidden
          className="grid size-5 shrink-0 place-items-center rounded-md"
          style={{ color, background: `color-mix(in srgb, ${color} 10%, transparent)` }}
        >
          <Icon className="size-3.5" />
        </span>
        <p
          title={label}
          className={cn(
            'min-w-0 heading-meta text-[11px] leading-4 text-foreground-lighter [overflow-wrap:anywhere]',
            info && 'pr-6',
          )}
        >
          {alarm ? (
            <AlertTriangleIcon
              className="mr-1 inline h-3 w-3 shrink-0 align-[-2px] text-bad"
              aria-hidden="true"
            />
          ) : null}
          {alarm ? <span className="sr-only">Needs attention: </span> : null}
          {label}
        </p>
      </div>
      <div className="relative mt-2 flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-[1_1_5rem] flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <p
            className={cn(
              'min-w-0 [overflow-wrap:anywhere] text-xl font-semibold leading-tight tracking-tight tabular-nums',
              alarm ? 'text-bad' : 'text-ink',
              loading && 'animate-pulse text-foreground-lighter',
            )}
          >
            {loading ? '…' : value}
          </p>
          {delta ? (
            <span
              className={cn(
                'inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-[4px] border px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none tabular-nums',
                deltaTone,
              )}
            >
              <DeltaIcon className="h-3 w-3" aria-hidden="true" />
              {formattedDelta}
              {delta.label ? <span className="font-normal opacity-80">{delta.label}</span> : null}
            </span>
          ) : null}
        </div>

        {ring ? (
          <ProgressRing
            value={ring.value}
            max={ring.max}
            tone={effectiveTone}
            label={ring.label ?? label}
          />
        ) : null}
      </div>
      {sub ? (
        <p className="relative mt-1 min-w-0 [overflow-wrap:anywhere] text-[11px] leading-4 text-foreground-lighter">
          {sub}
        </p>
      ) : null}
      {trend && trend.length > 1 ? (
        <TrendLine
          data={trend}
          tone={effectiveTone}
          className="relative mt-1 h-7 w-full"
          label={label}
        />
      ) : bars && bars.length > 0 ? (
        <BarStrip
          data={bars}
          tone={effectiveTone}
          className="relative mt-1 h-7 w-full"
          label={label}
        />
      ) : null}
      {children ? <div className="relative mt-1">{children}</div> : null}
    </>
  );

  const cardClass = cn(
    'admin-stat-card group relative h-full min-w-0 overflow-hidden rounded-[var(--radius)] border bg-surface-100 p-3.5 transition-colors',
    alarm ? 'border-border-destructive' : 'border-border-default',
    className,
  );

  return (
    <div
      className={cn('relative min-w-0', wrapperClassName)}
      data-alarm={alarm ? 'true' : 'false'}
      aria-busy={loading || undefined}
    >
      {to ? (
        <GuardedLink
          to={to}
          className={cn(
            cardClass,
            'block hover:border-border-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          )}
        >
          {body}
        </GuardedLink>
      ) : (
        <div className={cardClass}>{body}</div>
      )}
      {info ? (
        <div className="absolute right-1.5 top-1.5 z-[1]">
          <InfoButton
            info={{ title: label, ...info }}
            label={`About ${label}`}
            icon={Icon}
            align="end"
          />
        </div>
      ) : null}
    </div>
  );
}

/** Responsive grid for StatCards. */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-2',
        className,
      )}
    >
      {children}
    </div>
  );
}
