import { consoleChrome } from '@admin/shell/console';
import { cn } from '@linearbits/shared/ui/cn';

/** Dependency-free inline-SVG sparkline. */
export function Sparkline({
  data,
  className = 'h-8 w-full',
  emptyLabel = 'No signup data',
  label = 'Trend values',
}: {
  data: number[];
  className?: string;
  emptyLabel?: string;
  label?: string;
}) {
  // An empty series means the query failed, not that nothing happened — a blank
  // box under a "Signups" heading reads as zero signups, the opposite of true.
  if (data.length === 0) return <p className={consoleChrome.empty}>{emptyLabel}</p>;
  const width = 120;
  const height = 32;
  if (data.length === 1) {
    const y = height / 2;
    return (
      <div className="flex items-center gap-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={cn(className, 'min-w-0 flex-1')}
          preserveAspectRatio="none"
          aria-hidden
        >
          <circle cx={width / 2} cy={y} r="2.5" fill="var(--accent)" />
        </svg>
        {/* A lone dot has no axis and no neighbour, so the number is the reading. */}
        <span className="text-xs font-semibold tabular-nums text-ink2">
          {data[0]?.toLocaleString()}
        </span>
      </div>
    );
  }
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const step = width / (data.length - 1);
  const pts = data.map(
    (v, i) => `${(i * step).toFixed(1)},${(height - ((v - min) / range) * height).toFixed(1)}`,
  );
  const line = `M ${pts.join(' L ')}`;
  const area = `${line} L ${width},${height} L 0,${height} Z`;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}: ${data.map((value) => value.toLocaleString()).join(', ')}`}
    >
      <path d={area} fill="var(--accent)" opacity="0.12" />
      <path
        d={line}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="1.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
