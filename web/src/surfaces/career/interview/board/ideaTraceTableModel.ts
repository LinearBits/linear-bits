import { hasOwn } from '@/lib/runtime/hasOwn';
import { ideaRowFlagKey, type IdeaNote } from './ideaBoardDocument';
import { readJsonListSafe } from './ideaAlgorithmKit';

export interface TraceRow {
  id: string;
  line: number;
  vars: string;
  condition: string;
  result: string;
  /** The id is the row's own (stored), not a stand-in for an old id-less row. */
  stored?: boolean;
}

export const TRACE_MAX_ROWS = 40;

const row = (id: string, line: number, vars: string, condition: string, result: string) => ({
  id,
  line,
  vars,
  condition,
  result,
});

export const PRESET_TRACES: Record<string, { title: string; short: string; rows: TraceRow[] }> = {
  'three-sum': {
    title: '3Sum Two Pointers',
    short: '3Sum',
    rows: [
      row(
        'p1',
        4,
        'i=0, L=1, R=5 (nums=[-4, -1, -1, 0, 1, 2])',
        'sum = -4 + -1 + 2 = -3 < 0',
        'Advance L (L=2)',
      ),
      row('p2', 6, 'i=0, L=2, R=5', 'sum = -4 + -1 + 2 = -3 < 0', 'Advance L (L=3)'),
      row('p3', 6, 'i=0, L=3, R=5', 'sum = -4 + 0 + 2 = -2 < 0', 'Advance L (L=4)'),
      row(
        'p4',
        8,
        'i=1, L=2, R=5 (nums[1]=-1)',
        'sum = -1 + -1 + 2 = 0 == Target',
        'Triplet found: [-1, -1, 2]!',
      ),
      row(
        'p5',
        10,
        'i=1, L=3, R=4',
        'sum = -1 + 0 + 1 = 0 == Target',
        'Triplet found: [-1, 0, 1]!',
      ),
    ],
  },
  'binary-search': {
    title: 'Binary Search (Target=7)',
    short: 'Binary',
    rows: [
      row(
        'p1',
        3,
        'low=0, high=6, mid=3 (nums[3]=5)',
        '5 < 7 (target in right half)',
        'low = mid + 1 = 4',
      ),
      row(
        'p2',
        5,
        'low=4, high=6, mid=5 (nums[5]=8)',
        '8 > 7 (target in left half)',
        'high = mid - 1 = 4',
      ),
      row('p3', 7, 'low=4, high=4, mid=4 (nums[4]=7)', '7 == 7 (Match!)', 'Return index 4'),
    ],
  },
  kadane: {
    title: "Kadane's Algorithm",
    short: 'Kadane',
    rows: [
      row(
        'p1',
        3,
        'num=-2, current_max=-2, global_max=-2',
        'Start loop',
        'Initialize with nums[0]',
      ),
      row('p2', 4, 'num=1, current_max=max(1, -2+1)=1', '1 > -1', 'global_max = 1'),
      row('p3', 4, 'num=-3, current_max=max(-3, 1-3)=-2', '-2 < 1', 'global_max stays 1'),
      row('p4', 5, 'num=4, current_max=max(4, -2+4)=4', '4 > 1', 'global_max = 4'),
    ],
  },
};

export const TRACE_PRESET_OPTIONS = Object.entries(PRESET_TRACES).map(([value, preset]) => ({
  value,
  label: preset.short,
}));

/** A preset by a key peers write: own keys only, never `constructor` or `__proto__`. */
export const tracePresetFor = (key: string) =>
  hasOwn(PRESET_TRACES, key) ? PRESET_TRACES[key] : undefined;

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export function readTracePreset(note: IdeaNote): string {
  const preset = note.meta.tracePreset;
  return typeof preset === 'string' && preset ? preset : 'three-sum';
}

/** A step's own edit (`row-<id>`), when there is a valid one. */
export function traceRowEdit(note: IdeaNote, id: string): Record<string, unknown> | null {
  const key = ideaRowFlagKey(id);
  const raw = key ? note.meta[key] : undefined;
  if (typeof raw !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * The card's rows; older boards stored `step`/`passed` and no ids. Ids come
 * back unique (a peer's duplicates, or an `r1` fallback beside a real `r1`),
 * so an edit or delete hits one row and React keys never clash.
 */
export function readTraceRows(note: IdeaNote): TraceRow[] {
  const fallback = tracePresetFor(readTracePreset(note))?.rows ?? PRESET_TRACES['three-sum']!.rows;
  const raw = readJsonListSafe<Record<string, unknown>>(
    note.meta.traceRows,
    fallback as unknown as Record<string, unknown>[],
    (item) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : null,
  );
  const taken = new Set<string>();
  return raw.slice(0, TRACE_MAX_ROWS).map((item, index) => {
    const own = typeof item.id === 'string' && item.id ? item.id : '';
    const base = own || `r${index}`;
    let id = base;
    for (let copy = 2; taken.has(id); copy++) id = `${base}-${copy}`;
    taken.add(id);
    const stored = !!own && id === own;
    const edit = stored ? traceRowEdit(note, id) : null;
    const source = edit ?? item;
    return {
      id,
      line: typeof source.line === 'number' && Number.isFinite(source.line) ? source.line : 1,
      vars: text(source.vars),
      condition: text(source.condition),
      result: text(source.result),
      stored,
    };
  });
}

/** A step as its own key holds it (no id, no bookkeeping). */
export const traceRowJson = (item: TraceRow) =>
  JSON.stringify({
    line: item.line,
    vars: item.vars,
    condition: item.condition,
    result: item.result,
  });

/** Clears the step keys of `rows` (they go with their rows, or a new trace). */
export function clearedTraceSteps(rows: readonly TraceRow[]): Record<string, null> {
  const patch: Record<string, null> = {};
  for (const item of rows) {
    const key = item.stored ? ideaRowFlagKey(item.id) : null;
    if (key) patch[key] = null;
  }
  return patch;
}

const markdownCell = (value: unknown) => {
  const str = typeof value === 'string' ? value : String(value ?? '');
  return str.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
};

/** The trace as a Markdown table, for a doc, a PR or a chat. */
export function traceMarkdown(note: IdeaNote): string {
  return [
    '| # | Line | Variables | Condition | Action |',
    '| --- | --- | --- | --- | --- |',
    ...readTraceRows(note).map(
      (item, index) =>
        `| ${index + 1} | L${item.line} | ${[item.vars, item.condition, item.result]
          .map(markdownCell)
          .join(' | ')} |`,
    ),
  ].join('\n');
}
