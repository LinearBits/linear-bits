import type { DesignLabStep } from './designLabLevels';
import { countLabel } from '@/lib/utils/plural';
import { choose } from './designLabSimpleTraces';

export type RangeOp = { kind: 'add' | 'remove' | 'query'; left: number; right: number };

function intervalText(intervals: readonly (readonly [number, number])[]): string {
  return intervals.map(([left, right]) => `[${left},${right})`).join('  ') || 'empty';
}

export function rangeModuleTrace(ops: readonly RangeOp[]): {
  steps: DesignLabStep[];
  results: boolean[];
  intervals: [number, number][];
} {
  let intervals: [number, number][] = [];
  const steps: DesignLabStep[] = [];
  const results: boolean[] = [];
  for (const { kind, left, right } of ops) {
    if (left >= right) throw new Error('empty range');
    const state: DesignLabStep['state'] = [
      { label: 'Covered intervals', value: intervalText(intervals) },
      { label: 'Requested range', value: `[${left},${right})` },
      { label: 'Invariant', value: 'Stored intervals are sorted, disjoint, and half-open.' },
    ];
    if (kind === 'add') {
      const sorted: [number, number][] = [...intervals, [left, right] as [number, number]].sort(
        (a, b) => a[0] - b[0],
      );
      const merged: [number, number][] = [];
      for (const [a, b] of sorted) {
        const tail = merged.at(-1);
        if (tail && a <= tail[1]) tail[1] = Math.max(tail[1], b);
        else merged.push([a, b]);
      }
      choose(
        steps,
        `addRange(${left}, ${right})`,
        'Which sorted covered intervals remain after merging overlaps and touching edges?',
        state,
        `Store ${intervalText(merged)}`,
        ['Keep overlapping intervals separate', 'Discard coverage outside the new range'],
        `Union coverage becomes ${intervalText(merged)}.`,
        'Merge touching or overlapping intervals while preserving all previously covered points.',
      );
      intervals = merged;
    } else if (kind === 'query') {
      const covered = intervals.some(([a, b]) => a <= left && right <= b);
      choose(
        steps,
        `queryRange(${left}, ${right})`,
        'Is every point in this half-open range covered?',
        state,
        covered
          ? 'Return true · one interval covers the entire range'
          : 'Return false · a gap remains',
        covered
          ? [
              'Return false because the query starts inside an interval',
              'Count only the left endpoint',
            ]
          : [
              'Return true after checking only one endpoint',
              'Treat any partial overlap as full coverage',
            ],
        covered
          ? `[${left},${right}) lies fully within a stored interval.`
          : `[${left},${right}) crosses an uncovered gap or lies outside coverage.`,
        'A query is true only when a single merged interval contains the entire requested range.',
      );
      results.push(covered);
    } else {
      const next: [number, number][] = [];
      for (const [a, b] of intervals) {
        if (b <= left || a >= right) next.push([a, b]);
        else {
          if (a < left) next.push([a, left]);
          if (right < b) next.push([right, b]);
        }
      }
      choose(
        steps,
        `removeRange(${left}, ${right})`,
        'Which covered fragments survive subtracting this range?',
        state,
        `Store ${intervalText(next)}`,
        ['Erase the full intersecting interval', 'Keep the removed middle covered'],
        `Subtraction leaves ${intervalText(next)}.`,
        'A removal may split an interval into left and right fragments.',
      );
      intervals = next;
    }
  }
  return { steps, results, intervals };
}

