import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/department-salaries-core/stepsPart2';

/*
 * Example tables (the classic employee/department shape, short names):
 *   Employee (id, name, salary, departmentId):
 *     1 Joe 85000 1 · 2 Hal 80000 2 · 3 Sam 60000 2 · 4 Max 90000 1 ·
 *     5 Jen 69000 1 · 6 Ray 85000 1 · 7 Will 70000 1
 *   Department: 1 IT · 2 Ops
 * Go reference run (auditHighEarners):
 *   dept 1 (IT): people Joe 85000, Max 90000, Jen 69000, Ray 85000, Will 70000
 *     distinct salaries desc [90000 85000 70000 69000] → top 3 {90000, 85000, 70000}
 *     kept Joe, Max, Ray, Will (Jen 69000 out); sorted → Max 90000, Joe 85000, Ray 85000, Will 70000
 *   dept 2 (Ops): Hal 80000, Sam 60000 → distinct [80000 60000], limit 2 → both kept
 *   output: IT Max 90000 · IT Joe 85000 · IT Ray 85000 · IT Will 70000 · Ops Hal 80000 · Ops Sam 60000
 * sqlite DENSE_RANK() over the same rows gives ranks IT 1,2,2,3,4 and Ops 1,2 → the same six rows.
 * Salaries are drawn in thousands ("85k").
 */

