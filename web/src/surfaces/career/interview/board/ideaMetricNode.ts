/**
 * Pure model for the metric node — one card of a metrics tree (input metrics →
 * KPIs → a north star) that doubles as an interview evidence tree (evidence
 * and score inputs → rubric criteria → a hire signal). Every setting lives in
 * `note.meta`; rolled-up values come from INCOMING links, weighted by the
 * link's signed `weight` (null counts as 1).
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { IdeaKind, IdeaLink, IdeaNote, IdeaNoteMetaPatch } from './ideaBoardDocument';

export type MetricTier = 'input' | 'kpi' | 'north-star' | 'criterion';
export type MetricAgg = 'sum' | 'avg' | 'score' | 'count' | 'manual';
export type MetricCadence = 'reading' | 'day' | 'week' | 'month' | 'round';
export type MetricTone = 'good' | 'bad' | 'neutral';
export type MetricTrend = 'up' | 'down' | 'flat';

export const METRIC_TIERS: readonly MetricTier[] = ['input', 'kpi', 'north-star', 'criterion'];
export const METRIC_AGGS: readonly MetricAgg[] = ['sum', 'avg', 'score', 'count', 'manual'];
export const METRIC_CADENCES: readonly MetricCadence[] = [
  'reading',
  'day',
  'week',
  'month',
  'round',
];

export const METRIC_TIER_LABEL: Record<MetricTier, string> = {
  input: 'Input',
  kpi: 'KPI',
  'north-star': 'North star',
  criterion: 'Criterion',
};
export const METRIC_AGG_LABEL: Record<MetricAgg, string> = {
  sum: 'Sum',
  avg: 'Average',
  score: 'Score',
  count: 'Count',
  manual: 'Manual',
};
export const METRIC_CADENCE_LABEL: Record<MetricCadence, string> = {
  reading: 'Per reading',
  day: 'Daily',
  week: 'Weekly',
  month: 'Monthly',
  round: 'Per round',
};

/** Readings kept in `meta.history` (newest last). */
export const METRIC_HISTORY_LIMIT = 24;
/** Rubric scale used when a score card has none (the scorecard rates 1–4). */
const DEFAULT_SCORE_SCALE = 4;

const ROLLUP_AGGS: ReadonlySet<MetricAgg> = new Set(['sum', 'avg', 'score']);
const EVIDENCE_KINDS: ReadonlySet<IdeaKind> = new Set(['idea', 'question']);
const PREFIX_UNITS = new Set(['$', '€', '£', '¥', '₹']);

/** Three period columns per cadence: window sizes in readings and their labels. */
const CADENCE_PERIODS: Record<MetricCadence, { size: number; label: string }[]> = {
  reading: [
    { size: 1, label: 'Latest' },
    { size: 3, label: 'Last 3' },
    { size: 6, label: 'Last 6' },
  ],
  day: [
    { size: 1, label: 'Today' },
    { size: 7, label: 'Past 7 days' },
    { size: 12, label: 'Past 12 days' },
  ],
  week: [
    { size: 1, label: 'This week' },
    { size: 4, label: 'Past 4 weeks' },
    { size: 12, label: 'Past 12 weeks' },
  ],
  month: [
    { size: 1, label: 'This month' },
    { size: 3, label: 'Past 3 months' },
    { size: 12, label: 'Past 12 months' },
  ],
  round: [
    { size: 1, label: 'This round' },
    { size: 3, label: 'Last 3 rounds' },
    { size: 6, label: 'Last 6 rounds' },
  ],
};

export interface MetricConfig {
  tier: MetricTier;
  agg: MetricAgg;
  unit: string;
  /** Manual value; rolled-up cards fall back to it when no input has a value. */
  value: number | null;
  goal: number | null;
  goalLabel: string;
  history: number[];
  /** Rubric scale (e.g. 4 for 1–4); null for plain metrics. */
  scale: number | null;
  /** Lower is better (latency, time to hire…). */
  invert: boolean;
  cadence: MetricCadence;
}

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

const round4 = (value: number) => Math.round(value * 10_000) / 10_000;

function finiteNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

const text = (raw: unknown, max: number) =>
  typeof raw === 'string' ? raw.trim().slice(0, max) : '';

/** Default rollup per tier: inputs are typed in, KPIs add up, criteria score. */
function defaultMetricAgg(tier: MetricTier): MetricAgg {
  if (tier === 'criterion') return 'score';
  return tier === 'input' ? 'manual' : 'sum';
}

