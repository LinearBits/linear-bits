import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 5, queries [1, 2, 100], [2, 5, 100], [3, 4, 100] → 200.
 *
 * Instrumented trace of variants/event-map-sweep.go:
 *   q [1,2,100] → events[1] = 100, events[3] = -100
 *   q [2,5,100] → events[2] = 100, events[6] = -100
 *   q [3,4,100] → events[3] = -100 + 100 = 0 (the key stays), events[5] = -100
 *   sorted positions [1, 2, 3, 5, 6]; changes 100, 100, 0, -100, -100
 *   sweep (current 0, maximum -2^63, previous 1):
 *     pos 1: 1 > 1? no             current → 100, previous 1
 *     pos 2: jars 1..1 held 100     max 100,  current → 200
 *     pos 3: jars 2..2 held 200     max 200,  current → 200 (+0)
 *     pos 5: jars 3..4 held 200     not bigger, current → 100
 *     pos 6: jars 5..5 held 100     not bigger, current → 0
 *   tail: previous 6 > n = 5 → no jars after the last note. Return 200.
 * The Go map has no order; the notebook drawing lists spots in the order they were written.
 */

const blank5 = ['', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-prefix-sum-array-manipulation',
  solution: {
    approachId: 'event-map-sweep',
    label: 'Event map sweep',
    file: 'variants/event-map-sweep.go',
  },
  title: 'Array Manipulation by event sweep',
  kicker: 'Note only where the pouring starts and stops, then hop from note to note',
  steps: [
    {
      id: 'story',
      label: 'The marble jars',
      title: 'Which jar ends up fullest?',
      tone: 'teal',
      body: [
        'Five empty jars stand in a row, numbered 1 to 5. Three helpers come by. Each one drops the same number of marbles into **every** jar in a range.',
        'Helper 1: jars 1–2, 100 each. Helper 2: jars 2–5, 100 each. Helper 3: jars 3–4, 100 each. How many marbles are in the [[pink|fullest jar]]?',
      ],
      note: 'Big inputs can have millions of jars and thousands of helpers, so pouring into each jar one by one is far too slow.',
      scene: {
        kind: 'story',
        headline: 'Three helpers, five jars',
        props: [
          { icon: 'bottle', label: 'Five jars', sub: 'numbered 1 to 5', tone: 'blue', badge: '5' },
          {
            icon: 'person',
            label: 'Three helpers',
            sub: 'a range + marbles',
            tone: 'orange',
            badge: '3',
          },
          { icon: 'trophy', label: 'Fullest jar', sub: 'how many marbles?', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'pour', tone: 'faint', dashed: true },
          { from: 0, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: note only the spots where something changes.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A box per jar, or notes only?',
      tone: 'pink',
      body: [
        'The main way keeps a row of n + 2 boxes, writes two chalk marks per helper in it, then walks **every** jar adding them up.',
        'This way keeps a small [[orange|notebook]] instead: only the spots that got a mark. It sorts those spots and hops from one to the next, checking a whole stretch of jars at once.',
        'With millions of jars and a few helpers, the notebook is tiny. With many helpers, sorting their spots costs more than the plain walk.',
      ],
      note: 'q is the number of helpers (queries). The notebook holds at most 2 notes per helper.',
      scene: {
        kind: 'cards',
        headline: 'Two places to write the marks',
        cards: [
          {
            title: 'Box per jar',
            lines: ['a row of n + 2 boxes', '+k at a, −k after b', 'walk every jar'],
            value: 'O(n + q)',
            tone: 'blue',
            icon: 'bottle',
          },
          {
            title: 'Event notebook',
            lines: ['notes only where it changes', 'sort the noted spots', 'hop spot to spot'],
            value: 'O(q log q)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Same marks — written in a notebook instead of a row.',
      },
    },
    {
      id: 'key-idea',
      label: 'Flat between notes',
      title: 'Between two notes, nothing changes',
      tone: 'orange',
      body: [
        'Take helper 1 alone: note [[green|+100]] at spot 1 and [[red|−100]] at spot 3, the first jar it skips. Walk the jars adding up the notes: the total only changes **at a note**.',
        'So every jar between two notes holds the same number. Check that number once for the whole stretch, and skip the jars inside it.',
      ],
      note: 'A spot is just a jar number. The stop note goes at b + 1, one past the helper’s last jar.',
      scene: {
        kind: 'array',
        headline: 'Helper 1 alone: two notes',
        showIndex: false,
        rows: [
          { label: 'jar', values: [1, 2, 3, 4, 5] },
          { label: 'note', values: ['+100', '', '−100', '', ''] },
          { label: 'holds', values: blank5 },
        ],
        frames: [
          {
            hint: 'Helper 1 pours into jars 1–2: +100 at spot 1, −100 at spot 3. Nothing else.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Adding up: 100 for jars 1 and 2, then the −100 at spot 3 brings it to 0 for good.',
            values: [
              [1, 2, 3, 4, 5],
              ['+100', '', '−100', '', ''],
              [100, 100, 0, 0, 0],
            ],
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'bracket' },
              { row: 2, from: 2, to: 4, tone: 'faint', style: 'bracket' },
            ],
            say: { text: 'two stretches, each one number: check each once', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'notebook',
      label: 'The notebook',
      title: 'Every helper writes two notes',
      tone: 'blue',
      body: [
        'Each helper adds k at its first jar a and takes k away at b + 1. A spot that is already in the notebook just adds the new change to its old one.',
        'The notebook keeps no order: spots go in as the helpers come.',
      ],
      note: 'Spot 6 is fine: a note is just a number, no box for it has to exist. The code uses int64, so b + 1 never overflows.',
      scene: {
        kind: 'array',
        headline: 'events[a] += k, events[b+1] −= k',
        showIndex: false,
        rows: [
          { label: 'spot', values: blank5 },
          { label: 'change', values: blank5 },
        ],
        frames: [
          {
            hint: 'An empty notebook. No row of jars at all — just spot → change.',
            board: [{ label: 'notes', value: '0' }],
          },
          {
            hint: 'Helper 1 [1, 2, 100]: +100 at spot 1, −100 at spot 2 + 1 = 3.',
            values: [
              [1, 3, '', '', ''],
              [100, -100, '', '', ''],
            ],
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'helper', value: '[1, 2, 100]', tone: 'orange' },
              { label: 'notes', value: '2' },
            ],
          },
          {
            hint: 'Helper 2 [2, 5, 100]: +100 at spot 2, −100 at spot 6, just past jar 5.',
            values: [
              [1, 3, 2, 6, ''],
              [100, -100, 100, -100, ''],
            ],
            marks: [
              { row: 1, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 3, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'helper', value: '[2, 5, 100]', tone: 'orange' },
              { label: 'notes', value: '4' },
            ],
          },
          {
            hint: 'Helper 3 [3, 4, 100]: spot 3 is there already, −100 + 100 = 0. Spot 5 gets −100.',
            values: [
              [1, 3, 2, 6, 5],
              [100, 0, 100, -100, -100],
            ],
            marks: [
              { row: 1, from: 1, tone: 'green', style: 'ring' },
              { row: 1, from: 4, tone: 'red', style: 'ring' },
            ],
            board: [
              { label: 'helper', value: '[3, 4, 100]', tone: 'orange' },
              { label: 'notes', value: '5' },
            ],
            say: { text: 'spot 3 stays in the notebook, holding 0', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'sweep',
      label: 'Hop the notes',
      title: 'Sort the spots, hop note to note',
      tone: 'green',
      body: [
        'Sort the spots and visit them in order. At each spot, the jars from the **previous** spot up to just before this one all held [[orange|current]]: compare that once with [[pink|max]]. Then add this spot’s change.',
      ],
      note: 'max starts below every number, not at 0, so the answer is still right if every jar ends up negative.',
      scene: {
        kind: 'array',
        headline: 'Hop note to note',
        showIndex: false,
        rows: [
          { label: 'spot', values: [1, 2, 3, 5, 6] },
          { label: 'change', values: [100, 100, 0, -100, -100] },
          { label: 'current', values: blank5 },
        ],
        frames: [
          {
            hint: 'Sorted: spots 1, 2, 3, 5, 6. Spot 4 has no note, so the sweep never stops there.',
            board: [
              { label: 'current', value: '0', tone: 'orange' },
              { label: 'max', value: '−∞ (none yet)', tone: 'pink' },
              { label: 'previous', value: '1' },
            ],
          },
          {
            hint: 'Spot 1: no jars lie before it, since previous is 1 too. Add +100: current 100.',
            values: [
              [1, 2, 3, 5, 6],
              [100, 100, 0, -100, -100],
              [100, '', '', '', ''],
            ],
            pointers: [{ row: 0, at: 0, label: 'here', tone: 'blue' }],
            board: [
              { label: 'current', value: '100', tone: 'orange' },
              { label: 'max', value: '−∞ (none yet)', tone: 'pink' },
              { label: 'previous', value: '1' },
            ],
          },
          {
            hint: 'Spot 2: jar 1 held 100, bigger than −∞, so max = 100. Add +100: current 200.',
            values: [
              [1, 2, 3, 5, 6],
              [100, 100, 0, -100, -100],
              [100, 200, '', '', ''],
            ],
            pointers: [{ row: 0, at: 1, label: 'here', tone: 'blue' }],
            hops: [{ row: 0, from: 0, to: 1, tone: 'orange', label: 'jar 1' }],
            board: [
              { label: 'checked', value: 'jar 1 = 100' },
              { label: 'max', value: '100', tone: 'pink' },
              { label: 'current', value: '200', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 3: jar 2 held 200. New best: max = 200. Add 0: current stays 200.',
            values: [
              [1, 2, 3, 5, 6],
              [100, 100, 0, -100, -100],
              [100, 200, 200, '', ''],
            ],
            pointers: [{ row: 0, at: 2, label: 'here', tone: 'blue' }],
            hops: [{ row: 0, from: 1, to: 2, tone: 'orange', label: 'jar 2' }],
            marks: [{ row: 2, from: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'checked', value: 'jar 2 = 200' },
              { label: 'max', value: '200', tone: 'pink' },
              { label: 'current', value: '200', tone: 'orange' },
            ],
          },
          {
            hint: 'Spot 5: jars 3–4 held 200, checked in one go. Not bigger. Add −100: current 100.',
            values: [
              [1, 2, 3, 5, 6],
              [100, 100, 0, -100, -100],
              [100, 200, 200, 100, ''],
            ],
            pointers: [{ row: 0, at: 3, label: 'here', tone: 'blue' }],
            hops: [{ row: 0, from: 2, to: 3, tone: 'orange', label: 'jars 3–4' }],
            board: [
              { label: 'checked', value: 'jars 3–4 = 200' },
              { label: 'max', value: '200', tone: 'pink' },
              { label: 'current', value: '100', tone: 'orange' },
            ],
            say: { text: 'two jars, one check', tone: 'orange' },
          },
          {
            hint: 'Spot 6: jar 5 held 100. Not bigger. Add −100: current 0.',
            values: [
              [1, 2, 3, 5, 6],
              [100, 100, 0, -100, -100],
              [100, 200, 200, 100, 0],
            ],
            pointers: [{ row: 0, at: 4, label: 'here', tone: 'blue' }],
            hops: [{ row: 0, from: 3, to: 4, tone: 'orange', label: 'jar 5' }],
            board: [
              { label: 'checked', value: 'jar 5 = 100' },
              { label: 'max', value: '200', tone: 'pink' },
              { label: 'current', value: '0', tone: 'orange' },
            ],
          },
          {
            hint: 'The last note was spot 6, past jar 5: no jars are left after it. max = 200.',
            board: [
              { label: 'previous', value: '6 > n = 5' },
              { label: 'max', value: '200', tone: 'pink' },
            ],
            say: { text: 'five stops instead of a walk over every jar', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The fullest jars hold 200',
      tone: 'pink',
      body: [
        'Four stretches were checked: jar 1 held 100, jar 2 held 200, jars 3–4 held 200 and jar 5 held 100. The fullest hold [[pink|200]].',
        'Five notes, sorted, and five stops. The jars themselves were never stored anywhere.',
      ],
      note: 'Answer: 200 — the same as the main way’s walk over every jar.',
      scene: {
        kind: 'array',
        headline: 'Each stretch, checked once',
        showIndex: false,
        rows: [
          { label: 'jars', values: ['1', '2', '3–4', '5'] },
          { label: 'held', values: [100, 200, 200, 100] },
        ],
        frames: [
          {
            hint: 'Jar 2 and jars 3–4 hold the most: 200 marbles.',
            marks: [
              { row: 1, from: 1, to: 2, tone: 'pink', style: 'fill' },
              { row: 1, from: 1, to: 2, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '200', tone: 'pink' },
              { label: 'stops', value: '5' },
            ],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Huge rows',
      title: 'When the notebook really wins',
      tone: 'purple',
      body: [
        'Picture 10 million jars and the same three helpers. The main way needs a row of 10,000,002 boxes and walks all 10 million jars.',
        'The notebook still holds at most [[green|6 notes]]: sorting them and hopping along takes a handful of steps.',
      ],
      note: 'It cuts both ways: a million helpers on 1,000 jars make a big notebook to sort, while the box row stays small.',
      scene: {
        kind: 'cards',
        headline: 'Ten million jars, three helpers',
        cards: [
          {
            title: 'Box per jar',
            lines: ['10,000,002 boxes', 'walks 10 million jars'],
            value: 'huge',
            tone: 'blue',
            icon: 'bottle',
          },
          {
            title: 'Event notebook',
            lines: ['at most 6 notes', 'sort 6 spots, 6 stops'],
            value: 'tiny',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'The notebook grows with the helpers, never with the jars.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'events is the notebook (spot → change). positions is its spots, sorted. The last loop is the hop: check the stretch before each spot, then apply the spot’s change.',
      ],
      note: 'The check after the loop covers jars after the last note; here the last note is spot 6, past jar 5, so it is skipped.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc arrayManipulation(n int32, queries [][]int32) int64 {\n\tif n <= 0 {\n\t\treturn 0\n\t}\n\tevents := make(map[int64]int64)\n\tfor _, query := range queries {\n\t\tstart, end, value := int64(query[0]), int64(query[1]), int64(query[2])\n\t\tevents[start] += value\n\t\tevents[end+1] -= value\n\t}\n\tpositions := make([]int64, 0, len(events))\n\tfor position := range events {\n\t\tpositions = append(positions, position)\n\t}\n\tsort.Slice(positions, func(left, right int) bool {\n\t\treturn positions[left] < positions[right]\n\t})\n\tcurrent, maximum := int64(0), int64(-1<<63)\n\tprevious := int64(1)\n\tfor _, position := range positions {\n\t\tif position > previous && current > maximum {\n\t\t\tmaximum = current\n\t\t}\n\t\tcurrent += events[position]\n\t\tprevious = position\n\t}\n\tif previous <= int64(n) && current > maximum {\n\t\tmaximum = current\n\t}\n\treturn maximum\n}\n',
        notes: [
          {
            match: 'if n <= 0 {',
            note: 'no jars at all',
            tone: 'red',
            role: 'guard',
            why: 'With no jars there is no fullest jar, and the minus-infinity start below must never be returned.',
          },
          {
            match: 'return 0',
            note: 'gives: 0 marbles',
            tone: 'red',
            role: 'result',
            why: 'An empty row holds nothing.',
          },
          {
            match: 'events := make(map[int64]int64)',
            note: 'the notebook: spot → change',
            tone: 'blue',
            role: 'setup',
            why: 'Only spots that get a note are stored — at most 2 per helper, however many jars there are.',
          },
          {
            match: 'for _, query := range queries {',
            note: 'each helper in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Each helper writes two notes and touches no jar.',
          },
          {
            match: 'start, end, value := int64(query[0]), int64(query[1]), int64(query[2])',
            note: 'jars a..b, k marbles each',
            tone: 'blue',
            role: 'setup',
            why: 'int64 keeps big totals from overflowing.',
          },
          {
            match: 'events[start] += value',
            note: 'start note: +k at a',
            tone: 'green',
            role: 'update',
            why: 'From jar a on, every jar has k more; a shared spot just adds to its old note.',
          },
          {
            match: 'events[end+1] -= value',
            note: 'stop note: −k just after b',
            tone: 'red',
            role: 'update',
            why: 'Jar b + 1 is the first jar this helper skips, so the k comes off there.',
          },
          {
            match: 'positions := make([]int64, 0, len(events))',
            note: 'the noted spots',
            tone: 'blue',
            role: 'setup',
            why: 'The map has no order, so its spots are copied out to be sorted.',
          },
          {
            match: 'for position := range events {',
            note: 'every spot in the notebook',
            tone: 'blue',
            role: 'loop',
            why: 'Five notes in our story, so five spots.',
          },
          {
            match: 'positions = append(positions, position)',
            note: 'list the noted spots',
            tone: 'blue',
            role: 'push',
            why: 'Each spot once, in any order.',
          },
          {
            match: 'sort.Slice(positions, func(left, right int) bool {',
            note: 'sort them: the map has no order',
            tone: 'purple',
            role: 'sort',
            why: 'Hopping left to right needs sorted spots; with many helpers this sort costs more than the plain walk.',
          },
          {
            match: 'return positions[left] < positions[right]',
            note: 'smaller spot first',
            tone: 'purple',
            role: 'compare',
            why: 'Jars are visited in row order.',
          },
          {
            match: 'current, maximum := int64(0), int64(-1<<63)',
            note: 'max starts below every number',
            tone: 'pink',
            role: 'setup',
            why: 'The running total starts at 0; max starts lower than any jar could hold.',
          },
          {
            match: 'previous := int64(1)',
            note: 'the first stretch starts at jar 1',
            tone: 'orange',
            role: 'setup',
            why: 'Jars before the first note hold current, which is still 0.',
          },
          {
            match: 'for _, position := range positions {',
            note: 'hop from note to note',
            tone: 'orange',
            role: 'loop',
            why: 'The total only changes at a note, so one stop per note covers every jar.',
          },
          {
            match: 'if position > previous && current > maximum {',
            note: 'jars previous..spot−1 held current',
            tone: 'pink',
            role: 'compare',
            why: 'The whole stretch before this note holds the same count, so it is checked once, not jar by jar.',
          },
          {
            match: 'maximum = current',
            note: 'new fullest count',
            tone: 'pink',
            role: 'update',
            why: 'It fires twice here: jar 1 sets 100 at spot 2, then jar 2 raises it to 200 at spot 3.',
          },
          {
            match: 'current += events[position]',
            note: "apply this spot's change",
            tone: 'orange',
            role: 'update',
            why: 'From this spot on, jars hold the new total.',
          },
          {
            match: 'previous = position',
            note: 'the next stretch starts here',
            tone: 'orange',
            role: 'move',
            why: 'The next note closes the stretch that starts at this spot.',
          },
          {
            match: 'if previous <= int64(n) && current > maximum {',
            note: 'jars after the last note, if any',
            tone: 'pink',
            role: 'compare',
            why: 'If the last note is inside the row, the jars after it still need one check.',
          },
          {
            match: 'maximum = current',
            note: 'that stretch is fullest',
            tone: 'pink',
            role: 'update',
            why: 'The tail stretch can hold the most too.',
          },
          {
            match: 'return maximum',
            note: 'the fullest jar',
            tone: 'pink',
            role: 'result',
            why: '200 marbles — found in five stops, with no row of jars stored.',
          },
        ],
        cost: {
          time: 'sorting the noted spots → O(q log q)',
          space: 'at most 2 notes per query → O(q)',
        },
      },
    },
  ],
};

export default spec;
