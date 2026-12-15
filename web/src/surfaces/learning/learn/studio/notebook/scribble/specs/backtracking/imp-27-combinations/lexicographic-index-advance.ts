import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 4, k = 2 → [[1 2] [1 3] [1 4] [2 3] [2 4] [3 4]] (same canoe as the main explainer).
 * Highest kid per seat: seat p tops out at n − k + p + 1 → seat 0: 3, seat 1: 4.
 * Instrumented Go trace (emit, then advance):
 *   emit #1 [1 2] → pivot 1 → [1 3];  emit #2 [1 3] → pivot 1 → [1 4]
 *   emit #3 [1 4] → seat 1 at 4, pivot 0 → [2 3];  emit #4 [2 3] → pivot 1 → [2 4]
 *   emit #5 [2 4] → seat 1 at 4, pivot 0 → [3 4];  emit #6 [3 4] → seat 1 at 4, seat 0 at 3 → pivot −1, stop.
 */

const o = '·';
const limits = [3, 4];

const spec: ScribbleSpec = {
  itemId: 'imp-27-combinations',
  solution: {
    approachId: 'lexicographic-index-advance',
    label: 'Lexicographic index advance',
    file: 'variants/lexicographic-index-advance.go',
  },
  title: 'Combinations by counting up',
  kicker: 'Four kids, a two-seat canoe, and a counter that clicks to the next pair',
  steps: [
    {
      id: 'story',
      label: 'The canoe',
      title: 'Every pair for the canoe',
      tone: 'teal',
      body: [
        'Four kids wear shirts numbered **1** to **4**. The canoe has exactly **2** seats.',
        'List every different pair of kids who could paddle together. Kids 1 and 2 are the same pair as kids 2 and 1.',
      ],
      note: 'In general: pick k different numbers out of 1 to n. Here n = 4 and k = 2.',
      scene: {
        kind: 'story',
        headline: 'Which 2 of the 4 kids go?',
        props: [
          {
            icon: 'person',
            label: 'Four kids',
            sub: 'shirts 1 to 4',
            tone: 'orange',
            badge: 'n=4',
          },
          { icon: 'water', label: 'The canoe', sub: '2 seats', tone: 'blue', badge: 'k=2' },
          { icon: 'book', label: 'Every pair', sub: 'each once', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pick 2', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: click from one pair to the next, like a counter.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Grow a tree, or click a counter?',
      tone: 'pink',
      body: [
        'The main way grows a tree of choices: seat a kid, try every bigger kid in the next seat, go back, and try again.',
        'This way has no tree. It starts with the smallest team, [[orange|1 2]], and turns it into the **next** team again and again, like a counter clicking forward, until no seat can go up.',
      ],
      note: 'Same 6 pairs, in the same order, with no function calling itself.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to list the teams',
        cards: [
          {
            title: 'Grow a tree',
            lines: ['seat a kid, then bigger ones', 'go back, try the next', 'the main way'],
            value: 'recursion',
            tone: 'blue',
            icon: 'tree',
          },
          {
            title: 'Click a counter',
            lines: ['start at 1 2', 'bump the rightmost seat', 'that can still go up'],
            value: 'no recursion',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Both write all C(n, k) teams, each exactly once.',
      },
    },
    {
      id: 'highest',
      label: 'Each seat’s top',
      title: 'Every seat has a highest kid',
      tone: 'orange',
      body: [
        'Teams are always written smallest kid first, so seat 1 must hold a **bigger** kid than seat 0.',
        'That gives each seat a [[blue|highest]] kid it may hold. The last seat can go up to kid 4. Seat 0 only up to kid 3, because a bigger kid must still fit next to it.',
      ],
      note: 'The rule in the code: seat p (counting from 0) tops out at n − k + p + 1.',
      scene: {
        kind: 'array',
        headline: 'The canoe and each seat’s top',
        rows: [
          { label: 'canoe', values: [1, 2] },
          { label: 'highest', values: limits },
        ],
        frames: [
          {
            hint: 'The canoe starts with the smallest team: kids 1 and 2.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'orange', style: 'fill' }],
          },
          {
            hint: 'Seat 1, the last seat, may go up to kid 4: 4 − 2 + 1 + 1 = 4.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 1, tone: 'blue', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'blue', label: 'up to 4' }],
          },
          {
            hint: 'Seat 0 only up to kid 3: with kid 4 there, seat 1 could not hold a bigger kid.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'orange', style: 'fill' },
              { row: 1, from: 0, tone: 'blue', style: 'ring' },
            ],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue', label: 'up to 3' }],
            say: { text: 'seat 0: 4 − 2 + 0 + 1 = 3', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'click',
      label: 'Click to the next',
      title: 'Save, bump, reset, repeat',
      tone: 'green',
      body: [
        'Save the team. Then find the [[purple|rightmost seat]] that is still below its highest kid, and bump it up by one.',
        'Every seat after it resets to the next kids up, one bigger each. When no seat can go up, the list is complete.',
      ],
      note: 'In the code the bumped seat is called pivot.',
      scene: {
        kind: 'array',
        headline: 'Clicking through the teams',
        rows: [
          { label: 'canoe', values: [1, 2] },
          { label: 'highest', values: limits },
        ],
        frames: [
          {
            hint: 'Start with the smallest team, kids 1 and 2. Save it: team #1.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            strip: { label: 'saved', items: ['12'] },
            board: [
              { label: 'team', value: '1 2', tone: 'green' },
              { label: 'saved', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Rightmost seat below its top: seat 1 (2 < 4). Bump it to 3: team 1 3. Save #2.',
            values: [[1, 3], limits],
            pointers: [{ at: 1, label: 'pivot', tone: 'purple' }],
            marks: [{ row: 0, from: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'saved', items: ['12', '13'] },
            board: [
              { label: 'team', value: '1 3', tone: 'green' },
              { label: 'saved', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Seat 1 again (3 < 4): bump it to 4. Team 1 4. Save #3.',
            values: [[1, 4], limits],
            pointers: [{ at: 1, label: 'pivot', tone: 'purple' }],
            marks: [{ row: 0, from: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'saved', items: ['12', '13', '14'] },
            board: [
              { label: 'team', value: '1 4', tone: 'green' },
              { label: 'saved', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Seat 1 holds 4, its highest. Look one seat left: seat 0 has 1 < 3, so it can go up.',
            pointers: [{ at: 0, label: 'pivot', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'red', label: 'at top' }],
            strip: { label: 'saved', items: ['12', '13', '14'] },
            board: [
              { label: 'pivot', value: 'seat 0', tone: 'purple' },
              { label: 'saved', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Bump seat 0 to 2. The seat after it resets to the next kid up: 3. Team 2 3. Save #4.',
            values: [[2, 3], limits],
            pointers: [{ at: 0, label: 'pivot', tone: 'purple' }],
            marks: [{ row: 0, from: 0, tone: 'purple', style: 'ring' }],
            hops: [{ from: 0, to: 1, tone: 'teal', label: '+1' }],
            strip: { label: 'saved', items: ['12', '13', '14', '23'] },
            board: [
              { label: 'team', value: '2 3', tone: 'green' },
              { label: 'saved', value: '4', tone: 'green' },
            ],
          },
          {
            hint: 'Seat 1 can go up (3 < 4): bump it to 4. Team 2 4. Save #5.',
            values: [[2, 4], limits],
            pointers: [{ at: 1, label: 'pivot', tone: 'purple' }],
            marks: [{ row: 0, from: 1, tone: 'purple', style: 'ring' }],
            strip: { label: 'saved', items: ['12', '13', '14', '23', '24'] },
            board: [
              { label: 'team', value: '2 4', tone: 'green' },
              { label: 'saved', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Seat 1 is at its highest again. Seat 0 has 2 < 3, so it can go up.',
            pointers: [{ at: 0, label: 'pivot', tone: 'purple' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 0, from: 0, tone: 'purple', style: 'ring' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'red', label: 'at top' }],
            strip: { label: 'saved', items: ['12', '13', '14', '23', '24'] },
            board: [
              { label: 'pivot', value: 'seat 0', tone: 'purple' },
              { label: 'saved', value: '5', tone: 'green' },
            ],
          },
          {
            hint: 'Bump seat 0 to 3 and reset seat 1 to 3 + 1 = 4. Team 3 4. Save #6.',
            values: [[3, 4], limits],
            pointers: [{ at: 0, label: 'pivot', tone: 'purple' }],
            marks: [{ row: 0, from: 0, tone: 'purple', style: 'ring' }],
            hops: [{ from: 0, to: 1, tone: 'teal', label: '+1' }],
            strip: { label: 'saved', items: ['12', '13', '14', '23', '24', '34'] },
            board: [
              { label: 'team', value: '3 4', tone: 'green' },
              { label: 'saved', value: '6', tone: 'green' },
            ],
          },
          {
            hint: 'Seat 1 is at 4 and seat 0 at 3: both at their highest. pivot falls off the front: stop.',
            pointers: [{ at: -1, label: 'pivot', tone: 'red' }],
            marks: [{ row: 0, from: 0, to: 1, tone: 'red', style: 'ring' }],
            links: [
              { from: [0, 0], to: [1, 0], tone: 'red', label: 'at top' },
              { from: [0, 1], to: [1, 1], tone: 'red', label: 'at top' },
            ],
            strip: { label: 'saved', items: ['12', '13', '14', '23', '24', '34'] },
            board: [
              { label: 'pivot', value: '−1: none', tone: 'red' },
              { label: 'saved', value: '6', tone: 'green' },
            ],
            say: { text: 'no seat can go up: every team is listed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Six pairs, in save order',
      tone: 'pink',
      body: [
        'Read the six saves #1 to #6 off the counter. Each row below is one pair: a number means that kid is in the canoe.',
        'Every row has exactly 2 kids, no pair appears twice, and they come out in dictionary order.',
      ],
      note: 'Answer: [1 2], [1 3], [1 4], [2 3], [2 4], [3 4]. Any order is allowed.',
      scene: {
        kind: 'grid',
        headline: 'One row per pair',
        rowLabels: ['#1', '#2', '#3', '#4', '#5', '#6'],
        colLabels: ['1', '2', '3', '4'],
        cells: [
          [1, 2, o, o],
          [1, o, 3, o],
          [1, o, o, 4],
          [o, 2, 3, o],
          [o, 2, o, 4],
          [o, o, 3, 4],
        ],
        frames: [
          {
            hint: 'Shaded = in the canoe. Kid 1 is in the first three pairs, kid 4 in three too.',
            marks: [
              { r: 0, c: 0, r2: 2, c2: 0, tone: 'orange', style: 'fill' },
              { r: 0, c: 1, tone: 'blue', style: 'fill' },
              { r: 3, c: 1, r2: 4, c2: 1, tone: 'blue', style: 'fill' },
              { r: 1, c: 2, tone: 'green', style: 'fill' },
              { r: 3, c: 2, tone: 'green', style: 'fill' },
              { r: 5, c: 2, tone: 'green', style: 'fill' },
              { r: 2, c: 3, tone: 'purple', style: 'fill' },
              { r: 4, c: 3, r2: 5, c2: 3, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'pairs', value: '6 = 4 choose 2', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'One click, one team',
      title: 'Every click makes a team',
      tone: 'purple',
      body: [
        'Each click makes exactly one new team, and saving it copies its k seats. So the work is about k × the number of teams: O(k · C(n, k)), the same as the tree.',
        'The list itself is the big part: picking half of a bigger group explodes.',
      ],
      note: 'A click only looks at seats from the right end to the pivot, then resets the seats after it.',
      scene: {
        kind: 'growth',
        headline: 'n kids, k seats: how many clicks?',
        rows: [
          { left: '4 kids, 2', right: '6 teams' },
          { left: '10 kids, 5', right: '252 teams' },
          { left: '20 kids, 10', right: '184,756 teams' },
        ],
        mood: 'worried',
        footer: 'One click per team, never a wasted half-team.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'combination is the canoe. The endless for loop is the counter: save a copy, find the pivot seat, bump it, reset the seats after it.',
      ],
      note: 'n-k+pivot+1 is the seat’s highest kid; when pivot drops below 0, the list is done.',
      scene: {
        kind: 'code',
        code: 'func combinationNums(n int, k int) [][]int {\n\tif k < 0 || k > n {\n\t\treturn [][]int{}\n\t}\n\tif k == 0 {\n\t\treturn [][]int{{}}\n\t}\n\tcombination := make([]int, k)\n\tfor index := range combination {\n\t\tcombination[index] = index + 1\n\t}\n\tcombinations := [][]int{}\n\tfor {\n\t\tcombinations = append(combinations, append([]int(nil), combination...))\n\t\tpivot := k - 1\n\t\tfor pivot >= 0 && combination[pivot] == n-k+pivot+1 {\n\t\t\tpivot--\n\t\t}\n\t\tif pivot < 0 {\n\t\t\tbreak\n\t\t}\n\t\tcombination[pivot]++\n\t\tfor index := pivot + 1; index < k; index++ {\n\t\t\tcombination[index] = combination[index-1] + 1\n\t\t}\n\t}\n\treturn combinations\n}\n',
        notes: [
          {
            match: 'if k < 0 || k > n',
            note: 'impossible: no teams',
            tone: 'red',
            role: 'guard',
            why: 'A team can’t have fewer than 0 or more than n kids, so there is nothing to count.',
          },
          {
            match: 'return [][]int{}',
            note: 'no teams: an empty list',
            tone: 'red',
            role: 'result',
            why: 'k = 2 fits n = 4, so this is skipped here; a team of 5 from 4 kids would get an empty list.',
          },
          {
            match: 'if k == 0',
            note: 'zero seats: one empty team',
            tone: 'yellow',
            role: 'guard',
            why: 'With no seats the only team is the empty one, and the counter below needs at least one seat.',
          },
          {
            match: 'return [][]int{{}}',
            note: 'one team, with nobody in it',
            tone: 'yellow',
            role: 'result',
            why: 'A list holding one empty team, not an empty list: there is exactly 1 way to choose 0 kids.',
          },
          {
            match: 'combination := make([]int, k)',
            note: 'one kid number per seat',
            tone: 'orange',
            role: 'setup',
            why: 'This one slice is the counter. It is changed in place, team after team, and never rebuilt.',
          },
          {
            match: 'for index := range combination',
            note: 'fill seat 0, then seat 1',
            tone: 'orange',
            role: 'loop',
            why: 'Walks the seats once to give each one its starting kid.',
          },
          {
            match: 'combination[index] = index + 1',
            note: 'smallest team first: 1 2',
            tone: 'orange',
            role: 'store',
            why: 'Seat 0 gets kid 1 and seat 1 gets kid 2: [1 2] is the very first team in counting order.',
          },
          {
            match: 'combinations := [][]int{}',
            note: 'the list of saved teams',
            tone: 'green',
            role: 'setup',
            why: 'Every team the counter shows is copied in here; it ends with all 6.',
          },
          {
            match: 'for {',
            note: 'save, click, save … until stuck',
            tone: 'purple',
            role: 'loop',
            why: 'No test up top: the counter only knows it is done when no seat can click, so the break inside ends it after [3 4].',
          },
          {
            match: 'combinations = append(combinations',
            note: 'save a copy of this team',
            tone: 'green',
            role: 'push',
            why: 'The counter is about to change, so a copy, not the slice itself, keeps [1 2] safe in the list.',
          },
          {
            match: 'pivot := k - 1',
            note: 'start at the rightmost seat',
            tone: 'purple',
            role: 'setup',
            why: 'The rightmost seat ticks first, like the last digit of a counter.',
          },
          {
            match: 'combination[pivot] == n-k+pivot+1',
            note: 'seat at its highest? look one seat left',
            tone: 'blue',
            role: 'loop',
            why: 'Seat p tops out at kid n − k + p + 1 (seat 0: 3, seat 1: 4). A full seat can’t tick, so look left.',
          },
          {
            match: 'pivot--',
            note: 'one seat to the left',
            tone: 'blue',
            role: 'move',
            why: 'Moves the search one seat left, like carrying to the next digit.',
          },
          {
            match: 'if pivot < 0',
            note: 'no seat can go up: all done',
            tone: 'red',
            role: 'guard',
            why: 'Every seat is at its top, as in [3 4]: no bigger team exists, so counting stops.',
          },
          {
            match: 'break',
            note: 'stop: all 6 teams are saved',
            tone: 'red',
            role: 'guard',
            why: 'Leaves the endless loop. [3 4] was the last team, and it is already saved.',
          },
          {
            match: 'combination[pivot]++',
            note: 'bump that seat up by one',
            tone: 'purple',
            role: 'update',
            why: 'The rightmost seat that can still go up clicks by one: [1 4] → seat 0 becomes 2.',
          },
          {
            match: 'for index := pivot + 1; index < k',
            note: 'every seat right of it',
            tone: 'teal',
            role: 'loop',
            why: 'Seats after the pivot must restart as low as they can, to give the very next team.',
          },
          {
            match: 'combination[index] = combination[index-1] + 1',
            note: 'reset the seats after it',
            tone: 'teal',
            role: 'store',
            why: 'Each seat sits one above its left neighbour, so [2 4] becomes [2 3], the next team in order.',
          },
          {
            match: 'return combinations',
            note: 'all 6 teams, in counting order',
            tone: 'green',
            role: 'result',
            why: '[1 2] [1 3] [1 4] [2 3] [2 4] [3 4], made with no recursion and no call stack at all.',
          },
        ],
        cost: {
          time: 'one click per team, k seats each → O(k · C(n, k))',
          space: 'the saved list: O(k · C(n, k)); the counter is k seats',
        },
      },
    },
  ],
};

export default spec;
