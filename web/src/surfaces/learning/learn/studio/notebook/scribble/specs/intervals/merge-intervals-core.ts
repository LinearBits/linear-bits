import type { GridFrame, GridScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: intervals [[7,9], [0,2], [4,5], [1,4], [8,8]] → [[0,5], [7,9]].
 * Trace from the catalog solution (Python and Go agree):
 *   sorted by start: [0,2] [1,4] [4,5] [7,9] [8,8];  res = [[0,2]]
 *   i=1 cur [1,4]: 1 <= 2 overlap, 4 > 2 → last = [0,4]
 *   i=2 cur [4,5]: 4 <= 4 (touching), 5 > 4 → last = [0,5]
 *   i=3 cur [7,9]: 7 > 5 → new block, res = [[0,5], [7,9]]
 *   i=4 cur [8,8]: 8 <= 9 overlap, 8 is not > 9 → nothing changes
 * Grid column c is fence plank c; a stroke [a, b] paints planks a..b.
 */

const planks = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const empty = (rows: number) => Array.from({ length: rows }, () => planks.map(() => ''));

type Marks = NonNullable<GridFrame['marks']>;

/** A stroke on row r covering planks a..b. */
const bar = (r: number, a: number, b: number, tone: Marks[number]['tone']): Marks[number] => ({
  r,
  c: a,
  c2: b,
  tone,
  style: 'fill',
});

const given: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['7–9', '0–2', '4–5', '1–4', '8–8'],
  colLabels: planks,
  cells: empty(5),
};

const sorted: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0–2', '1–4', '4–5', '7–9', '8–8', 'res'],
  colLabels: planks,
  cells: empty(6),
};

