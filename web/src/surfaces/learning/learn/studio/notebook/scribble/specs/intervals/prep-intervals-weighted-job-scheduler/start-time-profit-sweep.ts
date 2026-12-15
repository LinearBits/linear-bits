import type { ArrayFrame, GridFrame, ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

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

const labels = ['1-3', '2-5', '3-10', '4-6', '6-9'];
const hours = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const row = (at: number, pay: string): SpecCell[] => hours.map((_, c) => (c === at ? pay : ''));
const cells: SpecCell[][] = [
  row(1, '$20'),
  row(2, '$20'),
  row(3, '$100'),
  row(4, '$70'),
  row(6, '$60'),
];
/** Columns each sorted job covers: [first hour, last hour]. */
const span: [number, number][] = [
  [1, 2],
  [2, 4],
  [3, 9],
  [4, 5],
  [6, 8],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const bar = (r: number, tone: Mark['tone'], style: Mark['style'] = 'fill'): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style,
});

/** The heap as two rows: each column is one plan {end, total pay}. */
const heapRows = (plans: [number, number][], slots: number): SpecCell[][] => [
  Array.from({ length: slots }, (_, k) => plans[k]?.[0] ?? ''),
  Array.from({ length: slots }, (_, k) => plans[k]?.[1] ?? ''),
];
type Pointer = NonNullable<ArrayFrame['pointers']>[number];
const top: Pointer[] = [{ row: 0, at: 0, label: 'top', tone: 'orange' }];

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
    {
      id: 'drain',
      label: 'Empty the heap',
      title: 'After the last job, bank what is left',
      tone: 'purple',
      body: [
        'No more jobs will come, so every plan still in the heap will finish. Pop them all and keep the [[green|biggest]] pay in best.',
      ],
      note: 'Without this last loop, the $150 plan would never be counted.',
      scene: {
        kind: 'array',
        headline: 'Pop every plan that is left',
        showIndex: false,
        rows: [
          { label: 'plan ends', values: [9, 10] },
          { label: 'plan pays', values: [150, 120] },
        ],
        frames: [
          {
            hint: 'Start: every job is placed. Two plans are left in the heap, and best = 90.',
            pointers: top,
            board: [{ label: 'best', value: '90', tone: 'green' }],
          },
          {
            hint: 'Pop the plan ending at 9: it pays 150, more than 90. best = 150.',
            fresh: true,
            values: [
              [10, ''],
              [120, ''],
            ],
            pointers: top,
            board: [
              { label: 'popped', value: 'ends 9, $150', tone: 'purple' },
              { label: 'best', value: '150', tone: 'green' },
            ],
          },
          {
            hint: 'Pop the plan ending at 10: it pays 120, less than 150. The heap is empty.',
            fresh: true,
            values: [
              ['', ''],
              ['', ''],
            ],
            board: [
              { label: 'popped', value: 'ends 10, $120', tone: 'purple' },
              { label: 'best', value: '150', tone: 'green' },
            ],
            say: { text: 'return best = 150', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '$150 from three back-to-back jobs',
      tone: 'pink',
      body: [
        'The $150 plan was 6–9 added to the $90 plan, which was 4–6 added to the $20 plan of 1–3 alone. So the jobs are [[green|1–3, 4–6, 6–9]].',
        'The $100 job only ever led to a $120 plan, which lost.',
      ],
      note: 'Answer: 150. The code keeps only totals, not the jobs in each plan; we traced which plan fed which.',
      scene: {
        kind: 'grid',
        headline: '1-3, 4-6, 6-9: $20 + $70 + $60',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Green bars never overlap: 4-6 starts after 1-3 ends, and 6-9 starts as 4-6 ends.',
            marks: [
              bar(0, 'green', 'done'),
              bar(1, 'faint'),
              bar(2, 'faint'),
              bar(3, 'green', 'done'),
              bar(4, 'green', 'done'),
            ],
            board: [{ label: 'answer', value: '$150', tone: 'pink' }],
            say: { text: '$20 + $70 + $60 = $150 ✓', tone: 'green' },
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
        'completedJob is a plan: when it ends and what it pays. completedJobHeap keeps the earliest end on top. The first loop is the sweep; the last loop empties the heap.',
      ],
      note: 'A plan that ends exactly when a job starts counts as over: <= lets jobs touch.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"container/heap"\n\t"sort"\n)\n\ntype Job struct {\n\tStart  int\n\tEnd    int\n\tProfit int\n}\n\ntype completedJob struct {\n\tend    int\n\tprofit int\n}\n\ntype completedJobHeap []completedJob\n\nfunc (jobs completedJobHeap) Len() int {\n\treturn len(jobs)\n}\n\nfunc (jobs completedJobHeap) Less(left, right int) bool {\n\treturn jobs[left].end < jobs[right].end\n}\n\nfunc (jobs completedJobHeap) Swap(left, right int) {\n\tjobs[left], jobs[right] = jobs[right], jobs[left]\n}\n\nfunc (jobs *completedJobHeap) Push(value interface{}) {\n\t*jobs = append(*jobs, value.(completedJob))\n}\n\nfunc (jobs *completedJobHeap) Pop() interface{} {\n\told := *jobs\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*jobs = old[:last]\n\treturn value\n}\n\nfunc maxProfit(jobs []Job) int {\n\tordered := append([]Job(nil), jobs...)\n\tsort.Slice(ordered, func(left, right int) bool {\n\t\treturn ordered[left].Start < ordered[right].Start\n\t})\n\tpending := completedJobHeap{}\n\theap.Init(&pending)\n\tbest := 0\n\tfor _, job := range ordered {\n\t\tfor pending.Len() > 0 && pending[0].end <= job.Start {\n\t\t\tcompleted := heap.Pop(&pending).(completedJob)\n\t\t\tif completed.profit > best {\n\t\t\t\tbest = completed.profit\n\t\t\t}\n\t\t}\n\t\theap.Push(&pending, completedJob{end: job.End, profit: best + job.Profit})\n\t}\n\tfor pending.Len() > 0 {\n\t\tcompleted := heap.Pop(&pending).(completedJob)\n\t\tif completed.profit > best {\n\t\t\tbest = completed.profit\n\t\t}\n\t}\n\treturn best\n}\n',
        notes: [
          {
            match: 'type completedJob struct',
            note: 'a plan: when it ends, what it pays',
            tone: 'pink',
            role: 'setup',
            why: 'Instead of the reference’s binary search for the last job that fits, each started plan waits in a heap with its end and total.',
          },
          {
            match: 'return len(jobs)',
            note: 'how many plans are waiting',
            tone: 'orange',
            role: 'result',
            why: 'Go’s heap package needs Len, Less, Swap, Push and Pop.',
          },
          {
            match: 'func (jobs completedJobHeap) Less(left, right int) bool',
            note: 'earliest-ending plan on top',
            tone: 'orange',
            role: 'compare',
            why: 'The plan that finishes first is the first one a later job could follow.',
          },
          {
            match: 'return jobs[left].end < jobs[right].end',
            note: 'earlier end wins',
            tone: 'orange',
            role: 'compare',
            why: '"<" makes it a min heap on end time.',
          },
          {
            match: 'jobs[left], jobs[right] = jobs[right], jobs[left]',
            note: 'swap two plans',
            tone: 'orange',
            role: 'move',
            why: 'Used by the heap package to keep the earliest end on top.',
          },
          {
            match: '*jobs = append(*jobs, value.(completedJob))',
            note: 'add a plan',
            tone: 'pink',
            role: 'push',
            why: 'heap.Push appends here, then floats it into place.',
          },
          {
            match: 'old := *jobs',
            note: 'the slice before popping',
            tone: 'green',
            role: 'setup',
            why: 'heap.Pop already moved the top to the end.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'green',
            role: 'lookup',
            why: 'Where the old top now sits.',
          },
          {
            match: 'value := old[last]',
            note: 'take that plan',
            tone: 'green',
            role: 'pop',
            why: 'Handed back by heap.Pop.',
          },
          {
            match: '*jobs = old[:last]',
            note: 'shrink by one',
            tone: 'green',
            role: 'pop',
            why: 'The plan has left the waiting heap.',
          },
          {
            match: 'return value',
            note: 'hand the plan back',
            tone: 'green',
            role: 'pop',
            why: 'heap.Pop passes this on: {3 20} at the 3-10 job, then {5 20} and {6 90} at 6-9.',
          },
          {
            match: 'ordered := append([]Job(nil), jobs...)',
            note: 'copy the jobs',
            tone: 'purple',
            role: 'setup',
            why: 'Sorting a copy leaves the caller’s list alone.',
          },
          {
            match: 'sort.Slice(ordered, func(left, right int) bool',
            note: 'line the jobs up',
            tone: 'blue',
            role: 'sort',
            why: 'Walking by start time means every plan that ended earlier is known when a job begins.',
          },
          {
            match: 'return ordered[left].Start < ordered[right].Start',
            note: 'sort by start time',
            tone: 'blue',
            role: 'compare',
            why: '1-3, 2-5, 3-10, 4-6, 6-9.',
          },
          {
            match: 'pending := completedJobHeap{}',
            note: 'plans still running',
            tone: 'orange',
            role: 'setup',
            why: 'A plan waits here until its last job ends.',
          },
          {
            match: 'heap.Init(&pending)',
            note: 'make it a heap',
            tone: 'orange',
            role: 'setup',
            why: 'Sets up heap order (trivial when empty).',
          },
          {
            match: 'best := 0',
            note: 'most money from finished plans',
            tone: 'green',
            role: 'setup',
            why: 'Only plans already over by now can be followed by the next job.',
          },
          {
            match: 'for _, job := range ordered',
            note: 'each job, earliest start first',
            tone: 'blue',
            role: 'loop',
            why: 'Every job starts a new plan built on the best finished one.',
          },
          {
            match: 'for pending.Len() > 0 && pending[0].end <= job.Start',
            note: 'top plan over by this start?',
            tone: 'green',
            role: 'loop',
            why: 'At 6-9, plans ending at 5 and 6 are both over, so both are popped.',
          },
          {
            match: 'completed := heap.Pop(&pending).(completedJob)',
            note: 'take the finished plan out',
            tone: 'green',
            role: 'pop',
            why: 'Starts only grow, so a plan over now stays over for every later job.',
          },
          {
            match: 'if completed.profit > best',
            note: 'bank it if it pays more',
            tone: 'green',
            role: 'compare',
            why: '{6 90} beats 20, so best becomes 90.',
          },
          {
            match: 'best = completed.profit',
            note: 'the new best finished plan',
            tone: 'green',
            role: 'update',
            why: 'Later jobs can build on this total.',
          },
          {
            match: 'heap.Push(&pending, completedJob{end: job.End, profit: best + job.Profit})',
            note: 'new plan: best + this pay',
            tone: 'pink',
            role: 'push',
            why: '6-9 pays $60 on top of 90 → plan {9 150}.',
          },
          {
            match: 'for pending.Len() > 0',
            note: 'no jobs left: empty the heap',
            tone: 'purple',
            role: 'loop',
            why: 'Plans still running after the last start never got counted in best.',
          },
          {
            match: 'completed := heap.Pop(&pending).(completedJob)',
            note: 'take each leftover plan',
            tone: 'purple',
            role: 'pop',
            why: '{9 150}, then {10 120}.',
          },
          {
            match: 'if completed.profit > best',
            note: 'pays more?',
            tone: 'purple',
            role: 'compare',
            why: '150 beats 90; 120 does not beat 150.',
          },
          {
            match: 'best = completed.profit',
            note: 'keep the richest',
            tone: 'purple',
            role: 'update',
            why: 'best becomes 150.',
          },
          {
            match: 'return best',
            note: 'the richest finished plan',
            tone: 'pink',
            role: 'result',
            why: '1-3, 4-6, 6-9: $20 + $70 + $60 = [[pink|$150]].',
          },
        ],
        cost: {
          time: 'a sort + one push and one pop per plan → O(n log n)',
          space: 'the sorted copy and the heap of plans → O(n)',
        },
      },
    },
  ],
};

export default spec;
