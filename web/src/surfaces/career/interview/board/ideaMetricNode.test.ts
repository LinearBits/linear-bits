import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { IdeaKind, IdeaLink, IdeaNote } from './ideaBoardDocument';
import {
  METRIC_HISTORY_LIMIT,
  appendMetricHistory,
  deltaTone,
  formatMetricDelta,
  formatMetricNumber,
  formatMetricValue,
  goalLine,
  goalProgress,
  inputTierFor,
  lastMetricRollup,
  metricConfig,
  metricInputs,
  metricPeriods,
  metricSummary,
  parentTierFor,
  parseMetricHistory,
  rollupLine,
  rollupMetric,
  sparklinePoints,
} from './ideaMetricNode';

function note(
  id: string,
  meta: IdeaNote['meta'] = {},
  kind: IdeaKind = 'metric',
  title = id,
): IdeaNote {
  return {
    id,
    title,
    body: '',
    blocksJson: '',
    rich: '',
    color: 'sky',
    kind,
    status: 'open',
    assignee: '',
    tags: [],
    priority: false,
    votes: [],
    referenceId: '',
    palaceId: '',
    language: '',
    shape: 'card',
    meta,
    media: '',
    strokes: [],
    x: 0,
    y: 0,
    sectionId: null,
    author: 'me',
    createdAt: 0,
  };
}

function link(
  source: string,
  target: string,
  weight: number | null = null,
  relation: IdeaLink['relation'] = 'none',
): IdeaLink {
  return {
    id: `${source}->${target}`,
    source,
    target,
    label: '',
    path: 'bezier',
    color: 'accent',
    dash: 'solid',
    marker: 'end',
    animated: false,
    weight,
    relation,
  };
}

describe('metricConfig', () => {
  it('defaults a bare card to a manual input metric', () => {
    expect(metricConfig(note('m'))).toEqual({
      tier: 'input',
      agg: 'manual',
      unit: '',
      value: null,
      goal: null,
      goalLabel: '',
      history: [],
      scale: null,
      invert: false,
      cadence: 'reading',
    });
  });

  it('gives criteria a 1–4 score and per-round periods, and ignores junk', () => {
    const config = metricConfig(
      note('c', { tier: 'criterion', value: 'abc', goal: '3', invert: 'yes', agg: 'median' }),
    );
    expect(config).toMatchObject({
      tier: 'criterion',
      agg: 'score',
      scale: 4,
      cadence: 'round',
      value: null,
      goal: 3,
      invert: false,
    });
    expect(metricConfig(note('k', { tier: 'kpi' })).agg).toBe('sum');
    expect(metricConfig(note('s', { agg: 'avg', scale: -2 })).scale).toBeNull();
  });

  it('parses and appends a capped, newest-last history', () => {
    expect(parseMetricHistory('1, 2,x,,3.5')).toEqual([1, 2, 3.5]);
    expect(parseMetricHistory(42)).toEqual([]);
    const full = Array.from({ length: METRIC_HISTORY_LIMIT }, (_, index) => index);
    const next = appendMetricHistory(full, 99.123456);
    const parsed = parseMetricHistory(next);
    expect(parsed).toHaveLength(METRIC_HISTORY_LIMIT);
    expect(parsed[0]).toBe(1);
    expect(parsed.at(-1)).toBe(99.1235);
    expect(appendMetricHistory([], 7)).toBe('7');
  });
});

