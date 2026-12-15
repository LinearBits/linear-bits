import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: timePoints = ["01:10", "23:50", "12:00", "00:20"] → 30.
 * Trace from the catalog solution:
 *   minutes [70, 1430, 720, 20] → sorted [20, 70, 720, 1430]
 *   res = 1440 − 1430 + 20 = 30 (the midnight wrap)
 *   i=1: 70 − 20 = 50 (not < 30)  i=2: 720 − 70 = 650  i=3: 1430 − 720 = 710
 *   return 30 (23:50 → 00:20).
 */

const unsorted = [70, 1430, 720, 20];
const sorted = [20, 70, 720, 1430];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-minimum-time-difference',
  title: 'How Minimum Time Difference works',
  kicker: 'Four alarm clocks, one round clock face, and the closest pair of rings',
  steps: [
    {
      id: 'story',
      label: 'The alarm clocks',
      title: 'Which two alarms ring closest?',
      tone: 'teal',
      body: [
        'Four alarms are set for **01:10**, **23:50**, **12:00** and **00:20**.',
        'Which two ring [[pink|closest together]], and how many minutes apart? Count the short way round the clock: 23:59 and 00:00 are just 1 minute apart.',
      ],
      note: 'Times are on a 24-hour clock. A day has 24 × 60 = 1440 minutes.',
      scene: {
        kind: 'story',
        headline: 'Fewest minutes between two alarms?',
        props: [
          { icon: 'clock', label: '01:10', sub: 'alarm 1', tone: 'blue' },
          { icon: 'clock', label: '23:50', sub: 'alarm 2', tone: 'orange' },
          { icon: 'clock', label: '12:00', sub: 'alarm 3', tone: 'green' },
          { icon: 'clock', label: '00:20', sub: 'alarm 4', tone: 'purple' },
        ],
        footer: 'Answer in minutes.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to look',
      title: 'Compare every pair?',
      tone: 'pink',
      body: [
        'The obvious way: compare every alarm with every other. 4 alarms make **6** pairs, but 1,000 alarms make almost half a million.',
        'The smart way: put the alarms **in order** first. Then the closest pair must be [[green|next-door neighbours]] in that order.',
      ],
      note: 'If two alarms are not neighbours, some alarm sits between them, and that one is closer to both.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the closest pair',
        cards: [
          {
            title: 'Every pair',
            lines: ['each alarm vs each other', '4 alarms → 6 pairs', '1,000 → 499,500 pairs'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Sort first',
            lines: ['put alarms in order', 'check neighbours only', 'plus the midnight pair'],
            value: 'fast',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'minutes',
      label: 'Turn into minutes',
      title: 'Every time becomes one number',
      tone: 'orange',
      body: [
        'Times like 01:10 are awkward to subtract. Turn each into **minutes after midnight**: hours × 60 + minutes.',
        '01:10 is 1 × 60 + 10 = [[orange|70]]. Now the alarms are plain numbers.',
      ],
      note: 'The Go code reads the four digits one by one: tens of hours × 600, hours × 60, tens of minutes × 10, minutes.',
      scene: {
        kind: 'array',
        headline: 'hours × 60 + minutes',
        showIndex: false,
        rows: [
          { label: 'hours', values: ['01', '23', '12', '00'] },
          { label: 'minutes', values: ['10', '50', '00', '20'] },
          { label: 'total', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Four alarms, split into hours and minutes.',
          },
          {
            hint: '01:10 → 1 × 60 + 10 = 70.',
            values: [
              ['01', '23', '12', '00'],
              ['10', '50', '00', '20'],
              [70, '', '', ''],
            ],
            marks: [{ row: 2, from: 0, tone: 'orange', style: 'fill' }],
            links: [{ from: [1, 0], to: [2, 0], tone: 'orange', label: '60 + 10' }],
          },
          {
            hint: '23:50 → 1430. 12:00 → 720. 00:20 → 20.',
            values: [['01', '23', '12', '00'], ['10', '50', '00', '20'], unsorted],
            marks: [{ row: 2, from: 0, to: 3, tone: 'orange', style: 'fill' }],
            board: [{ label: 'a day', value: '1440 minutes' }],
          },
        ],
      },
    },
    {
      id: 'sort',
      label: 'Put them in order',
      title: 'Sort the alarms',
      tone: 'purple',
      body: [
        'Sort the minutes from smallest to biggest: [[purple|20, 70, 720, 1430]]. That is 00:20, 01:10, 12:00, 23:50.',
      ],
      note: 'Sorting is the slowest part, n log n, and it is what lets us skip most pairs.',
      scene: {
        kind: 'array',
        headline: 'Minutes after midnight',
        rows: [{ label: 'minutes', values: unsorted }],
        frames: [
          {
            hint: 'In the order the alarms were given.',
          },
          {
            hint: 'Sorted: 20, 70, 720, 1430. Neighbours now sit side by side.',
            values: [sorted],
            fresh: true,
            marks: [{ from: 0, to: 3, tone: 'purple', style: 'fill' }],
          },
        ],
      },
    },
    {
      id: 'clock-face',
      label: 'The clock is a circle',
      title: 'Don’t forget the midnight neighbour',
      tone: 'teal',
      body: [
        'On a clock face, time goes round in a circle. After 23:50 comes midnight, then 00:20. So the **last** alarm and the **first** alarm are neighbours too!',
        'Across midnight the gap is 1440 − 1430 + 20 = [[teal|30]] minutes: 10 to reach midnight, then 20 more.',
      ],
      note: 'The clock face is not drawn to scale: the night alarms are spread out so you can read them.',
      scene: {
        kind: 'graph',
        headline: 'Four alarms around the clock face',
        nodes: [
          { id: '1430', x: 34, y: 12 },
          { id: '20', x: 66, y: 12 },
          { id: '70', x: 86, y: 40 },
          { id: '720', x: 50, y: 90 },
        ],
        edges: [
          { from: '20', to: '70', weight: 50 },
          { from: '70', to: '720', weight: 650 },
          { from: '720', to: '1430', weight: 710 },
          { from: '1430', to: '20', weight: 30 },
        ],
        frames: [
          {
            hint: 'Each line joins two neighbours. Its number is the gap in minutes.',
            tags: { '20': '00:20', '70': '01:10', '720': '12:00', '1430': '23:50' },
          },
          {
            hint: 'The line over the top crosses midnight: 23:50 to 00:20 is only 30 minutes.',
            tags: { '20': '00:20', '70': '01:10', '720': '12:00', '1430': '23:50' },
            nodes: { '1430': 'current', '20': 'current' },
            edges: [{ from: '1430', to: '20', tone: 'teal', style: 'bold' }],
            say: { text: 'last → first, round past midnight', tone: 'teal' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Check the neighbours',
      title: 'Check every neighbour gap',
      tone: 'green',
      body: [
        'The code starts with the [[teal|midnight gap]] as its best guess. Then it walks the sorted row and checks each gap between neighbours.',
        'A gap only replaces the best if it is **smaller**.',
      ],
      note: 'Four alarms → three side-by-side gaps plus the midnight one.',
      scene: {
        kind: 'array',
        headline: 'Sorted minutes',
        rows: [{ label: 'minutes', values: sorted }],
        frames: [
          {
            hint: 'Start with the midnight gap: 1440 − 1430 + 20 = 30.',
            hops: [{ from: 3, to: 0, tone: 'teal', label: 'wrap: 30' }],
            marks: [
              { from: 0, tone: 'teal', style: 'ring' },
              { from: 3, tone: 'teal', style: 'ring' },
            ],
            board: [{ label: 'best', value: '30', tone: 'pink' }],
          },
          {
            hint: 'i = 1: 70 − 20 = 50. Not smaller than 30.',
            pointers: [{ at: 1, label: 'i', tone: 'green' }],
            hops: [{ from: 0, to: 1, tone: 'green', label: '50' }],
            board: [
              { label: 'gap', value: '50', tone: 'green' },
              { label: 'best', value: '30', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 2: 720 − 70 = 650. Much bigger.',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            hops: [{ from: 1, to: 2, tone: 'green', label: '650' }],
            board: [
              { label: 'gap', value: '650', tone: 'green' },
              { label: 'best', value: '30', tone: 'pink' },
            ],
          },
          {
            hint: 'i = 3: 1430 − 720 = 710. Bigger again. The best stays 30.',
            pointers: [{ at: 3, label: 'i', tone: 'green' }],
            hops: [{ from: 2, to: 3, tone: 'green', label: '710' }],
            board: [
              { label: 'gap', value: '710', tone: 'green' },
              { label: 'best', value: '30', tone: 'pink' },
            ],
            say: { text: 'the midnight pair wins', tone: 'teal' },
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
        'The closest alarms are [[pink|23:50 and 00:20]], just **30** minutes apart across midnight.',
        'Without the wrap-around check we would have said 50 (00:20 and 01:10): wrong!',
      ],
      note: 'Answer: 30.',
      scene: {
        kind: 'array',
        headline: 'The four gaps, in minutes',
        showIndex: false,
        rows: [
          { label: 'from', values: sorted },
          { label: 'to', values: [70, 720, 1430, 20] },
          { label: 'gap', values: [50, 650, 710, 30] },
        ],
        frames: [
          {
            hint: '1430 → 20 means 23:50 → 00:20 the next day. Its gap, 30, is the smallest.',
            marks: [
              { row: 2, from: 3, tone: 'pink', style: 'fill' },
              { row: 2, from: 3, tone: 'pink', style: 'ring' },
              { row: 2, from: 0, to: 2, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '30 minutes', tone: 'pink' }],
            say: { text: '23:50 → 00:20 ✓', tone: 'green' },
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
        'mins is the row of minutes. res starts as the midnight gap, then the loop checks each pair of neighbours in the sorted row.',
      ],
      note: 'tp[2] is the colon, so the code skips it and reads digits 0, 1, 3 and 4.',
      scene: {
        kind: 'code',
        code: "import \"sort\"\n\nfunc findMinDifference(timePoints []string) int {\n\tmins := make([]int, len(timePoints))\n\tfor i, tp := range timePoints {\n\t\tmins[i] = int(tp[0]-'0')*600 + int(tp[1]-'0')*60 + int(tp[3]-'0')*10 + int(tp[4]-'0')\n\t}\n\tsort.Ints(mins)\n\tres := 1440 - mins[len(mins)-1] + mins[0]\n\tfor i := 1; i < len(mins); i++ {\n\t\tif d := mins[i] - mins[i-1]; d < res {\n\t\t\tres = d\n\t\t}\n\t}\n\treturn res\n}\n",
        notes: [
          {
            match: 'mins := make([]int, len(timePoints))',
            note: 'one minute-number per alarm',
            tone: 'orange',
            role: 'setup',
            why: 'Plain numbers are easy to sort and subtract; HH:MM strings are not.',
          },
          {
            match: 'for i, tp := range timePoints {',
            note: 'turn each alarm into minutes',
            tone: 'orange',
            role: 'loop',
            why: 'Every alarm must become a number before the row can be sorted.',
          },
          {
            match:
              "mins[i] = int(tp[0]-'0')*600 + int(tp[1]-'0')*60 + int(tp[3]-'0')*10 + int(tp[4]-'0')",
            note: 'HH:MM → minutes after midnight',
            tone: 'orange',
            role: 'store',
            why: 'tp[2] is the colon, so digits 0, 1, 3, 4 are read: 01:10 → 70.',
          },
          {
            match: 'sort.Ints(mins)',
            note: 'put the alarms in order',
            tone: 'purple',
            role: 'sort',
            why: 'Once sorted, the closest pair must be [[green|next-door neighbours]]: 20, 70, 720, 1430.',
          },
          {
            match: 'res := 1440 - mins[len(mins)-1] + mins[0]',
            note: 'the midnight gap: last → first',
            tone: 'teal',
            role: 'setup',
            why: 'The clock is a circle, so 23:50 and 00:20 are neighbours too: 1440 − 1430 + 20 = 30.',
          },
          {
            match: 'for i := 1; i < len(mins); i++ {',
            note: 'walk the neighbours',
            tone: 'green',
            role: 'loop',
            why: 'Only side-by-side pairs in the sorted row can be closest.',
          },
          {
            match: 'if d := mins[i] - mins[i-1]; d < res {',
            note: 'smaller gap? keep it',
            tone: 'green',
            role: 'compare',
            why: 'Gaps 50, 650 and 710 are all bigger than 30, so the best never changes.',
          },
          {
            match: 'res = d',
            note: 'new closest gap',
            tone: 'green',
            role: 'update',
            why: 'This would replace the best only when a neighbour pair is closer.',
          },
          {
            match: 'return res',
            note: 'the closest pair’s gap',
            tone: 'pink',
            role: 'result',
            why: '23:50 and 00:20 are **30** minutes apart across midnight.',
          },
        ],
        cost: {
          time: 'sorting n alarms → O(n log n)',
          space: 'the row of minutes → O(n)',
        },
      },
    },
  ],
};

export default spec;
