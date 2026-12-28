import { useState, type PointerEvent, type ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { TrendLine, type StatTone } from '@admin/shell/StatCard';
import { Sparkline } from './Sparkline';

/**
 * The overview's drawn pieces: the signup chart, the health gauge and the
 * funnel ribbon. Theme tokens only, so every one of them follows light and dark.
 */

const STATE_COLOR = {
  good: 'var(--good)',
  warn: 'var(--warn)',
  bad: 'var(--bad)',
  unknown: 'color-mix(in srgb, var(--text-3) 45%, transparent)',
} as const;

type HealthState = keyof typeof STATE_COLOR;

/** A titled block inside a panel, with its explanation behind an eye. */
export function MetricSection({
  title,
  icon: Icon,
  info,
  meta,
  children,
  className,
  ...rest
}: {
  title: ReactNode;
  icon?: LucideIcon;
  info?: AdminInfo;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
  'data-testid'?: string;
  'aria-label'?: string;
}) {
  return (
    <section className={cn('space-y-1.5', className)} {...rest}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
        <h3 className="flex min-w-0 items-center gap-1 text-[11px] font-semibold text-ink3">
          {Icon ? <Icon className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" /> : null}
          <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
          {info ? (
            <InfoButton
              info={{ title, ...info }}
              label={`About ${typeof title === 'string' ? title : 'this section'}`}
              {...(Icon ? { icon: Icon } : {})}
              className="size-6"
            />
          ) : null}
        </h3>
        {meta ? <div className="text-[11px] text-ink3">{meta}</div> : null}
      </div>
      {children}
    </section>
  );
}

function shortDay(date: string): string {
  // "2026-07-13" → "07-13"; anything else passes through untouched.
  return /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(5, 10) : date;
}

/**
 * Daily counts as a soft area chart over a faint dotted grid, with the first,
 * peak and last day under it. Fewer than two points fall back to the plain
 * sparkline, which already says "no data" and draws a lone point honestly.
 */
export function SeriesChart({
  series,
  label,
  tone = 'accent',
  className = 'h-14',
}: {
  series: readonly { date: string; count: number }[];
  label: string;
  tone?: StatTone;
  className?: string;
}) {
  const [inspectedDate, setInspectedDate] = useState<string | null>(null);
  const data = series.map((row) => row.count);
  if (data.length < 2) {
    return <Sparkline data={data} label={label} className={cn(className, 'w-full')} />;
  }
  let peakIndex = 0;
  data.forEach((value, index) => {
    if (value >= data[peakIndex]!) peakIndex = index;
  });
  const first = series[0]!;
  const last = series[series.length - 1]!;
  const peak = series[peakIndex]!;
  const inspected = series.findIndex((row) => row.date === inspectedDate);
  const index = inspected >= 0 ? inspected : series.length - 1;
  const point = series[index]!;
  const inspectPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setInspectedDate(series[Math.round(fraction * (series.length - 1))]!.date);
  };
  return (
    <div className="min-w-0">
      <div className={cn('relative w-full', className)}>
        <svg
          aria-hidden="true"
          viewBox="0 0 120 36"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          {[9, 18, 27].map((y) => (
            <line
              key={y}
              x1="0"
              x2="120"
              y1={y}
              y2={y}
              stroke="color-mix(in srgb, var(--border) 85%, transparent)"
              strokeDasharray="1.5 3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        <TrendLine data={data} tone={tone} label={label} className="relative h-full w-full" />
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${label} by date`}
          aria-valuemin={1}
          aria-valuemax={series.length}
          aria-valuenow={index + 1}
          aria-valuetext={`${point.date}, ${point.count.toLocaleString()}`}
          className="absolute inset-0 cursor-crosshair touch-pan-y rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
          onFocus={() => setInspectedDate((current) => current ?? point.date)}
          onBlur={() => setInspectedDate(null)}
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse' || event.buttons === 1) inspectPointer(event);
          }}
          onPointerDown={inspectPointer}
          onPointerLeave={(event) => {
            if (event.currentTarget !== document.activeElement) setInspectedDate(null);
          }}
          onKeyDown={(event) => {
            let next = index;
            switch (event.key) {
              case 'ArrowLeft':
              case 'ArrowDown':
                next = Math.max(0, index - 1);
                break;
              case 'ArrowRight':
              case 'ArrowUp':
                next = Math.min(series.length - 1, index + 1);
                break;
              case 'Home':
                next = 0;
                break;
              case 'End':
                next = series.length - 1;
                break;
              default:
                return;
            }
            event.preventDefault();
            setInspectedDate(series[next]!.date);
          }}
        >
          {inspected >= 0 ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-px bg-accent"
              style={{ left: `${(100 * index) / (series.length - 1)}%` }}
            />
          ) : null}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] tabular-nums text-ink3">
        <span>{shortDay(first.date)}</span>
        {inspected >= 0 ? (
          <span className="font-medium text-ink">
            {point.date} · {point.count.toLocaleString()}
          </span>
        ) : (
          <span>
            peak <b className="font-semibold text-ink2">{peak.count.toLocaleString()}</b> ·{' '}
            {shortDay(peak.date)}
          </span>
        )}
        <span>{shortDay(last.date)}</span>
      </div>
    </div>
  );
}

export type HealthCheck = { label: string; state: HealthState };

/**
 * A half-dial with one segment per health check, coloured by its state, and a
 * needle at the share that is healthy. The outer dotted rim and the ticks give
 * it the console's hand-drawn instrument look without a single raw colour.
 */
export function HealthGauge({ checks }: { checks: readonly HealthCheck[] }) {
  const total = checks.length;
  const healthy = checks.filter((check) => check.state === 'good').length;
  const attention = checks.filter((check) => check.state === 'bad' || check.state === 'warn');
  const worst: HealthState = checks.some((check) => check.state === 'bad')
    ? 'bad'
    : checks.some((check) => check.state === 'warn')
      ? 'warn'
      : checks.some((check) => check.state === 'unknown')
        ? 'unknown'
        : 'good';
  const cx = 60;
  const cy = 54;
  const radius = 42;
  const point = (degrees: number, r: number) => {
    const radians = (degrees * Math.PI) / 180;
    return { x: cx + r * Math.cos(radians), y: cy + r * Math.sin(radians) };
  };
  const arc = (from: number, to: number, r: number) => {
    const a = point(from, r);
    const b = point(to, r);
    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} A ${r} ${r} 0 0 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  };
  const gap = total > 1 ? 4 : 0;
  const span = total > 0 ? (180 - gap * (total - 1)) / total : 180;
  const needleAngle = 180 + (total > 0 ? healthy / total : 0) * 180;
  const needleTip = point(needleAngle, radius - 12);
  const summary =
    total === 0
      ? 'No health checks yet'
      : healthy === total
        ? `All ${total} checks healthy`
        : `${healthy} of ${total} checks healthy`;
  return (
    <div className="flex items-center gap-3" data-testid="health-gauge">
      <svg
        viewBox="0 0 120 64"
        className="h-16 w-[7.5rem] shrink-0"
        role="img"
        aria-label={`Health: ${summary}${attention.length ? `; needs a look: ${attention.map((check) => check.label).join(', ')}` : ''}`}
      >
        <path
          d={arc(180, 360, radius + 9)}
          fill="none"
          stroke="color-mix(in srgb, var(--border) 90%, transparent)"
          strokeWidth="1.25"
          strokeDasharray="0.5 4"
          strokeLinecap="round"
        />
        {Array.from({ length: 7 }, (_, index) => {
          const degrees = 180 + index * 30;
          const outer = point(degrees, radius + 6);
          const inner = point(degrees, radius + 3);
          return (
            <line
              key={degrees}
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              stroke="var(--text-3)"
              strokeOpacity="0.55"
              strokeWidth="1"
              strokeLinecap="round"
            />
          );
        })}
        {checks.map((check, index) => {
          const from = 180 + index * (span + gap);
          return (
            <path
              key={check.label}
              d={arc(from, from + span, radius)}
              fill="none"
              stroke={STATE_COLOR[check.state]}
              strokeWidth="7"
              strokeLinecap="round"
            >
              <title>{`${check.label}: ${check.state}`}</title>
            </path>
          );
        })}
        <line
          x1={cx}
          y1={cy}
          x2={needleTip.x}
          y2={needleTip.y}
          stroke="var(--text)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle
          cx={cx}
          cy={cy}
          r="4"
          fill="var(--surface)"
          stroke="var(--text)"
          strokeWidth="1.5"
        />
        <circle cx={cx} cy={cy} r="1.5" fill={STATE_COLOR[worst]} />
      </svg>
      <div className="min-w-0">
        <p
          className={cn(
            'text-lg font-bold leading-tight tabular-nums',
            worst === 'bad'
              ? 'text-bad'
              : worst === 'warn'
                ? 'text-warn'
                : worst === 'good'
                  ? 'text-good'
                  : 'text-ink',
          )}
        >
          {healthy}/{total}
        </p>
        <p className="text-[11px] leading-4 text-ink3">{summary}</p>
        {attention.length ? (
          <p className="text-[11px] leading-4 text-ink2 [overflow-wrap:anywhere]">
            Look at {attention.map((check) => check.label).join(', ')}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The funnel as one tapered ribbon: each step's height is its share of the
 * first step, so the narrowing is where the drop happens.
 */
export function FunnelRibbon({
  steps,
  label,
  tone = 'accent',
}: {
  steps: readonly { label: string; value: number }[];
  label: string;
  tone?: StatTone;
}) {
  const top = steps[0]?.value ?? 0;
  if (steps.length < 2 || top <= 0) return null;
  const width = 240;
  const height = 36;
  const segment = width / steps.length;
  const color =
    tone === 'good'
      ? 'var(--good)'
      : tone === 'warn'
        ? 'var(--warn)'
        : tone === 'bad'
          ? 'var(--bad)'
          : 'var(--accent)';
  const h = (value: number) => Math.max(2, (Math.min(value, top) / top) * (height - 2));
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      className="h-8 w-full"
      role="img"
      aria-label={`${label}: ${steps.map((step) => `${step.label} ${step.value.toLocaleString()}`).join(', ')}`}
    >
      {steps.map((step, index) => {
        const left = h(step.value);
        const right = h(steps[index + 1]?.value ?? step.value);
        const x0 = index * segment;
        const x1 = x0 + segment - 1.5;
        const mid = height / 2;
        return (
          <path
            key={step.label}
            d={`M ${x0} ${mid - left / 2} L ${x1} ${mid - right / 2} L ${x1} ${mid + right / 2} L ${x0} ${mid + left / 2} Z`}
            fill={color}
            fillOpacity={0.55 - index * (0.35 / steps.length)}
          />
        );
      })}
    </svg>
  );
}
