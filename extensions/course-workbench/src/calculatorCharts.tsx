import { useId, type ReactNode } from 'react';
import type { CalculatorValues } from './calculators';
import { formatFixed, formatNumber } from './format';

const num = (values: CalculatorValues, key: string, fallback: number): number => {
  const raw = values[key];
  if (raw === undefined || String(raw).trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function ChartFrame({
  title,
  legend,
  children,
}: {
  readonly title: string;
  readonly legend?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <figure className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-edge/80 bg-[var(--code-bg,var(--surface-2))] p-3.5 sm:p-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-ink">{title}</span>
        {legend ? <div className="flex flex-wrap items-center gap-3 text-[11px] text-ink3">{legend}</div> : null}
      </figcaption>
      {children}
    </figure>
  );
}

function LegendItem({ color, label, dashed = false }: { readonly color: string; readonly label: string; readonly dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="inline-block w-3 shrink-0"
        style={{
          height: dashed ? 0 : 3,
          borderRadius: 99,
          background: dashed ? undefined : color,
          borderTop: dashed ? `2px dashed ${color}` : undefined,
        }}
      />
      <span>{label}</span>
    </span>
  );
}

function CalculusChart({ values }: { readonly values: CalculatorValues }) {
  const fnKey = String(values['fn'] ?? 'x2');
  const f =
    fnKey === 'sin'
      ? (x: number) => Math.sin(x) * 2
      : fnKey === 'cubic'
        ? (x: number) => 0.25 * x ** 3 - x
        : (x: number) => x * x;
  const df =
    fnKey === 'sin'
      ? (x: number) => Math.cos(x) * 2
      : fnKey === 'cubic'
        ? (x: number) => 0.75 * x * x - 1
        : (x: number) => 2 * x;

  const x0 = clamp(num(values, 'x0', 1), -1.5, 2.5);
  const h = clamp(num(values, 'h', 0.5), -2, 2);
  const rectCount = clamp(Math.round(num(values, 'riemannN', 8)), 2, 48);

  const w = 560;
  const hPx = 220;
  const pad = { l: 42, r: 20, t: 18, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = hPx - pad.t - pad.b;

  const clipId = useId();
  const xMin = -0.8;
  const xMax = 2.6;
  const sampleYs: number[] = [0];
  for (let i = 0; i <= 80; i += 1) {
    sampleYs.push(f(xMin + ((xMax - xMin) * i) / 80));
  }
  const yMinRaw = Math.min(...sampleYs);
  const yMaxRaw = Math.max(...sampleYs);
  const yMargin = Math.max(0.5, (yMaxRaw - yMinRaw) * 0.14);
  const yMin = yMinRaw - yMargin;
  const yMax = yMaxRaw + yMargin;

  const sx = (x: number) => pad.l + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => pad.t + (1 - (y - yMin) / (yMax - yMin)) * plotH;

  const curvePoints: string[] = [];
  for (let i = 0; i <= 120; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / 120;
    curvePoints.push(`${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)},${sy(f(x)).toFixed(1)}`);
  }

  const dx = 2 / rectCount;
  const yZero = sy(0);
  const y0 = f(x0);
  const x1 = clamp(x0 + h, xMin, xMax);
  const y1 = f(x1);
  const tangentSlope = df(x0);
  const tanL = xMin;
  const tanR = xMax;

  return (
    <ChartFrame
      title="Curve, tangent, secant & midpoint Riemann sum on [0, 2]"
      legend={
        <>
          <LegendItem color="var(--text)" label="f(x)" />
          <LegendItem color="var(--good)" label="Tangent f'(x₀)" />
          <LegendItem color="var(--tint-coral,var(--bad))" label="Secant Δy/Δx" dashed />
        </>
      }
    >
      <svg
        viewBox={`0 0 ${w} ${hPx}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Function plot with midpoint Riemann sum rectangles, exact tangent line, and secant line"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={pad.l} y={pad.t} width={plotW} height={plotH} />
          </clipPath>
        </defs>
        {/* Grid axes */}
        <line x1={pad.l} y1={yZero} x2={w - pad.r} y2={yZero} stroke="var(--border)" strokeWidth={1} />
        <line x1={sx(0)} y1={pad.t} x2={sx(0)} y2={hPx - pad.b} stroke="var(--border)" strokeWidth={1} />
        {/* Riemann rectangles */}
        <g clipPath={`url(#${clipId})`}>
          {Array.from({ length: rectCount }).map((_, idx) => {
            const left = idx * dx;
            const midVal = f((idx + 0.5) * dx);
            const top = Math.min(yZero, sy(midVal));
            const rectH = Math.abs(sy(midVal) - yZero);
            return (
              <rect
                key={idx}
                x={sx(left)}
                y={top}
                width={Math.max(1, sx(left + dx) - sx(left) - 1)}
                height={Math.max(0.5, rectH)}
                fill="var(--accent)"
                fillOpacity={0.14}
                stroke="var(--accent)"
                strokeOpacity={0.35}
                strokeWidth={0.8}
              />
            );
          })}
          {/* Tangent */}
          <line
            x1={sx(tanL)}
            y1={sy(y0 + tangentSlope * (tanL - x0))}
            x2={sx(tanR)}
            y2={sy(y0 + tangentSlope * (tanR - x0))}
            stroke="var(--good)"
            strokeWidth={1.6}
          />
          {/* Secant */}
          {Math.abs(x1 - x0) > 1e-4 ? (
            <line
              x1={sx(x0)}
              y1={sy(y0)}
              x2={sx(x1)}
              y2={sy(y1)}
              stroke="var(--tint-coral,var(--bad))"
              strokeWidth={1.9}
              strokeDasharray="6 3"
            />
          ) : null}
          {/* Curve */}
          <path d={curvePoints.join(' ')} fill="none" stroke="var(--text)" strokeWidth={2.2} strokeLinejoin="round" />
        </g>
        {/* Points */}
        <circle cx={sx(x0)} cy={sy(y0)} r={4.5} fill="var(--good)" stroke="var(--code-bg,var(--bg))" strokeWidth={1.8} />
        {Math.abs(x1 - x0) > 1e-4 ? (
          <circle cx={sx(x1)} cy={sy(y1)} r={4.5} fill="var(--tint-coral,var(--bad))" stroke="var(--code-bg,var(--bg))" strokeWidth={1.8} />
        ) : null}
        {/* Axis labels */}
        {[0, 1, 2].map((tick) => (
          <text
            key={tick}
            x={sx(tick)}
            y={hPx - 8}
            textAnchor="middle"
            fontSize={10}
            fill="var(--text-3)"
            fontFamily="var(--mono)"
          >
            {tick}
          </text>
        ))}
        <text x={pad.l - 6} y={sy(yMaxRaw)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--text-3)" fontFamily="var(--mono)">
          {formatFixed(yMaxRaw, 1)}
        </text>
        <text x={pad.l - 6} y={yZero} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--text-3)" fontFamily="var(--mono)">
          0
        </text>
      </svg>
    </ChartFrame>
  );
}

function GoSliceChart({ values }: { readonly values: CalculatorValues }) {
  const totalAppends = clamp(Math.trunc(num(values, 'appends', 20)), 1, 128);
  const initialCap = clamp(Math.trunc(num(values, 'initialCap', 0)), 0, 1024);

  let cap = initialCap;
  let len = 0;
  const points: { len: number; cap: number; grown: boolean }[] = [{ len: 0, cap, grown: false }];
  for (let i = 0; i < totalAppends; i += 1) {
    let grown = false;
    if (len + 1 > cap) {
      cap = cap === 0 ? 1 : cap < 1024 ? cap * 2 : Math.floor(cap * 1.25);
      grown = true;
    }
    len += 1;
    points.push({ len, cap, grown });
  }

  const w = 560;
  const hPx = 190;
  const pad = { l: 42, r: 16, t: 16, b: 28 };
  const plotW = w - pad.l - pad.r;
  const plotH = hPx - pad.t - pad.b;
  const maxY = Math.max(4, cap);
  const sx = (x: number) => pad.l + (x / totalAppends) * plotW;
  const sy = (y: number) => pad.t + (1 - y / maxY) * plotH;

  let capPath = `M${sx(0).toFixed(1)},${sy(points[0]!.cap).toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i]!;
    capPath += ` L${sx(p.len).toFixed(1)},${sy(points[i - 1]!.cap).toFixed(1)} L${sx(p.len).toFixed(1)},${sy(p.cap).toFixed(1)}`;
  }
  const lenPath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.len).toFixed(1)},${sy(p.len).toFixed(1)}`).join(' ');
  const slackArea = `${capPath} L${sx(len).toFixed(1)},${sy(len).toFixed(1)} L${sx(0).toFixed(1)},${sy(0).toFixed(1)} Z`;

  return (
    <ChartFrame
      title="Backing-array capacity staircase vs slice length"
      legend={
        <>
          <LegendItem color="var(--accent)" label="cap (allocated)" />
          <LegendItem color="var(--good)" label="len (used)" />
        </>
      }
    >
      <svg
        viewBox={`0 0 ${w} ${hPx}`}
        className="h-auto w-full"
        role="img"
        aria-label="Go slice capacity doubling staircase compared to linear length growth"
      >
        <line x1={pad.l} y1={sy(0)} x2={w - pad.r} y2={sy(0)} stroke="var(--border)" strokeWidth={1} />
        <line x1={pad.l} y1={pad.t} x2={pad.l} y2={sy(0)} stroke="var(--border)" strokeWidth={1} />
        <path d={slackArea} fill="var(--accent)" fillOpacity={0.1} />
        <path d={capPath} fill="none" stroke="var(--accent)" strokeWidth={2} />
        <path d={lenPath} fill="none" stroke="var(--good)" strokeWidth={1.8} strokeDasharray="4 3" />
        {points
          .filter((p) => p.grown)
          .map((p) => (
            <circle
              key={p.len}
              cx={sx(p.len)}
              cy={sy(p.cap)}
              r={3.5}
              fill="var(--warn)"
              stroke="var(--code-bg,var(--bg))"
              strokeWidth={1.2}
            />
          ))}
        <text x={pad.l - 6} y={sy(maxY)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--text-3)" fontFamily="var(--mono)">
          {formatNumber(maxY)}
        </text>
        <text x={pad.l - 6} y={sy(0)} textAnchor="end" dominantBaseline="middle" fontSize={10} fill="var(--text-3)" fontFamily="var(--mono)">
          0
        </text>
        <text x={pad.l} y={hPx - 8} textAnchor="start" fontSize={10} fill="var(--text-3)" fontFamily="var(--mono)">
          0
        </text>
        <text x={w - pad.r} y={hPx - 8} textAnchor="end" fontSize={10} fill="var(--text-3)" fontFamily="var(--mono)">
          {formatNumber(totalAppends)} appends
        </text>
      </svg>
    </ChartFrame>
  );
}

function ComplexityBudgetChart({ values }: { readonly values: CalculatorValues }) {
  const logN = clamp(num(values, 'logN', 5), 0, 12);
  const n = Math.max(1, Math.round(10 ** logN));
  const limit = clamp(num(values, 'opsPerSec', 1e8), 1, 1e15);
  const maxLog = Math.max(Math.log10(limit) + 3, 12);

  const classes: readonly (readonly [string, number])[] = [
    ['O(1)', 1],
    ['O(log N)', Math.max(1, Math.log2(n))],
    ['O(√N)', Math.sqrt(n)],
    ['O(N)', n],
    ['O(N log N)', n * Math.max(1, Math.log2(n))],
    ['O(N²)', n * n],
  ];

  const budgetPct = clamp((Math.log10(limit) / maxLog) * 100, 8, 92);

  return (
    <ChartFrame
      title={`Log₁₀ operations at N = ${formatNumber(n)} vs 1s judge budget`}
      legend={
        <>
          <LegendItem color="var(--good)" label="Fits (<1s)" />
          <LegendItem color="var(--warn)" label="Borderline" />
          <LegendItem color="var(--bad)" label="TLE" />
          <LegendItem color="var(--text-2)" label="Budget wall" dashed />
        </>
      }
    >
      <div className="relative flex flex-col gap-2 py-1">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-px border-s border-dashed border-ink2/60"
          style={{ insetInlineStart: `calc(5.5rem + (100% - 5.5rem - 5.5rem) * ${budgetPct / 100})` }}
        />
        {classes.map(([label, ops]) => {
          const pct = clamp((Math.log10(Math.max(1, ops)) / maxLog) * 100, 2, 100);
          const color =
            ops <= limit ? 'var(--good)' : ops <= limit * 5 ? 'var(--warn)' : 'var(--bad)';
          return (
            <div key={label} className="grid grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] items-center gap-2 text-xs">
              <span className="truncate font-mono text-[11px] font-medium text-ink2">{label}</span>
              <div className="h-2.5 overflow-hidden rounded-full bg-panel2/80">
                <div
                  className="h-full rounded-full motion-safe:transition-[width] motion-safe:duration-200"
                  style={{ width: `${pct}%`, background: color }}
                />
              </div>
              <span className="text-end font-mono text-[11px] tabular-nums text-ink3">
                10^{formatFixed(Math.log10(Math.max(1, ops)), 1)}
              </span>
            </div>
          );
        })}
        <p className="pt-1 text-[10.5px] text-ink3">
          Exponential O(2^N) is omitted from the log chart because it exceeds the scale ceiling beyond N = 40.
        </p>
      </div>
    </ChartFrame>
  );
}

function JavaMemoryChart({ values }: { readonly values: CalculatorValues }) {
  const count = clamp(Math.trunc(num(values, 'count', 10_000)), 1, 100_000_000);
  const rows: readonly { label: string; header: number; refs: number; payload: number }[] = [
    { label: 'int[]', header: 16, refs: 0, payload: count * 4 },
    { label: 'ArrayList<Integer>', header: 24 + count * 12, refs: count * 4, payload: count * 4 },
    {
      label: 'ArrayDeque<Integer>',
      header: 24 + count * 12,
      refs: 2 ** Math.ceil(Math.log2(Math.max(16, count))) * 4,
      payload: count * 4,
    },
    { label: 'LinkedList<Integer>', header: 24 + count * 24, refs: count * 12, payload: count * 4 },
  ];
  const baseTotal = rows[0]!.header + rows[0]!.refs + rows[0]!.payload;
  const maxTotal = Math.max(...rows.map((r) => r.header + r.refs + r.payload), 1);

  return (
    <ChartFrame
      title={`HotSpot heap anatomy (${formatNumber(count)} ints)`}
      legend={
        <>
          <LegendItem color="var(--good)" label="Int payload" />
          <LegendItem color="var(--warn)" label="Reference slots" />
          <LegendItem color="var(--bad)" label="Object / node headers" />
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        {rows.map((row) => {
          const total = row.header + row.refs + row.payload;
          const mult = total / baseTotal;
          return (
            <div key={row.label} className="grid gap-1 text-xs @md:grid-cols-[10rem_minmax(0,1fr)_7.5rem] @md:items-center @md:gap-3">
              <span className="truncate font-mono text-[11px] font-medium text-ink2">{row.label}</span>
              <div className="flex h-3 overflow-hidden rounded-full bg-panel2/80">
                <div
                  style={{ width: `${(row.payload / maxTotal) * 100}%`, background: 'var(--good)' }}
                  title={`Payload: ${formatFixed(row.payload / 1024, 1)} KB`}
                />
                <div
                  style={{ width: `${(row.refs / maxTotal) * 100}%`, background: 'var(--warn)' }}
                  title={`References: ${formatFixed(row.refs / 1024, 1)} KB`}
                />
                <div
                  style={{ width: `${(row.header / maxTotal) * 100}%`, background: 'var(--bad)' }}
                  title={`Headers: ${formatFixed(row.header / 1024, 1)} KB`}
                />
              </div>
              <span className="font-mono text-[11px] tabular-nums text-ink3 @md:text-end">
                {formatFixed(total / 1024, 1)} KB · {formatFixed(mult, 1)}×
              </span>
            </div>
          );
        })}
        <p className="pt-1 text-[10.5px] text-ink3">
          Exponential O(2^N) is omitted from the log chart because it exceeds the scale ceiling beyond N = 40.
        </p>
      </div>
    </ChartFrame>
  );
}

/** Optional live SVG visualization matched to a calculator preset. */
export function CalculatorChart({
  preset,
  values,
}: {
  readonly preset: string;
  readonly values: CalculatorValues;
}) {
  switch (preset) {
    case 'math-calculus-plotter':
      return <CalculusChart values={values} />;
    case 'go-slice-growth':
      return <GoSliceChart values={values} />;
    case 'complexity-budget':
      return <ComplexityBudgetChart values={values} />;
    case 'java-memory-layout':
      return <JavaMemoryChart values={values} />;
    default:
      return null;
  }
}
