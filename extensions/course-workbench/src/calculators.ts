import { countOf, formatFixed, formatNumber } from './format';

export type MetricTone = 'neutral' | 'accent' | 'good' | 'warn' | 'bad';

export interface CalculatorMetric {
  readonly label: string;
  readonly value: string;
  readonly sub: string;
  readonly tone?: MetricTone | undefined;
}

export interface CalculatorBar {
  readonly label: string;
  readonly valueLabel?: string | undefined;
  readonly ratio: number;
  readonly ok: boolean;
  readonly tone?: Exclude<MetricTone, 'neutral'> | undefined;
}

export interface CalculatorResult {
  readonly metrics: readonly CalculatorMetric[];
  readonly bars: readonly CalculatorBar[];
}

export type CalculatorValues = Readonly<Record<string, number | string>>;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));
const clamp01 = (value: number) => clamp(Number.isFinite(value) ? value : 0, 0, 1);

const formatCompact = (value: number): string => {
  if (!Number.isFinite(value)) return '∞';
  if (value >= 1e9) return `${formatFixed(value / 1e9, 1)}B`;
  if (value >= 1e6) return `${formatFixed(value / 1e6, 1)}M`;
  if (value >= 1e3) return `${formatFixed(value / 1e3, 1)}K`;
  return formatNumber(Math.round(value));
};

const JAVA_LABELS: Readonly<Record<string, string>> = {
  'int-array': 'int[] (unboxed)',
  'integer-list': 'ArrayList<Integer>',
  'linked-list': 'LinkedList<Integer>',
  'array-deque': 'ArrayDeque<Integer>',
};

function readWriteRatio(reads: number, writes: number): string {
  if (!writes) return reads ? 'Read only' : 'No traffic';
  if (!reads) return 'Write only';
  return reads >= writes
    ? `Read:write = ${formatNumber(Math.round(reads / writes))}:1`
    : `Read:write = 1:${formatNumber(Math.round(writes / reads))}`;
}

/** Go 1.18+: double below 256 elements, then ease toward 1.25x. */
const grownSliceCap = (cap: number) =>
  cap === 0 ? 1 : cap < 256 ? cap * 2 : cap + Math.floor((cap + 768) / 4);

/** `java.util.ArrayDeque` since JDK 11: 17 slots, grown whenever the last one fills. */
function arrayDequeSlots(count: number): number {
  let slots = 17;
  while (count >= slots) slots += slots < 64 ? slots + 2 : Math.floor(slots / 2);
  return slots;
}

/**
 * Live figures for a toolkit calculator preset; the inputs come from the
 * calculator's schema. The formulas match the course packs' own study-suite
 * workbench, so a pack reads the same in LinearBits and in its local pages.
 */