export function read4Trace(
  chunks: readonly string[],
  reads: readonly number[],
): { steps: DesignLabStep[]; results: { count: number; text: string }[] } {
  const source = chunks.join('');
  let sourceAt = 0;
  let buffer = '';
  const steps: DesignLabStep[] = [];
  const results: { count: number; text: string }[] = [];
  for (const [call, requested] of reads.entries()) {
    if (requested < 0) throw new Error('negative read count');
    let text = '';
    while (text.length < requested) {
      if (!buffer) {
        const fetched = source.slice(sourceAt, sourceAt + 4);
        choose(
          steps,
          `read(${requested}) · call ${call + 1}`,
          'The persistent buffer is empty. What does read4 fetch next?',
          [
            { label: 'Source unread', value: source.slice(sourceAt) || 'EOF' },
            { label: 'Leftover buffer', value: buffer || 'empty' },
            { label: 'Caller output', value: text || 'empty' },
          ],
          fetched ? `Fetch ${JSON.stringify(fetched)} into the buffer` : 'read4 returns 0 · EOF',
          fetched
            ? [
                'Fetch the whole file regardless of the four-character limit',
                'Return EOF before reading available characters',
              ]
            : ['Fabricate more characters', 'Return stale characters from the last call'],
          fetched
            ? `read4 adds ${fetched.length} character${fetched.length === 1 ? '' : 's'} to the persistent buffer.`
            : 'No source characters remain; this call returns what it already copied.',
          'Only call read4 when the leftover buffer is empty; fetch at most four source characters.',
        );
        sourceAt += fetched.length;
        buffer = fetched;
        if (!fetched) break;
      }
      const take = Math.min(requested - text.length, buffer.length);
      const copied = buffer.slice(0, take);
      choose(
        steps,
        `read(${requested}) · drain ${take}`,
        'How many buffered characters go to this caller, and which leftovers survive?',
        [
          { label: 'Buffered', value: JSON.stringify(buffer) },
          { label: 'Caller has', value: JSON.stringify(text) },
          { label: 'Still requested', value: String(requested - text.length) },
        ],
        `Copy ${JSON.stringify(copied)}; keep ${JSON.stringify(buffer.slice(take))}`,
        ['Discard every leftover character', 'Copy beyond the requested count'],
        `${take} character${take === 1 ? '' : 's'} move to this call; ${buffer.length - take} remain for the next call.`,
        'The unread tail of a read4 block belongs to later read calls.',
      );
      text += copied;
      buffer = buffer.slice(take);
    }
    choose(
      steps,
      `return read(${requested}) · call ${call + 1}`,
      'What count and text does this call return?',
      [
        { label: 'Caller output', value: JSON.stringify(text) },
        { label: 'Leftover buffer', value: JSON.stringify(buffer) },
        { label: 'Unread source', value: source.slice(sourceAt) || 'EOF' },
      ],
      `Return count ${text.length}, text ${JSON.stringify(text)}`,
      ['Return the requested count even after EOF', 'Append leftovers to the returned text'],
      `This call copied exactly ${countLabel(text.length, 'character')}; the leftover buffer remains available.`,
      'Return the actual number copied, which can be smaller than n at EOF.',
    );
    results.push({ count: text.length, text });
  }
  return { steps, results };
}

export function rleIteratorTrace(
  encoding: readonly number[],
  calls: readonly number[],
): { steps: DesignLabStep[]; results: number[] } {
  if (encoding.length % 2) throw new Error('RLE pairs required');
  const counts = [...encoding];
  let pair = 0;
  const steps: DesignLabStep[] = [];
  const results: number[] = [];
  for (const requested of calls) {
    if (requested < 1) throw new Error('next count must be positive');
    let remaining = requested;
    let result = -1;
    while (remaining > 0 && pair < counts.length) {
      const available = counts[pair]!;
      const value = counts[pair + 1]!;
      if (available < remaining) {
        choose(
          steps,
          `next(${requested}) · pair ${pair / 2}`,
          'This run is too short. How far does the iterator advance?',
          [
            { label: 'Remaining request', value: String(remaining) },
            { label: 'Current run', value: `${available} copies of ${value}` },
            { label: 'Remaining pairs', value: JSON.stringify(counts.slice(pair)) },
          ],
          `Consume ${available}; need ${remaining - available} more`,
          ['Return this run value without satisfying n', 'Reset the iterator to the first pair'],
          `All ${available} copies are used; the request still needs ${remaining - available}.`,
          'A short run is exhausted before moving to the next count-value pair.',
        );
        remaining -= available;
        counts[pair] = 0;
        pair += 2;
      } else {
        choose(
          steps,
          `next(${requested}) · pair ${pair / 2}`,
          'This run can finish the request. Which value is the nth consumed item?',
          [
            { label: 'Remaining request', value: String(remaining) },
            { label: 'Current run', value: `${available} copies of ${value}` },
            { label: 'Remaining pairs', value: JSON.stringify(counts.slice(pair)) },
          ],
          `Consume ${remaining}; return ${value}`,
          [
            'Return the count rather than the value',
            'Skip to the next value before consuming this run',
          ],
          `${remaining} copies finish the request inside the ${value} run.`,
          'Return the value of the final item consumed by this next call.',
        );
        counts[pair] = available - remaining;
        result = value;
        remaining = 0;
        if (counts[pair] === 0) pair += 2;
      }
    }
    if (remaining > 0) {
      choose(
        steps,
        `next(${requested}) · exhausted`,
        'The encoded stream ran out before n items were consumed. What is returned?',
        [
          { label: 'Still needed', value: String(remaining) },
          { label: 'Remaining pairs', value: 'none' },
        ],
        'Return -1',
        ['Return the last run value', 'Restart at the first pair'],
        'No nth item exists in the remaining stream.',
        'An exhausted iterator stays exhausted and returns −1.',
      );
    }
    results.push(result);
  }
  return { steps, results };
}