/** The rollup a card of each tier gets from the catalog. */
const METRIC_TIER_AGG: Readonly<Record<MetricTier, MetricAgg>> = {
  input: 'manual',
  kpi: 'avg',
  'north-star': 'sum',
  criterion: 'score',
};

/**
 * The meta that moves a metric to `tier`. A rollup the card was given with
 * its old tier (the catalog's, or the default) follows the tier: a KPI's
 * average becomes a criterion's score. One someone chose stays; an unset one
 * already follows the tier's default.
 */
export function metricTierPatch(meta: IdeaNote['meta'], tier: MetricTier): IdeaNoteMetaPatch {
  const from = pick(meta.tier, METRIC_TIERS, 'input');
  const agg = meta.agg;
  const stock =
    from !== tier &&
    typeof agg === 'string' &&
    (agg === METRIC_TIER_AGG[from] || agg === defaultMetricAgg(from));
  return stock ? { tier, agg: METRIC_TIER_AGG[tier] } : { tier };
}

/** `meta.history` → numbers, newest last, at most {@link METRIC_HISTORY_LIMIT}. */
export function parseMetricHistory(raw: unknown): number[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(',')
    .map((part) => finiteNumber(part))
    .filter((value): value is number => value !== null)
    .slice(-METRIC_HISTORY_LIMIT);
}

/** History with `value` appended, oldest readings dropped past the limit. */
export function appendMetricHistory(history: readonly number[], value: number): string {
  return [...history, round4(value)]
    .slice(-METRIC_HISTORY_LIMIT)
    .map((point) => String(round4(point)))
    .join(',');
}

export function metricConfig(note: Pick<IdeaNote, 'meta'>): MetricConfig {
  const meta = note.meta;
  const tier = pick(meta.tier, METRIC_TIERS, 'input');
  const agg = pick(meta.agg, METRIC_AGGS, defaultMetricAgg(tier));
  const scale = finiteNumber(meta.scale);
  return {
    tier,
    agg,
    unit: text(meta.unit, 12),
    value: finiteNumber(meta.value),
    goal: finiteNumber(meta.goal),
    goalLabel: text(meta.goalLabel, 32),
    history: parseMetricHistory(meta.history),
    scale: scale !== null && scale > 0 ? scale : agg === 'score' ? DEFAULT_SCORE_SCALE : null,
    invert: meta.invert === true,
    cadence: pick(meta.cadence, METRIC_CADENCES, tier === 'criterion' ? 'round' : 'reading'),
  };
}

/** The value a card shows without the board: its manual value, else its latest reading. */
function metricStoredValue(config: MetricConfig): number | null {
  return config.value ?? config.history.at(-1) ?? null;
}

/** Fraction of the goal reached (may exceed 1); null without a usable goal. */
export function goalProgress(
  value: number | null,
  goal: number | null,
  invert = false,
): number | null {
  if (value === null || goal === null) return null;
  if (invert) {
    if (value <= goal) return 1;
    // Above a goal of zero or below there is no meaningful fraction.
    return goal > 0 ? goal / value : null;
  }
  if (goal <= 0) return null;
  return Math.max(0, value / goal);
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return (current - previous) / Math.abs(previous);
}

/** Direction of a change and whether it is good news (respects lower-is-better). */
export function deltaTone(
  delta: number | null,
  invert = false,
): { trend: MetricTrend; tone: MetricTone } {
  if (delta === null || Math.abs(delta) < 0.00005) return { trend: 'flat', tone: 'neutral' };
  const trend: MetricTrend = delta > 0 ? 'up' : 'down';
  const good = trend === 'up' ? !invert : invert;
  return { trend, tone: good ? 'good' : 'bad' };
}

export interface MetricPeriod {
  label: string;
  /** Mean of the window; null until enough readings exist. */
  value: number | null;
  /** Change vs the window before it, as a fraction (0.0087 = +0.87%). */
  delta: number | null;
}

const mean = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0) / values.length;

/** Three period columns from the reading history. */
export function metricPeriods(history: readonly number[], cadence: MetricCadence): MetricPeriod[] {
  return CADENCE_PERIODS[cadence].map(({ size, label }) => {
    if (history.length < size) return { label, value: null, delta: null };
    const current = mean(history.slice(-size));
    const before = history.slice(Math.max(0, history.length - size * 2), history.length - size);
    return {
      label,
      value: round4(current),
      delta: before.length ? percentChange(current, mean(before)) : null,
    };
  });
}

