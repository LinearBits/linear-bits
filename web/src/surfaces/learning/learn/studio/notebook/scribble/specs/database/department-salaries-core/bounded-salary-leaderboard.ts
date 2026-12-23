import type { ScribbleSpec } from '../../../spec/scribbleSpec';
import { stepsPart2 } from '../_parts/department-salaries-core/bounded-salary-leaderboardPart2';

/*
 * Example (same tables as the reference):
 *   Employee: 1 Joe 85000 1 · 2 Hal 80000 2 · 3 Sam 60000 2 · 4 Max 90000 1 ·
 *             5 Jen 69000 1 · 6 Ray 85000 1 · 7 Will 70000 1;  Department: 1 IT · 2 Ops
 * Trace of variants/bounded-salary-leaderboard.go (instrumented), boards = leaders:
 *   Joe 85k IT  [] → [85k]           · Hal 80k Ops [] → [80k]
 *   Sam 60k Ops [80k] → [80k 60k]     · Max 90k IT  [85k] → [90k 85k]
 *   Jen 69k IT  → [90k 85k 69k]       · Ray 85k IT  already there → unchanged
 *   Will 70k IT → [90k 85k 70k 69k] trimmed to [90k 85k 70k] (69k falls off)
 *   IT (team 1): Joe ✓ Max ✓ Jen ✗ Ray ✓ Will ✓ → sorted Max, Joe, Ray, Will
 *   Ops (team 2): Hal ✓ Sam ✓ → Hal, Sam.  Output: the same six rows as the reference.
 * Salaries are drawn in thousands ("85k").
 */

const people = ['Joe', 'Hal', 'Sam', 'Max', 'Jen', 'Ray', 'Will'];
const byTeam = ['Joe', 'Max', 'Jen', 'Ray', 'Will', 'Hal', 'Sam'];
const byTeamPay = ['85k', '90k', '69k', '85k', '70k', '80k', '60k'];