export type StockOp =
  | { kind: 'update'; timestamp: number; price: number }
  | { kind: 'current' | 'minimum' | 'maximum' };

export function stockPriceTrace(ops: readonly StockOp[]): {
  steps: DesignLabStep[];
  results: number[];
} {
  const prices = new Map<number, number>();
  const minHeap: [number, number][] = [];
  const maxHeap: [number, number][] = [];
  let latest = -1;
  const steps: DesignLabStep[] = [];
  const results: number[] = [];
  for (const op of ops) {
    const state: DesignLabStep['state'] = [
      {
        label: 'Current by timestamp',
        value:
          [...prices]
            .sort(([a], [b]) => a - b)
            .map(([at, price]) => `${at}:${price}`)
            .join('  ') || 'empty',
      },
      { label: 'Latest timestamp', value: latest < 0 ? 'none' : String(latest) },
      {
        label: 'Heap candidates',
        value: `min ${minHeap.length} · max ${maxHeap.length}; old corrections stay until popped`,
      },
    ];
    if (op.kind === 'update') {
      choose(
        steps,
        `update(${op.timestamp}, ${op.price})`,
        'How does a corrected timestamp affect the map and the two heaps?',
        state,
        `Set ${op.timestamp}→${op.price}; push both heap candidates`,
        ['Keep the previous map price', 'Replace the latest timestamp with this one even if older'],
        `Timestamp ${op.timestamp} now has price ${op.price}; stale heap entries are ignored on later queries.`,
        'The map is authoritative; heaps may hold old entries until they reach the top.',
      );
      prices.set(op.timestamp, op.price);
      minHeap.push([op.price, op.timestamp]);
      maxHeap.push([op.price, op.timestamp]);
      latest = Math.max(latest, op.timestamp);
    } else {
      if (latest < 0) throw new Error('stock query before first update');
      if (op.kind === 'current') {
        const price = prices.get(latest)!;
        choose(
          steps,
          'current()',
          'Which price belongs to the latest timestamp?',
          state,
          `Return ${price} at timestamp ${latest}`,
          ['Return the last update call regardless of its timestamp', 'Return the maximum price'],
          `The greatest timestamp is ${latest}; its authoritative price is ${price}.`,
          'Current means latest timestamp, not latest insertion order or largest price.',
        );
        results.push(price);
      } else {
        const heap = op.kind === 'minimum' ? minHeap : maxHeap;
        heap.sort((a, b) =>
          op.kind === 'minimum' ? a[0] - b[0] || a[1] - b[1] : b[0] - a[0] || a[1] - b[1],
        );
        let removed = 0;
        while (heap.length && prices.get(heap[0]![1]) !== heap[0]![0]) {
          heap.shift();
          removed += 1;
        }
        const price = heap[0]?.[0];
        if (price === undefined) throw new Error('stock heap became empty');
        choose(
          steps,
          `${op.kind}() · clear stale top`,
          'What happens to outdated heap entries before reading this extreme?',
          [...state, { label: 'Outdated top entries', value: String(removed) }],
          removed
            ? `Discard ${removed} stale top entr${removed === 1 ? 'y' : 'ies'}`
            : 'Keep the valid top entry',
          ['Return an outdated price', 'Delete current map prices while cleaning'],
          removed
            ? `${removed} heap entr${removed === 1 ? 'y is' : 'ies are'} stale against the map.`
            : 'The heap top matches the authoritative map.',
          'Only discard a heap entry when its price differs from the map at that timestamp.',
        );
        choose(
          steps,
          `${op.kind}() · return`,
          `What is the ${op.kind} current price?`,
          [
            {
              label: 'Current prices',
              value: [...prices].map(([at, value]) => `${at}:${value}`).join('  '),
            },
            { label: 'Clean heap top', value: String(price) },
          ],
          `Return ${price}`,
          ['Return the most recently inserted price', 'Return a stale corrected price'],
          `${price} is the ${op.kind} among the current timestamp prices.`,
          'The heap is an index; the map decides whether its top is still valid.',
        );
        results.push(price);
      }
    }
  }
  return { steps, results };
}

export type TinyOp = { kind: 'encode'; url: string } | { kind: 'decode'; code: string };