const NUMBER = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const COMPACT = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

/** 4570 → "4,570", 3.256 → "3.26", 45700 (compact) → "45.7K". */
export function formatMetricNumber(value: number | null, compact = false): string {
  if (value === null) return '—';
  const format =
    compact && Math.abs(value) >= 10_000 ? COMPACT : Math.abs(value) >= 1000 ? WHOLE : NUMBER;
  return format.format(value).replace('-', '−');
}

/** +0.87%, −12.5%, 0%, — */
export function formatMetricDelta(delta: number | null): string {
  if (delta === null) return '—';
  const pct = delta * 100;
  const size = Math.abs(pct);
  if (size < 0.005) return '0%';
  const digits = size < 10 ? 2 : size < 100 ? 1 : 0;
  return `${pct > 0 ? '+' : '−'}${size.toFixed(digits)}%`;
}

/** Currency symbols lead the number; every other unit trails it. */
export function splitMetricUnit(unit: string): { prefix: string; suffix: string } {
  return PREFIX_UNITS.has(unit) ? { prefix: unit, suffix: '' } : { prefix: '', suffix: unit };
}

/** "$4,570", "34%", "4,570 users", "3.25 / 4". */
export function formatMetricValue(
  value: number | null,
  config: Pick<MetricConfig, 'unit' | 'scale'>,
  compact = false,
): string {
  if (value === null) return '—';
  const { prefix, suffix } = splitMetricUnit(config.unit);
  const tail = suffix ? (suffix === '%' ? '%' : ` ${suffix}`) : '';
  const scale = config.scale ? ` / ${formatMetricNumber(config.scale)}` : '';
  return `${prefix}${formatMetricNumber(value, compact)}${tail}${scale}`;
}

/** SVG polyline points for a sparkline in a `width`×`height` box; '' under two points. */
export function sparklinePoints(
  values: readonly number[],
  width: number,
  height: number,
  pad = 1.5,
): string {
  if (values.length < 2) return '';
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const step = (width - pad * 2) / (values.length - 1);
  const at = (n: number) => Math.round(n * 100) / 100;
  return values
    .map((value, index) => {
      const y = span === 0 ? height / 2 : pad + (1 - (value - min) / span) * (height - pad * 2);
      return `${at(pad + index * step)},${at(y)}`;
    })
    .join(' ');
}

interface MetricEvidence {
  support: number;
  against: number;
}

export interface MetricRollup {
  /** What the card shows: rolled up, counted, typed in, or the latest reading. */
  value: number | null;
  source: 'rollup' | 'count' | 'manual' | 'reading' | 'none';
  /** Incoming metric cards that contributed a value. */
  inputs: number;
  /** Linked idea / question cards; negative weight or a "blocks" link counts against. */
  evidence: MetricEvidence;
}

interface MetricGraph {
  byId: Map<string, IdeaNote>;
  incoming: Map<string, IdeaLink[]>;
  touching: Map<string, IdeaLink[]>;
}

function metricGraph(notes: readonly IdeaNote[], links: readonly IdeaLink[]): MetricGraph {
  const byId = new Map(notes.map((note) => [note.id, note]));
  const incoming = new Map<string, IdeaLink[]>();
  const touching = new Map<string, IdeaLink[]>();
  const push = (map: Map<string, IdeaLink[]>, id: string, link: IdeaLink) => {
    const list = map.get(id);
    if (list) list.push(link);
    else map.set(id, [link]);
  };
  for (const link of links) {
    push(incoming, link.target, link);
    push(touching, link.source, link);
    if (link.target !== link.source) push(touching, link.target, link);
  }
  return { byId, incoming, touching };
}

function countEvidence(id: string, graph: MetricGraph): MetricEvidence {
  const seen = new Map<string, boolean>();
  for (const link of graph.touching.get(id) ?? []) {
    const otherId = link.source === id ? link.target : link.source;
    const other = graph.byId.get(otherId);
    if (!other || !EVIDENCE_KINDS.has(other.kind) || seen.has(otherId)) continue;
    seen.set(otherId, (link.weight ?? 1) < 0 || link.relation === 'blocks');
  }
  let against = 0;
  for (const negative of seen.values()) if (negative) against++;
  return { support: seen.size - against, against };
}