export function evaluateCalculator(preset: string, values: CalculatorValues): CalculatorResult {
  const num = (key: string, fallback: number) => {
    const raw = values[key];
    if (raw === undefined || String(raw).trim() === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  };
  const str = (key: string, fallback: string) => String(values[key] ?? fallback);

  switch (preset) {
    case 'complexity-budget': {
      const logN = clamp(num('logN', 5), 0, 12);
      const n = Math.max(1, Math.round(10 ** logN));
      const limit = clamp(num('opsPerSec', 1e8), 1, 1e15);
      const classes: readonly (readonly [string, number])[] = [
        ['O(1)', 1],
        ['O(log N)', Math.max(1, Math.log2(n))],
        ['O(sqrt N)', Math.sqrt(n)],
        ['O(N)', n],
        ['O(N log N)', n * Math.max(1, Math.log2(n))],
        ['O(N^2)', n * n],
        ['O(2^N)', n <= 40 ? 2 ** n : Infinity],
      ];
      return {
        metrics: classes.map(([label, ops]) => {
          const tone: MetricTone = ops <= limit ? 'good' : ops <= limit * 5 ? 'warn' : 'bad';
          return {
            label,
            value: ops <= limit ? 'Fits (<1s)' : ops <= limit * 5 ? 'Borderline' : 'Too slow',
            sub: Number.isFinite(ops) ? `${ops.toExponential(2)} ops` : 'astronomical',
            tone,
          };
        }),
        bars: classes.slice(0, 6).map(([label, ops]) => ({
          label,
          valueLabel: `${formatCompact(ops)} ops`,
          ratio: clamp01(Math.log10(Math.max(1, ops)) / Math.log10(limit * 10)),
          ok: ops <= limit,
          tone: ops <= limit ? 'good' : ops <= limit * 5 ? 'warn' : 'bad',
        })),
      };
    }
    case 'ds-operations': {
      const count = clamp(Math.trunc(num('elements', 1024)), 1, 1_000_000_000);
      const load = clamp(num('loadFactor', 75), 1, 99);
      const buckets = Math.max(16, 2 ** Math.ceil(Math.log2(count / (load / 100))));
      const alpha = count / buckets;
      const probes = 0.5 * (1 + 1 / Math.max(0.05, 1 - alpha));
      const heap = clamp(Math.trunc(num('heapNode', 3)), 0, count - 1);
      const heapChild = (index: number) => (index < count ? String(index) : 'none');
      const bstLevels = Math.ceil(Math.log2(count + 1));
      return {
        metrics: [
          {
            label: 'Hash buckets (pow2)',
            value: formatNumber(buckets),
            sub: `Load α = ${formatFixed(alpha, 2)}`,
            tone: alpha > 0.8 ? 'warn' : 'accent',
          },
          {
            label: 'Linear-probe avg lookups',
            value: `${formatFixed(probes, 2)} probes`,
            sub: alpha > 0.8 ? 'High clustering risk' : 'Healthy cache-line probe',
            tone: alpha > 0.8 ? 'bad' : 'good',
          },
          {
            label: `Heap node [${heap}] family`,
            value: `L=${heapChild(2 * heap + 1)}, R=${heapChild(2 * heap + 2)}`,
            sub: heap > 0 ? `Parent=${Math.floor((heap - 1) / 2)}` : 'Root node (no parent)',
          },
          {
            label: 'Balanced BST levels',
            value: formatNumber(bstLevels),
            sub: `Worst skewed list: ${formatNumber(count)}`,
          },
        ],
        bars: [
          { label: 'Array index O(1)', valueLabel: '1 step', ratio: 0.08, ok: true, tone: 'good' },
          {
            label: 'Hash lookup',
            valueLabel: `${formatFixed(probes, 2)} probes (α = ${formatFixed(alpha, 2)})`,
            ratio: clamp01(probes / 10),
            ok: alpha <= 0.78,
            tone: alpha <= 0.78 ? 'good' : 'warn',
          },
          {
            label: 'BST / heap O(log N)',
            valueLabel: `${formatNumber(bstLevels)} levels`,
            ratio: clamp01(Math.log2(count + 1) / 24),
            ok: true,
            tone: 'accent',
          },
          {
            label: 'Linked scan O(N)',
            valueLabel: `${formatCompact(count)} steps`,
            ratio: 0.95,
            ok: false,
            tone: 'bad',
          },
        ],
      };
    }
    case 'system-capacity': {
      const dau = clamp(num('dauMillions', 10), 0, 10_000) * 1_000_000;
      const reads = clamp(num('readsPerDay', 20), 0, 1_000_000);
      const writes = clamp(num('writesPerDay', 3), 0, 1_000_000);
      const payloadKb = clamp(num('payloadKb', 4), 0, 1_000_000);
      const readQps = Math.round((dau * reads) / 86_400);
      const peakReadQps = readQps * 3;
      const writeQps = Math.round((dau * writes) / 86_400);
      const dailyTb = (dau * writes * payloadKb) / 1024 ** 3;
      const yearlyTb = dailyTb * 365;
      return {
        metrics: [
          {
            label: 'Avg / peak read QPS',
            value: `${formatNumber(readQps)} / ${formatNumber(peakReadQps)}`,
            sub: readWriteRatio(reads, writes),
            tone: peakReadQps >= 80_000 ? 'warn' : 'accent',
          },
          {
            label: 'Avg write QPS',
            value: `${formatNumber(writeQps)} writes/s`,
            sub: writeQps > 5000 ? 'Partition or shard writes' : 'Single primary viable',
            tone: writeQps > 5000 ? 'warn' : 'good',
          },
          {
            label: 'New storage / year',
            value: `${formatFixed(yearlyTb, 1)} TB/yr`,
            sub: `${formatFixed(dailyTb, 2)} TB/day raw`,
            tone: yearlyTb >= 200 ? 'warn' : 'neutral',
          },
          {
            label: '20% hot cache RAM',
            value: `${formatNumber(Math.max(1, Math.round(dailyTb * 1024 * 0.2)))} GB`,
            sub: '80/20 working set',
          },
        ],
        bars: [
          {
            label: 'Peak read QPS load',
            valueLabel: `${formatNumber(peakReadQps)} / 200,000 req/s`,
            ratio: clamp01(peakReadQps / 200_000),
            ok: peakReadQps < 80_000,
            tone: peakReadQps < 80_000 ? 'good' : peakReadQps < 150_000 ? 'warn' : 'bad',
          },
          {
            label: 'Write QPS load',
            valueLabel: `${formatNumber(writeQps)} / 30,000 writes/s`,
            ratio: clamp01(writeQps / 30_000),
            ok: writeQps < 10_000,
            tone: writeQps < 10_000 ? 'good' : writeQps < 20_000 ? 'warn' : 'bad',
          },
          {
            label: 'Annual storage growth',
            valueLabel: `${formatFixed(yearlyTb, 1)} / 500 TB/yr`,
            ratio: clamp01(yearlyTb / 500),
            ok: yearlyTb < 200,
            tone: yearlyTb < 200 ? 'good' : yearlyTb < 400 ? 'warn' : 'bad',
          },
        ],
      };
    }
    case 'sla-availability': {
      const hops = clamp(Math.round(num('syncHops', 4)), 0, 1_000);
      const perService = clamp(num('serviceNines', 99.9), 0, 100) / 100;
      const redundancy = str('redundancy', 'none');
      const hop = redundancy === 'active-active' ? 1 - (1 - perService) ** 2 : perService;
      const composite = hop ** hops;
      const downMinutes = (1 - composite) * 525_600;
      return {
        metrics: [
          {
            label: 'Composite SLA',
            value: `${formatFixed(composite * 100, 4)}%`,
            sub: countOf(hops, 'serial critical dependency', 'serial critical dependencies'),
            tone: composite >= 0.999 ? 'good' : composite >= 0.995 ? 'warn' : 'bad',
          },
          {
            label: 'Allowed downtime / year',
            value: `${formatFixed(downMinutes, 1)} min/yr`,
            sub: `${formatFixed(downMinutes / 12, 1)} min/month`,
            tone: downMinutes <= 52.6 ? 'good' : downMinutes <= 526 ? 'warn' : 'bad',
          },
          {
            label: 'Topology',
            value: redundancy,
            sub:
              redundancy === 'active-active'
                ? 'Quadratic failure reduction'
                : 'Every hop multiplies risk',
          },
        ],
        bars: [
          {
            label: 'Composite availability (98%–100% scale)',
            valueLabel: `${formatFixed(composite * 100, 4)}%`,
            ratio: clamp01(Math.max(0.05, (composite - 0.98) / 0.02)),
            ok: composite >= 0.999,
            tone: composite >= 0.999 ? 'good' : composite >= 0.995 ? 'warn' : 'bad',
          },
          {
            label: 'Annual error budget burn',
            valueLabel: `${formatFixed(downMinutes, 1)} min/yr`,
            ratio: clamp01(downMinutes / 600),
            ok: downMinutes <= 52.6,
            tone: downMinutes <= 52.6 ? 'good' : downMinutes <= 240 ? 'warn' : 'bad',
          },
        ],
      };
    }
    case 'go-slice-growth': {
      const appends = clamp(Math.trunc(num('appends', 20)), 0, 100_000);
      let cap = clamp(Math.trunc(num('initialCap', 0)), 0, 10_000_000);
      let len = 0;
      let allocs = 0;
      let copied = 0;
      for (let i = 0; i < appends; i += 1) {
        if (len + 1 > cap) {
          copied += len;
          cap = grownSliceCap(cap);
          allocs += 1;
        }
        len += 1;
      }
      const utilPct = cap ? Math.round((len / cap) * 100) : 0;
      return {
        metrics: [
          {
            label: 'Final slice header',
            value: `len=${len}, cap=${cap}`,
            sub: `Slack slots: ${formatNumber(cap - len)}`,
            tone: 'accent',
          },
          {
            label: 'Backing reallocations',
            value: countOf(allocs, 'alloc'),
            sub: copied === 0 ? 'No elements copied' : `${countOf(copied, 'element')} copied`,
            tone: allocs <= 2 ? 'good' : allocs <= 5 ? 'warn' : 'bad',
          },
          {
            label: 'Slice aliasing risk',
            value: cap > len ? 'High (shared spare cap)' : 'Safe (next append allocates)',
            sub: 'Use s[:len:len] to isolate',
            tone: cap > len ? 'warn' : 'good',
          },
        ],
        bars: [
          {
            label: 'Capacity utilization',
            valueLabel: `${utilPct}% (${formatNumber(len)} / ${formatNumber(cap)} slots)`,
            ratio: cap ? clamp01(len / cap) : 0,
            ok: true,
            tone: 'accent',
          },
          {
            label: 'Reallocation overhead',
            valueLabel: countOf(allocs, 'alloc'),
            ratio: clamp01(allocs / 8),
            ok: allocs <= 2,
            tone: allocs <= 2 ? 'good' : allocs <= 5 ? 'warn' : 'bad',
          },
        ],
      };
    }
    case 'java-memory-layout': {
      const count = clamp(Math.trunc(num('count', 10_000)), 0, 100_000_000);
      const container = str('container', 'int-array');
      const bytes: Readonly<Record<string, number>> = {
        'int-array': 16 + count * 4,
        'integer-list': 24 + count * (4 + 16),
        'linked-list': 24 + count * (24 + 16),
        'array-deque': 24 + arrayDequeSlots(count) * 4 + count * 16,
      };
      const base = bytes['int-array']!;
      const chosen = bytes[container] ?? base;
      const maxBytes = bytes['linked-list']!;
      return {
        metrics: [
          {
            label: 'Total heap footprint',
            value: `${formatFixed(chosen / 1024, 1)} KB`,
            sub: `${formatNumber(chosen)} bytes for ${countOf(count, 'int')}`,
            tone:
              container === 'int-array' ? 'good' : container === 'linked-list' ? 'bad' : 'accent',
          },
          {
            label: 'Overhead vs int[]',
            value: `${formatFixed(chosen / base, 1)}x memory`,
            sub:
              container === 'int-array'
                ? 'Contiguous unboxed primitives'
                : 'Includes 12–16 B object headers and references',
            tone: chosen / base <= 1.1 ? 'good' : chosen / base >= 8 ? 'bad' : 'warn',
          },
          {
            label: 'Integer cache [-128..127]',
            value: container === 'int-array' ? 'N/A (unboxed)' : 'Only via valueOf',
            sub: 'Compare boxed values with .equals()',
          },
        ],
        bars: Object.entries(bytes).map(([id, size]) => ({
          label: JAVA_LABELS[id] ?? id,
          valueLabel: `${formatFixed(size / 1024, 1)} KB (${formatFixed(size / base, 1)}×)`,
          ratio: clamp01(size / maxBytes),
          ok: size <= bytes['integer-list']!,
          tone:
            size === base
              ? 'good'
              : size <= bytes['integer-list']!
                ? 'accent'
                : size >= maxBytes
                  ? 'bad'
                  : 'warn',
        })),
      };
    }
    case 'math-calculus-plotter': {
      const functions: Readonly<
        Record<string, { readonly f: (x: number) => number; readonly df: (x: number) => number }>
      > = {
        x2: { f: (x) => x * x, df: (x) => 2 * x },
        sin: { f: (x) => Math.sin(x) * 2, df: (x) => Math.cos(x) * 2 },
        cubic: { f: (x) => 0.25 * x ** 3 - x, df: (x) => 0.75 * x * x - 1 },
      };
      const chosen = functions[str('fn', 'x2')] ?? functions.x2!;
      const x0 = clamp(num('x0', 1), -1_000, 1_000);
      const h = clamp(num('h', 0.5), -1_000, 1_000);
      const bars = clamp(Math.round(num('riemannN', 8)), 2, 10_000);
      // At h = 0 the secant is the tangent, so take it over a step too small to see.
      const step = h || 0.0001;
      const secant = (chosen.f(x0 + step) - chosen.f(x0)) / step;
      const exact = chosen.df(x0);
      const dx = 2 / bars;
      let riemann = 0;
      for (let i = 0; i < bars; i += 1) riemann += chosen.f((i + 0.5) * dx) * dx;
      const err = Math.abs(secant - exact);
      return {
        metrics: [
          {
            label: 'Secant slope Δy/Δx',
            value: formatFixed(secant, 4),
            sub: `h = ${h}`,
            tone: 'accent',
          },
          {
            label: "Exact derivative f'(x₀)",
            value: formatFixed(exact, 4),
            sub: `|error| = ${formatFixed(err, 4)}`,
            tone: err < 0.15 ? 'good' : err < 0.6 ? 'warn' : 'bad',
          },
          {
            label: `Midpoint Riemann sum on [0, 2] (${countOf(bars, 'bar')})`,
            value: formatFixed(riemann, 4),
            sub: `Δx = ${formatFixed(dx, 3)}`,
          },
        ],
        bars: [],
      };
    }
    case 'python-container-cost': {
      const n = clamp(Math.trunc(num('items', 5000)), 0, 100_000_000);
      const askedPops = clamp(Math.trunc(num('frontPops', 1000)), 0, 100_000_000);
      const pops = Math.min(askedPops, n);
      const lookups = clamp(Math.trunc(num('lookups', 2000)), 0, 100_000_000);
      // Each pop shifts what is left, one item fewer every time.
      const listSteps = (pops * (2 * n - pops - 1)) / 2 + lookups * (n / 2);
      const dequeSetSteps = pops + lookups;
      const speedup = Math.max(1, Math.round(listSteps / Math.max(1, dequeSetSteps)));
      return {
        metrics: [
          {
            label: 'list.pop(0) + `x in list`',
            value: countOf(Math.round(listSteps), 'op'),
            sub:
              askedPops > n
                ? `Stops after ${countOf(n, 'pop')}: the list is empty`
                : 'O(N) pointer memmove + linear scan',
            tone: speedup > 50 ? 'bad' : 'warn',
          },
          {
            label: 'deque.popleft() + `x in set`',
            value: countOf(dequeSetSteps, 'op'),
            sub: 'O(1) block deque + hash table',
            tone: 'good',
          },
          {
            label: 'Algorithmic speedup',
            value: `${formatNumber(speedup)}x faster`,
            sub: speedup > 50 ? 'Critical bottleneck removed' : 'Small-N regime',
            tone: speedup > 50 ? 'good' : 'accent',
          },
        ],
        bars: [
          {
            label: 'deque + set O(1)',
            valueLabel: countOf(dequeSetSteps, 'op'),
            ratio: 0.08,
            ok: true,
            tone: 'good',
          },
          {
            label: 'list O(N) shifts/scans',
            valueLabel: countOf(Math.round(listSteps), 'op'),
            ratio: clamp01(Math.log10(listSteps + 1) / 8),
            ok: speedup < 20,
            tone: speedup < 20 ? 'accent' : 'bad',
          },
        ],
      };
    }
    default:
      return { metrics: [], bars: [] };
  }
}
