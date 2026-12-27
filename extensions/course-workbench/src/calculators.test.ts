import { describe, expect, it } from 'vitest';
import { evaluateCalculator } from './calculators';
import { formatNumber } from './format';

const metric = (preset: string, values: Record<string, number | string>, label: string) =>
  evaluateCalculator(preset, values).metrics.find((entry) => entry.label === label)?.value;

describe('toolkit calculator presets', () => {
  it('grades complexity classes against an operations budget', () => {
    const { metrics } = evaluateCalculator('complexity-budget', { logN: 5, opsPerSec: 1e8 });
    expect(metrics.find((entry) => entry.label === 'O(N log N)')?.value).toBe('Fits (<1s)');
    expect(metrics.find((entry) => entry.label === 'O(N^2)')?.value).toBe('Too slow');
  });

  it('follows Go append growth and serial availability', () => {
    expect(metric('go-slice-growth', { appends: 20, initialCap: 0 }, 'Final slice header')).toBe(
      'len=20, cap=32',
    );
    expect(metric('sla-availability', { syncHops: 4, serviceNines: '99.9' }, 'Composite SLA')).toBe(
      '99.6006%',
    );
  });

  it('computes the remaining presets from their inputs', () => {
    expect(
      metric(
        'ds-operations',
        { elements: 1024, loadFactor: 75, heapNode: 3 },
        'Hash buckets (pow2)',
      ),
    ).toBe(formatNumber(2048));
    expect(
      metric(
        'system-capacity',
        { dauMillions: 10, readsPerDay: 25, writesPerDay: 4, payloadKb: 4 },
        'Avg write QPS',
      ),
    ).toBe('463 writes/s');
    expect(
      metric(
        'java-memory-layout',
        { count: 10_000, container: 'linked-list' },
        'Overhead vs int[]',
      ),
    ).toBe('10.0x memory');
    expect(
      metric(
        'math-calculus-plotter',
        { fn: 'x2', x0: 1, h: 0.5, riemannN: 8 },
        "Exact derivative f'(x₀)",
      ),
    ).toBe('2.0000');
    expect(
      metric(
        'python-container-cost',
        { items: 5000, frontPops: 1000, lookups: 2000 },
        'Algorithmic speedup',
      ),
    ).toBe('3,167x faster');
  });

  it('agrees counted nouns with their counts', () => {
    const slice = evaluateCalculator('go-slice-growth', { appends: 1, initialCap: 0 }).metrics;
    expect(slice.find((entry) => entry.label === 'Backing reallocations')?.value).toBe('1 alloc');
    const grown = evaluateCalculator('go-slice-growth', { appends: 2, initialCap: 0 }).metrics;
    expect(grown.find((entry) => entry.label === 'Backing reallocations')?.sub).toBe(
      '1 element copied',
    );
    const sla = evaluateCalculator('sla-availability', { syncHops: 1, serviceNines: '99.9' });
    expect(sla.metrics.find((entry) => entry.label === 'Composite SLA')?.sub).toBe(
      '1 serial critical dependency',
    );
    const layout = evaluateCalculator('java-memory-layout', { count: 1, container: 'int-array' });
    expect(layout.metrics.find((entry) => entry.label === 'Total heap footprint')?.sub).toMatch(
      / bytes for 1 int$/,
    );
    const python = evaluateCalculator('python-container-cost', {
      items: 2,
      frontPops: 1,
      lookups: 0,
    }).metrics;
    expect(python.find((entry) => entry.label === 'list.pop(0) + `x in list`')?.value).toBe('1 op');
    expect(python.find((entry) => entry.label === 'deque.popleft() + `x in set`')?.value).toBe(
      '1 op',
    );
  });

  it('groups the digits of large figures in the viewer’s locale', () => {
    const capacity = evaluateCalculator('system-capacity', {
      dauMillions: 1000,
      readsPerDay: 20,
      writesPerDay: 10,
      payloadKb: 100,
    }).metrics;
    expect(capacity.find((entry) => entry.label === '20% hot cache RAM')?.value).toBe(
      `${formatNumber(190_735)} GB`,
    );
    const ds = evaluateCalculator('ds-operations', { elements: 5000, loadFactor: 75, heapNode: 3 });
    expect(ds.metrics.find((entry) => entry.label === 'Balanced BST levels')?.sub).toBe(
      `Worst skewed list: ${formatNumber(5000)}`,
    );
    const growth = evaluateCalculator('go-slice-growth', { appends: 1025, initialCap: 0 });
    expect(growth.metrics.find((entry) => entry.label === 'Final slice header')?.sub).toBe(
      `Slack slots: ${formatNumber(207)}`,
    );
  });

  it('sizes an ArrayDeque the way the JDK grows it', () => {
    const deque = (count: number) =>
      evaluateCalculator('java-memory-layout', { count, container: 'array-deque' }).metrics[0]?.sub;
    expect(deque(16)).toBe(`${formatNumber(24 + 17 * 4 + 16 * 16)} bytes for 16 ints`);
    expect(deque(17)).toBe(`${formatNumber(24 + 36 * 4 + 17 * 16)} bytes for 17 ints`);
    expect(deque(10_000)).toBe(
      `${formatNumber(24 + 14_310 * 4 + 160_000)} bytes for ${formatNumber(10_000)} ints`,
    );
  });

  it('stops popping when the list is empty', () => {
    const [list] = evaluateCalculator('python-container-cost', {
      items: 500,
      frontPops: 5000,
      lookups: 0,
    }).metrics;
    expect(list?.value).toBe(`${formatNumber((500 * 499) / 2)} ops`);
    expect(list?.sub).toBe('Stops after 500 pops: the list is empty');
  });

  it('returns no figures for a preset it does not know', () => {
    expect(evaluateCalculator('quantum-annealer', {})).toEqual({ metrics: [], bars: [] });
  });

  it('treats blank numeric inputs as fallbacks and clamps negative heap nodes', () => {
    const res = evaluateCalculator('ds-operations', {
      elements: '',
      loadFactor: '   ',
      heapNode: '-5',
    });
    expect(res.metrics.find((entry) => entry.label.startsWith('Heap node [0]'))?.value).toBe(
      'L=1, R=2',
    );
    const clearedHeap = evaluateCalculator('ds-operations', { heapNode: '' });
    expect(
      clearedHeap.metrics.find((entry) => entry.label.startsWith('Heap node [3]')),
    ).toBeDefined();
  });

  it('clamps adversarial and extreme inputs across all presets without freezing or emitting NaN/Infinity', () => {
    const cases: readonly (readonly [string, Record<string, number | string>])[] = [
      ['complexity-budget', { logN: 1e9, opsPerSec: 0 }],
      ['complexity-budget', { logN: -50, opsPerSec: -10 }],
      ['ds-operations', { elements: 1e12, loadFactor: 0, heapNode: -5 }],
      ['ds-operations', { elements: -10, loadFactor: 150, heapNode: 1e9 }],
      ['system-capacity', { dauMillions: -5, readsPerDay: -1, writesPerDay: -1, payloadKb: -1 }],
      [
        'system-capacity',
        { dauMillions: 1e9, readsPerDay: 1e9, writesPerDay: 1e9, payloadKb: 1e9 },
      ],
      ['sla-availability', { syncHops: -5, serviceNines: 150 }],
      ['sla-availability', { syncHops: 1e9, serviceNines: -10, redundancy: 'active-active' }],
      ['go-slice-growth', { appends: 1e9, initialCap: -5 }],
      ['go-slice-growth', { appends: -5, initialCap: 1e12 }],
      ['java-memory-layout', { count: -5, container: 'array-deque' }],
      ['java-memory-layout', { count: 1e30, container: 'linked-list' }],
      ['math-calculus-plotter', { fn: 'cubic', x0: 1e30, h: 0, riemannN: 1e9 }],
      ['math-calculus-plotter', { fn: 'x2', x0: -1e30, h: -1e30, riemannN: -5 }],
      ['python-container-cost', { items: -5, frontPops: -5, lookups: -5 }],
      ['python-container-cost', { items: 1e30, frontPops: 1e30, lookups: 1e30 }],
    ];

    for (const [preset, values] of cases) {
      const result = evaluateCalculator(preset, values);
      expect(result.metrics.length).toBeGreaterThan(0);
      for (const m of result.metrics) {
        expect(m.value).not.toMatch(/NaN|Infinity/);
        expect(m.sub).not.toMatch(/NaN|Infinity/);
      }
      for (const bar of result.bars) {
        expect(Number.isFinite(bar.ratio)).toBe(true);
        expect(bar.ratio).toBeGreaterThanOrEqual(0);
        expect(bar.ratio).toBeLessThanOrEqual(1);
      }
    }

    expect(
      metric('go-slice-growth', { appends: 1e9, initialCap: -5 }, 'Final slice header'),
    ).toMatch(/^len=100000, cap=\d+$/);
    expect(
      evaluateCalculator('math-calculus-plotter', { fn: 'x2', x0: 1, h: 0.5, riemannN: 1e9 })
        .metrics[2]?.label,
    ).toContain('10,000 bars');
  });

  it('says plainly what a zero input means', () => {
    const sub = (preset: string, values: Record<string, number>, label: string) =>
      evaluateCalculator(preset, values).metrics.find((entry) => entry.label === label)?.sub;
    expect(metric('math-calculus-plotter', { x0: 1, h: 0 }, 'Secant slope Δy/Δx')).toBe('2.0001');
    const ratio = (readsPerDay: number, writesPerDay: number) =>
      sub('system-capacity', { readsPerDay, writesPerDay }, 'Avg / peak read QPS');
    expect(ratio(20, 0)).toBe('Read only');
    expect(ratio(0, 5)).toBe('Write only');
    expect(ratio(2, 10)).toBe('Read:write = 1:5');
    expect(ratio(20, 2)).toBe('Read:write = 10:1');
    expect(metric('ds-operations', { elements: 8, heapNode: 3 }, 'Heap node [3] family')).toBe(
      'L=7, R=none',
    );
  });
});