/** An input's value on a 0–1 scale for score rollups: its rubric scale, else its goal. */
function unitScore(config: MetricConfig, value: number): number | null {
  if (config.scale) {
    const share = Math.max(0, Math.min(1, value / config.scale));
    return config.invert ? 1 - share : share;
  }
  const progress = goalProgress(value, config.goal, config.invert);
  return progress === null ? null : Math.min(1, progress);
}

function evaluate(
  id: string,
  graph: MetricGraph,
  memo: Map<string, MetricRollup>,
  stack: Set<string>,
): MetricRollup {
  const cached = memo.get(id);
  if (cached) return cached;
  const note = graph.byId.get(id);
  const empty: MetricEvidence = { support: 0, against: 0 };
  if (!note || note.kind !== 'metric')
    return { value: null, source: 'none', inputs: 0, evidence: empty };
  const config = metricConfig(note);
  const evidence = countEvidence(id, graph);
  const fallback: MetricRollup = {
    value: metricStoredValue(config),
    source: config.value !== null ? 'manual' : config.history.length ? 'reading' : 'none',
    inputs: 0,
    evidence,
  };
  // A cycle (A feeds B feeds A) stops at the card's own stored value.
  if (stack.has(id)) return fallback;

  let result = fallback;
  if (config.agg === 'count') {
    result = { ...fallback, value: evidence.support, source: 'count' };
  } else if (ROLLUP_AGGS.has(config.agg)) {
    stack.add(id);
    let weighted = 0;
    let weights = 0;
    let inputs = 0;
    for (const link of graph.incoming.get(id) ?? []) {
      const source = graph.byId.get(link.source);
      const weight = link.weight ?? 1;
      if (!source || source.kind !== 'metric' || weight === 0) continue;
      const inner = evaluate(source.id, graph, memo, stack).value;
      if (inner === null) continue;
      if (config.agg === 'score') {
        const share = unitScore(metricConfig(source), inner);
        if (share === null) continue;
        weighted += Math.abs(weight) * (weight < 0 ? 1 - share : share);
      } else {
        weighted += weight * inner;
      }
      weights += Math.abs(weight);
      inputs++;
    }
    stack.delete(id);
    if (inputs > 0) {
      const scale = config.scale ?? DEFAULT_SCORE_SCALE;
      const value =
        config.agg === 'sum'
          ? weighted
          : config.agg === 'avg'
            ? weighted / weights
            : (weighted / weights) * scale;
      result = { value: round4(value), source: 'rollup', inputs, evidence };
    }
  }
  memo.set(id, result);
  return result;
}

interface MetricSnapshot {
  notes: readonly IdeaNote[];
  links: readonly IdeaLink[];
  graph: MetricGraph;
  results: Map<string, MetricRollup>;
}
interface MetricCache {
  snapshot: MetricSnapshot | null;
  snapshots: WeakMap<readonly IdeaNote[], MetricSnapshot>;
  sharedOnly: WeakMap<readonly IdeaNote[], readonly IdeaNote[]>;
  lastBoard: readonly IdeaNote[] | null;
}
const METRIC_ROLLUP_TOKEN = createRuntimeToken<MetricCache>('career/idea-metric-cache');
function metricCacheOf(runtime: AppRuntime): MetricCache {
  return runtime.get(METRIC_ROLLUP_TOKEN, (rt) => {
    const cache: MetricCache = {
      snapshot: null,
      snapshots: new WeakMap(),
      sharedOnly: new WeakMap(),
      lastBoard: null,
    };
    rt.onAccountReset(() => {
      cache.snapshot = null;
      cache.lastBoard = null;
    });
    return cache;
  });
}

/**
 * The cards a metric may total. A shared metric reads shared cards only: a
 * viewer's private or host-only inputs never reach a value everyone sees, logs
 * as a reading or shares into the session notes. A private metric reads all.
 */
export function metricInputs(
  note: Pick<IdeaNote, 'visibility'>,
  notes: readonly IdeaNote[],
  runtime?: AppRuntime,
): readonly IdeaNote[] {
  const cache = runtime ? metricCacheOf(runtime) : null;
  if (cache) cache.lastBoard = notes;
  if (note.visibility) return notes;
  if (!cache) {
    return notes.some((item) => item.visibility) ? notes.filter((item) => !item.visibility) : notes;
  }
  let shared = cache.sharedOnly.get(notes);
  if (!shared) {
    shared = notes.some((item) => item.visibility)
      ? notes.filter((item) => !item.visibility)
      : notes;
    cache.sharedOnly.set(notes, shared);
  }
  return shared;
}

