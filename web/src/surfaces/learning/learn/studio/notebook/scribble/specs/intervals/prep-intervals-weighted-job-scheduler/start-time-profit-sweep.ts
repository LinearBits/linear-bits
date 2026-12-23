import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/prep-intervals-weighted-job-scheduler/start-time-profit-sweepPart2';
import {
  bar,
  cells,
  hours,
  labels,
  span,
  top,
} from '../_parts/prep-intervals-weighted-job-scheduler/start-time-profit-sweepShared';

/*
 * Example: jobs {start, end, profit} (1,3,20) (2,5,20) (3,10,100) (4,6,70) (6,9,60) → 150.
 * Instrumented variant (sorted by start; heap of {end, profit} plans in Go's slice order):
 *   1-3  $20 : heap empty                       → push {3 20}       heap [{3 20}]
 *   2-5  $20 : top end 3 > 2                    → push {5 20}       heap [{3 20} {5 20}]
 *   3-10 $100: pop {3 20} → best 20; top 5 > 3  → push {10 120}     heap [{5 20} {10 120}]
 *   4-6  $70 : top end 5 > 4                    → push {6 90}       heap [{5 20} {10 120} {6 90}]
 *   6-9  $60 : pop {5 20} → best 20; pop {6 90} → best 90; top 10 > 6
 *                                               → push {9 150}      heap [{9 150} {10 120}]
 *   drain: pop {9 150} → best 150; pop {10 120} → best stays 150 → return 150
 * Plan {9 150} = 6-9 after {6 90} = 4-6 after {3 20} = 1-3: $20 + $70 + $60.
 * Grid: one row per job (sorted by start), column c is the hour from c to c + 1;
 * the job's pay is written in its first hour.
 */

