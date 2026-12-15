import { arcadeLesson, arcadeLevelId, type ProblemArcadeSpec } from './arcadeSpec';
import type { DesignLabLevel, DesignLabStep } from './designLabLevels';
import {
  rangeModuleTrace,
  read4Trace,
  rleIteratorTrace,
  stockPriceTrace,
  tinyUrlTrace,
  versionSnapshotTrace,
  type RangeOp,
  type StockOp,
  type TinyOp,
  type VersionOp,
} from './designLabStorageTraces';

function levels<T>(
  spec: ProblemArcadeSpec,
  cases: readonly { title: string; input: T }[],
  trace: (input: T) => { steps: DesignLabStep[]; result: unknown },
  mechanic: string,
  objective: string,
): DesignLabLevel[] {
  return cases.map(({ title, input }, index) => {
    const { steps, result } = trace(input);
    return {
      id: arcadeLevelId(index),
      title,
      objective,
      lesson: arcadeLesson(spec, index, mechanic),
      steps,
      par: steps.length,
      result: JSON.stringify(result),
    };
  });
}

const range = (kind: RangeOp['kind'], left: number, right: number): RangeOp => ({
  kind,
  left,
  right,
});
const RANGE_CASES: readonly { title: string; input: readonly RangeOp[] }[] = [
  {
    title: 'The published range sequence',
    input: [
      range('add', 10, 20),
      range('add', 15, 25),
      range('query', 12, 18),
      range('remove', 14, 16),
    ],
  },
  {
    title: 'Touching additions merge',
    input: [range('add', 1, 3), range('add', 3, 5), range('query', 1, 5)],
  },
  {
    title: 'Removal splits coverage',
    input: [range('add', 0, 10), range('remove', 4, 6), range('query', 2, 8), range('query', 6, 9)],
  },
  {
    title: 'A gap defeats a query',
    input: [
      range('add', 0, 2),
      range('add', 4, 6),
      range('query', 1, 5),
      range('add', 2, 4),
      range('query', 1, 5),
    ],
  },
  {
    title: 'Preserve outer fragments',
    input: [
      range('add', 5, 15),
      range('remove', 7, 12),
      range('query', 5, 7),
      range('query', 12, 15),
      range('query', 6, 13),
    ],
  },
];

const READ_CASES = [
  { title: 'The published three reads', input: { chunks: ['abc'], reads: [1, 3, 1] } },
  { title: 'Carry a full read4 block', input: { chunks: ['abcd'], reads: [1, 2, 2] } },
  { title: 'Cross a read4 boundary', input: { chunks: ['abcdefgh'], reads: [3, 3, 3] } },
  { title: 'Several small callers', input: { chunks: ['abcdef'], reads: [1, 1, 1, 1, 2] } },
  { title: 'Ask beyond end of file', input: { chunks: ['xy'], reads: [4, 1, 2] } },
] as const;

const RLE_CASES = [
  { title: 'The published encoded stream', input: { encoding: [3, 0, 2, 2, 1, 1], calls: [4, 2] } },
  { title: 'Finish exactly on a run', input: { encoding: [2, 5, 3, 7], calls: [2, 2, 1] } },
  { title: 'Skip zero-count runs', input: { encoding: [0, 3, 2, 4, 1, 6], calls: [1, 2, 1] } },
  { title: 'Exhaust the iterator', input: { encoding: [1, 8, 1, 9], calls: [1, 2, 1] } },
  {
    title: 'Consume across several runs',
    input: { encoding: [2, 1, 2, 2, 2, 3], calls: [3, 2, 1] },
  },
] as const;

const STOCK_CASES: readonly { title: string; input: readonly StockOp[] }[] = [
  {
    title: 'The published price tape',
    input: [
      { kind: 'update', timestamp: 1, price: 10 },
      { kind: 'update', timestamp: 2, price: 5 },
      { kind: 'maximum' },
      { kind: 'minimum' },
      { kind: 'current' },
    ],
  },
  {
    title: 'Correct an old maximum',
    input: [
      { kind: 'update', timestamp: 1, price: 10 },
      { kind: 'update', timestamp: 2, price: 5 },
      { kind: 'update', timestamp: 1, price: 3 },
      { kind: 'maximum' },
      { kind: 'minimum' },
    ],
  },
  {
    title: 'Correct the latest timestamp',
    input: [
      { kind: 'update', timestamp: 1, price: 7 },
      { kind: 'update', timestamp: 3, price: 4 },
      { kind: 'update', timestamp: 3, price: 9 },
      { kind: 'current' },
      { kind: 'maximum' },
    ],
  },
  {
    title: 'Older update cannot become current',
    input: [
      { kind: 'update', timestamp: 5, price: 8 },
      { kind: 'update', timestamp: 2, price: 1 },
      { kind: 'current' },
      { kind: 'minimum' },
      { kind: 'maximum' },
    ],
  },
  {
    title: 'Clean stale minimum and maximum',
    input: [
      { kind: 'update', timestamp: 1, price: 2 },
      { kind: 'update', timestamp: 2, price: 9 },
      { kind: 'update', timestamp: 1, price: 11 },
      { kind: 'update', timestamp: 2, price: 3 },
      { kind: 'minimum' },
      { kind: 'maximum' },
      { kind: 'current' },
    ],
  },
];