/** The card's live value from the board: recursive through input chains, cycle-safe. */
export function rollupMetric(
  id: string,
  notes: readonly IdeaNote[],
  links: readonly IdeaLink[],
  runtime?: AppRuntime,
): MetricRollup {
  if (!runtime) {
    const graph = metricGraph(notes, links);
    return evaluate(id, graph, new Map(), new Set());
  }
  const cache = metricCacheOf(runtime);
  if (!cache.snapshot || cache.snapshot.notes !== notes || cache.snapshot.links !== links) {
    const known = cache.snapshots.get(notes);
    cache.snapshot =
      known && known.links === links
        ? known
        : { notes, links, graph: metricGraph(notes, links), results: new Map() };
    cache.snapshots.set(notes, cache.snapshot);
  }
  const cached = cache.snapshot.results.get(id);
  if (cached) return cached;
  // A fresh memo per card: inside a cycle the value depends on where the walk starts.
  const result = evaluate(id, cache.snapshot.graph, new Map(), new Set());
  cache.snapshot.results.set(id, result);
  return result;
}

/**
 * The rolled-up value the board last showed for this very note, for exports and
 * search (which see only the note). Undefined once the note has changed since.
 */
export function lastMetricRollup(
  note: Pick<IdeaNote, 'id' | 'visibility'>,
  runtime?: AppRuntime,
  notes?: readonly IdeaNote[],
  links?: readonly IdeaLink[],
): MetricRollup | undefined {
  if (notes && links)
    return rollupMetric(note.id, metricInputs(note, notes, runtime), links, runtime);
  if (!runtime) return undefined;
  const cache = metricCacheOf(runtime);
  if (!cache.lastBoard) return undefined;
  const known = cache.snapshots.get(metricInputs(note, cache.lastBoard, runtime));
  if (!known || known.graph.byId.get(note.id) !== note) return undefined;
  return rollupMetric(note.id, known.notes, known.links, runtime);
}

/** "Rolled up from 3 inputs · 2 evidence · 1 against" — empty when there is nothing to say. */
export function rollupLine(rollup: MetricRollup, config: Pick<MetricConfig, 'agg'>): string {
  const parts: string[] = [];
  if (rollup.source === 'rollup') {
    parts.push(`Rolled up from ${rollup.inputs} ${rollup.inputs === 1 ? 'input' : 'inputs'}`);
  } else if (ROLLUP_AGGS.has(config.agg)) {
    parts.push('No inputs yet');
  }
  const { support, against } = rollup.evidence;
  if (support || against) {
    parts.push(`${support} evidence`);
    if (against) parts.push(`${against} against`);
  }
  return parts.join(' · ');
}

/** The tier a new input card gets under this one. */
export function inputTierFor(tier: MetricTier): MetricTier {
  return tier === 'north-star' ? 'kpi' : 'input';
}

/** The tier this card rolls up into; null at the top of the tree. */
export function parentTierFor(tier: MetricTier): MetricTier | null {
  if (tier === 'north-star') return null;
  return tier === 'input' ? 'kpi' : 'north-star';
}

/** "Goal · 50,000 for 2023 · 34% complete" (or without the percentage when unknown). */
export function goalLine(config: MetricConfig, value: number | null): string {
  if (config.goal === null) return '';
  const target = `${config.invert ? '≤ ' : ''}${formatMetricValue(config.goal, { ...config, scale: null })}`;
  const progress = goalProgress(value, config.goal, config.invert);
  return [
    'Goal',
    config.goalLabel ? `${target} ${config.goalLabel}` : target,
    progress === null ? '' : `${Math.round(progress * 100)}% complete`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** One line for search, export, Session Notes and the clipboard. */
export function metricSummary(
  note: Pick<IdeaNote, 'meta' | 'title'>,
  rollup?: MetricRollup,
): string {
  const config = metricConfig(note);
  const value = rollup ? rollup.value : metricStoredValue(config);
  const head = `${METRIC_TIER_LABEL[config.tier]} · ${METRIC_AGG_LABEL[config.agg]}`;
  const evidence = rollup ? rollup.evidence.support + rollup.evidence.against : 0;
  return [
    head,
    formatMetricValue(value, config),
    goalLine(config, value),
    rollup?.source === 'rollup' ? `${rollup.inputs} inputs` : '',
    evidence ? `${evidence} evidence` : '',
    config.history.length
      ? `${config.history.length} ${config.history.length === 1 ? 'reading' : 'readings'}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
