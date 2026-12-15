import type { ScribbleSpec } from '../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The Go version does by hand what DENSE_RANK does in SQL: group by team, build each team’s ladder of different salaries, keep the top three rungs, and filter the people.',
      ],
      note: 'Team ids are sorted so the output order is fixed, even though Go maps have no order.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"sort"\n)\n\ntype Employee struct {\n\tID           int\n\tName         string\n\tSalary       int\n\tDepartmentID int\n}\n\ntype Department struct {\n\tID   int\n\tName string\n}\n\ntype Result struct {\n\tDepartment string\n\tEmployee   string\n\tSalary     int\n}\n\nfunc auditHighEarners(employees []Employee, departments []Department) []Result {\n\tif len(employees) == 0 || len(departments) == 0 {\n\t\treturn []Result{}\n\t}\n\tdeptNames := make(map[int]string)\n\tfor _, dept := range departments {\n\t\tdeptNames[dept.ID] = dept.Name\n\t}\n\tgroupedEmployees := make(map[int][]Employee)\n\tfor _, emp := range employees {\n\t\tif _, exists := deptNames[emp.DepartmentID]; exists {\n\t\t\tgroupedEmployees[emp.DepartmentID] = append(groupedEmployees[emp.DepartmentID], emp)\n\t\t}\n\t}\n\tresults := []Result{}\n\tvar sortedDeptIDs []int\n\tfor deptID := range groupedEmployees {\n\t\tsortedDeptIDs = append(sortedDeptIDs, deptID)\n\t}\n\tsort.Ints(sortedDeptIDs)\n\tfor _, deptID := range sortedDeptIDs {\n\t\tdeptEmployees := groupedEmployees[deptID]\n\t\tdeptName := deptNames[deptID]\n\t\tuniqueSalariesMap := make(map[int]bool)\n\t\tfor _, emp := range deptEmployees {\n\t\t\tuniqueSalariesMap[emp.Salary] = true\n\t\t}\n\t\tuniqueSalaries := make([]int, 0, len(uniqueSalariesMap))\n\t\tfor sal := range uniqueSalariesMap {\n\t\t\tuniqueSalaries = append(uniqueSalaries, sal)\n\t\t}\n\t\tsort.Slice(uniqueSalaries, func(i, j int) bool {\n\t\t\treturn uniqueSalaries[i] > uniqueSalaries[j]\n\t\t})\n\t\tlimit := 3\n\t\tif len(uniqueSalaries) < limit {\n\t\t\tlimit = len(uniqueSalaries)\n\t\t}\n\t\ttopSalariesSet := make(map[int]bool)\n\t\tfor i := 0; i < limit; i++ {\n\t\t\ttopSalariesSet[uniqueSalaries[i]] = true\n\t\t}\n\t\tvar deptHighEarners []Result\n\t\tfor _, emp := range deptEmployees {\n\t\t\tif topSalariesSet[emp.Salary] {\n\t\t\t\tdeptHighEarners = append(deptHighEarners, Result{\n\t\t\t\t\tDepartment: deptName,\n\t\t\t\t\tEmployee:   emp.Name,\n\t\t\t\t\tSalary:     emp.Salary,\n\t\t\t\t})\n\t\t\t}\n\t\t}\n\t\tsort.Slice(deptHighEarners, func(i, j int) bool {\n\t\t\tif deptHighEarners[i].Salary != deptHighEarners[j].Salary {\n\t\t\t\treturn deptHighEarners[i].Salary > deptHighEarners[j].Salary\n\t\t\t}\n\t\t\treturn deptHighEarners[i].Employee < deptHighEarners[j].Employee\n\t\t})\n\t\tresults = append(results, deptHighEarners...)\n\t}\n\treturn results\n}\n',
        notes: [
          {
            match: 'if len(employees) == 0 || len(departments) == 0 {',
            note: 'no people or no teams?',
            tone: 'red',
            role: 'guard',
            why: 'Without both tables nobody can be a winner.',
          },
          {
            match: 'return []Result{}',
            note: 'nobody wins',
            tone: 'red',
            role: 'result',
            why: 'An empty list, never nil, for an empty answer.',
          },
          {
            match: 'deptNames := make(map[int]string)',
            note: 'a lookup: team id → name',
            tone: 'teal',
            role: 'setup',
            why: 'The answer prints team names, but people only carry the team id.',
          },
          {
            match: 'for _, dept := range departments {',
            note: 'every team',
            tone: 'teal',
            role: 'loop',
            why: 'Each team is filed once up front, so every winner row can show its team name with one quick map look.',
          },
          {
            match: 'deptNames[dept.ID] = dept.Name',
            note: 'team id → team name',
            tone: 'teal',
            role: 'store',
            why: 'Team 1 is IT, team 2 is Ops.',
          },
          {
            match: 'groupedEmployees := make(map[int][]Employee)',
            note: 'one list of people per team',
            tone: 'green',
            role: 'setup',
            why: 'Rungs are counted inside each team, never across the whole company.',
          },
          {
            match: 'for _, emp := range employees {',
            note: 'every person',
            tone: 'green',
            role: 'loop',
            why: 'Each of the seven people goes into their team’s list.',
          },
          {
            match: 'if _, exists := deptNames[emp.DepartmentID]; exists {',
            note: 'is their team a real team?',
            tone: 'green',
            role: 'guard',
            why: 'Like a SQL join: a person with no matching team is left out.',
          },
          {
            match: 'groupedEmployees[emp.DepartmentID] = append(',
            note: 'group people by team',
            tone: 'green',
            role: 'push',
            why: 'IT gets Joe, Max, Jen, Ray, Will; Ops gets Hal and Sam.',
          },
          {
            match: 'results := []Result{}',
            note: 'the winners list, empty',
            tone: 'blue',
            role: 'setup',
            why: 'Each team adds its winners here.',
          },
          {
            match: 'var sortedDeptIDs []int',
            note: 'team ids, to put in order',
            tone: 'green',
            role: 'setup',
            why: 'Map keys come out in random order, so we collect and sort them.',
          },
          {
            match: 'for deptID := range groupedEmployees {',
            note: 'every team that has people',
            tone: 'green',
            role: 'loop',
            why: 'Teams with no one cannot have winners.',
          },
          {
            match: 'sortedDeptIDs = append(sortedDeptIDs, deptID)',
            note: 'note the team id',
            tone: 'green',
            role: 'push',
            why: 'Collected in random order for now.',
          },
          {
            match: 'sort.Ints(sortedDeptIDs)',
            note: 'team 1 first, then team 2',
            tone: 'green',
            role: 'sort',
            why: 'A fixed team order makes the output the same every run.',
          },
          {
            match: 'for _, deptID := range sortedDeptIDs {',
            note: 'one team at a time',
            tone: 'blue',
            role: 'loop',
            why: 'Each team builds its own ladder of salaries.',
          },
          {
            match: 'deptEmployees := groupedEmployees[deptID]',
            note: 'this team’s people',
            tone: 'blue',
            role: 'lookup',
            why: 'IT: Joe, Max, Jen, Ray, Will.',
          },
          {
            match: 'deptName := deptNames[deptID]',
            note: 'this team’s name',
            tone: 'teal',
            role: 'lookup',
            why: 'Written on every winner row.',
          },
          {
            match: 'uniqueSalariesMap := make(map[int]bool)',
            note: 'a set of different salaries',
            tone: 'purple',
            role: 'setup',
            why: 'Rungs are different salaries, not people, so repeats must be merged.',
          },
          {
            match: 'for _, emp := range deptEmployees {',
            note: 'every person on the team',
            tone: 'purple',
            role: 'loop',
            why: 'Each salary lands in the set.',
          },
          {
            match: 'uniqueSalariesMap[emp.Salary] = true',
            note: '85k is written once',
            tone: 'purple',
            role: 'store',
            why: 'Joe and Ray both earn 85k, but it is one rung.',
          },
          {
            match: 'uniqueSalaries := make([]int, 0, len(uniqueSalariesMap))',
            note: 'the rungs as a list',
            tone: 'purple',
            role: 'setup',
            why: 'A set has no order; a list can be sorted.',
          },
          {
            match: 'for sal := range uniqueSalariesMap {',
            note: 'every different salary',
            tone: 'purple',
            role: 'loop',
            why: 'IT has four: 90k, 85k, 70k, 69k.',
          },
          {
            match: 'uniqueSalaries = append(uniqueSalaries, sal)',
            note: 'add it to the list',
            tone: 'purple',
            role: 'push',
            why: 'Random order until we sort.',
          },
          {
            match: 'sort.Slice(uniqueSalaries, func(i, j int) bool {',
            note: 'sort the rungs',
            tone: 'purple',
            role: 'sort',
            why: 'The ladder must go from the top rung down.',
          },
          {
            match: 'return uniqueSalaries[i] > uniqueSalaries[j]',
            note: 'ladder: high to low',
            tone: 'purple',
            role: 'compare',
            why: 'IT’s ladder becomes 90k, 85k, 70k, 69k.',
          },
          {
            match: 'limit := 3',
            note: 'we want three rungs',
            tone: 'orange',
            role: 'setup',
            why: 'Top three different salaries, like SQL DENSE_RANK ≤ 3.',
          },
          {
            match: 'if len(uniqueSalaries) < limit {',
            note: 'fewer than three rungs?',
            tone: 'orange',
            role: 'guard',
            why: 'Reading past the end of the ladder would crash.',
          },
          {
            match: 'limit = len(uniqueSalaries)',
            note: 'Ops has only 2 rungs',
            tone: 'orange',
            role: 'update',
            why: 'So Ops keeps both its salaries.',
          },
          {
            match: 'topSalariesSet := make(map[int]bool)',
            note: 'the kept rungs',
            tone: 'green',
            role: 'setup',
            why: 'A set makes "is this salary kept?" one quick look per person.',
          },
          {
            match: 'for i := 0; i < limit; i++ {',
            note: 'the top rungs only',
            tone: 'green',
            role: 'loop',
            why: 'IT keeps 90k, 85k, 70k; 69k is rung 4.',
          },
          {
            match: 'topSalariesSet[uniqueSalaries[i]] = true',
            note: 'keep the top three rungs',
            tone: 'green',
            role: 'store',
            why: 'Mark each kept salary.',
          },
          {
            match: 'var deptHighEarners []Result',
            note: 'this team’s winners',
            tone: 'blue',
            role: 'setup',
            why: 'Sorted on their own before joining the answer.',
          },
          {
            match: 'for _, emp := range deptEmployees {',
            note: 'check every person again',
            tone: 'green',
            role: 'loop',
            why: 'Everyone on a kept rung wins, even when two share one.',
          },
          {
            match: 'if topSalariesSet[emp.Salary] {',
            note: 'on a kept rung? a winner',
            tone: 'green',
            role: 'lookup',
            why: 'Joe, Max, Ray and Will win; Jen (69k) does not.',
          },
          {
            match: 'deptHighEarners = append(deptHighEarners, Result{',
            note: 'add a winner row',
            tone: 'blue',
            role: 'push',
            why: 'Four rows for IT: more than three people, because of the 85k tie.',
          },
          {
            match: 'Department: deptName,',
            note: 'team name',
            tone: 'teal',
            role: 'store',
            why: 'The row shows the team name, not its id.',
          },
          {
            match: 'Employee:   emp.Name,',
            note: 'person',
            tone: 'blue',
            role: 'store',
            why: 'Who won.',
          },
          {
            match: 'Salary:     emp.Salary,',
            note: 'their salary',
            tone: 'blue',
            role: 'store',
            why: 'Their pay, used to sort the rows.',
          },
          {
            match: 'sort.Slice(deptHighEarners, func(i, j int) bool {',
            note: 'sort the team’s winners',
            tone: 'blue',
            role: 'sort',
            why: 'A fixed order makes the output the same every run.',
          },
          {
            match: 'if deptHighEarners[i].Salary != deptHighEarners[j].Salary {',
            note: 'different salaries?',
            tone: 'blue',
            role: 'compare',
            why: 'Pay decides first.',
          },
          {
            match: 'return deptHighEarners[i].Salary > deptHighEarners[j].Salary',
            note: 'higher pay first',
            tone: 'blue',
            role: 'compare',
            why: 'Max (90k) comes first in IT.',
          },
          {
            match: 'return deptHighEarners[i].Employee < deptHighEarners[j].Employee',
            note: 'tie: Joe before Ray',
            tone: 'blue',
            role: 'compare',
            why: 'Same pay, so the name in ABC order breaks the tie.',
          },
          {
            match: 'results = append(results, deptHighEarners...)',
            note: 'add the team’s winners',
            tone: 'blue',
            role: 'push',
            why: 'IT’s four rows, then Ops’s two.',
          },
          {
            match: 'return results',
            note: 'six winners',
            tone: 'blue',
            role: 'result',
            why: 'IT Max, Joe, Ray, Will, then Ops Hal, Sam.',
          },
        ],
        cost: {
          time: 'grouping O(n), sorting each team: O(n log n) overall',
          space: 'groups, ladders and results: O(n)',
        },
      },
    },
  ],
};

export default spec;