const encode = (url: string): TinyOp => ({ kind: 'encode', url });
const decode = (code: string): TinyOp => ({ kind: 'decode', code });
const TINY_CASES: readonly { title: string; input: readonly TinyOp[] }[] = [
  {
    title: 'The published two short links',
    input: [encode('https://example.com/a'), encode('https://example.com/b'), decode('1')],
  },
  {
    title: 'Reuse a long URL',
    input: [
      encode('https://docs.example/guide'),
      encode('https://docs.example/guide'),
      decode('1'),
    ],
  },
  {
    title: 'Decode two different codes',
    input: [encode('https://a.example'), encode('https://b.example'), decode('2'), decode('1')],
  },
  {
    title: 'Unknown code stays unknown',
    input: [encode('https://a.example'), decode('9'), decode('1')],
  },
  {
    title: 'Allocate after reuse',
    input: [
      encode('https://a.example'),
      encode('https://b.example'),
      encode('https://a.example'),
      encode('https://c.example'),
      decode('3'),
    ],
  },
];

const set = (key: string, value: number): VersionOp => ({ kind: 'set', key, value });
const get = (key: string, version: number): VersionOp => ({ kind: 'get', key, version });
const currentVersion = (): VersionOp => ({ kind: 'currentVersion' });
const VERSION_CASES: readonly { title: string; input: readonly VersionOp[] }[] = [
  {
    title: 'The published empty snapshots',
    input: [set('a', 1), set('b', 2), get('a', 0), get('b', 1)],
  },
  {
    title: 'Old value survives an overwrite',
    input: [set('a', 1), set('a', 3), get('a', 1), get('a', 2)],
  },
  {
    title: 'Independent keys through versions',
    input: [set('a', 4), set('b', 7), get('a', 2), get('b', 1)],
  },
  { title: 'Zero can be present', input: [set('x', 0), get('x', 0), get('x', 1)] },
  {
    title: 'Several immutable histories',
    input: [
      set('a', 1),
      set('b', 2),
      currentVersion(),
      set('a', 5),
      get('a', 1),
      get('b', 2),
      get('a', 3),
      get('x', 9),
      currentVersion(),
    ],
  },
];

export function buildDesignLabStorageLevels(spec: ProblemArcadeSpec): DesignLabLevel[] | null {
  switch (spec.pluginId) {
    case 'prep-design-range-module':
      return levels(
        spec,
        RANGE_CASES,
        (ops) => {
          const { steps, results } = rangeModuleTrace(ops);
          return { steps, result: results };
        },
        'Maintain sorted disjoint half-open covered ranges; add merges, query checks full containment, and remove may split.',
        'Update interval coverage and answer range queries.',
      );
    case 'prep-design-read-n-characters-given-read4-ii-call-multiple-times':
      return levels<{ chunks: readonly string[]; reads: readonly number[] }>(
        spec,
        READ_CASES,
        ({ chunks, reads }) => {
          const { steps, results } = read4Trace(chunks, reads);
          return { steps, result: results };
        },
        'Read at most four source characters into a persistent buffer, copy only what this caller needs, and retain leftovers.',
        'Fulfill consecutive read calls through one shared read4 buffer.',
      );
    case 'prep-design-rle-iterator':
      return levels<{ encoding: readonly number[]; calls: readonly number[] }>(
        spec,
        RLE_CASES,
        ({ encoding, calls }) => {
          const { steps, results } = rleIteratorTrace(encoding, calls);
          return { steps, result: results };
        },
        'Consume count-value pairs across calls; return the value of the final item consumed or −1 after exhaustion.',
        'Advance the encoded iterator through each next call.',
      );
    case 'prep-design-stock-price-fluctuation':
      return levels(
        spec,
        STOCK_CASES,
        (ops) => {
          const { steps, results } = stockPriceTrace(ops);
          return { steps, result: results };
        },
        'The timestamp map is authoritative; lazy heaps discard corrected prices at the top, and current uses the greatest timestamp.',
        'Apply updates and answer current, minimum, and maximum queries.',
      );
    case 'prep-design-tiny-url':
      return levels(
        spec,
        TINY_CASES,
        (ops) => {
          const { steps, results } = tinyUrlTrace('https://tiny.example', ops);
          return { steps, result: results };
        },
        'Keep both long-to-code and code-to-long maps, reuse old codes, and allocate a new code only for a new URL.',
        'Encode and decode short URLs without losing the reverse mapping.',
      );
    case 'prep-design-version-control-snapshot':
      return levels(
        spec,
        VERSION_CASES,
        (ops) => {
          const { steps, results } = versionSnapshotTrace(ops);
          return { steps, result: results };
        },
        'Each set creates a new immutable version with one changed key; a historical get reads only that version.',
        'Write copy-on-write versions and query their historical values.',
      );
    default:
      return null;
  }
}
