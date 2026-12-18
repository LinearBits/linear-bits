const CALCULATOR_EVALUATORS = {
  'complexity-budget'(num) {
    const logN = num('logN', 5);
    const n = Math.round(10 ** logN);
    const opsLimit = num('opsPerSec', 1e8);
    const classes = [
      ['O(1)', 1],
      ['O(log N)', Math.max(1, Math.log2(n))],
      ['O(sqrt N)', Math.sqrt(n)],
      ['O(N)', n],
      ['O(N log N)', n * Math.max(1, Math.log2(n))],
      ['O(N^2)', n * n],
      ['O(2^N)', n <= 40 ? 2 ** n : Infinity],
    ];
    return {
      metrics: classes.map(([label, ops]) => ({
        label,
        value: ops <= opsLimit ? '✓ Fits (<1s)' : ops <= opsLimit * 5 ? '⚠ Borderline' : '✗ TLE',
        sub: Number.isFinite(ops) ? `${ops.toExponential(2)} ops` : ' astronomical',
      })),
      bars: classes.slice(0, 6).map(([label, ops]) => ({
        label,
        ratio: Math.min(1, Math.log10(Math.max(1, ops)) / Math.log10(opsLimit * 10)),
        ok: ops <= opsLimit,
      })),
    };
  },
  'ds-operations'(num) {
    const count = num('elements', 1024);
    const loadPct = num('loadFactor', 75);
    const buckets = Math.max(16, Math.pow(2, Math.ceil(Math.log2(count / (loadPct / 100)))));
    const alpha = count / buckets;
    const probeExpected = (0.5 * (1 + 1 / Math.max(0.05, 1 - alpha))).toFixed(2);
    const heapIdx = Math.min(count - 1, num('heapNode', 3));
    return {
      metrics: [
        {
          label: 'Hash Buckets (pow2)',
          value: String(buckets),
          sub: `Load α = ${alpha.toFixed(2)}`,
        },
        {
          label: 'Linear-Probe Avg Lookups',
          value: `${probeExpected} probes`,
          sub: alpha > 0.8 ? 'High clustering risk' : 'Healthy cache line probe',
        },
        {
          label: `Heap Node [${heapIdx}] Family`,
          value: `L=${2 * heapIdx + 1}, R=${2 * heapIdx + 2}`,
          sub: heapIdx > 0 ? `Parent=${Math.floor((heapIdx - 1) / 2)}` : 'Root node (no parent)',
        },
        {
          label: 'Balanced BST Height',
          value: `${Math.ceil(Math.log2(count + 1))} levels`,
          sub: `Worst skewed list: ${count}`,
        },
      ],
      bars: [
        { label: 'Array idx O(1)', ratio: 0.08, ok: true },
        { label: 'Hash lookup', ratio: Math.min(1, Number(probeExpected) / 10), ok: alpha <= 0.78 },
        { label: 'BST / Heap O(log N)', ratio: Math.min(1, Math.log2(count + 1) / 24), ok: true },
        { label: 'Linked scan O(N)', ratio: 0.95, ok: false },
      ],
    };
  },
  'system-capacity'(num) {
    const dau = num('dauMillions', 10) * 1_000_000;
    const readsPerUser = num('readsPerDay', 20);
    const writesPerUser = num('writesPerDay', 3);
    const payloadKb = num('payloadKb', 4);
    const readQps = Math.round((dau * readsPerUser) / 86400);
    const peakReadQps = readQps * 3;
    const writeQps = Math.round((dau * writesPerUser) / 86400);
    const dailyTb = (dau * writesPerUser * payloadKb) / (1024 * 1024 * 1024);
    const yearlyTb = dailyTb * 365;
    return {
      metrics: [
        {
          label: 'Avg / Peak Read QPS',
          value: `${readQps.toLocaleString()} / ${peakReadQps.toLocaleString()}`,
          sub: 'Read:Write = ' + Math.round(readsPerUser / Math.max(1, writesPerUser)) + ':1',
        },
        {
          label: 'Avg Write QPS',
          value: `${writeQps.toLocaleString()} writes/s`,
          sub: writeQps > 5000 ? 'Partition/shard writes' : 'Single primary viable',
        },
        {
          label: 'New Storage / Year',
          value: `${yearlyTb.toFixed(1)} TB/yr`,
          sub: `${dailyTb > 0 && dailyTb < 0.01 ? dailyTb.toPrecision(2) : dailyTb.toFixed(2)} TB/day raw`,
        },
        {
          label: '20% Hot Cache RAM',
          value: `${Math.max(1, Math.round(dailyTb * 1024 * 0.2))} GB`,
          sub: '80/20 Pareto working set',
        },
      ],
      bars: [
        {
          label: 'Read QPS load',
          ratio: Math.min(1, peakReadQps / 200000),
          ok: peakReadQps < 80000,
        },
        { label: 'Write QPS load', ratio: Math.min(1, writeQps / 30000), ok: writeQps < 10000 },
        { label: 'Annual storage', ratio: Math.min(1, yearlyTb / 500), ok: yearlyTb < 200 },
      ],
    };
  },
  'sla-availability'(num, str) {
    const hopCount = num('syncHops', 4);
    const perServiceSla = num('serviceNines', 99.9) / 100;
    const parallelRedundancy = str('redundancy', 'none');
    const effectiveHop =
      parallelRedundancy === 'active-active' ? 1 - (1 - perServiceSla) ** 2 : perServiceSla;
    const composite = effectiveHop ** hopCount;
    const downMinutesYear = ((1 - composite) * 525600).toFixed(1);
    return {
      metrics: [
        {
          label: 'Composite SLA',
          value: `${(composite * 100).toFixed(4)}%`,
          sub: `${hopCount} serial critical dependencies`,
        },
        {
          label: 'Allowed Downtime / Year',
          value: `${downMinutesYear} min/yr`,
          sub: `${(Number(downMinutesYear) / 12).toFixed(1)} min/month`,
        },
        {
          label: 'Topology Mode',
          value: parallelRedundancy,
          sub:
            parallelRedundancy === 'active-active'
              ? 'Quadratic failure reduction'
              : 'Every hop multiplies risk',
        },
      ],
      bars: [
        {
          label: 'Availability',
          ratio: Math.max(0.05, (composite - 0.98) / 0.02),
          ok: composite >= 0.999,
        },
        {
          label: 'Error budget burn',
          ratio: Math.min(1, Number(downMinutesYear) / 600),
          ok: Number(downMinutesYear) <= 52.6,
        },
      ],
    };
  },
  'go-slice-growth'(num) {
    const appends = num('appends', 20);
    let cap = num('initialCap', 0);
    let len = 0;
    let allocs = 0;
    let copied = 0;
    for (let i = 0; i < appends; i++) {
      if (len + 1 > cap) {
        const nextCap = cap === 0 ? 1 : cap < 1024 ? cap * 2 : Math.floor(cap * 1.25);
        copied += len;
        cap = nextCap;
        allocs += 1;
      }
      len += 1;
    }
    return {
      metrics: [
        {
          label: 'Final Slice Header',
          value: `len=${len}, cap=${cap}`,
          sub: `Slack slots: ${cap - len}`,
        },
        {
          label: 'Backing Reallocations',
          value: `${allocs} allocs`,
          sub:
            copied === 0
              ? 'No elements copied'
              : `${copied} ${copied === 1 ? 'element' : 'elements'} copied`,
        },
        {
          label: 'Slice Aliasing Risk',
          value: cap > len ? 'High (shared spare cap)' : 'Safe (next append allocates)',
          sub: 'Use s[:len:len] full-slice expr to isolate',
        },
      ],
      bars: [
        { label: 'Capacity utilization', ratio: cap ? len / cap : 0, ok: true },
        { label: 'Realloc overhead', ratio: Math.min(1, allocs / 8), ok: allocs <= 2 },
      ],
    };
  },
  'java-memory-layout'(num, str) {
    const count = num('count', 10000);
    const kind = str('container', 'int-array');
    const bytesMap = {
      'int-array': 16 + count * 4,
      'integer-list': 24 + count * (4 + 16),
      'linked-list': 24 + count * (24 + 16),
      'array-deque': 24 + Math.pow(2, Math.ceil(Math.log2(Math.max(16, count)))) * 4 + count * 16,
    };
    const bytes = bytesMap[kind] || bytesMap['int-array'];
    const ratio = (bytes / bytesMap['int-array']).toFixed(1);
    return {
      metrics: [
        {
          label: 'Total Heap Footprint',
          value: `${(bytes / 1024).toFixed(1)} KB`,
          sub: `${bytes.toLocaleString()} bytes for ${count.toLocaleString()} ints`,
        },
        {
          label: 'Overhead vs int[]',
          value: `${ratio}x memory`,
          sub:
            kind === 'int-array'
              ? 'Contiguous unboxed primitives'
              : 'Includes 12–16B object headers + refs',
        },
        {
          label: 'Integer Cache [-128..127]',
          value: kind === 'int-array' ? 'N/A (unboxed)' : 'Active only via valueOf',
          sub: 'Always compare boxed values with .equals()',
        },
      ],
      bars: Object.entries(bytesMap).map(([label, b]) => ({
        label,
        ratio: Math.min(1, b / bytesMap['linked-list']),
        ok: b <= bytesMap['integer-list'],
      })),
    };
  },
  'math-calculus-plotter'(num, str) {
    const fnName = str('fn', 'x2');
    const x0 = num('x0', 1);
    const h = num('h', 0.5);
    const rects = Math.max(2, num('riemannN', 8));
    const fns = {
      x2: { f: (x) => x * x, df: (x) => 2 * x, label: 'f(x) = x²' },
      sin: { f: (x) => Math.sin(x) * 2, df: (x) => Math.cos(x) * 2, label: 'f(x) = 2 sin(x)' },
      cubic: {
        f: (x) => 0.25 * x ** 3 - x,
        df: (x) => 0.75 * x * x - 1,
        label: 'f(x) = 0.25x³ - x',
      },
    };
    const chosen = fns[fnName] || fns.x2;
    const secant = (chosen.f(x0 + h) - chosen.f(x0)) / (h || 0.0001);
    const exact = chosen.df(x0);
    let riemann = 0;
    const a = 0;
    const b = 2;
    const dx = (b - a) / rects;
    for (let i = 0; i < rects; i++) riemann += chosen.f(a + (i + 0.5) * dx) * dx;
    return {
      plot: { fn: chosen.f, x0, h, secant, exact, rects, a, b, label: chosen.label },
      metrics: [
        { label: 'Secant Slope Δy/Δx', value: secant.toFixed(4), sub: `h = ${h}` },
        {
          label: "Exact Derivative f'(x₀)",
          value: exact.toFixed(4),
          sub: `|error| = ${Math.abs(secant - exact).toFixed(4)}`,
        },
        {
          label: `Midpoint Riemann [0,2] (${rects} bars)`,
          value: riemann.toFixed(4),
          sub: `Δx = ${dx.toFixed(3)}`,
        },
      ],
      bars: [],
    };
  },
  'python-container-cost'(num) {
    const n = num('items', 5000);
    const frontOps = num('frontPops', 1000);
    const lookups = num('lookups', 2000);
    const listSteps = frontOps * (n / 2) + lookups * (n / 2);
    const dequeSetSteps = frontOps + lookups;
    const speedup = Math.max(1, Math.round(listSteps / Math.max(1, dequeSetSteps)));
    return {
      metrics: [
        {
          label: 'list.pop(0) + `x in list`',
          value: `${Math.round(listSteps).toLocaleString()} ops`,
          sub: 'O(N) pointer memmove + linear scan',
        },
        {
          label: 'deque.popleft() + `x in set`',
          value: `${dequeSetSteps.toLocaleString()} ops`,
          sub: 'O(1) doubly-linked block + hash table',
        },
        {
          label: 'Algorithmic Speedup',
          value: `${speedup.toLocaleString()}x faster`,
          sub: speedup > 50 ? 'Critical bottleneck eliminated' : 'Small-N regime',
        },
      ],
      bars: [
        { label: 'deque + set O(1)', ratio: 0.08, ok: true },
        {
          label: 'list O(N) shifts/scans',
          ratio: Math.min(1, Math.log10(listSteps + 1) / 8),
          ok: speedup < 20,
        },
      ],
    };
  },
};

function evaluateCalculator(spec, values) {
  const num = (k, fb = 0) => Number(values[k] ?? fb);
  const str = (k, fb = '') => String(values[k] ?? fb);
  const evaluator = CALCULATOR_EVALUATORS[spec.preset];
  return evaluator ? evaluator(num, str) : { metrics: [], bars: [] };
}
