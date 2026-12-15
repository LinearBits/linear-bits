import type { ScribbleSpec } from '../../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'leaders holds each team’s board and groups holds its people. insertSalary is the three board rules; containsSalary is the “on the board?” check.',
      ],
      note: 'Team ids are sorted so the output order is fixed, even though Go maps have no order.',
      scene: {
        kind: 'code',
        code: 'package main\n\nimport "sort"\n\ntype Employee struct {\n\tID           int\n\tName         string\n\tSalary       int\n\tDepartmentID int\n}\n\ntype Department struct {\n\tID   int\n\tName string\n}\n\ntype Result struct {\n\tDepartment string\n\tEmployee   string\n\tSalary     int\n}\n\nfunc auditHighEarners(employees []Employee, departments []Department) []Result {\n\tdepartmentNames := make(map[int]string, len(departments))\n\tfor _, department := range departments {\n\t\tdepartmentNames[department.ID] = department.Name\n\t}\n\tgroups := make(map[int][]Employee)\n\tleaders := make(map[int][]int)\n\tfor _, employee := range employees {\n\t\tif _, exists := departmentNames[employee.DepartmentID]; !exists {\n\t\t\tcontinue\n\t\t}\n\t\tgroups[employee.DepartmentID] = append(groups[employee.DepartmentID], employee)\n\t\tleaders[employee.DepartmentID] = insertSalary(leaders[employee.DepartmentID], employee.Salary)\n\t}\n\tdepartmentIDs := make([]int, 0, len(groups))\n\tfor departmentID := range groups {\n\t\tdepartmentIDs = append(departmentIDs, departmentID)\n\t}\n\tsort.Ints(departmentIDs)\n\tresults := make([]Result, 0)\n\tfor _, departmentID := range departmentIDs {\n\t\tdepartmentResults := make([]Result, 0)\n\t\tfor _, employee := range groups[departmentID] {\n\t\t\tif containsSalary(leaders[departmentID], employee.Salary) {\n\t\t\t\tdepartmentResults = append(departmentResults, Result{\n\t\t\t\t\tDepartment: departmentNames[departmentID],\n\t\t\t\t\tEmployee:   employee.Name,\n\t\t\t\t\tSalary:     employee.Salary,\n\t\t\t\t})\n\t\t\t}\n\t\t}\n\t\tsort.Slice(departmentResults, func(left, right int) bool {\n\t\t\tif departmentResults[left].Salary != departmentResults[right].Salary {\n\t\t\t\treturn departmentResults[left].Salary > departmentResults[right].Salary\n\t\t\t}\n\t\t\treturn departmentResults[left].Employee < departmentResults[right].Employee\n\t\t})\n\t\tresults = append(results, departmentResults...)\n\t}\n\treturn results\n}\n\nfunc insertSalary(leaders []int, salary int) []int {\n\tfor _, current := range leaders {\n\t\tif current == salary {\n\t\t\treturn leaders\n\t\t}\n\t}\n\tposition := len(leaders)\n\tfor index, current := range leaders {\n\t\tif salary > current {\n\t\t\tposition = index\n\t\t\tbreak\n\t\t}\n\t}\n\tleaders = append(leaders, 0)\n\tcopy(leaders[position+1:], leaders[position:])\n\tleaders[position] = salary\n\tif len(leaders) > 3 {\n\t\treturn leaders[:3]\n\t}\n\treturn leaders\n}\n\nfunc containsSalary(leaders []int, salary int) bool {\n\tfor _, current := range leaders {\n\t\tif current == salary {\n\t\t\treturn true\n\t\t}\n\t}\n\treturn false\n}',
        notes: [
          {
            match: 'departmentNames := make(map[int]string, len(departments))',
            note: 'team names by id',
            tone: 'teal',
            role: 'setup',
            why: "Results show the team's name, but people only carry a team id.",
          },
          {
            match: 'for _, department := range departments {',
            note: 'read the team table',
            tone: 'teal',
            role: 'loop',
            why: 'Every team gets its name filed before people are read.',
          },
          {
            match: 'departmentNames[department.ID] = department.Name',
            note: 'team id → team name',
            tone: 'teal',
            role: 'store',
            why: 'Team 1 → IT, team 2 → Ops.',
          },
          {
            match: 'groups := make(map[int][]Employee)',
            note: "each team's people",
            tone: 'green',
            role: 'setup',
            why: 'People are kept per team so winners can be picked after the boards are final.',
          },
          {
            match: 'leaders := make(map[int][]int)',
            note: "each team's three-spot board",
            tone: 'purple',
            role: 'setup',
            why: 'A tiny board per team replaces ranking every salary on the whole ladder.',
          },
          {
            match: 'for _, employee := range employees {',
            note: 'read the table top to bottom',
            tone: 'blue',
            role: 'loop',
            why: 'One pass both groups people and updates boards — no full ladder is ever built.',
          },
          {
            match: 'if _, exists := departmentNames[employee.DepartmentID]; !exists {',
            note: 'skip people with no known team',
            tone: 'red',
            role: 'guard',
            why: "A person whose team isn't in the team table can't be listed with a team name.",
          },
          {
            match: 'continue',
            note: 'next person',
            tone: 'red',
            role: 'move',
            why: 'They join no group and no board.',
          },
          {
            match:
              'groups[employee.DepartmentID] = append(groups[employee.DepartmentID], employee)',
            note: 'group people by team',
            tone: 'green',
            role: 'push',
            why: 'Kept in table order, so winners are later found in that order before sorting.',
          },
          {
            match:
              'leaders[employee.DepartmentID] = insertSalary(leaders[employee.DepartmentID], employee.Salary)',
            note: "update the team's board",
            tone: 'purple',
            role: 'recurse',
            why: 'The board never holds more than three salaries, so each update is a few steps.',
          },
          {
            match: 'departmentIDs := make([]int, 0, len(groups))',
            note: 'the team ids',
            tone: 'green',
            role: 'setup',
            why: 'Maps have no order, so team ids are collected to be sorted.',
          },
          {
            match: 'for departmentID := range groups {',
            note: 'every team with people',
            tone: 'green',
            role: 'loop',
            why: 'Teams with nobody in them have no winners to list.',
          },
          {
            match: 'departmentIDs = append(departmentIDs, departmentID)',
            note: 'collect its id',
            tone: 'green',
            role: 'push',
            why: 'Each team id once.',
          },
          {
            match: 'sort.Ints(departmentIDs)',
            note: 'team 1 first, then team 2',
            tone: 'green',
            role: 'sort',
            why: 'The answer lists teams in id order: IT, then Ops.',
          },
          {
            match: 'results := make([]Result, 0)',
            note: 'the winners list',
            tone: 'pink',
            role: 'setup',
            why: "Each team's sorted winners are added in turn.",
          },
          {
            match: 'for _, departmentID := range departmentIDs {',
            note: 'team by team',
            tone: 'green',
            role: 'loop',
            why: "Handling one team at a time keeps each team's winners together.",
          },
          {
            match: 'departmentResults := make([]Result, 0)',
            note: "this team's winners",
            tone: 'pink',
            role: 'setup',
            why: 'Sorted on their own, then added to the whole list.',
          },
          {
            match: 'for _, employee := range groups[departmentID] {',
            note: "walk the team's group",
            tone: 'green',
            role: 'loop',
            why: 'Now the board is final, so it can say who stands on a top-three rung.',
          },
          {
            match: 'if containsSalary(leaders[departmentID], employee.Salary) {',
            note: 'on the board? a winner',
            tone: 'green',
            role: 'lookup',
            why: "A salary on the board is one of the team's top three rungs — Jen's 69k is not.",
          },
          {
            match: 'departmentResults = append(departmentResults, Result{',
            note: 'add a winner',
            tone: 'pink',
            role: 'push',
            why: 'Ties on one rung all win, since the board holds salaries, not people.',
          },
          {
            match: 'Department: departmentNames[departmentID],',
            note: "the team's name",
            tone: 'teal',
            role: 'lookup',
            why: 'Looked up from the team table.',
          },
          {
            match: 'Employee:   employee.Name,',
            note: "the winner's name",
            tone: 'pink',
            role: 'store',
            why: 'Who gets the prize.',
          },
          {
            match: 'Salary:     employee.Salary,',
            note: 'and their salary',
            tone: 'pink',
            role: 'store',
            why: 'Listed so the prize rung is clear.',
          },
          {
            match: 'sort.Slice(departmentResults, func(left, right int) bool {',
            note: "sort this team's winners",
            tone: 'pink',
            role: 'sort',
            why: 'Both ways sort winners at the end; with tiny boards, this sort is most of the work.',
          },
          {
            match: 'if departmentResults[left].Salary != departmentResults[right].Salary {',
            note: 'different salaries?',
            tone: 'pink',
            role: 'compare',
            why: 'Salary decides first; names only break ties.',
          },
          {
            match: 'return departmentResults[left].Salary > departmentResults[right].Salary',
            note: 'highest salary first',
            tone: 'pink',
            role: 'compare',
            why: "The top rung's winners come first.",
          },
          {
            match: 'return departmentResults[left].Employee < departmentResults[right].Employee',
            note: 'tie: Joe before Ray',
            tone: 'pink',
            role: 'compare',
            why: 'Joe and Ray share 85k, so the name in alphabet order decides.',
          },
          {
            match: 'results = append(results, departmentResults...)',
            note: "add the team's winners",
            tone: 'pink',
            role: 'push',
            why: "IT's four winners, then Ops's two.",
          },
          {
            match: 'return results',
            note: 'six winners',
            tone: 'pink',
            role: 'result',
            why: 'The same list as the whole-ladder way.',
          },
          {
            match: 'for _, current := range leaders {',
            note: 'check the board',
            tone: 'purple',
            role: 'loop',
            why: 'Every salary on the board is checked for a repeat.',
          },
          {
            match: 'if current == salary {',
            note: 'already there: skip (Ray)',
            tone: 'purple',
            role: 'compare',
            why: 'Equal salaries share one rung, so a repeat changes nothing.',
          },
          {
            match: 'return leaders',
            note: 'board unchanged',
            tone: 'purple',
            role: 'result',
            why: "Ray's 85k is already on the board as Joe's rung.",
          },
          {
            match: 'position := len(leaders)',
            note: 'default spot: the bottom',
            tone: 'green',
            role: 'setup',
            why: 'If no salary on the board is lower, the new one goes last.',
          },
          {
            match: 'for index, current := range leaders {',
            note: 'walk the board top down',
            tone: 'green',
            role: 'loop',
            why: 'The board is kept high to low, so the first lower salary marks the spot.',
          },
          {
            match: 'if salary > current {',
            note: 'find its spot, high to low',
            tone: 'green',
            role: 'compare',
            why: 'A bigger salary goes above the first lower one.',
          },
          {
            match: 'position = index',
            note: 'this is the spot',
            tone: 'green',
            role: 'update',
            why: 'The new salary will sit here.',
          },
          {
            match: 'break',
            note: 'stop looking',
            tone: 'green',
            role: 'move',
            why: 'Only the first lower salary matters.',
          },
          {
            match: 'leaders = append(leaders, 0)',
            note: 'make room for one more',
            tone: 'green',
            role: 'push',
            why: 'The board grows to four for a moment.',
          },
          {
            match: 'copy(leaders[position+1:], leaders[position:])',
            note: 'lower salaries slide down',
            tone: 'green',
            role: 'move',
            why: 'At most three slide, so this is tiny work.',
          },
          {
            match: 'leaders[position] = salary',
            note: 'write the new salary in',
            tone: 'green',
            role: 'store',
            why: 'The board stays sorted high to low.',
          },
          {
            match: 'if len(leaders) > 3 {',
            note: 'more than three spots?',
            tone: 'red',
            role: 'compare',
            why: 'Only three rungs win, so a fourth salary must go.',
          },
          {
            match: 'return leaders[:3]',
            note: 'a 4th falls off (69k)',
            tone: 'red',
            role: 'result',
            why: "The lowest one falls off — Jen's 69k is pushed off this way.",
          },
          {
            match: 'return leaders',
            note: 'the updated board',
            tone: 'purple',
            role: 'result',
            why: 'Three or fewer salaries: nothing falls off.',
          },
          {
            match: 'for _, current := range leaders {',
            note: 'read the board',
            tone: 'green',
            role: 'loop',
            why: 'At most three looks to answer "is this salary a winner?".',
          },
          {
            match: 'if current == salary {',
            note: 'this salary on it?',
            tone: 'green',
            role: 'compare',
            why: 'A match means the person stands on a top-three rung.',
          },
          {
            match: 'return true',
            note: 'yes: a winner',
            tone: 'green',
            role: 'result',
            why: 'Stop as soon as the salary is found.',
          },
          {
            match: 'return false',
            note: 'not on the board',
            tone: 'red',
            role: 'result',
            why: "The salary is below the team's third rung.",
          },
        ],
        cost: {
          time: 'sorting winners and teams → O(E log E + D log D)',
          space: 'groups, tiny boards, results → O(E + D)',
        },
      },
    },
  ],
};

export default spec;
