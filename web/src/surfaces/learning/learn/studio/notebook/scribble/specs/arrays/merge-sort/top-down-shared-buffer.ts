import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: pages [6, 3, 8, 1, 5, 2, 7, 4] → [1, 2, 3, 4, 5, 6, 7, 8].
 * sortRange(start, end) splits at the middle, sorts the left half, then the right, then merges.
 * Merges in call order (stack at the merge, top last):
 *   0-2: 6 + 3 → 3 6        [0-8 0-4 0-2]   · 2-4: 8 + 1 → 1 8          [0-8 0-4 2-4]
 *   0-4: 3 6 + 1 8 → 1 3 6 8 [0-8 0-4]      · 4-6: 5 + 2 → 2 5          [0-8 4-8 4-6]
 *   6-8: 7 + 4 → 4 7        [0-8 4-8 6-8]   · 4-8: 2 5 + 4 7 → 2 4 5 7  [0-8 4-8]
 *   0-8: 1 3 6 8 + 2 4 5 7 → 1 2 3 4 5 6 7 8 [0-8]
 * Merge 0-4 in slow motion; the shared buffer already holds 3 6 1 8 in slots 0–3:
 *   3 > 1 → buffer[0] = 1 · 3 ≤ 8 → buffer[1] = 3 · 6 ≤ 8 → buffer[2] = 6 · leftover → buffer[3] = 8
 * 7 merges, 17 comparisons, one 8-slot buffer (a fresh row per merge would make 24 slots).
 */

const pages = [6, 3, 8, 1, 5, 2, 7, 4];
const leftDone = [1, 3, 6, 8, 5, 2, 7, 4];
const sorted = [1, 2, 3, 4, 5, 6, 7, 8];
const _ = '';

