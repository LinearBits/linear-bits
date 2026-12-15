import type { ArrayFrame, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example (run through the catalog Python and the Go reference):
 *   addRange(1,3) → [1 3]
 *   addRange(5,7) → [1 3] [5 7]
 *   addRange(9,11) → [1 3] [5 7] [9 11]
 *   addRange(3,6) → [1 7] [9 11]        (touches 1–3, overlaps 5–7: glued)
 *   removeRange(4,5) → [1 4] [5 7] [9 11]
 *   queryRange(5,7) → true   search: mid 1 (ends 7 > 5) hi=1, mid 0 (ends 4) lo=1
 *   queryRange(3,6) → false  search: mid 1 hi=1, mid 0 (ends 4 > 3) hi=0 → 1–4 stops at 4
 *   queryRange(9,10) → true  search: mid 1 (ends 7) lo=2, mid 2 (ends 11 > 9) hi=2
 * Road box i is the metre from mark i to mark i + 1, so 1–3 is boxes 1 and 2.
 */

const _ = '';
const road = Array.from({ length: 11 }, () => _);

type Marks = NonNullable<ArrayFrame['marks']>;
type Pointers = NonNullable<ArrayFrame['pointers']>;

/** Green paint on the road for each [from, to) stretch. */
const green = (...stretches: [number, number][]): Marks =>
  stretches.map(([from, to]) => ({ row: 0, from, to: to - 1, tone: 'green' as const }));

const afterDig = green([1, 4], [5, 7], [9, 11]);

/** Binary-search fences on the list row. */
const search = (lo: number, hi: number, mid?: number): Pointers => [
  { row: 1, at: lo, label: 'lo', tone: 'blue' },
  { row: 1, at: hi, label: 'hi', tone: 'purple' },
  ...(mid === undefined ? [] : [{ row: 1, at: mid, label: 'mid', tone: 'orange' as const }]),
];

const ride = (from: number, to: number): Marks[number] => ({
  row: 0,
  from,
  to: to - 1,
  tone: 'pink',
  style: 'bracket',
});

const spec: ScribbleSpec = {
  itemId: 'prep-design-range-module',
  title: 'How the Range Module works',
  kicker: 'A bike lane, a paint roller, roadworks, and a list of green stretches',
  steps: [
    {
      id: 'story',
      label: 'The bike lane',
      title: 'Paint it, dig it, ride it',
      tone: 'teal',
      body: [
        'A long road gets a [[green|green bike lane]], one stretch at a time. The paint crew rolls on green, roadworks dig some of it up, and cyclists ask: “Is it green **all the way** from here to there?”',
        'Each box is one metre: box 1 runs from mark 1 to mark 2. A stretch 1 to 3 is half-open: from mark 1 up to, but not including, mark 3. That is boxes 1 and 2.',
      ],
      note: 'A real road can be a billion metres long. Ours has marks 0 to 11.',
      scene: {
        kind: 'story',
        headline: 'Is it green all the way from 5 to 7?',
        props: [
          { icon: 'roller', label: 'Paint crew', sub: 'rolls green on', tone: 'green' },
          { icon: 'car', label: 'Roadworks', sub: 'dig a stretch up', tone: 'orange' },
          { icon: 'person', label: 'A cyclist', sub: 'all green?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Paint, dig, ask — in any order, as often as you like.',
      },
    },
    {
      id: 'buttons',
      label: 'Three buttons',
      title: 'The lane machine has three buttons',
      tone: 'blue',
      body: [
        '[[green|addRange(left, right)]] paints from left up to right. [[orange|removeRange(left, right)]] digs that stretch up. [[pink|queryRange(left, right)]] asks: is **every** bit from left up to right green?',
      ],
      note: 'Every bit means every bit: 2.5 counts too, not only whole numbers.',
      scene: {
        kind: 'cards',
        headline: 'Paint, dig, ask',
        cards: [
          {
            title: 'addRange',
            lines: ['(left, right)', 'paint it green', 'join neighbours'],
            tone: 'green',
            icon: 'roller',
          },
          {
            title: 'removeRange',
            lines: ['(left, right)', 'dig it up', 'may split a piece'],
            tone: 'orange',
            icon: 'car',
          },
          {
            title: 'queryRange',
            lines: ['(left, right)', 'all of it green?', 'true or false'],
            tone: 'pink',
            icon: 'magnifier',
          },
        ],
        footer: 'All three take a half-open stretch [left, right).',
      },
    },
    {
      id: 'tempting',
      label: 'Tick every spot?',
      title: 'A tick for every spot?',
      tone: 'pink',
      body: [
        'Tempting: keep a tick for every spot on the road. But the road is a billion metres long, and even 2.5 is a spot — the ticks [[red|never end]].',
        'Better: write down only the [[green|green stretches]], like “1–7” and “9–11”. Two short lines, however long the road is.',
      ],
      note: 'Store the stretches, not the spots. A stretch is only two numbers: where it starts and where it stops.',
      scene: {
        kind: 'cards',
        headline: 'Tick every spot, or list the stretches?',
        cards: [
          {
            title: 'Tick every spot',
            lines: ['a billion metres long', 'and 2.5 is a spot too', 'the ticks never end'],
            value: 'endless',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'List stretches',
            lines: ['write 1–7 and 9–11', 'two short lines', 'any road length'],
            value: '2 lines',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Paint a billion metres? Still one line: 0–1000000000.',
      },
    },
    {
      id: 'the-list',
      label: 'The list',
      title: 'Write down the green stretches',
      tone: 'blue',
      body: [
        'Keep a [[blue|list]] of green stretches, in order from left to right. Two rules: stretches never overlap, and they never even touch — touching ones get glued into one.',
        'Then a cyclist’s question needs only **one** stretch: the one under the spot where they start.',
      ],
      note: 'Sorted and apart: that is what lets us find the right stretch fast later.',
      scene: {
        kind: 'array',
        headline: 'Three stretches, three lines',
        rows: [
          { label: 'road', values: road },
          { label: 'list', values: ['1–3', '5–7', '9–11'] },
        ],
        frames: [
          {
            hint: 'Three green stretches on the road. The list says 1–3, 5–7, 9–11, left to right.',
            marks: green([1, 3], [5, 7], [9, 11]),
            links: [
              { from: [1, 0], to: [0, 1], tone: 'blue' },
              { from: [1, 1], to: [0, 5], tone: 'blue' },
              { from: [1, 2], to: [0, 9], tone: 'blue' },
            ],
            board: [{ label: 'stretches', value: '3', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'paint-and-dig',
      label: 'Paint and dig',
      title: 'Five presses: paint, glue, dig',
      tone: 'green',
      body: [
        'Top: the road, shaded green where painted. Bottom: the list the code keeps. Each frame is one button press; the bracket shows that press’s stretch.',
        'Watch press 4: the new paint touches 1–3 and overlaps 5–7, so all three [[green|glue]] into one stretch, 1–7.',
      ],
      note: 'Dig in the middle of a stretch and it splits in two: a left piece and a right piece.',
      scene: {
        kind: 'array',
        headline: 'Marks 0 to 11',
        rows: [
          { label: 'road', values: road },
          { label: 'list', values: [_, _, _] },
        ],
        frames: [
          {
            hint: 'addRange(1, 3): paint boxes 1 and 2. The list is empty, so write 1–3.',
            values: [road, ['1–3', _, _]],
            marks: [...green([1, 3]), { row: 0, from: 1, to: 2, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'addRange', value: '(1, 3)', tone: 'green' },
              { label: 'new', value: '1–3' },
            ],
          },
          {
            hint: 'addRange(5, 7): 1–3 ends before 5, so it stays. Write 5–7 after it.',
            values: [road, ['1–3', '5–7', _]],
            marks: [
              ...green([1, 3], [5, 7]),
              { row: 0, from: 5, to: 6, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'addRange', value: '(5, 7)', tone: 'green' },
              { label: 'new', value: '5–7' },
            ],
          },
          {
            hint: 'addRange(9, 11): both stretches end before 9. Write 9–11 at the end.',
            values: [road, ['1–3', '5–7', '9–11']],
            marks: [
              ...green([1, 3], [5, 7], [9, 11]),
              { row: 0, from: 9, to: 10, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'addRange', value: '(9, 11)', tone: 'green' },
              { label: 'new', value: '9–11' },
            ],
          },
          {
            hint: 'addRange(3, 6) touches 1–3 and overlaps 5–7: all glue into 1–7. 9–11 slides left.',
            values: [road, ['1–7', '9–11', _]],
            fresh: true,
            marks: [
              ...green([1, 7], [9, 11]),
              { row: 0, from: 3, to: 5, tone: 'green', style: 'bracket' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'addRange', value: '(3, 6)', tone: 'green' },
              { label: 'glued', value: '1–7', tone: 'green' },
            ],
            say: { text: '1–3 + 3–6 + 5–7 = one stretch, 1–7', tone: 'green' },
          },
          {
            hint: 'removeRange(4, 5) digs box 4: 1–7 splits into 1–4 and 5–7. 9–11 slides right.',
            values: [road, ['1–4', '5–7', '9–11']],
            fresh: true,
            marks: [
              ...afterDig,
              { row: 0, from: 4, tone: 'orange', style: 'bracket' },
              { row: 0, from: 4, tone: 'orange', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'removeRange', value: '(4, 5)', tone: 'orange' },
              { label: 'split', value: '1–4 and 5–7', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'ask',
      label: 'Ask the cyclists',
      title: 'Find the one stretch that matters',
      tone: 'pink',
      body: [
        'For queryRange(left, right), find the **first stretch that ends after left**. Every stretch before it stops at or before left, so it is the only one that could hold the start.',
        'Find it with **binary search**: open the list in the middle and throw away the wrong half, again and again. Then check that stretch starts by left and reaches all the way to right.',
      ],
      note: '[[blue|lo]] and [[purple|hi]] fence in the part still in play; hi starts on the dashed box past the end. [[orange|mid]] is the one we open. lo meets hi: found.',
      scene: {
        kind: 'array',
        headline: 'Three rides, three questions',
        rows: [
          { label: 'road', values: road },
          { label: 'list', values: ['1–4', '5–7', '9–11'] },
        ],
        frames: [
          {
            hint: 'Ride 5 to 7. Open the middle: 5–7 ends at 7, after 5. Keep it and the left: hi = 1.',
            marks: [...afterDig, ride(5, 7)],
            pointers: search(0, 3, 1),
            board: [
              { label: 'queryRange', value: '(5, 7)', tone: 'pink' },
              { label: 'mid', value: '5–7: ends 7', tone: 'orange' },
            ],
          },
          {
            hint: 'Open the middle of what is left: 1–4 ends at 4, not after 5. Throw it away: lo = 1.',
            marks: [...afterDig, ride(5, 7)],
            pointers: search(0, 1, 0),
            board: [
              { label: 'queryRange', value: '(5, 7)', tone: 'pink' },
              { label: 'mid', value: '1–4: ends 4', tone: 'orange' },
            ],
          },
          {
            hint: 'lo meets hi at 5–7. It starts at 5 and runs to 7: green all the way. true!',
            marks: [...afterDig, ride(5, 7), { row: 1, from: 1, tone: 'green', style: 'ring' }],
            pointers: search(1, 1),
            board: [
              { label: 'queryRange', value: '(5, 7)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
          {
            hint: 'Ride 3 to 6. The middle, 5–7, ends at 7 — after 3. Keep it and the left: hi = 1.',
            marks: [...afterDig, ride(3, 6)],
            pointers: search(0, 3, 1),
            board: [
              { label: 'queryRange', value: '(3, 6)', tone: 'pink' },
              { label: 'mid', value: '5–7: ends 7', tone: 'orange' },
            ],
          },
          {
            hint: 'Next middle: 1–4 ends at 4 — also after 3. Keep it: hi = 0.',
            marks: [...afterDig, ride(3, 6)],
            pointers: search(0, 1, 0),
            board: [
              { label: 'queryRange', value: '(3, 6)', tone: 'pink' },
              { label: 'mid', value: '1–4: ends 4', tone: 'orange' },
            ],
          },
          {
            hint: 'lo meets hi at 1–4. It holds 3, but it stops at 4 — the hole! false.',
            marks: [
              ...afterDig,
              ride(3, 6),
              { row: 0, from: 4, tone: 'red', style: 'cross' },
              { row: 1, from: 0, tone: 'red', style: 'ring' },
            ],
            pointers: search(0, 0),
            board: [
              { label: 'queryRange', value: '(3, 6)', tone: 'pink' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'green from 3 to 4, then a hole — not all the way', tone: 'red' },
          },
          {
            hint: 'Ride 9 to 10. The middle, 5–7, ends at 7 — not after 9. Drop it and the left: lo = 2.',
            marks: [...afterDig, ride(9, 10)],
            pointers: search(0, 3, 1),
            board: [
              { label: 'queryRange', value: '(9, 10)', tone: 'pink' },
              { label: 'mid', value: '5–7: ends 7', tone: 'orange' },
            ],
          },
          {
            hint: 'Next middle: 9–11 ends at 11, after 9. Keep it: hi = 2.',
            marks: [...afterDig, ride(9, 10)],
            pointers: search(2, 3, 2),
            board: [
              { label: 'queryRange', value: '(9, 10)', tone: 'pink' },
              { label: 'mid', value: '9–11: ends 11', tone: 'orange' },
            ],
          },
          {
            hint: 'lo meets hi at 9–11. It starts at 9 and runs past 10: green all the way. true!',
            marks: [...afterDig, ride(9, 10), { row: 1, from: 2, tone: 'green', style: 'ring' }],
            pointers: search(2, 2),
            board: [
              { label: 'queryRange', value: '(9, 10)', tone: 'pink' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answers',
      title: 'What the cyclists heard',
      tone: 'pink',
      body: [
        'Three rides, three answers: [[green|true]], [[red|false]], [[green|true]]. The middle ride ran into the hole the roadworks dug at box 4.',
        'Each answer opened only 2 stretches. Even a list of a million stretches needs only about 20 opens, because each one throws away half.',
      ],
      note: 'Answers: true, false, true.',
      scene: {
        kind: 'array',
        headline: 'Each ride and its answer',
        showIndex: false,
        rows: [
          { label: 'ride', values: ['5–7', '3–6', '9–10'] },
          { label: 'gives', values: ['yes', 'no', 'yes'] },
        ],
        frames: [
          {
            hint: 'Green: green all the way (true). Red: a hole on the way (false).',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'fill' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'opens', value: '2 per ride', tone: 'orange' },
              { label: 'list', value: '1–4 5–7 9–11', tone: 'blue' },
            ],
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
        'The list is a Go list (a slice) of start–end pairs, kept sorted and apart. AddRange glues, RemoveRange splits, and QueryRange uses sort.Search — Go’s binary search — to find the one stretch that matters.',
      ],
      note: 'AddRange and RemoveRange build a fresh list each time; QueryRange only reads.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\ntype RangeModule struct{ intervals [][2]int }\n\nfunc Constructor() RangeModule { return RangeModule{} }\n\nfunc (rm *RangeModule) AddRange(left, right int) {\n\tvar merged [][2]int\n\ti, n := 0, len(rm.intervals)\n\tfor i < n && rm.intervals[i][1] < left {\n\t\tmerged = append(merged, rm.intervals[i])\n\t\ti++\n\t}\n\tfor i < n && rm.intervals[i][0] <= right {\n\t\tif rm.intervals[i][0] < left {\n\t\t\tleft = rm.intervals[i][0]\n\t\t}\n\t\tif rm.intervals[i][1] > right {\n\t\t\tright = rm.intervals[i][1]\n\t\t}\n\t\ti++\n\t}\n\tmerged = append(merged, [2]int{left, right})\n\tfor i < n {\n\t\tmerged = append(merged, rm.intervals[i])\n\t\ti++\n\t}\n\trm.intervals = merged\n}\n\nfunc (rm *RangeModule) QueryRange(left, right int) bool {\n\ti := sort.Search(len(rm.intervals), func(i int) bool { return rm.intervals[i][1] > left })\n\treturn i < len(rm.intervals) && rm.intervals[i][0] <= left && rm.intervals[i][1] >= right\n}\n\nfunc (rm *RangeModule) RemoveRange(left, right int) {\n\tvar result [][2]int\n\tfor _, iv := range rm.intervals {\n\t\tif iv[1] <= left || iv[0] >= right {\n\t\t\tresult = append(result, iv)\n\t\t} else {\n\t\t\tif iv[0] < left {\n\t\t\t\tresult = append(result, [2]int{iv[0], left})\n\t\t\t}\n\t\t\tif iv[1] > right {\n\t\t\t\tresult = append(result, [2]int{right, iv[1]})\n\t\t\t}\n\t\t}\n\t}\n\trm.intervals = result\n}\n',
        notes: [
          {
            match: 'type RangeModule struct{ intervals [][2]int }',
            note: 'the list of green stretches, left to right',
            tone: 'blue',
            role: 'setup',
            why: 'Stretches kept sorted and never overlapping let a query find its one stretch by halving.',
          },
          {
            match: 'func Constructor()',
            note: 'a bare road: no stretches yet',
            tone: 'blue',
            role: 'setup',
            why: 'Nothing is painted until the first addRange.',
          },
          {
            match: 'var merged [][2]int',
            note: 'the new list, built fresh',
            tone: 'green',
            role: 'setup',
            why: 'Building a new list in three parts keeps the order without shuffling the old one.',
          },
          {
            match: 'i, n := 0, len(rm.intervals)',
            note: 'start at the leftmost stretch',
            tone: 'green',
            role: 'setup',
            why: 'One finger i walks the old list once, through all three parts.',
          },
          {
            match: 'for i < n && rm.intervals[i][1] < left {',
            note: 'ends before the new paint: keep it',
            tone: 'green',
            role: 'loop',
            why: 'Strict < means a stretch ending right at left still glues — 1–3 touches 3–6.',
          },
          {
            match: 'merged = append(merged, rm.intervals[i])',
            note: 'copy it over unchanged',
            tone: 'green',
            role: 'push',
            why: 'Stretches fully to the left are not touched by the new paint.',
          },
          {
            match: 'i++',
            note: 'next stretch',
            tone: 'green',
            role: 'move',
            why: 'Walk on to the right.',
          },
          {
            match: 'for i < n && rm.intervals[i][0] <= right {',
            note: 'overlaps or touches: glue it in',
            tone: 'green',
            role: 'loop',
            why: 'addRange(3, 6) swallows both 1–3 and 5–7 here.',
          },
          {
            match: 'if rm.intervals[i][0] < left {',
            note: 'starts further left?',
            tone: 'green',
            role: 'compare',
            why: '1–3 starts at 1, before 3.',
          },
          {
            match: 'left = rm.intervals[i][0]',
            note: 'the glued stretch reaches further left',
            tone: 'green',
            role: 'update',
            why: 'The new stretch now starts at 1.',
          },
          {
            match: 'if rm.intervals[i][1] > right {',
            note: 'ends further right?',
            tone: 'green',
            role: 'compare',
            why: '5–7 ends at 7, past 6.',
          },
          {
            match: 'right = rm.intervals[i][1]',
            note: '…and further right',
            tone: 'green',
            role: 'update',
            why: 'The glued stretch becomes 1–7.',
          },
          {
            match: 'i++',
            note: 'that stretch is swallowed',
            tone: 'green',
            role: 'move',
            why: 'It is not copied; the glued stretch replaces it.',
          },
          {
            match: 'merged = append(merged, [2]int{left, right})',
            note: 'one big glued stretch',
            tone: 'green',
            role: 'push',
            why: 'Exactly one stretch covers the new paint and everything it touched.',
          },
          {
            match: 'for i < n {',
            note: 'the rest stay, still in order',
            tone: 'blue',
            role: 'loop',
            why: 'Stretches right of the paint, like 9–11, are untouched.',
          },
          {
            match: 'merged = append(merged, rm.intervals[i])',
            note: 'copy it over',
            tone: 'blue',
            role: 'push',
            why: 'Order is kept, so the list stays sorted.',
          },
          {
            match: 'i++',
            note: 'next stretch',
            tone: 'blue',
            role: 'move',
            why: 'Until the old list runs out.',
          },
          {
            match: 'rm.intervals = merged',
            note: 'the new list replaces the old',
            tone: 'green',
            role: 'store',
            why: 'After addRange(3, 6) the list is 1–7, 9–11.',
          },
          {
            match: 'i := sort.Search(',
            note: 'binary search: first stretch ending after left',
            tone: 'orange',
            role: 'lookup',
            why: 'Only that stretch could cover left, so halving finds it without walking the list.',
          },
          {
            match: 'return i < len(rm.intervals) && rm.intervals[i][0] <= left',
            note: 'starts by left and runs to right?',
            tone: 'pink',
            role: 'result',
            why: 'Ride 3 to 6 lands on 1–4, which stops at 4 — the hole — so false.',
          },
          {
            match: 'var result [][2]int',
            note: 'the list after digging',
            tone: 'orange',
            role: 'setup',
            why: 'Each old stretch adds 0, 1 or 2 pieces to the new list.',
          },
          {
            match: 'for _, iv := range rm.intervals {',
            note: 'look at every stretch',
            tone: 'orange',
            role: 'loop',
            why: 'Any stretch could be under the dig.',
          },
          {
            match: 'if iv[1] <= left || iv[0] >= right {',
            note: 'not under the dig: keep it whole',
            tone: 'orange',
            role: 'compare',
            why: 'Digging 4–5 does not touch 9–11 at all.',
          },
          {
            match: 'result = append(result, iv)',
            note: 'copy it unchanged',
            tone: 'orange',
            role: 'push',
            why: 'Untouched stretches keep their place in order.',
          },
          {
            match: 'if iv[0] < left {',
            note: 'some paint before the dig?',
            tone: 'orange',
            role: 'compare',
            why: '1–7 starts at 1, before the dig at 4.',
          },
          {
            match: 'result = append(result, [2]int{iv[0], left})',
            note: 'the left piece survives',
            tone: 'orange',
            role: 'push',
            why: 'That keeps 1–4.',
          },
          {
            match: 'if iv[1] > right {',
            note: 'some paint after the dig?',
            tone: 'orange',
            role: 'compare',
            why: '1–7 ends at 7, past the dig at 5.',
          },
          {
            match: 'result = append(result, [2]int{right, iv[1]})',
            note: 'the right piece survives',
            tone: 'orange',
            role: 'push',
            why: 'That keeps 5–7, so 1–7 split in two.',
          },
          {
            match: 'rm.intervals = result',
            note: 'the dug list replaces the old',
            tone: 'orange',
            role: 'store',
            why: 'Now 1–4, 5–7, 9–11.',
          },
        ],
        cost: {
          time: 'add and remove rebuild the list → O(n); query → O(log n)',
          space: 'one pair per green stretch → O(n)',
        },
      },
    },
  ],
};

export default spec;