const spec: ScribbleSpec = {
  itemId: 'department-salaries-core',
  solution: {
    approachId: 'bounded-salary-leaderboard',
    label: 'Bounded salary leaderboard',
    file: 'variants/bounded-salary-leaderboard.go',
  },
  title: 'Top three salaries by leaderboard',
  kicker: 'Each team keeps a tiny board of its three best salaries while you read',
  steps: [
    {
      id: 'story',
      label: 'The pay prize',
      title: 'Who is on the top three pay rungs?',
      tone: 'teal',
      body: [
        'A small company has two teams, [[blue|IT]] and [[orange|Ops]]. Each team builds a pay ladder: every **different** salary is one rung, highest on top.',
        'Everyone standing on one of their team’s **top three rungs** gets a prize. List each winner with their team and salary.',
      ],
      note: 'Two people with the same salary stand on the same rung.',
      scene: {
        kind: 'story',
        headline: 'Top three pay rungs in each team',
        props: [
          { icon: 'building', label: 'Company', sub: '7 people', tone: 'teal', badge: '7' },
          { icon: 'stairs', label: 'Pay ladder', sub: 'one per team', tone: 'purple' },
          { icon: 'trophy', label: 'Prize list', sub: 'team, name, pay', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'per team', tone: 'faint' },
          { from: 1, to: 2, label: 'top 3 rungs', tone: 'faint', dashed: true },
        ],
        footer: 'This time: a three-spot board per team, filled as you read.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Whole ladder, or a three-spot board?',
      tone: 'pink',
      body: [
        'The main way ranks **every** different salary in a team (DENSE_RANK in SQL), then keeps rungs 1 to 3.',
        'This way never builds the whole ladder. Each team gets a [[purple|board with three spots]], updated as each person is read. Both ways still sort the winners at the end, and here that sort is most of the work.',
      ],
      note: 'Same tables, same six winners — the ladder is just never written out in full.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the top three rungs',
        cards: [
          {
            title: 'Whole ladder',
            lines: ['every different salary', 'rank high to low', 'keep rungs 1 to 3'],
            value: 'DENSE_RANK',
            tone: 'blue',
            icon: 'stairs',
          },
          {
            title: 'Three-spot board',
            lines: ['3 spots per team', 'update while reading', 'a 4th falls off'],
            value: '≤ 3 spots',
            tone: 'purple',
            icon: 'trophy',
            wins: true,
          },
        ],
        footer: 'Here we follow the board. E = people, D = teams.',
      },
    },
    {
      id: 'board-rules',
      label: 'Board rules',
      title: 'Three ways a salary meets the board',
      tone: 'purple',
      body: [
        'Each team’s board has **three spots**, highest salary on top. Every person read does one of three things to it.',
        'The board never holds more than three salaries, so when the reading is done, the board [[green|is]] the team’s top three rungs.',
      ],
      note: 'A tie never takes a second spot — that is why more than three people can win.',
      scene: {
        kind: 'cards',
        headline: 'One board per team, three spots',
        cards: [
          {
            title: 'Already there',
            lines: ['same salary seen', 'ties share it'],
            value: 'skip',
            tone: 'purple',
            icon: 'magnifier',
          },
          {
            title: 'New salary',
            lines: ['slot in by size', 'high to low'],
            value: 'insert',
            tone: 'green',
            icon: 'chart',
          },
          {
            title: 'Four on it',
            lines: ['drop the lowest', 'keep only three'],
            value: 'trim',
            tone: 'red',
            icon: 'box',
          },
        ],
        footer: 'Each update looks at no more than four salaries.',
      },
    },
    {
      id: 'read',
      label: 'Read the table',
      title: 'Read the table, update the boards',
      tone: 'blue',
      body: [
        'Read the Employee table top to bottom. Each person goes to their own team’s board — [[blue|IT]] or [[orange|Ops]] — and is also put in their team’s group for later.',
        'Watch the IT board: Jen’s 69k gets on, then is pushed off.',
      ],
      scene: {
        kind: 'array',
        headline: 'One person at a time, in table order',
        rows: [
          { label: 'person', values: people },
          { label: 'IT top 3', values: ['', '', ''] },
          { label: 'Ops top 3', values: ['', '', ''] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Two empty boards, three spots each. Now read the table from the top.',
            board: [
              { label: 'IT board', value: 'empty', tone: 'blue' },
              { label: 'Ops board', value: 'empty', tone: 'orange' },
            ],
          },
          {
            hint: 'Joe, 85k, IT. IT’s board is empty, so 85k takes spot 1.',
            values: [people, ['85k', '', ''], ['', '', '']],
            pointers: [{ row: 0, at: 0, label: 'read', tone: 'teal' }],
            links: [{ from: [0, 0], to: [1, 0], tone: 'blue' }],
            board: [
              { label: 'read', value: 'Joe · 85k · IT', tone: 'teal' },
              { label: 'move', value: 'new → spot 1', tone: 'green' },
            ],
          },
          {
            hint: 'Hal, 80k, Ops: spot 1 on the Ops board.',
            values: [people, ['85k', '', ''], ['80k', '', '']],
            pointers: [{ row: 0, at: 1, label: 'read', tone: 'teal' }],
            links: [{ from: [0, 1], to: [2, 0], tone: 'orange' }],
            board: [
              { label: 'read', value: 'Hal · 80k · Ops', tone: 'teal' },
              { label: 'move', value: 'new → spot 1', tone: 'green' },
            ],
          },
          {
            hint: 'Sam, 60k, Ops: lower than 80k, so it goes below it, in spot 2.',
            values: [people, ['85k', '', ''], ['80k', '60k', '']],
            pointers: [{ row: 0, at: 2, label: 'read', tone: 'teal' }],
            links: [{ from: [0, 2], to: [2, 1], tone: 'orange' }],
            board: [
              { label: 'read', value: 'Sam · 60k · Ops', tone: 'teal' },
              { label: 'move', value: 'new → spot 2', tone: 'green' },
            ],
          },
          {
            hint: 'Max, 90k, IT: the highest yet. It takes spot 1 and 85k slides down to spot 2.',
            values: [people, ['90k', '85k', ''], ['80k', '60k', '']],
            pointers: [{ row: 0, at: 3, label: 'read', tone: 'teal' }],
            links: [{ from: [0, 3], to: [1, 0], tone: 'blue' }],
            hops: [{ row: 1, from: 0, to: 1, tone: 'purple', label: 'down' }],
            board: [
              { label: 'read', value: 'Max · 90k · IT', tone: 'teal' },
              { label: 'move', value: 'new → spot 1', tone: 'green' },
            ],
          },
          {
            hint: 'Jen, 69k, IT: lower than both, so spot 3. The IT board is now full.',
            values: [people, ['90k', '85k', '69k'], ['80k', '60k', '']],
            pointers: [{ row: 0, at: 4, label: 'read', tone: 'teal' }],
            links: [{ from: [0, 4], to: [1, 2], tone: 'blue' }],
            board: [
              { label: 'read', value: 'Jen · 69k · IT', tone: 'teal' },
              { label: 'move', value: 'new → spot 3', tone: 'green' },
              { label: 'IT board', value: 'full', tone: 'blue' },
            ],
          },
          {
            hint: 'Ray, 85k, IT: 85k is already on the board. Skip — a tie shares its spot.',
            pointers: [{ row: 0, at: 5, label: 'read', tone: 'teal' }],
            links: [{ from: [0, 5], to: [1, 1], tone: 'purple', label: 'same' }],
            marks: [{ row: 1, from: 1, tone: 'purple', style: 'ring' }],
            board: [
              { label: 'read', value: 'Ray · 85k · IT', tone: 'teal' },
              { label: 'move', value: 'already there: skip', tone: 'purple' },
            ],
          },
          {
            hint: 'Will, 70k, IT: beats 69k, so it takes spot 3 and 69k falls off the bottom.',
            values: [people, ['90k', '85k', '70k'], ['80k', '60k', '']],
            pointers: [
              { row: 0, at: 6, label: 'read', tone: 'teal' },
              { row: 1, at: 3, label: '69k', tone: 'red' },
            ],
            links: [{ from: [0, 6], to: [1, 2], tone: 'blue' }],
            board: [
              { label: 'read', value: 'Will · 70k · IT', tone: 'teal' },
              { label: 'move', value: 'spot 3, trim 69k', tone: 'red' },
            ],
            say: { text: '69k is only the 4th best now, so it is gone', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'winners',
      label: 'Pick the winners',
      title: 'On the board? You win',
      tone: 'green',
      body: [
        'Now handle the teams in id order: [[blue|IT]] (team 1), then [[orange|Ops]] (team 2). Walk each team’s group in table order and keep everyone whose salary is on that team’s board.',
      ],
      note: 'Checking a salary against a three-spot board is at most three looks.',
      scene: {
        kind: 'array',
        headline: 'Each team’s people, checked against its board',
        rows: [
          { label: 'name', values: byTeam },
          { label: 'pay', values: byTeamPay },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'IT first. Its board says 90k, 85k, 70k. IT’s people: Joe, Max, Jen, Ray, Will.',
            marks: [{ row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' }],
            board: [
              { label: 'team', value: 'IT', tone: 'blue' },
              { label: 'board', value: '90k 85k 70k', tone: 'purple' },
              { label: 'winners', value: '0', tone: 'green' },
            ],
          },
          {
            hint: 'Joe, 85k: on the board. A winner.',
            pointers: [{ row: 0, at: 0, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 0, from: 0, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'team', value: 'IT', tone: 'blue' },
              { label: 'board', value: '90k 85k 70k', tone: 'purple' },
              { label: 'winners', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Max, 90k: on the board. A winner.',
            pointers: [{ row: 0, at: 1, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'team', value: 'IT', tone: 'blue' },
              { label: 'board', value: '90k 85k 70k', tone: 'purple' },
              { label: 'winners', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Jen, 69k: not on the board any more. No prize.',
            pointers: [{ row: 0, at: 2, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'team', value: 'IT', tone: 'blue' },
              { label: 'board', value: '90k 85k 70k', tone: 'purple' },
              { label: 'winners', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 'Ray, 85k: on the board — the same spot as Joe. A winner.',
            pointers: [{ row: 0, at: 3, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 3, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'team', value: 'IT', tone: 'blue' },
              { label: 'board', value: '90k 85k 70k', tone: 'purple' },
              { label: 'winners', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'Will, 70k: on the board. IT has four winners.',
            pointers: [{ row: 0, at: 4, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 4, tone: 'blue', style: 'bracket' },
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'team', value: 'IT', tone: 'blue' },
              { label: 'board', value: '90k 85k 70k', tone: 'purple' },
              { label: 'winners', value: '4', tone: 'green' },
            ],
            say: { text: 'IT: Joe, Max, Ray and Will win', tone: 'blue' },
          },
          {
            hint: 'Now Ops. Its board is 80k, 60k — only two spots used. Hal, 80k: a winner.',
            pointers: [{ row: 0, at: 5, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'fill' },
              { row: 0, from: 5, to: 6, tone: 'orange', style: 'bracket' },
              { row: 0, from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'team', value: 'Ops', tone: 'orange' },
              { label: 'board', value: '80k 60k', tone: 'purple' },
              { label: 'winners', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Sam, 60k: on the board too. Both Ops people win.',
            pointers: [{ row: 0, at: 6, label: 'check', tone: 'teal' }],
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'fill' },
              { row: 0, from: 5, to: 6, tone: 'orange', style: 'bracket' },
              { row: 0, from: 5, to: 6, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'team', value: 'Ops', tone: 'orange' },
              { label: 'board', value: '80k 60k', tone: 'purple' },
              { label: 'winners', value: '2', tone: 'green' },
            ],
            say: { text: 'six winners in all — only Jen misses out', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The prize list',
      title: 'Six winners',
      tone: 'pink',
      body: [
        'Each team’s winners are sorted by salary, highest first; Joe and Ray tie at 85k, so the name decides. Team 1 comes first, then team 2.',
        'Six winners: four from IT and both people in Ops — the same list as the main way.',
      ],
      note: 'The task accepts any order; this is the order the Go code returns.',
      scene: {
        kind: 'grid',
        headline: 'Department, Employee, Salary',
        colLabels: ['dept', 'name', 'pay'],
        cells: [
          ['IT', 'Max', '90k'],
          ['IT', 'Joe', '85k'],
          ['IT', 'Ray', '85k'],
          ['IT', 'Will', '70k'],
          ['Ops', 'Hal', '80k'],
          ['Ops', 'Sam', '60k'],
        ],
        frames: [
          {
            hint: 'Blue rows: IT’s board 90k, 85k, 70k. Orange rows: Ops’s board 80k, 60k.',
            marks: [
              { r: 0, c: 0, r2: 3, c2: 2, tone: 'blue', style: 'fill' },
              { r: 4, c: 0, r2: 5, c2: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'rows', value: '6', tone: 'pink' },
              { label: 'left out', value: 'Jen (69k)', tone: 'red' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