describe('periods, deltas and goals', () => {
  it('derives three period columns with deltas against the window before', () => {
    const periods = metricPeriods([1, 2, 3, 4, 5, 6], 'reading');
    expect(periods.map((period) => period.label)).toEqual(['Latest', 'Last 3', 'Last 6']);
    expect(periods[0]).toMatchObject({ value: 6 });
    expect(periods[0]!.delta).toBeCloseTo(0.2);
    expect(periods[1]).toMatchObject({ value: 5 });
    expect(periods[1]!.delta).toBeCloseTo(1.5);
    expect(periods[2]).toEqual({ label: 'Last 6', value: 3.5, delta: null });
    expect(metricPeriods([5], 'week').map((period) => period.value)).toEqual([5, null, null]);
    expect(metricPeriods([], 'day')[1]!.label).toBe('Past 7 days');
  });

  it('colours deltas as good or bad, flipped when lower is better', () => {
    expect(deltaTone(0.05)).toEqual({ trend: 'up', tone: 'good' });
    expect(deltaTone(-0.05)).toEqual({ trend: 'down', tone: 'bad' });
    expect(deltaTone(0.05, true)).toEqual({ trend: 'up', tone: 'bad' });
    expect(deltaTone(-0.05, true)).toEqual({ trend: 'down', tone: 'good' });
    expect(deltaTone(null)).toEqual({ trend: 'flat', tone: 'neutral' });
    expect(deltaTone(0)).toEqual({ trend: 'flat', tone: 'neutral' });
  });

  it('measures goal progress, including lower-is-better goals', () => {
    expect(goalProgress(17_000, 50_000)).toBeCloseTo(0.34);
    expect(goalProgress(60, 50)).toBeCloseTo(1.2);
    expect(goalProgress(45, 30, true)).toBeCloseTo(2 / 3);
    expect(goalProgress(20, 30, true)).toBe(1);
    // Lower is better with a goal at or below zero: met only at or under it.
    expect(goalProgress(-1, -5, true)).toBeNull();
    expect(goalProgress(-8, -5, true)).toBe(1);
    expect(goalProgress(3, 0, true)).toBeNull();
    expect(goalProgress(0, 0, true)).toBe(1);
    expect(goalProgress(5, 0)).toBeNull();
    expect(goalProgress(null, 10)).toBeNull();
  });

  it('writes the goal line like a metrics tree', () => {
    const config = metricConfig(note('m', { goal: 50_000, goalLabel: 'for 2023', unit: 'users' }));
    expect(goalLine(config, 17_000)).toBe('Goal · 50,000 users for 2023 · 34% complete');
    expect(goalLine(metricConfig(note('t', { goal: 30, invert: true })), null)).toBe('Goal · ≤ 30');
    expect(goalLine(metricConfig(note('n')), 5)).toBe('');
  });
});

describe('formatting', () => {
  it('formats figures, deltas and units', () => {
    expect(formatMetricNumber(4570)).toBe('4,570');
    expect(formatMetricNumber(3.256)).toBe('3.26');
    expect(formatMetricNumber(-12)).toBe('−12');
    expect(formatMetricNumber(45_700, true)).toBe('45.7K');
    expect(formatMetricNumber(null)).toBe('—');
    expect(formatMetricDelta(0.0087)).toBe('+0.87%');
    expect(formatMetricDelta(-0.125)).toBe('−12.5%');
    expect(formatMetricDelta(2.5)).toBe('+250%');
    expect(formatMetricDelta(0)).toBe('0%');
    expect(formatMetricDelta(null)).toBe('—');
    expect(formatMetricValue(4570, { unit: '$', scale: null })).toBe('$4,570');
    expect(formatMetricValue(34, { unit: '%', scale: null })).toBe('34%');
    expect(formatMetricValue(4570, { unit: 'users', scale: null })).toBe('4,570 users');
    expect(formatMetricValue(3.25, { unit: '', scale: 4 })).toBe('3.25 / 4');
  });

  it('draws a sparkline that fills its box', () => {
    expect(sparklinePoints([0, 10], 20, 10, 0)).toBe('0,10 20,0');
    expect(sparklinePoints([3, 3, 3], 20, 10, 0)).toBe('0,5 10,5 20,5');
    expect(sparklinePoints([1], 20, 10)).toBe('');
  });
});