const spec: ScribbleSpec = {
  itemId: 'department-salaries-core',
  title: 'How the top three salaries are found',
  kicker: 'Two teams, a pay ladder for each, and a prize for the top three rungs',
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
        footer: 'Tables: Employee (id, name, salary, team id) and Department.',
      },
    },
    {
      id: 'trap',
      label: 'The trap',
      title: 'Top three people, or top three rungs?',
      tone: 'red',
      body: [
        'IT pays 90k, 85k, 85k, 70k and 69k. Taking the **three best-paid people** gives Max, Joe and Ray, and leaves out Will.',
        'But Joe and Ray share the 85k rung. The three highest **different** salaries are 90k, 85k and 70k, so [[green|Will wins too]].',
      ],
      note: 'Ties never use up a rung. That is why it can be more than three people.',
      scene: {
        kind: 'cards',
        headline: 'IT team: who gets the prize?',
        cards: [
          {
            title: 'Top 3 people',
            lines: ['Max, Joe, Ray', 'Will (70k) left out', 'ties eat a place'],
            value: '3 people',
            tone: 'red',
            icon: 'person',
          },
          {
            title: 'Top 3 rungs',
            lines: ['rungs 90k, 85k, 70k', 'Max, Joe, Ray, Will', 'ties share a rung'],
            value: '4 people',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Count different salaries, not people.',
      },
    },
    {
      id: 'ladder',
      label: 'The pay ladder',
      title: 'Build the ladder of different salaries',
      tone: 'purple',
      body: [
        'Write each **different** salary once, then sort them from high to low. Rung 1 is the top. Keep only the first [[purple|three rungs]].',
        'A person wins if their salary is on a kept rung.',
      ],
      note: 'In SQL this rung number is DENSE_RANK() OVER (PARTITION BY departmentId ORDER BY salary DESC), kept where it is ≤ 3.',
      scene: {
        kind: 'array',
        headline: 'IT team’s pay ladder',
        rows: [
          { label: 'IT pay', values: ['90k', '85k', '85k', '70k', '69k'] },
          { label: 'rung', values: [1, 2, 2, 3, 4] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'IT’s salaries from high to low. 85k shows up twice.',
            marks: [{ row: 0, from: 1, to: 2, tone: 'purple', style: 'ring' }],
            board: [{ label: 'different', value: '4 salaries' }],
          },
          {
            hint: 'Equal salaries share a rung: Joe and Ray are both on rung 2. No gaps after a tie.',
            marks: [{ row: 1, from: 1, to: 2, tone: 'purple', style: 'fill' }],
            links: [
              { from: [0, 1], to: [1, 1], tone: 'purple' },
              { from: [0, 2], to: [1, 2], tone: 'purple' },
            ],
            board: [{ label: '85k', value: 'rung 2 (×2)', tone: 'purple' }],
          },
          {
            hint: 'Keep rungs 1 to 3. 69k is on rung 4, so it misses out.',
            marks: [
              { row: 1, from: 0, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 4, tone: 'red', style: 'cross' },
              { row: 0, from: 4, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'kept', value: '90k 85k 70k', tone: 'green' },
              { label: 'out', value: '69k', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'table',
      label: 'Sort into teams',
      title: 'Split the table into teams',
      tone: 'green',
      body: [
        'The Employee table lists people in id order, with a team id. The Department table says team 1 is [[blue|IT]] and team 2 is [[orange|Ops]].',
        'First, group people by team. Then handle the teams one at a time, team 1 first.',
      ],
      note: 'People whose team id is missing from the Department table would be skipped. Here everyone has a team.',
      scene: {
        kind: 'grid',
        headline: 'Employee table',
        rowLabels: ['1', '2', '3', '4', '5', '6', '7'],
        colLabels: ['name', 'pay', 'team'],
        cells: [
          ['Joe', '85k', 1],
          ['Hal', '80k', 2],
          ['Sam', '60k', 2],
          ['Max', '90k', 1],
          ['Jen', '69k', 1],
          ['Ray', '85k', 1],
          ['Will', '70k', 1],
        ],
        frames: [
          {
            hint: 'Seven people, each with a salary and a team id.',
            board: [
              { label: 'team 1', value: 'IT', tone: 'blue' },
              { label: 'team 2', value: 'Ops', tone: 'orange' },
            ],
          },
          {
            hint: 'Group by team: Joe, Max, Jen, Ray and Will are IT. Hal and Sam are Ops.',
            marks: [
              { r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' },
              { r: 3, c: 0, r2: 6, c2: 2, tone: 'blue', style: 'fill' },
              { r: 1, c: 0, r2: 2, c2: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'IT', value: '5 people', tone: 'blue' },
              { label: 'Ops', value: '2 people', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'it-team',
      label: 'Team IT',
      title: 'Team IT: four winners',
      tone: 'blue',
      body: [
        'Collect IT’s different salaries: 85k appears twice but is written once. Sort high to low: 90k, 85k, 70k, 69k. Keep the [[green|top three]].',
        'Then walk IT’s people in table order and keep everyone whose salary is a kept rung.',
      ],
      note: 'The winners are then sorted by salary, high first; Joe and Ray tie, so the name decides: Joe before Ray.',
      scene: {
        kind: 'array',
        headline: 'IT people in table order',
        rows: [
          { label: 'name', values: ['Joe', 'Max', 'Jen', 'Ray', 'Will'] },
          { label: 'pay', values: ['85k', '90k', '69k', '85k', '70k'] },
          { label: 'ladder', values: ['', '', '', ''] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Team IT: five people, in the order the table lists them.',
            board: [{ label: 'team', value: 'IT', tone: 'blue' }],
          },
          {
            hint: 'Different salaries, high to low: 90k, 85k, 70k, 69k. Only four rungs.',
            values: [
              ['Joe', 'Max', 'Jen', 'Ray', 'Will'],
              ['85k', '90k', '69k', '85k', '70k'],
              ['90k', '85k', '70k', '69k'],
            ],
            fresh: true,
            board: [{ label: 'rungs', value: '4' }],
          },
          {
            hint: 'Keep the first three rungs: 90k, 85k, 70k. 69k is out.',
            marks: [
              { row: 2, from: 0, to: 2, tone: 'green', style: 'bracket' },
              { row: 2, from: 3, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'kept', value: '90k 85k 70k', tone: 'green' }],
          },
          {
            hint: 'Joe, Max, Ray and Will are on kept rungs. Jen (69k) is not.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 0, from: 3, to: 4, tone: 'green', style: 'fill' },
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'winners', value: '4', tone: 'green' },
              { label: 'sorted', value: 'Max Joe Ray Will' },
            ],
            say: { text: 'Joe and Ray share 85k: name order puts Joe first', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'ops-team',
      label: 'Team Ops',
      title: 'Team Ops: only two rungs',
      tone: 'orange',
      body: [
        'Ops has two people with different salaries, 80k and 60k. That makes only **two** rungs.',
        'The code takes the smaller of 3 and the number of rungs, so it keeps both: [[green|Hal and Sam]] both win.',
      ],
      note: 'A team with fewer than three different salaries keeps every rung it has.',
      scene: {
        kind: 'array',
        headline: 'Ops people in table order',
        rows: [
          { label: 'name', values: ['Hal', 'Sam'] },
          { label: 'pay', values: ['80k', '60k'] },
          { label: 'ladder', values: ['80k', '60k'] },
        ],
        showIndex: false,
        frames: [
          {
            hint: 'Two different salaries: 80k, 60k. The limit drops from 3 to 2.',
            marks: [{ row: 2, from: 0, to: 1, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'team', value: 'Ops', tone: 'orange' },
              { label: 'limit', value: '2' },
            ],
          },
          {
            hint: 'Both salaries are kept rungs, so Hal and Sam both win.',
            marks: [{ row: 0, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [
              { label: 'team', value: 'Ops', tone: 'orange' },
              { label: 'winners', value: 'Hal, Sam', tone: 'green' },
            ],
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
        'Team 1 comes first, then team 2. Inside a team, highest salary first, and a tie is broken by name.',
        'Six winners: four from IT and both people in Ops. Only Jen misses out.',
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
            hint: 'Blue rows: IT’s top three rungs. Orange rows: Ops’s two rungs.',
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