const spec: ScribbleSpec = {
  itemId: 'merge-intervals-core',
  title: 'How Merge Intervals works',
  kicker: 'Five painters, one fence, and wet paint that glues strokes together',
  steps: [
    {
      id: 'story',
      label: 'The fence',
      title: 'Five painters, one fence',
      tone: 'teal',
      body: [
        'A fence has ten planks, numbered 0 to 9. Five painters each painted a stretch, in no order: planks **7–9**, **0–2**, **4–5**, **1–4** and **8–8** (just plank 8).',
        'Where strokes overlap, the paint runs together into one patch. Even strokes that only **share an end plank** join up. List the painted patches, left to right.',
      ],
      note: 'A stretch [a, b] includes both ends: 1–4 paints planks 1, 2, 3 and 4.',
      scene: {
        kind: 'story',
        headline: 'Which painted patches does the fence have?',
        props: [
          { icon: 'person', label: 'Five painters', sub: 'any order', tone: 'orange', badge: '5' },
          { icon: 'roller', label: 'Wet paint', sub: 'overlaps glue', tone: 'blue' },
          { icon: 'flag', label: 'The patches', sub: 'left to right', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Touching counts: 1–4 and 4–5 share plank 4.',
      },
    },
    {
      id: 'mess',
      label: 'The strokes',
      title: 'Five strokes, in a muddle',
      tone: 'blue',
      body: [
        'One row per painter, in the order they came. Each shaded bar is the planks that painter covered.',
        'In this order it is hard to see what joins what: 0–2 and 1–4 overlap, but another row sits between them.',
      ],
      note: 'Rows are labelled with the stretch each painter painted.',
      scene: {
        ...given,
        headline: 'In the order the painters came',
        frames: [
          {
            hint: 'Five strokes in the order given: 7–9, 0–2, 4–5, 1–4, 8–8.',
            marks: [
              bar(0, 7, 9, 'purple'),
              bar(1, 0, 2, 'blue'),
              bar(2, 4, 5, 'blue'),
              bar(3, 1, 4, 'blue'),
              bar(4, 8, 8, 'purple'),
            ],
          },
          {
            hint: '0–2 and 1–4 overlap on planks 1 and 2, yet another stroke sits between their rows.',
            marks: [
              bar(0, 7, 9, 'faint'),
              bar(1, 0, 2, 'orange'),
              bar(2, 4, 5, 'faint'),
              bar(3, 1, 4, 'orange'),
              bar(4, 8, 8, 'faint'),
              { r: 1, c: 1, r2: 3, c2: 2, tone: 'orange', style: 'ring' },
            ],
            say: { text: 'who glues to whom? hard to tell', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways',
      title: 'Check every pair, or sort first?',
      tone: 'pink',
      body: [
        'The obvious way: compare every stroke with every other stroke, glue the ones that overlap, and repeat until nothing changes. That is many passes over many pairs.',
        'The smart way: [[orange|sort by start]] first. Then each stroke can only ever glue onto the **last** patch you made.',
      ],
      note: 'Sorting costs n log n once; after that one sweep is enough.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the patches',
        cards: [
          {
            title: 'Every pair',
            lines: ['compare each two strokes', 'glue, then check again', 'pass after pass'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Sort, sweep',
            lines: ['line strokes up by start', 'glue onto the last patch', 'one pass'],
            value: '1 pass',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort by start',
      title: 'Line the strokes up by where they start',
      tone: 'orange',
      body: [
        'After sorting, the starts go 0, 1, 4, 7, 8. Now walk down the rows. Every new stroke starts at or after the last patch’s start, so only one question matters:',
        'Does it start [[blue|on or before]] the last patch’s **end**? Then it glues on. If not, there is a gap, and a [[purple|new patch]] begins.',
      ],
      note: 'The bottom row, res, is the list of patches we are building.',
      scene: {
        ...sorted,
        headline: 'Sorted by start, with a row for the answer',
        frames: [
          {
            hint: 'Sorted: 0–2, 1–4, 4–5, 7–9, 8–8. The res row will hold the patches.',
            marks: [
              bar(0, 0, 2, 'faint'),
              bar(1, 1, 4, 'faint'),
              bar(2, 4, 5, 'faint'),
              bar(3, 7, 9, 'faint'),
              bar(4, 8, 8, 'faint'),
            ],
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The sweep',
      title: 'Glue on, or start a new patch',
      tone: 'green',
      body: [
        'The first stroke becomes the first patch. Then for each next stroke: if its start ≤ the last patch’s end, stretch the patch’s end to the farther of the two ends. Otherwise add it as a new patch.',
      ],
      note: 'Blue = the first patch, purple = the second. Orange = the stroke being checked.',
      scene: {
        ...sorted,
        headline: 'Each stroke: glue on, or start fresh?',
        frames: [
          {
            hint: 'Start: res holds the first stroke, 0–2.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'faint'),
              bar(2, 4, 5, 'faint'),
              bar(3, 7, 9, 'faint'),
              bar(4, 8, 8, 'faint'),
              bar(5, 0, 2, 'blue'),
            ],
            board: [
              { label: 'last', value: '0–2', tone: 'blue' },
              { label: 'res', value: '[0–2]', tone: 'pink' },
            ],
          },
          {
            hint: '1–4 starts at 1, and 1 ≤ 2: it glues on. 4 is farther than 2, so last becomes 0–4.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'orange'),
              bar(2, 4, 5, 'faint'),
              bar(3, 7, 9, 'faint'),
              bar(4, 8, 8, 'faint'),
              bar(5, 0, 4, 'blue'),
            ],
            arrows: [{ from: [1, 1], to: [5, 2], tone: 'orange', label: '1 ≤ 2' }],
            board: [
              { label: 'cur', value: '1–4', tone: 'orange' },
              { label: 'last', value: '0–4', tone: 'blue' },
              { label: 'res', value: '[0–4]', tone: 'pink' },
            ],
          },
          {
            hint: '4–5 starts at 4, and 4 ≤ 4: they share plank 4, so it glues. last becomes 0–5.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'blue'),
              bar(2, 4, 5, 'orange'),
              bar(3, 7, 9, 'faint'),
              bar(4, 8, 8, 'faint'),
              bar(5, 0, 5, 'blue'),
            ],
            arrows: [{ from: [2, 4], to: [5, 4], tone: 'orange', label: '4 ≤ 4' }],
            board: [
              { label: 'cur', value: '4–5', tone: 'orange' },
              { label: 'last', value: '0–5', tone: 'blue' },
              { label: 'res', value: '[0–5]', tone: 'pink' },
            ],
            say: { text: 'touching ends count as overlap', tone: 'blue' },
          },
          {
            hint: '7–9 starts at 7, but the patch ends at 5. Plank 6 is bare: start a new patch.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'blue'),
              bar(2, 4, 5, 'blue'),
              bar(3, 7, 9, 'orange'),
              bar(4, 8, 8, 'faint'),
              bar(5, 0, 5, 'blue'),
              bar(5, 7, 9, 'purple'),
              { r: 5, c: 6, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'cur', value: '7–9', tone: 'orange' },
              { label: 'last', value: '7–9', tone: 'purple' },
              { label: 'res', value: '[0–5] [7–9]', tone: 'pink' },
            ],
            say: { text: '7 > 5: a gap, so a new patch', tone: 'purple' },
          },
          {
            hint: '8–8 starts at 8 ≤ 9: it glues on. But 8 is not past 9, so nothing changes.',
            marks: [
              bar(0, 0, 2, 'blue'),
              bar(1, 1, 4, 'blue'),
              bar(2, 4, 5, 'blue'),
              bar(3, 7, 9, 'purple'),
              bar(4, 8, 8, 'orange'),
              bar(5, 0, 5, 'blue'),
              bar(5, 7, 9, 'purple'),
            ],
            arrows: [{ from: [4, 8], to: [5, 9], tone: 'orange', label: '8 ≤ 9' }],
            board: [
              { label: 'cur', value: '8–8', tone: 'orange' },
              { label: 'last', value: '7–9', tone: 'purple' },
              { label: 'res', value: '[0–5] [7–9]', tone: 'pink' },
            ],
            say: { text: 'already inside the patch', tone: 'ink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two painted patches',
      tone: 'pink',
      body: [
        'Five strokes became [[blue|0–5]] and [[purple|7–9]]. Plank 6 is the only bare plank between them.',
        'The patches come out already sorted by start, because we built them in sorted order.',
      ],
      note: 'Answer: [0, 5] and [7, 9].',
      scene: {
        ...sorted,
        headline: 'res = [0–5] [7–9]',
        frames: [
          {
            hint: 'The res row holds two patches: planks 0 to 5, and planks 7 to 9.',
            marks: [
              bar(0, 0, 2, 'faint'),
              bar(1, 1, 4, 'faint'),
              bar(2, 4, 5, 'faint'),
              bar(3, 7, 9, 'faint'),
              bar(4, 8, 8, 'faint'),
              bar(5, 0, 5, 'blue'),
              bar(5, 7, 9, 'purple'),
            ],
            board: [{ label: 'answer', value: '[0, 5] [7, 9]', tone: 'pink' }],
            say: { text: '5 strokes → 2 patches ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'sort.Slice lines the strokes up by start. res is the bottom row; last is its final patch, and cur is the orange stroke being checked.',
      ],
      note: 'last is a slice into res, so last[1] = cur[1] stretches the patch right inside res.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc merge(intervals [][]int) [][]int {\n\tsort.Slice(intervals, func(i, j int) bool {\n\t\treturn intervals[i][0] < intervals[j][0]\n\t})\n\tres := [][]int{intervals[0]}\n\tfor i := 1; i < len(intervals); i++ {\n\t\tlast := res[len(res)-1]\n\t\tcur := intervals[i]\n\t\tif cur[0] <= last[1] {\n\t\t\tif cur[1] > last[1] {\n\t\t\t\tlast[1] = cur[1]\n\t\t\t}\n\t\t} else {\n\t\t\tres = append(res, cur)\n\t\t}\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'sort.Slice(intervals',
            note: 'line the strokes up…',
            tone: 'orange',
            role: 'sort',
            why: 'Once sorted, each stroke can only ever glue onto the last patch — no need to compare every pair.',
          },
          {
            match: 'return intervals[i][0] < intervals[j][0]',
            note: 'sort by start',
            tone: 'orange',
            role: 'sort',
            why: 'Ordering by start gives 0, 1, 4, 7, 8, so every new stroke starts at or after the last patch’s start.',
          },
          {
            match: 'res := [][]int{intervals[0]}',
            note: 'first stroke = first patch',
            tone: 'blue',
            role: 'setup',
            why: 'Stroke 0–2 has nothing to glue onto yet, so it starts the first patch.',
          },
          {
            match: 'for i := 1; i < len(intervals); i++ {',
            note: 'walk the other strokes in order',
            tone: 'orange',
            role: 'loop',
            why: 'Each stroke after the first either glues on or starts a new patch.',
          },
          {
            match: 'last := res[len(res)-1]',
            note: 'the patch built last',
            tone: 'blue',
            role: 'lookup',
            why: 'Sorted strokes can only touch the newest patch; earlier ones end before it starts.',
          },
          {
            match: 'cur := intervals[i]',
            note: 'the stroke we’re looking at',
            tone: 'teal',
            role: 'setup',
            why: 'This stroke’s start and end decide whether it glues on.',
          },
          {
            match: 'if cur[0] <= last[1]',
            note: 'starts on or before its end: glue',
            tone: 'blue',
            role: 'compare',
            why: 'Strokes that overlap — or just share a plank, like 1–4 and 4–5 — run together.',
          },
          {
            match: 'if cur[1] > last[1]',
            note: 'reaches farther than the patch?',
            tone: 'blue',
            role: 'compare',
            why: 'A stroke inside the patch, like 8–8 in 7–9, changes nothing.',
          },
          {
            match: 'last[1] = cur[1]',
            note: 'reach farther: stretch the end',
            tone: 'blue',
            role: 'update',
            why: '0–2 becomes 0–4, then 0–5 as the strokes glue on. last shares memory with res, so res changes too.',
          },
          {
            match: 'res = append(res, cur)',
            note: 'a gap: start a new patch',
            tone: 'purple',
            role: 'push',
            why: 'Stroke 7–9 starts after 5, with bare plank 6 between them.',
          },
          {
            match: 'return res',
            note: 'the patches, sorted by start',
            tone: 'pink',
            role: 'result',
            why: 'Five strokes became [[blue|0–5]] and [[purple|7–9]].',
          },
        ],
        cost: {
          time: 'sorting n strokes → O(n log n), then one sweep',
          space: 'the res list → O(n)',
        },
      },
    },
  ],
};

export default spec;
