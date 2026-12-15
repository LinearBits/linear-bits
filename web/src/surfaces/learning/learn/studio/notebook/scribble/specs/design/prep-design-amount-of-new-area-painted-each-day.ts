import type { ArrayFrame, ArrayScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: paint = [[1,4], [5,7], [0,8], [2,9]] (Mon, Tue, Wed, Thu) → [3, 2, 3, 1].
 * jump (the signs) after each day, from the catalog solution:
 *   Mon [0 2 3 4 0 0 0 0 0 0]
 *   Tue [0 2 3 4 0 6 7 0 0 0]
 *   Wed [1 8 8 8 5 8 8 8 0 0]  (old signs 1–3 and 5–6 rewritten to Wednesday's end, 8)
 *   Thu [1 8 9 8 5 8 8 8 9 0]  (plank 2: sign said 8 → one hop to 8, rewritten to 9)
 * The sign row is the code's jump array (0 drawn empty). The fence row, with
 * the day each plank was first painted, is only a picture for our eyes.
 */

const _ = '';

/** A 10-box row: `cells` lists [index, text] pairs, the rest empty. */
const row = (...cells: [number, string][]) => {
  const out: string[] = Array.from({ length: 10 }, () => _);
  for (const [at, text] of cells) out[at] = text;
  return out;
};

type Marks = NonNullable<ArrayFrame['marks']>;
type Pointers = NonNullable<ArrayFrame['pointers']>;

const stretch = (from: number, to: number): Marks[number] => ({
  row: 1,
  from,
  to: to - 1,
  tone: 'orange',
  style: 'bracket',
});

/** A freshly painted plank: its fence box and its new sign, shaded green. */
const fresh = (at: number): Marks => [
  { row: 0, from: at, tone: 'green', style: 'fill' },
  { row: 1, from: at, tone: 'green', style: 'fill' },
];

const walker = (i: number | null, end: number): Pointers => [
  ...(i === null ? [] : [{ row: 1, at: i, label: 'i', tone: 'blue' as const }]),
  { row: 1, at: end, label: 'end', tone: 'red' },
];

const mon = row([1, 'Mon'], [2, 'Mon'], [3, 'Mon']);
const tue = row([1, 'Mon'], [2, 'Mon'], [3, 'Mon'], [5, 'Tue'], [6, 'Tue']);
const wed = row(
  [0, 'Wed'],
  [1, 'Mon'],
  [2, 'Mon'],
  [3, 'Mon'],
  [4, 'Wed'],
  [5, 'Tue'],
  [6, 'Tue'],
  [7, 'Wed'],
);
const thu = row(
  [0, 'Wed'],
  [1, 'Mon'],
  [2, 'Mon'],
  [3, 'Mon'],
  [4, 'Wed'],
  [5, 'Tue'],
  [6, 'Tue'],
  [7, 'Wed'],
  [8, 'Thu'],
);

const signsMonTue = row([1, '→2'], [2, '→3'], [3, '→4'], [5, '→6'], [6, '→7']);
const signsWed = row(
  [0, '→1'],
  [1, '→8'],
  [2, '→8'],
  [3, '→8'],
  [4, '→5'],
  [5, '→8'],
  [6, '→8'],
  [7, '→8'],
);

const fenceRows = (signs: string[], fence: string[]): ArrayScene['rows'] => [
  { label: 'sign', values: signs },
  { label: 'fence', values: fence },
];

const spec: ScribbleSpec = {
  itemId: 'prep-design-amount-of-new-area-painted-each-day',
  title: 'How New Area Painted Each Day works',
  kicker: 'A long fence, a paint roller, four days, and signposts on old paint',
  steps: [
    {
      id: 'story',
      label: 'The long fence',
      title: 'How much paint is new?',
      tone: 'teal',
      body: [
        'A painter paints one stretch of a long fence each day. Monday’s stretch [[orange|[1, 4)]] means from plank 1 up to, but not including, plank 4: planks 1, 2 and 3.',
        'Some days the roller runs over paint from earlier days. For each day, count only the planks that got paint for the **very first time**.',
      ],
      note: 'Our four days: Mon [1, 4), Tue [5, 7), Wed [0, 8), Thu [2, 9).',
      scene: {
        kind: 'story',
        headline: 'How many planks are NEW each day?',
        props: [
          { icon: 'calendar', label: 'Four days', sub: 'Mon to Thu', tone: 'teal', badge: '4' },
          { icon: 'roller', label: 'Paint roller', sub: 'one stretch a day', tone: 'orange' },
          { icon: 'magnifier', label: 'Count new paint', sub: 'old paint = 0', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Painting over an old plank adds nothing new.',
      },
    },
    {
      id: 'buttons',
      label: 'One big button',
      title: 'Feed in the days, get the counts',
      tone: 'blue',
      body: [
        'This machine has one button: [[blue|amountPainted(paint)]]. Feed it the list of stretches, one per day. It hands back one number per day: how many planks were new that day.',
      ],
      note: 'The square [ means plank 1 is in. The round ) means plank 4 is out. The end plank is never painted.',
      scene: {
        kind: 'cards',
        headline: 'amountPainted(paint) → one count per day',
        cards: [
          {
            title: 'paint[day]',
            lines: ['that day’s stretch', '[start, end)', '[1, 4) = planks 1, 2, 3'],
            tone: 'orange',
            icon: 'roller',
          },
          {
            title: 'res[day]',
            lines: ['planks painted that day', 'for the very first time', 'old paint counts 0'],
            tone: 'pink',
            icon: 'chart',
          },
        ],
        footer: 'Four days in, four numbers out.',
      },
    },
    {
      id: 'slow-way',
      label: 'The slow way',
      title: 'Check every plank, every day?',
      tone: 'pink',
      body: [
        'The first idea: keep a tick for every plank. Each day, walk the whole stretch and look at every tick.',
        'It gives the right answer — but paint the same long stretch again and again, and you look at the same old planks [[red|over and over]].',
      ],
      note: 'We want to walk over old paint once, then skip it forever after.',
      scene: {
        kind: 'growth',
        headline: 'Looks for a 100,000-plank stretch',
        rows: [
          { left: '1 day', right: '100,000 looks' },
          { left: '1,000 days', right: '100 million looks' },
          { left: '100,000 days', right: '10 billion looks' },
        ],
        mood: 'worried',
        footer: 'Old paint gets looked at again every single day.',
      },
    },
    {
      id: 'signposts',
      label: 'Signposts',
      title: 'Put a sign on every painted plank',
      tone: 'green',
      body: [
        'Every painted plank gets a little sign, “→X”. It means: from here up to, but not including, plank X, all is painted. No sign means bare wood.',
        '[[green|Bare plank]]: paint it, count it, put up a sign to the next plank. [[blue|Painted plank]]: count nothing — read where the sign says, rewrite it to point at **today’s end**, and jump.',
        'Why is the rewrite allowed? When today is done, every plank up to, but not including, today’s end is painted. So “→ today’s end” is a true sign.',
      ],
      note: 'In the code the signs are an array called jump. A 0 means no sign yet.',
      scene: {
        kind: 'cards',
        headline: 'Two kinds of plank, two moves',
        cards: [
          {
            title: 'Bare plank',
            lines: ['no sign yet', 'paint it, count +1', 'sign → the next plank'],
            tone: 'green',
            icon: 'roller',
          },
          {
            title: 'Painted plank',
            lines: ['read the sign, count 0', 'rewrite it → today’s end', 'jump where it said'],
            tone: 'blue',
            icon: 'map',
          },
        ],
        footer: 'The rewrite is the trick: next time one jump skips them all.',
      },
    },
    {
      id: 'mon-tue',
      label: 'Monday and Tuesday',
      title: 'Bare wood: paint and put up signs',
      tone: 'green',
      body: [
        'Top row: the signs (the code’s jump array). Bottom row: the fence, with the day each plank got its first paint. The [[orange|orange bracket]] is today’s stretch.',
        'Monday and Tuesday only meet bare wood, so every plank gets [[green|painted]] and gets a sign.',
      ],
      note: 'i is the painter’s spot. end is where today’s stretch stops — that plank is not painted.',
      scene: {
        kind: 'array',
        headline: 'Monday [1, 4), Tuesday [5, 7)',
        rows: fenceRows(row(), row()),
        frames: [
          {
            hint: 'Monday [1, 4). Plank 1 has no sign: bare wood! Paint it, count 1, put up sign →2.',
            values: [row([1, '→2']), row([1, 'Mon'])],
            marks: [stretch(1, 4), ...fresh(1)],
            pointers: walker(1, 4),
            board: [
              { label: 'day', value: 'Mon [1, 4)', tone: 'orange' },
              { label: 'new', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Plank 2: bare too. Paint it, count 2, put up sign →3.',
            values: [row([1, '→2'], [2, '→3']), row([1, 'Mon'], [2, 'Mon'])],
            marks: [stretch(1, 4), ...fresh(2)],
            pointers: walker(2, 4),
            board: [
              { label: 'day', value: 'Mon [1, 4)', tone: 'orange' },
              { label: 'new', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Plank 3: paint it, count 3, sign →4. Next is 4 — the end. Monday: 3 new.',
            values: [row([1, '→2'], [2, '→3'], [3, '→4']), mon],
            marks: [stretch(1, 4), ...fresh(3)],
            pointers: walker(3, 4),
            board: [
              { label: 'day', value: 'Mon [1, 4)', tone: 'orange' },
              { label: 'new', value: '3', tone: 'green' },
            ],
            say: { text: 'Monday gives 3', tone: 'green' },
          },
          {
            hint: 'Tuesday [5, 7). Planks 5 and 6 are bare: paint both, signs →6 and →7. 2 new.',
            values: [signsMonTue, tue],
            marks: [stretch(5, 7), ...fresh(5), ...fresh(6)],
            pointers: walker(6, 7),
            board: [
              { label: 'day', value: 'Tue [5, 7)', tone: 'orange' },
              { label: 'new', value: '2', tone: 'green' },
            ],
            say: { text: 'Tuesday gives 2', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'wednesday',
      label: 'Wednesday',
      title: 'Old paint: hop, and fix the signs',
      tone: 'blue',
      body: [
        'Wednesday’s stretch [0, 8) runs over Monday’s and Tuesday’s paint. Bare planks get [[green|painted]]. On old paint, the painter [[blue|hops]] along the signs.',
        'Every old sign the painter steps on is rewritten to →8, Wednesday’s end. Watch the old arrows get crossed out.',
      ],
      note: 'The slow plank-by-plank hop fixes the signs as it goes. Afterwards they point far ahead.',
      scene: {
        kind: 'array',
        headline: 'Wednesday [0, 8)',
        rows: fenceRows(signsMonTue, tue),
        frames: [
          {
            hint: 'Plank 0 has no sign: bare wood. Paint it, count 1, put up sign →1.',
            values: [
              row([0, '→1'], [1, '→2'], [2, '→3'], [3, '→4'], [5, '→6'], [6, '→7']),
              row([0, 'Wed'], [1, 'Mon'], [2, 'Mon'], [3, 'Mon'], [5, 'Tue'], [6, 'Tue']),
            ],
            marks: [stretch(0, 8), ...fresh(0)],
            pointers: walker(0, 8),
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'new', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Planks 1–3: Monday’s paint, not new. Hop along their signs to 4, rewriting each to →8.',
            values: [
              row([0, '→1'], [1, '→8'], [2, '→8'], [3, '→8'], [5, '→6'], [6, '→7']),
              row([0, 'Wed'], [1, 'Mon'], [2, 'Mon'], [3, 'Mon'], [5, 'Tue'], [6, 'Tue']),
            ],
            hops: [
              { from: 1, to: 2, tone: 'blue' },
              { from: 2, to: 3, tone: 'blue' },
              { from: 3, to: 4, tone: 'blue' },
            ],
            marks: [stretch(0, 8)],
            pointers: walker(4, 8),
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'new', value: '1', tone: 'green' },
              { label: 'rewrite to', value: '→8', tone: 'blue' },
            ],
          },
          {
            hint: 'Plank 4 has no sign: bare wood. Paint it, count 2, put up sign →5.',
            values: [
              row([0, '→1'], [1, '→8'], [2, '→8'], [3, '→8'], [4, '→5'], [5, '→6'], [6, '→7']),
              row(
                [0, 'Wed'],
                [1, 'Mon'],
                [2, 'Mon'],
                [3, 'Mon'],
                [4, 'Wed'],
                [5, 'Tue'],
                [6, 'Tue'],
              ),
            ],
            marks: [stretch(0, 8), ...fresh(4)],
            pointers: walker(4, 8),
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'new', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Planks 5–6: Tuesday’s paint. Hop along their signs to 7, rewriting both to →8.',
            values: [
              row([0, '→1'], [1, '→8'], [2, '→8'], [3, '→8'], [4, '→5'], [5, '→8'], [6, '→8']),
              row(
                [0, 'Wed'],
                [1, 'Mon'],
                [2, 'Mon'],
                [3, 'Mon'],
                [4, 'Wed'],
                [5, 'Tue'],
                [6, 'Tue'],
              ),
            ],
            hops: [
              { from: 5, to: 6, tone: 'blue' },
              { from: 6, to: 7, tone: 'blue' },
            ],
            marks: [stretch(0, 8)],
            pointers: walker(7, 8),
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'new', value: '2', tone: 'green' },
              { label: 'rewrite to', value: '→8', tone: 'blue' },
            ],
          },
          {
            hint: 'Plank 7 has no sign: paint it, count 3, sign →8. Next is 8 — the end. Wednesday: 3 new.',
            values: [signsWed, wed],
            marks: [stretch(0, 8), ...fresh(7)],
            pointers: walker(7, 8),
            board: [
              { label: 'day', value: 'Wed [0, 8)', tone: 'orange' },
              { label: 'new', value: '3', tone: 'green' },
            ],
            say: { text: 'Wednesday gives 3', tone: 'green' },
          },
          {
            hint: 'Look at the signs now: every old plank we hopped over points straight to 8.',
            marks: [
              { row: 0, from: 1, to: 3, tone: 'purple', style: 'ring' },
              { row: 0, from: 5, to: 6, tone: 'purple', style: 'ring' },
            ],
            board: [{ label: 'rewritten', value: '1 2 3 5 6', tone: 'purple' }],
            say: { text: 'next time, one hop from any of them lands on 8', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'thursday',
      label: 'Thursday',
      title: 'One hop skips six planks',
      tone: 'purple',
      body: [
        'Thursday’s stretch [2, 9) covers seven planks, and six of them are old paint. A tick list would look at all seven.',
        'The painter reads plank 2’s sign, →8, and [[purple|jumps straight there]] — then paints the one bare plank at the far end.',
      ],
      note: 'Plank 2’s sign is rewritten to →9, Thursday’s end, before the jump.',
      scene: {
        kind: 'array',
        headline: 'Thursday [2, 9)',
        rows: fenceRows(signsWed, wed),
        frames: [
          {
            hint: 'Plank 2’s sign says →8: one hop skips six planks! The sign is rewritten to →9.',
            values: [
              row(
                [0, '→1'],
                [1, '→8'],
                [2, '→9'],
                [3, '→8'],
                [4, '→5'],
                [5, '→8'],
                [6, '→8'],
                [7, '→8'],
              ),
              wed,
            ],
            hops: [{ from: 2, to: 8, tone: 'purple', label: 'skip 6' }],
            marks: [stretch(2, 9)],
            pointers: walker(2, 9),
            board: [
              { label: 'day', value: 'Thu [2, 9)', tone: 'orange' },
              { label: 'new', value: '0', tone: 'green' },
              { label: 'rewrite to', value: '→9', tone: 'purple' },
            ],
          },
          {
            hint: 'Plank 8 has no sign: paint it, count 1, sign →9. Next is 9 — the end. Thursday: 1 new.',
            values: [
              row(
                [0, '→1'],
                [1, '→8'],
                [2, '→9'],
                [3, '→8'],
                [4, '→5'],
                [5, '→8'],
                [6, '→8'],
                [7, '→8'],
                [8, '→9'],
              ),
              thu,
            ],
            marks: [stretch(2, 9), ...fresh(8)],
            pointers: walker(8, 9),
            board: [
              { label: 'day', value: 'Thu [2, 9)', tone: 'orange' },
              { label: 'new', value: '1', tone: 'green' },
            ],
            say: { text: 'Thursday gives 1', tone: 'green' },
          },
          {
            hint: 'A tick list looks at all 7 planks, 2 to 8. The signs needed 2 looks: planks 2 and 8.',
            marks: [
              stretch(2, 9),
              { row: 1, from: 2, tone: 'purple', style: 'ring' },
              { row: 1, from: 8, tone: 'purple', style: 'ring' },
            ],
            board: [
              { label: 'tick list', value: '7 looks', tone: 'red' },
              { label: 'signs', value: '2 looks', tone: 'purple' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Count each day’s new paint',
      tone: 'pink',
      body: [
        'Each plank on the fence shows the day it **first** got paint. Count the names: Monday 3, Tuesday 2, Wednesday 3, Thursday 1.',
        'Repainting never counted twice: 3 + 2 + 3 + 1 = 9, and the fence has exactly 9 painted planks, 0 to 8.',
      ],
      note: 'Answer: [3, 2, 3, 1].',
      scene: {
        kind: 'array',
        headline: 'Who painted each plank first?',
        rows: [{ label: 'fence', values: thu }],
        frames: [
          {
            hint: 'Each colour is one day. Count the boxes of each colour.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, to: 3, tone: 'teal', style: 'fill' },
              { from: 4, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'purple', style: 'fill' },
              { from: 7, tone: 'orange', style: 'fill' },
              { from: 8, tone: 'pink', style: 'fill' },
            ],
            board: [
              { label: 'Mon', value: '3', tone: 'teal' },
              { label: 'Tue', value: '2', tone: 'purple' },
              { label: 'Wed', value: '3', tone: 'orange' },
              { label: 'Thu', value: '1', tone: 'pink' },
            ],
            say: { text: 'answer: [3, 2, 3, 1]', tone: 'pink' },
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
        'The signs are a Go list (a slice) called jump, one per plank, all 0 to start. Each day walks i from l up to, but not including, r: bare planks get painted and counted, painted ones hop along their signs.',
        'Why fast? Each plank is painted once. Every hop that does not end the day pushes a sign further ahead, often doubling its reach. For n days on a C-plank fence, a careful count gives at most about (n + C) × log C steps.',
      ],
      note: 'The fence row with day names was only for our eyes — the code keeps only the signs.',
      scene: {
        kind: 'code',
        code: 'func amountPainted(paint [][]int) []int {\n\tmaxR := 0\n\tfor _, p := range paint {\n\t\tif p[1] > maxR {\n\t\t\tmaxR = p[1]\n\t\t}\n\t}\n\tjump := make([]int, maxR+1)\n\tres := make([]int, len(paint))\n\tfor day, p := range paint {\n\t\tl, r := p[0], p[1]\n\t\tcnt := 0\n\t\tfor i := l; i < r; {\n\t\t\tif jump[i] == 0 {\n\t\t\t\tjump[i] = i + 1\n\t\t\t\tcnt++\n\t\t\t\ti++\n\t\t\t} else {\n\t\t\t\tnext := jump[i]\n\t\t\t\tjump[i] = r\n\t\t\t\ti = next\n\t\t\t}\n\t\t}\n\t\tres[day] = cnt\n\t}\n\treturn res\n}\n',
        notes: [
          {
            match: 'maxR := 0',
            note: 'how long is the fence?',
            tone: 'teal',
            role: 'setup',
            why: 'The sign row needs one box per plank, so first we find the farthest end any day reaches.',
          },
          {
            match: 'for _, p := range paint {',
            note: 'look at every day’s stretch',
            tone: 'teal',
            role: 'loop',
            why: 'Any day could reach farthest, so all of them are checked once before painting starts.',
          },
          {
            match: 'if p[1] > maxR {',
            note: 'reaches farther than before?',
            tone: 'teal',
            role: 'compare',
            why: 'Only a bigger end can grow the fence; Thursday’s 9 is the farthest here.',
          },
          {
            match: 'maxR = p[1]',
            note: 'remember the new far end',
            tone: 'teal',
            role: 'update',
            why: 'Keeping the largest end means jump has room for every sign any day writes.',
          },
          {
            match: 'jump := make([]int, maxR+1)',
            note: 'one sign per plank; 0 = bare wood',
            tone: 'blue',
            role: 'setup',
            why: 'A 0 sign means never painted, because a real sign always points past its own plank.',
          },
          {
            match: 'res := make([]int, len(paint))',
            note: 'one count box per day',
            tone: 'pink',
            role: 'setup',
            why: 'The answer has one number per day, in the same order as the days were given.',
          },
          {
            match: 'for day, p := range paint {',
            note: 'one day at a time',
            tone: 'orange',
            role: 'loop',
            why: 'Days must go in order: Monday’s paint decides what is not new on Wednesday.',
          },
          {
            match: 'l, r := p[0], p[1]',
            note: 'today’s stretch [l, r)',
            tone: 'orange',
            role: 'setup',
            why: 'Plank r itself is not painted today, so Monday [1, 4) paints planks 1, 2 and 3.',
          },
          {
            match: 'cnt := 0',
            note: 'no new planks yet today',
            tone: 'green',
            role: 'setup',
            why: 'Each day counts only its own new paint, so the counter starts fresh.',
          },
          {
            match: 'for i := l; i < r; {',
            note: 'walk until today’s end',
            tone: 'orange',
            role: 'loop',
            why: 'The loop has no step of its own: bare wood moves one plank, a sign can jump many.',
          },
          {
            match: 'if jump[i] == 0 {',
            note: 'no sign: bare wood',
            tone: 'green',
            role: 'branch',
            why: 'A plank with no sign was never painted, so painting it now is new area.',
          },
          {
            match: 'jump[i] = i + 1',
            note: 'paint it; sign points to the next plank',
            tone: 'green',
            role: 'store',
            why: 'The sign marks the plank as painted and tells a later day where to look next.',
          },
          {
            match: 'cnt++',
            note: 'one more new plank',
            tone: 'green',
            role: 'update',
            why: 'Only bare wood counts: Wednesday counts planks 0, 4 and 7, so 3.',
          },
          {
            match: 'i++',
            note: 'step to the next plank',
            tone: 'green',
            role: 'move',
            why: 'After bare wood the very next plank might be bare too, so we look at it next.',
          },
          {
            match: 'next := jump[i]',
            note: 'old paint: read where the sign says',
            tone: 'blue',
            role: 'lookup',
            why: 'Read the sign before rewriting it, or we would lose where to hop.',
          },
          {
            match: 'jump[i] = r',
            note: 'rewrite the sign to today’s end',
            tone: 'purple',
            role: 'store',
            why: 'Everything up to r is painted now, so later days can skip straight there — plank 2 later hops 2 → 8.',
          },
          {
            match: 'i = next',
            note: 'hop!',
            tone: 'blue',
            role: 'move',
            why: 'Jumping over planks we know are painted is what makes each day fast.',
          },
          {
            match: 'res[day] = cnt',
            note: 'today’s count of new planks',
            tone: 'pink',
            role: 'store',
            why: 'Saving the count in the day’s own box gives [3, 2, 3, 1] at the end.',
          },
          {
            match: 'return res',
            note: 'the new area for every day',
            tone: 'pink',
            role: 'result',
            why: 'All days are done, so the list of counts is the answer.',
          },
        ],
        cost: {
          time: 'n days, C planks → at most O((n + C) log C) steps',
          space: 'one sign per plank → O(C)',
        },
      },
    },
  ],
};

export default spec;
