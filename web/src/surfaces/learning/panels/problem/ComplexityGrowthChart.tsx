import { useId } from 'react';
import { cn } from '@/lib/utils/cn';

/** Inline SVG growth curve for a Big-O class — used in problem meta hover popovers. */
export function ComplexityGrowthChart({
  series,
  label,
  className,
}: {
  series: readonly number[];
  label: string;
  className?: string;
}) {
  const fillId = useId();
  const width = 220;
  const height = 72;
  const padX = 8;
  const padY = 6;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const values = series.length > 0 ? [...series] : [0, 1];
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const span = max - min || 1;
  const step = values.length > 1 ? plotW / (values.length - 1) : 0;

  const points = values.map((value, index) => {
    const x = padX + (values.length > 1 ? index * step : plotW / 2);
    const y = padY + plotH - ((value - min) / span) * plotH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const line = `M ${points.join(' L ')}`;
  const area = `${line} L ${padX + plotW},${padY + plotH} L ${padX},${padY + plotH} Z`;

  return (
    <figure
      className={cn('problem-learning-meta__complexity-chart', className)}
      aria-label={`${label} growth curve`}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="problem-learning-meta__complexity-chart-svg"
        preserveAspectRatio="none"
        role="img"
        aria-hidden
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${fillId})`} />
        <path
          d={line}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <line
          x1={padX}
          y1={padY + plotH}
          x2={padX + plotW}
          y2={padY + plotH}
          stroke="color-mix(in srgb, var(--edge) 72%, transparent)"
          strokeWidth="1"
        />
        {points.length > 0 ? (
          <circle
            cx={points[points.length - 1]?.split(',')[0]}
            cy={points[points.length - 1]?.split(',')[1]}
            r="3"
            fill="var(--accent)"
          />
        ) : null}
      </svg>
      <figcaption className="problem-learning-meta__complexity-chart-caption flex items-center justify-between text-2xs font-mono text-muted">
        <span>n</span>
        <span className="font-medium text-foreground">{label}</span>
      </figcaption>
    </figure>
  );
}