describe('rollupMetric', () => {
  it('totals a shared metric from shared cards only; a private metric reads all', () => {
    const notes = [
      note('kpi', { tier: 'kpi', agg: 'sum' }),
      note('mine', { tier: 'kpi', agg: 'sum' }),
      note('a', { value: 10 }),
      { ...note('secret', { value: 90 }), visibility: 'private' as const },
    ];
    const links = [
      link('a', 'kpi'),
      link('secret', 'kpi'),
      link('a', 'mine'),
      link('secret', 'mine'),
    ];
    const shared = notes[0]!;
    const priv = { ...notes[1]!, visibility: 'private' as const };
    const board = [shared, priv, notes[2]!, notes[3]!];
    const runtime = createTestRuntime();
    expect(rollupMetric('kpi', metricInputs(shared, board, runtime), links, runtime).value).toBe(
      10,
    );
    expect(rollupMetric('mine', metricInputs(priv, board, runtime), links, runtime).value).toBe(
      100,
    );
    // The shared view of one board is one list, so the graph is built once for it.
    expect(metricInputs(shared, board, runtime)).toBe(metricInputs(shared, board, runtime));
    const allShared = [shared, notes[2]!];
    expect(metricInputs(shared, allShared, runtime)).toBe(allShared);
  });

  it('summarises a shared metric from shared cards even right after a private one rolled up', () => {
    const runtime = createTestRuntime();
    const shared = note('kpi', { tier: 'kpi', agg: 'sum' });
    const priv = { ...note('mine', { tier: 'kpi', agg: 'sum' }), visibility: 'private' as const };
    const board = [
      shared,
      priv,
      note('a', { value: 10 }),
      { ...note('secret', { value: 90 }), visibility: 'private' as const },
    ];
    const links = [link('a', 'kpi'), link('secret', 'kpi'), link('secret', 'mine')];
    rollupMetric('kpi', metricInputs(shared, board, runtime), links, runtime);
    rollupMetric('mine', metricInputs(priv, board, runtime), links, runtime);
    expect(lastMetricRollup(shared, runtime)?.value).toBe(10);
    expect(lastMetricRollup(priv, runtime)?.value).toBe(90);
  });

  it('sums incoming metric cards by link weight (null counts as 1)', () => {
    const notes = [
      note('kpi', { tier: 'kpi', agg: 'sum' }),
      note('a', { value: 10 }),
      note('b', { value: 5 }),
      note('c', { value: 4 }),
      note('zero', { value: 1000 }),
      note('out', { value: 999 }),
    ];
    const links = [
      link('a', 'kpi', 1),
      link('b', 'kpi'),
      link('c', 'kpi', -0.5),
      link('zero', 'kpi', 0),
      link('kpi', 'out'),
    ];
    expect(rollupMetric('kpi', notes, links)).toEqual({
      value: 13,
      source: 'rollup',
      inputs: 3,
      evidence: { support: 0, against: 0 },
    });
  });

  it('averages with weights and recurses through input chains', () => {
    const notes = [
      note('star', { tier: 'north-star', agg: 'avg' }),
      note('k1', { tier: 'kpi', agg: 'sum' }),
      note('i1', { value: 6 }),
      note('i2', { history: '1,2,4' }),
      note('k2', { tier: 'kpi', value: 20, agg: 'manual' }),
    ];
    const links = [
      link('i1', 'k1'),
      link('i2', 'k1'),
      link('k1', 'star', 1),
      link('k2', 'star', 0.5),
    ];
    const k1 = rollupMetric('k1', notes, links);
    expect(k1.value).toBe(10);
    expect(rollupMetric('star', notes, links).value).toBeCloseTo((10 + 10) / 1.5);
  });

  it('scores criteria on their scale, normalising inputs by scale or goal', () => {
    const notes = [
      note('hire', { tier: 'north-star', agg: 'score', scale: 4 }),
      note('ps', { tier: 'criterion', value: 4 }),
      note('comm', { tier: 'criterion', value: 2 }),
      note('speed', { goal: 10, value: 5 }),
      note('raw', { value: 99 }),
    ];
    const links = [
      link('ps', 'hire'),
      link('comm', 'hire'),
      link('speed', 'hire'),
      link('raw', 'hire'),
    ];
    // (1 + 0.5 + 0.5) / 3 × 4; "raw" has no scale or goal so it cannot be normalised.
    const result = rollupMetric('hire', notes, links);
    expect(result.value).toBeCloseTo(2.6667, 3);
    expect(result.inputs).toBe(3);
    // A negative link counts the inverse share.
    expect(rollupMetric('hire', notes, [link('ps', 'hire', -1)]).value).toBe(0);
  });

  it('counts evidence on either side, with "blocks" or negative links against', () => {
    const notes = [
      note('crit', { tier: 'criterion', agg: 'count' }),
      note('e1', {}, 'idea'),
      note('e2', {}, 'question'),
      note('e3', {}, 'idea'),
      note('e4', {}, 'idea'),
      note('code', {}, 'code'),
    ];
    const links = [
      link('e1', 'crit'),
      link('crit', 'e2'),
      link('e3', 'crit', null, 'blocks'),
      link('e4', 'crit', -0.4),
      link('code', 'crit'),
      link('crit', 'e1'),
    ];
    expect(rollupMetric('crit', notes, links)).toMatchObject({
      value: 2,
      source: 'count',
      evidence: { support: 2, against: 2 },
    });
  });

  it('falls back to the manual value or latest reading, and survives cycles', () => {
    const notes = [
      note('a', { tier: 'kpi', agg: 'sum', value: 3 }),
      note('b', { tier: 'kpi', agg: 'sum', history: '1,8' }),
      note('lonely', { tier: 'kpi', agg: 'avg' }),
    ];
    const cycle = [link('a', 'b'), link('b', 'a')];
    expect(rollupMetric('a', notes, cycle).value).toBe(3);
    expect(rollupMetric('b', notes, cycle).value).toBe(8);
    expect(rollupMetric('lonely', notes, [])).toMatchObject({ value: null, source: 'none' });
    expect(rollupMetric('b', notes, [])).toMatchObject({ value: 8, source: 'reading' });
    expect(rollupMetric('missing', notes, []).value).toBeNull();
  });

  it('describes where the value came from', () => {
    const config = metricConfig(note('k', { tier: 'kpi' }));
    expect(
      rollupLine(
        { value: 1, source: 'rollup', inputs: 1, evidence: { support: 2, against: 1 } },
        config,
      ),
    ).toBe('Rolled up from 1 input · 2 evidence · 1 against');
    expect(
      rollupLine(
        { value: 1, source: 'manual', inputs: 0, evidence: { support: 0, against: 0 } },
        config,
      ),
    ).toBe('No inputs yet');
    expect(
      rollupLine(
        { value: 1, source: 'manual', inputs: 0, evidence: { support: 0, against: 0 } },
        metricConfig(note('m')),
      ),
    ).toBe('');
  });
});

describe('tree helpers', () => {
  it('walks tiers up and down the tree', () => {
    expect(inputTierFor('north-star')).toBe('kpi');
    expect(inputTierFor('kpi')).toBe('input');
    expect(inputTierFor('criterion')).toBe('input');
    expect(parentTierFor('input')).toBe('kpi');
    expect(parentTierFor('kpi')).toBe('north-star');
    expect(parentTierFor('criterion')).toBe('north-star');
    expect(parentTierFor('north-star')).toBeNull();
  });

  it('summarises a card for export with and without the board', () => {
    const card = note('m', {
      tier: 'kpi',
      agg: 'sum',
      value: 17_000,
      unit: 'users',
      goal: 50_000,
      history: '1,2',
    });
    expect(metricSummary(card)).toBe(
      'KPI · Sum · 17,000 users · Goal · 50,000 users · 34% complete · 2 readings',
    );
    expect(
      metricSummary(card, {
        value: 25_000,
        source: 'rollup',
        inputs: 2,
        evidence: { support: 1, against: 0 },
      }),
    ).toBe(
      'KPI · Sum · 25,000 users · Goal · 50,000 users · 50% complete · 2 inputs · 1 evidence · 2 readings',
    );
  });
});