export function tinyUrlTrace(
  host: string,
  ops: readonly TinyOp[],
): { steps: DesignLabStep[]; results: (string | null)[] } {
  const longToCode = new Map<string, string>();
  const codeToLong = new Map<string, string>();
  const steps: DesignLabStep[] = [];
  const results: (string | null)[] = [];
  for (const op of ops) {
    const state: DesignLabStep['state'] = [
      {
        label: 'Codes',
        value: [...codeToLong].map(([code, url]) => `${code}→${url}`).join('  ') || 'none',
      },
      { label: 'Next code', value: String(codeToLong.size + 1) },
      { label: 'Host', value: host },
    ];
    if (op.kind === 'encode') {
      const code = longToCode.get(op.url) ?? String(codeToLong.size + 1);
      const short = `${host}/${code}`;
      choose(
        steps,
        `encode(${op.url})`,
        'Which short URL preserves the two-way mapping?',
        state,
        `Return ${short}`,
        [
          'Overwrite an existing code for another URL',
          'Return the long URL without storing its reverse mapping',
        ],
        longToCode.has(op.url)
          ? `This URL already owns code ${code}; reuse it.`
          : `Code ${code} now maps back to ${op.url}.`,
        'Encoding reuses an existing code for the same URL and reserves a fresh code for a new URL.',
      );
      longToCode.set(op.url, code);
      codeToLong.set(code, op.url);
      results.push(short);
    } else {
      const url = codeToLong.get(op.code) ?? null;
      choose(
        steps,
        `decode(${host}/${op.code})`,
        'What original URL belongs to this exact code?',
        state,
        url ? `Return ${url}` : 'Return nothing · unknown code',
        ['Decode by guessing the URL from the code digits', 'Return a different code’s URL'],
        url
          ? `The reverse map resolves ${op.code} to ${url}.`
          : `${op.code} has no stored reverse mapping.`,
        'Decode through the code-to-long-URL map; codes do not encode the URL text.',
      );
      results.push(url);
    }
  }
  return { steps, results };
}

export type VersionOp =
  | { kind: 'set'; key: string; value: number }
  | { kind: 'get'; key: string; version: number }
  | { kind: 'currentVersion' };

export function versionSnapshotTrace(ops: readonly VersionOp[]): {
  steps: DesignLabStep[];
  results: ([number, boolean] | number)[];
} {
  const versions = [new Map<string, number>()];
  const steps: DesignLabStep[] = [];
  const results: ([number, boolean] | number)[] = [];
  const describe = (): string =>
    versions
      .map(
        (map, version) =>
          `v${version}:{${[...map].map(([key, value]) => `${key}:${value}`).join(',')}}`,
      )
      .join('  ');
  for (const op of ops) {
    const state: DesignLabStep['state'] = [
      { label: 'Immutable versions', value: describe() },
      { label: 'Latest version', value: `v${versions.length - 1}` },
      { label: 'Rule', value: 'Set creates a new version; old versions keep their prior values.' },
    ];
    if (op.kind === 'set') {
      const next = new Map(versions.at(-1)!);
      next.set(op.key, op.value);
      choose(
        steps,
        `set(${op.key}, ${op.value})`,
        'How does copy-on-write create the next version?',
        state,
        `Create v${versions.length} with ${op.key}:${op.value}; keep older versions`,
        ['Mutate every older version in place', 'Drop all other keys from the new version'],
        `v${versions.length} carries earlier keys plus ${op.key}:${op.value}; v${versions.length - 1} remains immutable.`,
        'A set creates one new version with a changed key and leaves previous versions queryable.',
      );
      versions.push(next);
    } else if (op.kind === 'currentVersion') {
      const current = versions.length - 1;
      choose(
        steps,
        'currentVersion()',
        'Which immutable version is latest after these set calls?',
        state,
        `Return ${current}`,
        ['Return the number of keys', 'Return version 0 after later writes'],
        `There have been ${current} set calls; the latest immutable map is v${current}.`,
        'Version 0 is the empty initial map; each set creates exactly one next version.',
      );
      results.push(current);
    } else {
      const snapshot = versions[op.version];
      const exists = snapshot?.has(op.key) ?? false;
      const value = snapshot?.get(op.key) ?? 0;
      choose(
        steps,
        `get(${op.key}, v${op.version})`,
        'What value and presence flag existed at this version?',
        state,
        `Return [${value}, ${exists}]`,
        ['Read only the latest version', 'Pretend a later set already existed here'],
        exists
          ? `v${op.version} contains ${op.key}:${value}.`
          : `v${op.version} predates this key, lacks it, or does not exist.`,
        'Read the requested immutable version; later writes cannot appear in earlier snapshots.',
      );
      results.push([value, exists]);
    }
  }
  return { steps, results };
}
