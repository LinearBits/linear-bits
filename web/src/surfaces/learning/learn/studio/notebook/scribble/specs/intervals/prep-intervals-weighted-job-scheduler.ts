import type { GridFrame, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: jobs {start, end, profit} (1,3,20) (2,5,20) (3,10,100) (4,6,70) (6,9,60) → 150.
 * Trace from the catalog solution (sorted by end):
 *   sorted J0 (1,3,20) J1 (2,5,20) J2 (4,6,70) J3 (6,9,60) J4 (3,10,100)
 *   dp[0] = 20
 *   i=1: search lo 0 hi 0: mid 0 end 3 > 2 → prev −1; take 20, skip 20 → dp 20
 *   i=2: mid 0 end 3 ≤ 4 res 0; mid 1 end 5 > 4 → prev 0; take 70+20 = 90, skip 20 → 90
 *   i=3: lo 0 hi 2: mid 1 end 5 ≤ 6 res 1 lo 2; mid 2 end 6 ≤ 6 res 2 lo 3 → prev 2;
 *        take 60+90 = 150, skip 90 → 150
 *   i=4: mid 1 end 5 > 3 hi 0; mid 0 end 3 ≤ 3 res 0 → prev 0; take 100+20 = 120, skip 150 → 150
 *   dp [20, 20, 90, 150, 150] → return 150
 * Brute force over all 32 sets agrees: best = J0 + J2 + J3 = 20 + 70 + 60 = 150.
 * Biggest-pay-first greedy takes (3,10,100) then (1,3,20) = 120.
 * Grid: one row per job (sorted by end), column c is the hour from c to c + 1;
 * the job's pay is written in its first hour.
 */

const labels = ['1-3', '2-5', '4-6', '6-9', '3-10'];
const hours = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
const row = (at: number, pay: string): SpecCell[] => hours.map((_, c) => (c === at ? pay : ''));
const cells: SpecCell[][] = [
  row(1, '$20'),
  row(2, '$20'),
  row(4, '$70'),
  row(6, '$60'),
  row(3, '$100'),
];
/** Columns each sorted job covers: [first hour, last hour]. */
const span: [number, number][] = [
  [1, 2],
  [2, 4],
  [4, 5],
  [6, 8],
  [3, 9],
];

type Mark = NonNullable<GridFrame['marks']>[number];
const bar = (r: number, tone: Mark['tone'], style: Mark['style'] = 'fill'): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style,
});