/** The heap as two rows: each column is one plan {end, total pay}. */
const heapRows = (plans: [number, number][], slots: number): SpecCell[][] => [
  Array.from({ length: slots }, (_, k) => plans[k]?.[0] ?? ''),
  Array.from({ length: slots }, (_, k) => plans[k]?.[1] ?? ''),
];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-weighted-job-scheduler',
  solution: {
    approachId: 'start-time-profit-sweep',
    label: 'Start-time profit sweep',
    file: 'variants/start-time-profit-sweep.go',
  },
  title: 'Weighted Jobs by a start-time sweep',
  kicker: 'Walk the day in start order, banking every plan that has already finished',
  steps: [
    {
      id: 'story',
      label: 'Five job offers',
      title: 'Which jobs earn the most?',
      tone: 'teal',
      body: [
        'You walk dogs after school. Five offers come in: 1–3 for $20, 2–5 for $20, 3–10 for $100, 4–6 for $70 and 6–9 for $60.',
        'You can only do one job at a time, but one can start the minute another ends. Pick jobs to earn the [[pink|most money]].',
      ],
      note: 'Each offer is start hour, end hour and pay. Overlapping jobs cannot both be taken.',
      scene: {
        kind: 'story',
        headline: 'Most money, no two jobs at once',
        props: [
          { icon: 'envelope', label: '5 offers', sub: 'start, end, pay', tone: 'blue', badge: '5' },
          { icon: 'person', label: 'Just you', sub: 'one job at a time', tone: 'orange' },
          { icon: 'coin', label: 'Most money', sub: 'best total pay', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'earn', tone: 'faint', dashed: true },
        ],
        footer: 'This time: walk the day in start order.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A notebook by end, or a sweep by start?',
      tone: 'pink',
      body: [
        'The main way sorts the jobs by **end** and fills a notebook: for each job, skip it or take it, with a binary search for the last job that ended in time.',
        'This way walks the day in **start** order. It keeps unfinished plans in a [[orange|min-heap]] by finish time, and one number, [[green|best]]: the most money from plans that are already over.',
      ],
      note: 'Both take O(n log n) time and O(n) memory. This one needs no binary search: the heap hands over finished plans in order.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to choose jobs',
        cards: [
          {
            title: 'Sort by end',
            lines: ['notebook of best totals', 'binary search the fit', 'the main way'],
            value: 'O(n log n)',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Start sweep',
            lines: ['jobs by start time', 'heap of plans by end', 'bank plans as they end'],
            value: 'O(n log n)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the start-time sweep.',
      },
    },
    {
      id: 'plans',
      label: 'Plans that are over',
      title: 'A new job follows the best finished plan',
      tone: 'orange',
      body: [
        'A **plan** is a chain of jobs, noted as two numbers: when it finishes and how much it pays.',
        'When a job starts, any plan that is [[green|over]] by then can be followed by it. Only the richest of those matters, so add the job’s pay to that one and you get a new plan.',
      ],
      note: 'Plans still running when the job starts cannot be followed by it: they wait in the heap.',
      scene: {
        kind: 'grid',
        headline: 'Job 6-9 starts at hour 6',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Job 6-9 starts at hour 6. Which plans are already over by then?',
            marks: [
              bar(0, 'faint'),
              bar(1, 'faint'),
              bar(2, 'faint'),
              bar(3, 'faint'),
              bar(4, 'blue'),
            ],
          },
          {
            hint: 'Over by 6: 1-3 alone ($20), 2-5 alone ($20), and 1-3 then 4-6 ($90).',
            marks: [
              bar(0, 'green'),
              bar(1, 'orange'),
              bar(2, 'purple'),
              bar(3, 'green'),
              bar(4, 'blue'),
            ],
            board: [
              { label: 'over by 6', value: '$20, $20, $90', tone: 'green' },
              { label: 'still on', value: '1-3 then 3-10', tone: 'purple' },
            ],
          },
          {
            hint: 'Follow the best, $90, with 6-9: $90 + $60 = $150, a new plan ending at 9.',
            marks: [
              bar(0, 'green'),
              bar(1, 'faint'),
              bar(2, 'faint'),
              bar(3, 'green'),
              bar(4, 'green'),
            ],
            arrows: [{ from: [3, 5], to: [4, 6], tone: 'green', label: 'then' }],
            board: [
              { label: 'best', value: '$90', tone: 'green' },
              { label: 'new plan', value: 'ends 9, $150', tone: 'pink' },
            ],
            say: { text: 'best finished plan + this job’s pay', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort by start',
      title: 'Line the jobs up by start time',
      tone: 'blue',
      body: [
        'Sort a copy of the jobs so the one that **starts first** comes first. The sweep will meet them in this order, like hours on a clock.',
      ],
      note: 'Each box is one hour: box 4 is the hour from 4 to 5. The pay is written in the job’s first hour.',
      scene: {
        kind: 'grid',
        headline: 'Five jobs, sorted by where they start',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Top to bottom the jobs start at 1, 2, 3, 4, 6.',
            marks: span.map((_, r) => bar(r, r % 2 === 0 ? 'blue' : 'purple')),
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'The sweep',
      title: 'Bank the finished plans, then add a job',
      tone: 'green',
      body: [
        'For each job: while the plan on top of the heap is [[green|over by this start]], pop it and keep the bigger of its pay and best. Then push a new plan: this job’s end, and best + its pay.',
      ],
      note: 'Each column is one plan in the heap: when it ends, and what it pays. The earliest end is always on top.',
      scene: {
        kind: 'array',
        headline: 'The heap of plans, earliest end on top',
        showIndex: false,
        rows: [
          { label: 'plan ends', values: heapRows([], 3)[0]! },
          { label: 'plan pays', values: heapRows([], 3)[1]! },
        ],
        frames: [
          {
            hint: 'Start: no plans in the heap yet, and best = 0.',
            board: [{ label: 'best', value: '0', tone: 'green' }],
          },
          {
            hint: 'Job 1-3 ($20): no plan is over yet. Push a plan: ends at 3, pays 0 + 20 = 20.',
            fresh: true,
            values: heapRows([[3, 20]], 3),
            pointers: top,
            marks: [{ row: 0, from: 0, to: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'job', value: '1-3, $20', tone: 'blue' },
              { label: 'best', value: '0', tone: 'green' },
              { label: 'push', value: 'ends 3, $20', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 2-5 ($20): the top plan ends at 3, after 2. Not over. Push ends 5, pays 20.',
            fresh: true,
            values: heapRows(
              [
                [3, 20],
                [5, 20],
              ],
              3,
            ),
            pointers: top,
            marks: [{ row: 0, from: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'job', value: '2-5, $20', tone: 'blue' },
              { label: 'check', value: '3 ≤ 2? no', tone: 'orange' },
              { label: 'push', value: 'ends 5, $20', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 3-10 ($100): the top plan ends at 3 ≤ 3. It is over: pop it. best = 20.',
            fresh: true,
            values: heapRows([[5, 20]], 3),
            pointers: top,
            board: [
              { label: 'job', value: '3-10, $100', tone: 'blue' },
              { label: 'check', value: '3 ≤ 3? yes', tone: 'green' },
              { label: 'best', value: '20', tone: 'green' },
            ],
          },
          {
            hint: 'The next top ends at 5, after 3: stop. Push ends 10, pays 20 + 100 = 120.',
            fresh: true,
            values: heapRows(
              [
                [5, 20],
                [10, 120],
              ],
              3,
            ),
            pointers: top,
            marks: [{ row: 0, from: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'check', value: '5 ≤ 3? no', tone: 'orange' },
              { label: 'best', value: '20', tone: 'green' },
              { label: 'push', value: 'ends 10, $120', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 4-6 ($70): top ends at 5, after 4. Nothing to bank. Push ends 6, pays 20 + 70 = 90.',
            fresh: true,
            values: heapRows(
              [
                [5, 20],
                [10, 120],
                [6, 90],
              ],
              3,
            ),
            pointers: top,
            marks: [{ row: 0, from: 2, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'job', value: '4-6, $70', tone: 'blue' },
              { label: 'check', value: '5 ≤ 4? no', tone: 'orange' },
              { label: 'push', value: 'ends 6, $90', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 6-9 ($60): the top ends at 5 ≤ 6. Pop it. It pays 20, no more than best.',
            fresh: true,
            values: heapRows(
              [
                [6, 90],
                [10, 120],
              ],
              3,
            ),
            pointers: top,
            board: [
              { label: 'job', value: '6-9, $60', tone: 'blue' },
              { label: 'check', value: '5 ≤ 6? yes', tone: 'green' },
              { label: 'best', value: '20', tone: 'green' },
            ],
          },
          {
            hint: 'The next top ends at 6 ≤ 6: over too. Pop it. It pays 90, so best = 90.',
            fresh: true,
            values: heapRows([[10, 120]], 3),
            pointers: top,
            board: [
              { label: 'check', value: '6 ≤ 6? yes', tone: 'green' },
              { label: 'best', value: '90', tone: 'green' },
            ],
          },
          {
            hint: 'The top ends at 10, after 6: stop. Push ends 9, pays 90 + 60 = 150.',
            fresh: true,
            values: heapRows(
              [
                [9, 150],
                [10, 120],
              ],
              3,
            ),
            pointers: top,
            marks: [{ row: 0, from: 0, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'check', value: '10 ≤ 6? no', tone: 'orange' },
              { label: 'best', value: '90', tone: 'green' },
              { label: 'push', value: 'ends 9, $150', tone: 'pink' },
            ],
            say: { text: 'the new plan ends soonest, so it sits on top', tone: 'faint' },
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