const spec: ScribbleSpec = {
  itemId: 'merge-sort',
  solution: {
    approachId: 'top-down-shared-buffer',
    label: 'Top-down shared-buffer merge',
    file: 'variants/top-down-shared-buffer.go',
  },
  title: 'Merge sort, top down',
  kicker: 'Eight loose comic pages, halved and halved again, with one scratch row for all',
  steps: [
    {
      id: 'story',
      label: 'Loose pages',
      title: 'Put the comic back together',
      tone: 'teal',
      body: [
        'You dropped your comic and the 8 pages came loose: [[teal|6 3 8 1 5 2 7 4]].',
        'A lazy trick: a [[orange|pile of one page]] is already in order. And two piles that are in order are [[pink|easy to merge]] into one bigger pile in order.',
      ],
      note: 'Halve until every pile is one page, then merge back up: 2, then 4, then 8.',
      scene: {
        kind: 'story',
        headline: 'Put 8 loose pages back in order',
        props: [
          { icon: 'book', label: 'Loose pages', sub: '6 3 8 1 5 2 7 4', tone: 'teal' },
          { icon: 'box', label: 'Piles of one', sub: 'already sorted!', tone: 'orange' },
          { icon: 'book', label: 'Merge piles', sub: '1 → 2 → 4 → 8', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: split the comic in half, then halve again.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Rounds of piles, or halves of halves?',
      tone: 'pink',
      body: [
        'The main way works [[blue|bottom up]]: round 1 merges piles of 1 into 2s across the whole row, round 2 makes 4s, round 3 makes 8.',
        'This way works [[green|top down]]: to sort the comic, sort its left half, sort its right half, then merge. Each half does the same thing, until a half is one page. One scratch row is shared by every merge.',
      ],
      note: 'On these 8 pages it makes the very same 7 merges, just in a different order. Both take O(n log n) time and an n-slot scratch row.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to merge your way up',
        cards: [
          {
            title: 'Bottom-up',
            lines: ['piles of 1, then 2, then 4', 'merge neighbours in a row', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Top-down',
            lines: [
              'halve, sort each half, merge',
              'one buffer for every merge',
              'ties take the left page',
            ],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow top-down with a shared buffer.',
      },
    },
    {
      id: 'idea',
      label: 'Halves of halves',
      title: 'Split until every pile is one page',
      tone: 'orange',
      body: [
        'The job sortRange(0, 8) means: sort slots 0 up to, not including, 8. It is too big, so it hands the [[blue|left half]] and the [[orange|right half]] to two smaller jobs of the same kind.',
        'Those split too, until a job holds a **single page** — already sorted, nothing to do.',
      ],
      note: 'Nothing moves while splitting. All the work happens in the merges on the way back up.',
      scene: {
        kind: 'array',
        headline: 'One job splits into two smaller jobs',
        rows: [{ values: pages }],
        frames: [
          {
            hint: 'sortRange(0, 8): the whole comic. Split at the middle, slot 4.',
            marks: [{ from: 0, to: 7, tone: 'teal', style: 'bracket' }],
            board: [{ label: 'jobs', value: '0-8', tone: 'teal' }],
          },
          {
            hint: 'Two halves, two jobs: sortRange(0, 4) and sortRange(4, 8).',
            marks: [
              { from: 0, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'jobs', value: '0-4, 4-8', tone: 'teal' }],
          },
          {
            hint: 'Each half splits again: piles of 2.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, to: 3, tone: 'blue', style: 'bracket' },
              { from: 4, to: 5, tone: 'orange', style: 'bracket' },
              { from: 6, to: 7, tone: 'orange', style: 'bracket' },
            ],
            board: [{ label: 'jobs', value: '0-2, 2-4, 4-6, 6-8', tone: 'teal' }],
          },
          {
            hint: 'And again: piles of one page. A job with one page returns at once.',
            marks: [
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 1, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 3, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            say: { text: 'end − start ≤ 1 → already sorted', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'merges',
      label: 'Merge on the way up',
      title: 'Left half first, then the right',
      tone: 'purple',
      body: [
        'A job merges only after **both** its halves are sorted. The jobs waiting for their halves pile up on a [[purple|stack]]; the top one is the job running now.',
        'Watch the order: the whole left half is finished before the right half is even touched.',
      ],
      note: 'A stack item like 0-4 is the job sortRange(0, 4). The purple bracket is the merge just made.',
      scene: {
        kind: 'array',
        headline: 'Merges in the order the code makes them',
        rows: [{ values: pages }],
        frames: [
          {
            hint: 'The jobs dive left: 0-8 → 0-4 → 0-2 → 0-1. One page, so 0-1 returns at once.',
            marks: [
              { from: 0, to: 0, tone: 'teal', style: 'bracket' },
              { from: 1, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 3, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '0-4', '0-2', '0-1'] },
          },
          {
            hint: 'Job 0-2 has both halves (6 and 3). Merge → 3 6.',
            values: [[3, 6, 8, 1, 5, 2, 7, 4]],
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'bracket' },
              { from: 2, to: 2, tone: 'teal', style: 'bracket' },
              { from: 3, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '0-4', '0-2'] },
          },
          {
            hint: 'Job 0-4 now runs its right half, job 2-4: merge 8 + 1 → 1 8.',
            values: [[3, 6, 1, 8, 5, 2, 7, 4]],
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 2, to: 3, tone: 'purple', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '0-4', '2-4'] },
          },
          {
            hint: 'Back in job 0-4: both halves sorted. Merge 3 6 + 1 8 → 1 3 6 8.',
            values: [leftDone],
            marks: [
              { from: 0, to: 3, tone: 'purple', style: 'bracket' },
              { from: 4, to: 4, tone: 'teal', style: 'bracket' },
              { from: 5, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '0-4'] },
            say: { text: 'the left half is done', tone: 'purple' },
          },
          {
            hint: 'Now the right half, job 4-8, dives to job 4-6: merge 5 + 2 → 2 5.',
            values: [[1, 3, 6, 8, 2, 5, 7, 4]],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 5, tone: 'purple', style: 'bracket' },
              { from: 6, to: 6, tone: 'teal', style: 'bracket' },
              { from: 7, to: 7, tone: 'teal', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '4-8', '4-6'] },
          },
          {
            hint: 'Job 6-8: merge 7 + 4 → 4 7.',
            values: [[1, 3, 6, 8, 2, 5, 4, 7]],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 5, tone: 'teal', style: 'bracket' },
              { from: 6, to: 7, tone: 'purple', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '4-8', '6-8'] },
          },
          {
            hint: 'Back in job 4-8: merge 2 5 + 4 7 → 2 4 5 7.',
            values: [[1, 3, 6, 8, 2, 4, 5, 7]],
            marks: [
              { from: 0, to: 3, tone: 'teal', style: 'bracket' },
              { from: 4, to: 7, tone: 'purple', style: 'bracket' },
            ],
            strip: { label: 'stack', items: ['0-8', '4-8'] },
          },
          {
            hint: 'Back in job 0-8: merge 1 3 6 8 + 2 4 5 7 → one sorted pile of 8!',
            values: [sorted],
            marks: [
              { from: 0, to: 7, tone: 'purple', style: 'bracket' },
              { from: 0, to: 7, tone: 'green', style: 'done' },
            ],
            strip: { label: 'stack', items: ['0-8'] },
            say: { text: '7 merges, then the first job returns', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'shared-buffer',
      label: 'The shared buffer',
      title: 'Merge 0-4 through the shared buffer',
      tone: 'blue',
      body: [
        'Every merge writes into the same scratch row, [[purple|buffer]], made once at the start. It still holds 3 6 1 8 from the two little merges — this merge simply writes over them.',
        'Fingers [[blue|left]] and [[orange|right]] sit on the two fronts; [[purple|write]] is where the next page goes.',
      ],
      note: 'Blank buffer slots have not been written yet (Go starts the buffer as zeros).',
      scene: {
        kind: 'array',
        headline: 'Smaller front → buffer, then copy back',
        rows: [
          { label: 'nums', values: [3, 6, 1, 8, 5, 2, 7, 4] },
          { label: 'buffer', values: [3, 6, 1, 8, _, _, _, _] },
        ],
        frames: [
          {
            hint: 'Merge slots 0–3: left starts at 0, right at the middle, 2. write starts at 0.',
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
              { row: 1, at: 0, label: 'write', tone: 'purple' },
            ],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, to: 3, tone: 'orange', style: 'bracket' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
            ],
            say: { text: 'old scribbles in buffer 0–3', tone: 'faint' },
          },
          {
            hint: '3 > 1: take the right front. buffer[0] = 1, over the old 3. right → 3.',
            values: [
              [3, 6, 1, 8, 5, 2, 7, 4],
              [1, 6, 1, 8, _, _, _, _],
            ],
            links: [{ from: [0, 2], to: [1, 0], tone: 'orange' }],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 2, label: 'right', tone: 'orange' },
              { row: 1, at: 0, label: 'write', tone: 'purple' },
            ],
            marks: [{ from: 2, tone: 'faint', style: 'fill' }],
          },
          {
            hint: '3 ≤ 8: take the left front. buffer[1] = 3. left → 1.',
            values: [
              [3, 6, 1, 8, 5, 2, 7, 4],
              [1, 3, 1, 8, _, _, _, _],
            ],
            links: [{ from: [0, 0], to: [1, 1], tone: 'blue' }],
            pointers: [
              { at: 0, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
              { row: 1, at: 1, label: 'write', tone: 'purple' },
            ],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 2, tone: 'faint', style: 'fill' },
            ],
          },
          {
            hint: '6 ≤ 8: left again. buffer[2] = 6 — and the left half is used up.',
            values: [
              [3, 6, 1, 8, 5, 2, 7, 4],
              [1, 3, 6, 8, _, _, _, _],
            ],
            links: [{ from: [0, 1], to: [1, 2], tone: 'blue' }],
            pointers: [
              { at: 1, label: 'left', tone: 'blue' },
              { at: 3, label: 'right', tone: 'orange' },
              { row: 1, at: 2, label: 'write', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 2, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'Leftovers: the 8 on the right. buffer[3] = 8 — the same page it already held.',
            links: [{ from: [0, 3], to: [1, 3], tone: 'orange' }],
            pointers: [
              { at: 3, label: 'right', tone: 'orange' },
              { row: 1, at: 3, label: 'write', tone: 'purple' },
            ],
            marks: [{ from: 0, to: 3, tone: 'faint', style: 'fill' }],
          },
          {
            hint: 'copy puts buffer slots 0–3 back into nums: 1 3 6 8.',
            values: [leftDone, [1, 3, 6, 8, _, _, _, _]],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, to: 3, tone: 'purple', style: 'bracket' },
            ],
            say: { text: '4 pages written, 3 comparisons', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The pages read [[pink|1 2 3 4 5 6 7 8]]: 7 merges and 17 comparisons of two fronts — the very same merges as the main way, made in a different order.',
      ],
      note: 'Sorted in place: buffer was only scratch paper.',
      scene: {
        kind: 'array',
        headline: 'The comic is back in order',
        rows: [{ values: sorted }],
        frames: [
          {
            hint: '4 merges of 1 + 1 pages, 2 merges of 2 + 2, 1 merge of 4 + 4.',
            marks: [{ from: 0, to: 7, tone: 'pink', style: 'fill' }],
            board: [
              { label: 'merges', value: '7', tone: 'purple' },
              { label: 'comparisons', value: '17', tone: 'blue' },
              { label: 'buffer', value: '8 slots', tone: 'teal' },
            ],
            say: { text: 'sorted in place ✓', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Why share it',
      title: 'One scratch row, not seven',
      tone: 'green',
      body: [
        'A simple top-down merge sort makes a **brand-new** scratch row for every merge: 7 rows here, 24 slots in all, each one thrown away after use.',
        'Sharing one row means the memory is made once. Each merge only uses its own slots, start to end, so the merges never get in each other’s way.',
      ],
      note: 'The time is O(n log n) either way; sharing saves the making and throwing away.',
      scene: {
        kind: 'cards',
        headline: 'Scratch rows for 8 pages',
        cards: [
          {
            title: 'New row a merge',
            lines: ['7 merges → 7 new rows', '2+2+4+2+2+4+8 slots', '= 24 slots made'],
            value: '7 rows',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'One shared row',
            lines: ['made once, before sorting', 'each merge uses its slots', '8 slots in all'],
            value: '1 row',
            tone: 'green',
            icon: 'scroll',
            wins: true,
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
        'sortRange is the job: split, sort the left half, sort the right half, merge through buffer, copy back. Each coloured line is something you just played.',
      ],
      note: 'sortRange calls itself: that is the stack of jobs you watched.',
      scene: {
        kind: 'code',
        code: 'func mergeSort(nums []int) {\n\tbuffer := make([]int, len(nums))\n\tvar sortRange func(int, int)\n\tsortRange = func(start int, end int) {\n\t\tif end-start <= 1 {\n\t\t\treturn\n\t\t}\n\t\tmiddle := start + (end-start)/2\n\t\tsortRange(start, middle)\n\t\tsortRange(middle, end)\n\t\tleft, right, write := start, middle, start\n\t\tfor left < middle && right < end {\n\t\t\tif nums[left] <= nums[right] {\n\t\t\t\tbuffer[write] = nums[left]\n\t\t\t\tleft++\n\t\t\t} else {\n\t\t\t\tbuffer[write] = nums[right]\n\t\t\t\tright++\n\t\t\t}\n\t\t\twrite++\n\t\t}\n\t\tfor left < middle {\n\t\t\tbuffer[write] = nums[left]\n\t\t\tleft++\n\t\t\twrite++\n\t\t}\n\t\tfor right < end {\n\t\t\tbuffer[write] = nums[right]\n\t\t\tright++\n\t\t\twrite++\n\t\t}\n\t\tcopy(nums[start:end], buffer[start:end])\n\t}\n\tsortRange(0, len(nums))\n}\n',
        notes: [
          {
            match: 'buffer := make([]int, len(nums))',
            note: 'one scratch row, shared by every merge',
            tone: 'purple',
            role: 'setup',
            why: 'Made once and reused by all 7 merges, so this method never allocates a fresh row per merge (24 slots → 8).',
          },
          {
            match: 'var sortRange func(int, int)',
            note: 'name the job before writing it',
            tone: 'teal',
            role: 'setup',
            why: 'Go needs the name declared first so the job can call itself on its own halves.',
          },
          {
            match: 'sortRange = func(start int, end int)',
            note: 'the job: sort slots start … end − 1',
            tone: 'teal',
            role: 'setup',
            why: 'A closure can see nums and buffer directly, so each job only needs to know its two edges.',
          },
          {
            match: 'if end-start <= 1',
            note: 'one page (or none): already sorted',
            tone: 'teal',
            role: 'guard',
            why: 'A pile of one page is already in order — this is where the splitting stops.',
          },
          {
            match: 'return',
            note: 'nothing to do for one page',
            tone: 'teal',
            role: 'guard',
            why: 'Returning hands control back to the job that is waiting for this half.',
          },
          {
            match: 'middle := start + (end-start)/2',
            note: 'split at the middle',
            tone: 'orange',
            role: 'setup',
            why: 'Splitting in half keeps the job tree only log n levels deep.',
          },
          {
            match: 'sortRange(start, middle)',
            note: 'sort the left half first',
            tone: 'blue',
            role: 'recurse',
            why: 'Top down: the whole left half is finished before the right half is touched — the call stack remembers where to return.',
          },
          {
            match: 'sortRange(middle, end)',
            note: 'then the right half',
            tone: 'orange',
            role: 'recurse',
            why: 'With both halves sorted, this job can merge them into one sorted pile.',
          },
          {
            match: 'left, right, write := start, middle, start',
            note: 'fingers on both fronts; write into buffer',
            tone: 'purple',
            role: 'setup',
            why: 'write starts at start, so this merge only touches its own slots of the shared buffer.',
          },
          {
            match: 'for left < middle && right < end',
            note: 'while both halves have pages',
            tone: 'purple',
            role: 'loop',
            why: 'Comparing fronts only makes sense while both halves still have a page left.',
          },
          {
            match: 'if nums[left] <= nums[right]',
            note: 'compare fronts; a tie takes the left',
            tone: 'orange',
            role: 'compare',
            why: 'Taking the left page on a tie keeps equal pages in their old order, so the sort is stable.',
          },
          {
            match: 'buffer[write] = nums[left]',
            note: 'left front goes next',
            tone: 'blue',
            role: 'store',
            why: 'The smaller front is the smallest page left in both halves, so it goes next.',
          },
          {
            match: 'left++',
            note: 'next page of the left half',
            tone: 'blue',
            role: 'move',
            why: 'That page is used, so the left finger steps to the next front.',
          },
          {
            match: 'buffer[write] = nums[right]',
            note: 'right front goes next',
            tone: 'orange',
            role: 'store',
            why: 'The right front is strictly smaller, so it is written before the left one.',
          },
          {
            match: 'right++',
            note: 'next page of the right half',
            tone: 'orange',
            role: 'move',
            why: 'That page is used, so the right finger steps to the next front.',
          },
          {
            match: 'write++',
            note: 'next empty buffer slot',
            tone: 'purple',
            role: 'move',
            why: 'Exactly one page was written, so the write finger moves on one slot.',
          },
          {
            match: 'for left < middle',
            note: 'leftovers from the left half',
            tone: 'blue',
            role: 'loop',
            why: 'When the right half runs out first, the rest of the left half is already in order and bigger.',
          },
          {
            match: 'buffer[write] = nums[left]',
            note: 'copy a left leftover',
            tone: 'blue',
            role: 'store',
            why: 'No comparing needed: the leftovers are sorted and bigger than everything written.',
          },
          {
            match: 'left++',
            note: 'next left leftover',
            tone: 'blue',
            role: 'move',
            why: 'Move to the next leftover page of the left half.',
          },
          {
            match: 'write++',
            note: 'next buffer slot',
            tone: 'purple',
            role: 'move',
            why: 'Keep the write finger one past the last page written.',
          },
          {
            match: 'for right < end',
            note: 'leftovers from the right half',
            tone: 'orange',
            role: 'loop',
            why: 'In merge 0-4 the 8 is left over after 1, 3 and 6 are written, so it is copied here.',
          },
          {
            match: 'buffer[write] = nums[right]',
            note: 'copy a right leftover',
            tone: 'orange',
            role: 'store',
            why: 'Right leftovers are bigger than everything already written, so they go straight to the end.',
          },
          {
            match: 'right++',
            note: 'next right leftover',
            tone: 'orange',
            role: 'move',
            why: 'Move to the next leftover page of the right half.',
          },
          {
            match: 'write++',
            note: 'next buffer slot',
            tone: 'purple',
            role: 'move',
            why: 'Keep the write finger one past the last page written.',
          },
          {
            match: 'copy(nums[start:end], buffer[start:end])',
            note: 'copy the merged part back',
            tone: 'green',
            role: 'store',
            why: 'The buffer is only scratch: copying back means the parent job sees this range sorted in nums.',
          },
          {
            match: 'sortRange(0, len(nums))',
            note: 'the first job: the whole comic',
            tone: 'teal',
            role: 'recurse',
            why: 'One call on the whole row starts the chain of halves that sorts all 8 pages.',
          },
        ],
        cost: {
          time: 'log₂ n levels × n pages each → O(n log n)',
          space: 'one shared buffer of n pages → O(n)',
        },
      },
    },
  ],
};

export default spec;