const ends = [3, 5, 6, 9, 10];
const pays = [20, 20, 70, 60, 100];
const blank = ['', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-intervals-weighted-job-scheduler',
  title: 'How Weighted Job Scheduler works',
  kicker: 'Five paid jobs, one pair of hands, and a notebook of best totals',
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
        footer: 'Offers: 1-3 $20, 2-5 $20, 3-10 $100, 4-6 $70, 6-9 $60',
      },
    },
    {
      id: 'ideas',
      label: 'Obvious ideas',
      title: 'Grab the big job, or try everything?',
      tone: 'pink',
      body: [
        'Grabbing the [[red|biggest pay]] first takes 3–10 for $100. It blocks almost the whole day, so only 1–3 still fits: $120 in total.',
        'Trying every set of jobs does find the best, but each new job doubles the sets: 5 jobs make 32, and 40 jobs make about a million million.',
      ],
      note: 'The best plan here is 1–3, 4–6 and 6–9: $20 + $70 + $60 = $150, more than the $100 job alone can lead to.',
      scene: {
        kind: 'cards',
        headline: 'Three ways to choose jobs',
        cards: [
          {
            title: 'Biggest pay',
            lines: ['take $100 first', 'only 1-3 fits', '$100 + $20'],
            value: '$120',
            tone: 'red',
            icon: 'coin',
          },
          {
            title: 'Every set',
            lines: ['try all the mixes', '5 jobs → 32 sets', 'doubles each job'],
            value: 'slow',
            tone: 'orange',
            icon: 'dice',
          },
          {
            title: 'Best so far',
            lines: ['sort by end time', 'skip or take each', 'note the best'],
            value: '$150',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Sort by end',
      title: 'Line the jobs up by end time',
      tone: 'blue',
      body: [
        'Sort the jobs so the one that **ends first** comes first. Now every job that could come before a job sits above it in the list.',
        'We will fill a notebook: for each job, the [[green|best total]] using only that job and the ones above it.',
      ],
      note: 'Each box is one hour: box 4 is the hour from 4 to 5. The pay is written in the job’s first hour.',
      scene: {
        kind: 'grid',
        headline: 'Five jobs, sorted by where they end',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Top to bottom the jobs end at 3, 5, 6, 9, 10.',
            marks: span.map((_, r) => bar(r, r % 2 === 0 ? 'blue' : 'purple')),
          },
        ],
      },
    },
    {
      id: 'choice',
      label: 'Skip it or take it',
      title: 'Each job: skip it or take it',
      tone: 'orange',
      body: [
        'Look at job 4–6. [[orange|Skip it]], and the best you can do is the best of the jobs above it. [[green|Take it]], and you earn its pay plus the best of the jobs that are **over by hour 4**.',
        'The bigger of the two goes in the notebook.',
      ],
      note: 'best[i] = max(best[i − 1], pay + best[last job that ends by the start])',
      scene: {
        kind: 'grid',
        headline: 'Job 4-6: skip or take?',
        rowLabels: labels,
        colLabels: hours,
        cells,
        frames: [
          {
            hint: 'Skip 4-6: only 1-3 and 2-5 are left above it. They overlap, so the best is $20.',
            marks: [
              bar(0, 'orange'),
              bar(1, 'orange'),
              bar(2, 'faint', 'cross'),
              bar(3, 'faint'),
              bar(4, 'faint'),
            ],
            board: [{ label: 'skip', value: '$20', tone: 'orange' }],
          },
          {
            hint: 'Take 4-6 for $70. 1-3 is over by hour 4, so add its $20: $90 in total.',
            marks: [
              bar(0, 'green'),
              bar(1, 'faint'),
              bar(2, 'green'),
              bar(3, 'faint'),
              bar(4, 'faint'),
            ],
            arrows: [{ from: [0, 2], to: [2, 4], tone: 'green', label: 'then' }],
            board: [
              { label: 'skip', value: '$20', tone: 'orange' },
              { label: 'take', value: '$70 + $20 = $90', tone: 'green' },
              { label: 'best', value: '$90', tone: 'pink' },
            ],
            say: { text: '2-5 runs past 4, so it cannot join 4-6', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'search',
      label: 'Find the last fit',
      title: 'Which job ended in time? Halve the list',
      tone: 'purple',
      body: [
        'To take job 6–9 we need the **last** job above it that ends by hour 6. The end times are sorted, so we can halve the search each time: [[purple|binary search]].',
        'If the middle job ends in time, remember it and look to its right for a later one; if not, look to its left.',
      ],
      note: 'An end equal to the start (6 ≤ 6) counts as in time: the jobs only touch.',
      scene: {
        kind: 'array',
        headline: 'Last end ≤ 6 among jobs 0 to 2',
        rows: [{ label: 'end', values: ends }],
        frames: [
          {
            hint: 'Start: job 3 (6-9) starts at 6. Search jobs 0 to 2: lo = 0, hi = 2.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [{ from: 3, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'start', value: '6', tone: 'pink' },
              { label: 'found', value: 'none yet', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 1: ends at 5 ≤ 6, in time. Remember job 1, look right: lo = 2.',
            pointers: [
              { at: 0, label: 'lo', tone: 'blue' },
              { at: 1, label: 'mid', tone: 'purple' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'pink', style: 'ring' },
              { from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'check', value: '5 ≤ 6 ✓', tone: 'green' },
              { label: 'found', value: 'job 1', tone: 'purple' },
            ],
          },
          {
            hint: 'mid = 2: ends at 6 ≤ 6, in time too. Remember job 2: lo = 3.',
            pointers: [
              { at: 2, label: 'lo', tone: 'blue' },
              { at: 2, label: 'mid', tone: 'purple' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'check', value: '6 ≤ 6 ✓', tone: 'green' },
              { label: 'found', value: 'job 2', tone: 'purple' },
            ],
          },
          {
            hint: 'lo = 3 has passed hi = 2: stop. The last job over by 6 is job 2 (4-6).',
            pointers: [
              { at: 3, label: 'lo', tone: 'blue' },
              { at: 2, label: 'hi', tone: 'orange' },
            ],
            marks: [
              { from: 3, tone: 'pink', style: 'ring' },
              { from: 2, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'prev', value: 'job 2', tone: 'purple' }],
            say: { text: '2 looks instead of 3', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'notebook',
      label: 'Fill the notebook',
      title: 'Fill in the best total, job by job',
      tone: 'green',
      body: [
        'Go down the sorted jobs. For each: [[orange|skip]] = the best total just above; [[green|take]] = its pay + the best total at the last job that ended in time.',
        'Write the bigger one in the **best** row.',
      ],
      note: 'The orange ring is the skip total; the green arrow brings in the take total from the job that ended in time.',
      scene: {
        kind: 'array',
        headline: 'best = max(skip, pay + earlier best)',
        rows: [
          { label: 'end', values: ends },
          { label: 'pay', values: pays },
          { label: 'best', values: blank },
        ],
        frames: [
          {
            hint: 'Start: jobs sorted by end. The best row is empty.',
          },
          {
            hint: 'Job 0 (1-3) is the only one so far: best = its pay, 20.',
            values: [ends, pays, [20, '', '', '', '']],
            pointers: [{ row: 2, at: 0, label: 'i', tone: 'blue' }],
            board: [{ label: 'best[0]', value: '20', tone: 'pink' }],
          },
          {
            hint: 'Job 1 (2-5): nothing ends by 2, so take = 20. skip = 20. Tie: best = 20.',
            values: [ends, pays, [20, 20, '', '', '']],
            pointers: [{ row: 2, at: 1, label: 'i', tone: 'blue' }],
            marks: [{ row: 2, from: 0, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'skip', value: '20', tone: 'orange' },
              { label: 'take', value: '20 (none fit)', tone: 'green' },
              { label: 'best[1]', value: '20', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 2 (4-6): job 0 ended by 4. take = 70 + 20 = 90, skip = 20. best = 90.',
            values: [ends, pays, [20, 20, 90, '', '']],
            pointers: [{ row: 2, at: 2, label: 'i', tone: 'blue' }],
            marks: [{ row: 2, from: 1, tone: 'orange', style: 'ring' }],
            hops: [{ row: 2, from: 0, to: 2, tone: 'green' }],
            board: [
              { label: 'skip', value: '20', tone: 'orange' },
              { label: 'take', value: '70 + 20 = 90', tone: 'green' },
              { label: 'best[2]', value: '90', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 3 (6-9): job 2 ended by 6. take = 60 + 90 = 150, skip = 90. best = 150.',
            values: [ends, pays, [20, 20, 90, 150, '']],
            pointers: [{ row: 2, at: 3, label: 'i', tone: 'blue' }],
            marks: [{ row: 2, from: 2, tone: 'orange', style: 'ring' }],
            hops: [{ row: 2, from: 2, to: 3, tone: 'green' }],
            board: [
              { label: 'skip', value: '90', tone: 'orange' },
              { label: 'take', value: '60 + 90 = 150', tone: 'green' },
              { label: 'best[3]', value: '150', tone: 'pink' },
            ],
          },
          {
            hint: 'Job 4 (3-10): only job 0 ended by 3. take = 100 + 20 = 120, skip = 150. Skip!',
            values: [ends, pays, [20, 20, 90, 150, 150]],
            pointers: [{ row: 2, at: 4, label: 'i', tone: 'blue' }],
            marks: [{ row: 2, from: 3, tone: 'orange', style: 'ring' }],
            hops: [{ row: 2, from: 0, to: 4, tone: 'green' }],
            board: [
              { label: 'skip', value: '150', tone: 'orange' },
              { label: 'take', value: '100 + 20 = 120', tone: 'green' },
              { label: 'best[4]', value: '150', tone: 'pink' },
            ],
            say: { text: 'the $100 job loses to 150', tone: 'orange' },
          },
          {
            hint: 'The last box holds the best total for all five jobs: 150.',
            marks: [{ row: 2, from: 4, tone: 'pink', style: 'ring' }],
            board: [{ label: 'answer', value: '150', tone: 'pink' }],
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
        'Follow the takes back: 150 came from taking 6–9, which built on 90 from taking 4–6, which built on 20 from 1–3. So the plan is [[green|1–3, 4–6, 6–9]].',
        'The big $100 job is left out. That is how the answer beats grabbing the biggest pay.',
      ],
      note: 'Answer: 150. The code returns only the total; it does not list the jobs.',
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
              bar(2, 'green', 'done'),
              bar(3, 'green', 'done'),
              bar(4, 'faint'),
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
        'lastNotOverlapJob is the binary search. In maxProfit, dp is the best row: profit starts as the take total, and dp[i-1] is the skip total.',
      ],
      note: 'When skip and take tie (job 1), the code writes the take total. Both are 20, so the notebook is the same.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype Job struct {\n\tStart  int\n\tEnd    int\n\tProfit int\n}\n\nfunc lastNotOverlapJob(jobs []Job, idx int) int {\n\tlo, hi := 0, idx-1\n\tres := -1\n\tfor lo <= hi {\n\t\tmid := lo + (hi-lo)/2\n\t\tif jobs[mid].End <= jobs[idx].Start {\n\t\t\tres = mid\n\t\t\tlo = mid + 1\n\t\t} else {\n\t\t\thi = mid - 1\n\t\t}\n\t}\n\treturn res\n}\n\nfunc maxProfit(jobs []Job) int {\n\tif len(jobs) == 0 {\n\t\treturn 0\n\t}\n\tsorted := make([]Job, len(jobs))\n\tcopy(sorted, jobs)\n\tsort.Slice(sorted, func(i, j int) bool {\n\t\treturn sorted[i].End < sorted[j].End\n\t})\n\tn := len(sorted)\n\tdp := make([]int, n)\n\tdp[0] = sorted[0].Profit\n\tfor i := 1; i < n; i++ {\n\t\tprofit := sorted[i].Profit\n\t\tprev := lastNotOverlapJob(sorted, i)\n\t\tif prev != -1 {\n\t\t\tprofit += dp[prev]\n\t\t}\n\t\tif dp[i-1] > profit {\n\t\t\tdp[i] = dp[i-1]\n\t\t} else {\n\t\t\tdp[i] = profit\n\t\t}\n\t}\n\treturn dp[n-1]\n}\n',
        notes: [
          {
            match: 'lo, hi := 0, idx-1',
            note: 'search the jobs above this one',
            tone: 'purple',
            role: 'setup',
            why: 'Only jobs that end earlier sit above this one in the sorted list.',
          },
          {
            match: 'res := -1',
            note: 'none found yet',
            tone: 'purple',
            role: 'setup',
            why: '−1 means no earlier job ends in time.',
          },
          {
            match: 'for lo <= hi',
            note: 'halve until nothing is left',
            tone: 'purple',
            role: 'loop',
            why: 'The end times are sorted, so halving finds the last fitting job fast.',
          },
          {
            match: 'mid := lo + (hi-lo)/2',
            note: 'look at the middle job',
            tone: 'purple',
            role: 'setup',
            why: 'Its end time tells us which half to keep.',
          },
          {
            match: 'if jobs[mid].End <= jobs[idx].Start',
            note: 'ends in time? remember it',
            tone: 'green',
            role: 'compare',
            why: 'A job may end the very minute the next one starts, so ≤ is allowed.',
          },
          {
            match: 'res = mid',
            note: 'the best fit so far',
            tone: 'green',
            role: 'update',
            why: 'This job fits; a later one might fit too.',
          },
          {
            match: 'lo = mid + 1',
            note: 'look right for a later one',
            tone: 'purple',
            role: 'move',
            why: 'We want the **last** job that ends in time.',
          },
          {
            match: 'hi = mid - 1',
            note: 'too late: look left',
            tone: 'purple',
            role: 'move',
            why: 'This job ends after the start, so only earlier ones can fit.',
          },
          {
            match: 'return res',
            note: 'last job over in time (or −1)',
            tone: 'purple',
            role: 'result',
            why: 'For 4–6 that is job 1–3.',
          },
          {
            match: 'if len(jobs) == 0',
            note: 'no offers?',
            tone: 'red',
            role: 'guard',
            why: 'With no jobs there is nothing to earn, and dp[0] would crash.',
          },
          {
            match: 'return 0',
            note: 'no money',
            tone: 'red',
            role: 'result',
            why: 'An empty day earns $0.',
          },
          {
            match: 'sorted := make',
            note: 'room for a copy',
            tone: 'blue',
            role: 'setup',
            why: 'Sort a copy so the caller’s list stays the same.',
          },
          {
            match: 'copy(sorted, jobs)',
            note: 'copy the offers',
            tone: 'blue',
            role: 'setup',
            why: 'The copy holds all five jobs.',
          },
          {
            match: 'sort.Slice(sorted',
            note: 'line the jobs up…',
            tone: 'blue',
            role: 'sort',
            why: 'Every job that could come before a job must sit above it.',
          },
          {
            match: 'return sorted[i].End < sorted[j].End',
            note: 'sort by end time',
            tone: 'blue',
            role: 'sort',
            why: 'Ends first come first: 1–3, 2–5, 4–6, 6–9, 3–10.',
          },
          {
            match: 'n := len(sorted)',
            note: 'five jobs',
            tone: 'teal',
            role: 'setup',
            why: 'One notebook box per job.',
          },
          {
            match: 'dp := make',
            note: 'the notebook: best total per job',
            tone: 'green',
            role: 'setup',
            why: 'dp[i] is the best total using job i and the jobs above it.',
          },
          {
            match: 'dp[0] = sorted[0].Profit',
            note: 'first job: its own pay',
            tone: 'pink',
            role: 'store',
            why: 'With only 1–3 to choose from, the best is to take it: $20.',
          },
          {
            match: 'for i := 1; i < n; i++',
            note: 'job by job, down the list',
            tone: 'green',
            role: 'loop',
            why: 'Each job’s box needs the boxes above it, already filled.',
          },
          {
            match: 'profit := sorted[i].Profit',
            note: 'take it: start with its pay',
            tone: 'green',
            role: 'setup',
            why: 'Taking job 4–6 earns $70 right away.',
          },
          {
            match: 'prev := lastNotOverlapJob',
            note: 'last job over in time',
            tone: 'purple',
            role: 'recurse',
            why: 'Taking this job only fits with jobs that end by its start.',
          },
          {
            match: 'if prev != -1',
            note: 'did some job end in time?',
            tone: 'green',
            role: 'guard',
            why: 'If no job ends in time, taking this one earns just its own pay.',
          },
          {
            match: 'profit += dp[prev]',
            note: 'take = pay + that best',
            tone: 'green',
            role: 'update',
            why: '4–6 builds on 1–3’s best: 70 + 20 = 90.',
          },
          {
            match: 'if dp[i-1] > profit',
            note: 'skip wins?',
            tone: 'orange',
            role: 'compare',
            why: 'Skipping keeps the best total of the jobs above; taking may earn more.',
          },
          {
            match: 'dp[i] = dp[i-1]',
            note: 'skip: copy the box above',
            tone: 'orange',
            role: 'store',
            why: 'For 3–10, skipping keeps 150 — better than taking it, 100 + 20 = 120.',
          },
          {
            match: 'dp[i] = profit',
            note: 'take: write the bigger total',
            tone: 'green',
            role: 'store',
            why: '6–9 gives 60 + 90 = 150.',
          },
          {
            match: 'return dp[n-1]',
            note: 'the last box: best total',
            tone: 'pink',
            role: 'result',
            why: '[[pink|$150]] from 1–3, 4–6 and 6–9.',
          },
        ],
        cost: {
          time: 'sort + a binary search per job → O(n log n)',
          space: 'the sorted copy and dp → O(n)',
        },
      },
    },
  ],
};

export default spec;
