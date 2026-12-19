import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface Employee {
  id: number;
  name: string;
  salary: number;
  departmentId: number;
}

interface Department {
  id: number;
  name: string;
}

interface ResultRow {
  department: string;
  employee: string;
  salary: number;
}

interface SalaryRank {
  salary: number;
  denseRank: number;
  inTop3: boolean;
}

interface DeptTopThreeInput {
  employees: Employee[];
  departments: Department[];
}

interface DeptTopThreeState {
  employees: Employee[];
  departments: Department[];
  phase: 'init' | 'group' | 'rank' | 'top3' | 'collect' | 'done';
  deptId: number | null;
  deptName: string | null;
  deptEmployees: Employee[];
  grouped: [number, string, number][]; // [deptId, deptName, employeeCount]
  uniqueSalaries: SalaryRank[];
  topSalarySet: number[];
  empIdx: number | null;
  results: ResultRow[];
  done: boolean;
}

function denseRankSalaries(salaries: number[]): SalaryRank[] {
  const unique = [...new Set(salaries)].sort((a, b) => b - a);
  return unique.map((salary, i) => ({
    salary,
    denseRank: i + 1,
    inTop3: i < 3,
  }));
}

function record({ employees, departments }: DeptTopThreeInput): Frame<DeptTopThreeState>[] {
  const results: ResultRow[] = [];

  const { emit, frames } = createPrepRecorder<DeptTopThreeState>(() => ({
    employees,
    departments,
    phase: 'init',
    deptId: null,
    deptName: null,
    deptEmployees: [],
    grouped: [],
    uniqueSalaries: [],
    topSalarySet: [],
    empIdx: null,
    results: [...results],
    done: false,
  }));

  emit(
    'INIT',
    `${employees.length} employees, ${departments.length} depts`,
    `DENSE_RANK restarts in each department. Keep rank at most 3, and a tie stays.`,
    { phase: 'init' },
  );

  if (employees.length === 0 || departments.length === 0) {
    emit(
      'DONE',
      'empty input',
      'No employees or departments — return an empty result set.',
      { phase: 'done', done: true },
      'good',
    );
    return frames;
  }

  const deptNames = new Map<number, string>();
  for (const dept of departments) {
    deptNames.set(dept.id, dept.name);
  }

  const groupedEmployees = new Map<number, Employee[]>();
  for (const emp of employees) {
    if (!deptNames.has(emp.departmentId)) continue;
    const list = groupedEmployees.get(emp.departmentId) ?? [];
    list.push(emp);
    groupedEmployees.set(emp.departmentId, list);
  }

  const sortedDeptIDs = [...groupedEmployees.keys()].sort((a, b) => a - b);
  const grouped: [number, string, number][] = sortedDeptIDs.map((id) => [
    id,
    deptNames.get(id)!,
    groupedEmployees.get(id)!.length,
  ]);

  emit(
    'GROUP',
    `${grouped.length} dept(s)`,
    `PARTITION BY departmentId: split the employees into ${grouped.length} department partition${grouped.length === 1 ? '' : 's'} — ${grouped.map(([id, name, n]) => `${name} (id=${id}, ${n} employee${n === 1 ? '' : 's'})`).join('; ')}. The ranking restarts inside each one${departments.length > grouped.length ? `; a department with no employees gets no partition, so the inner JOIN returns no row for it` : ''}.`,
    { phase: 'group', grouped },
  );

  for (const deptID of sortedDeptIDs) {
    const deptEmployees = groupedEmployees.get(deptID)!;
    const deptName = deptNames.get(deptID)!;

    emit(
      'DEPT',
      deptName,
      `Processing department "${deptName}" (id=${deptID}) with ${deptEmployees.length} employee(s). Next: rank distinct salaries within this partition.`,
      {
        phase: 'rank',
        deptId: deptID,
        deptName,
        deptEmployees,
        grouped,
      },
    );

    const salaries = deptEmployees.map((e) => e.salary);
    const ranked = denseRankSalaries(salaries);

    emit(
      'RANK',
      ranked.map((r) => `${r.salary}→${r.denseRank}`).join(', '),
      `DENSE_RANK within "${deptName}": sort distinct salaries descending — ${ranked.map((r) => `${r.salary} (rank ${r.denseRank})`).join(', ')}. Tied salaries share the same rank with no gaps.`,
      {
        phase: 'rank',
        deptId: deptID,
        deptName,
        deptEmployees,
        grouped,
        uniqueSalaries: ranked.map((r) => ({ ...r, inTop3: false })),
      },
    );

    const limit = Math.min(3, ranked.length);
    const topSalariesSet = ranked.slice(0, limit).map((r) => r.salary);
    const rankedWithTop = ranked.map((r) => ({
      ...r,
      inTop3: topSalariesSet.includes(r.salary),
    }));

    emit(
      'TOP3',
      topSalariesSet.join(', '),
      `Filter WHERE dense_rank ≤ 3: keep salary tier${limit === 1 ? '' : 's'} {${topSalariesSet.join(', ')}} (${limit} distinct tier${limit === 1 ? '' : 's'} in this department).`,
      {
        phase: 'top3',
        deptId: deptID,
        deptName,
        deptEmployees,
        grouped,
        uniqueSalaries: rankedWithTop,
        topSalarySet: topSalariesSet,
      },
      'good',
    );

    const deptHighEarners: ResultRow[] = [];
    for (let i = 0; i < deptEmployees.length; i++) {
      const emp = deptEmployees[i]!;
      const hit = topSalariesSet.includes(emp!.salary);
      const rank = ranked.find((r) => r.salary === emp.salary)!.denseRank;
      if (hit) {
        deptHighEarners.push({
          department: deptName,
          employee: emp!.name,
          salary: emp!.salary,
        });
      }
      emit(
        hit ? 'INCLUDE' : 'SKIP',
        hit ? `${emp!.name} ${emp!.salary}` : `skip ${emp!.name}`,
        hit
          ? `Employee ${emp!.name} earns ${emp!.salary}, dense rank ${rank} in "${deptName}" — rank ≤ 3, so the row is kept.`
          : `Employee ${emp!.name} earns ${emp!.salary}, dense rank ${rank} in "${deptName}" — rank > 3, so the WHERE filter drops the row.`,
        {
          phase: 'collect',
          deptId: deptID,
          deptName,
          deptEmployees,
          grouped,
          uniqueSalaries: rankedWithTop,
          topSalarySet: topSalariesSet,
          empIdx: i,
        },
        hit ? 'good' : undefined,
      );
    }

    deptHighEarners.sort((a, b) => {
      if (a.salary !== b.salary) return b.salary - a.salary;
      return a.employee.localeCompare(b.employee);
    });
    results.push(...deptHighEarners);

    emit(
      'DEPT_DONE',
      `${deptHighEarners.length} row(s)`,
      `Finished "${deptName}": ${deptHighEarners.length} employee(s) qualify — ${deptHighEarners.map((r) => `${r.employee} (${r.salary})`).join(', ') || 'none'}.`,
      {
        phase: 'collect',
        deptId: deptID,
        deptName,
        deptEmployees,
        grouped,
        uniqueSalaries: rankedWithTop,
        topSalarySet: topSalariesSet,
        empIdx: null,
        results: [...results],
      },
      'good',
    );
  }

  emit(
    'DONE',
    `${results.length} row(s)`,
    `Query complete. ${results.length} row${results.length === 1 ? '' : 's'} returned across all departments (row order does not matter).`,
    { phase: 'done', done: true, results: [...results] },
    'good',
  );

  return frames;
}

function deptNameFor(
  departments: Department[],
  deptId: number | null,
  fallback: string | null,
): string {
  if (fallback) return fallback;
  if (deptId === null) return '—';
  return departments.find((d) => d.id === deptId)?.name ?? String(deptId);
}

function EmployeeTable({
  employees,
  departments,
  deptId,
  deptEmployees,
  empIdx,
  phase,
  topSalarySet,
}: {
  employees: Employee[];
  departments: Department[];
  deptId: number | null;
  deptEmployees: Employee[];
  empIdx: number | null;
  phase: DeptTopThreeState['phase'];
  topSalarySet: number[];
}) {
  const deptNames = new Map(departments.map((d) => [d.id, d.name]));
  const activeEmp = empIdx !== null ? deptEmployees[empIdx]! : null;

  const rowTone = (emp: Employee) => {
    if (phase === 'collect' && activeEmp?.id === emp.id) return 'bg-accentbg text-accent';
    if (phase === 'collect' || phase === 'done') {
      if (deptId === emp.departmentId && topSalarySet.includes(emp.salary)) {
        return 'text-good';
      }
      if (deptId === emp.departmentId && activeEmp && empIdx !== null) {
        const cur = deptEmployees[empIdx]!;
        if (emp.id === cur!.id) return 'bg-accentbg text-accent';
      }
    }
    if (deptId !== null && emp.departmentId === deptId) return 'text-ink';
    return 'text-ink3';
  };

  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full border-collapse', vizText.sm)}>
        <thead>
          <tr className="border-b border-edge text-ink3">
            <th className="px-2 py-1 text-left font-normal">Name</th>
            <th className="px-2 py-1 text-right font-normal">Salary</th>
            <th className="px-2 py-1 text-left font-normal">Department</th>
          </tr>
        </thead>
        <tbody>
          {employees.map((emp) => (
            <tr key={emp.id} className={cn('border-b border-edge/50 font-mono', rowTone(emp))}>
              <td className="px-2 py-1">{emp.name}</td>
              <td className="px-2 py-1 text-right">{emp.salary.toLocaleString()}</td>
              <td className="px-2 py-1">{deptNames.get(emp.departmentId) ?? emp.departmentId}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ResultTable({ rows }: { rows: ResultRow[] }) {
  if (!rows.length) {
    return <div className={cn(vizText.sm, 'text-ink3')}>result: (empty)</div>;
  }
  return (
    <div className="overflow-x-auto">
      <div className={cn('mb-1', vizText.sm, 'text-ink3')}>result rows:</div>
      <table className={cn('w-full border-collapse', vizText.sm)}>
        <thead>
          <tr className="border-b border-edge text-ink3">
            <th className="px-2 py-1 text-left font-normal">Department</th>
            <th className="px-2 py-1 text-left font-normal">Employee</th>
            <th className="px-2 py-1 text-right font-normal">Salary</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={`${r.department}-${r.employee}-${i}`}
              className="border-b border-edge/50 font-mono text-good"
            >
              <td className="px-2 py-1">{r.department}</td>
              <td className="px-2 py-1">{r.employee}</td>
              <td className="px-2 py-1 text-right">{r.salary.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function View({ frame }: PluginViewProps<DeptTopThreeState>) {
  const s = frame.state;
  const deptLabel = deptNameFor(s.departments, s.deptId, s.deptName);

  return (
    <div className="board-area">
      {s.grouped.length > 0 ? (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className={cn(vizText.xs, 'uppercase tracking-[0.08em] text-ink3')}>partition</span>
          {s.grouped.map(([id, name, count]) => (
            <span
              key={id}
              className={cn(
                'rounded-md border px-1.5 py-0.5 font-mono tabular-nums',
                vizText.sm,
                s.deptId === id ? 'border-accent text-ink' : 'border-edge text-ink3',
              )}
            >
              {name}
              <span className="text-ink3"> · </span>
              {count}
            </span>
          ))}
        </div>
      ) : null}
      <EmployeeTable
        employees={s.employees}
        departments={s.departments}
        deptId={s.deptId}
        deptEmployees={s.deptEmployees}
        empIdx={s.empIdx}
        phase={s.phase}
        topSalarySet={s.topSalarySet}
      />
      {s.uniqueSalaries.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className={cn(vizText.xs, 'uppercase tracking-[0.08em] text-ink3')}>
            {deptLabel} rank
          </span>
          {s.uniqueSalaries.map((rank) => (
            <span
              key={rank.salary}
              className={cn(
                'rounded-md border px-1.5 py-0.5 font-mono tabular-nums',
                vizText.sm,
                rank.inTop3 ? 'border-good/50 text-good' : 'border-edge text-ink3',
              )}
            >
              {rank.salary.toLocaleString()}
              <span className="text-ink3"> · </span>
              {rank.denseRank}
            </span>
          ))}
        </div>
      ) : null}
      {s.results.length > 0 ? (
        <div className="mt-2">
          <ResultTable rows={s.results} />
        </div>
      ) : null}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DeptTopThreeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const activeEmp = s.empIdx !== null ? s.deptEmployees[s.empIdx]! : null;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="department" v={s.deptName ?? '—'} />
      <VizStatRow k="dept employees" v={s.deptEmployees.length || '—'} />
      <VizStatRow k="distinct tiers" v={s.uniqueSalaries.length || '—'} />
      <VizStatRow k="top-3 tiers" v={s.topSalarySet.length ? s.topSalarySet.join(', ') : '—'} />
      <VizStatRow k="emp @ i" v={activeEmp ? activeEmp.name : '—'} />
      <VizStatRow k="salary @ i" v={activeEmp ? activeEmp.salary : '—'} />
      <VizStatRow k="result rows" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-database-department-top-three-salaries';
export const title = 'Department Top Three Salaries';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'Joe and Randy both earn 85000 in IT. Which window keeps both of them on the same rank?',
    choices: [
      { label: 'ROW_NUMBER, so the two salaries become 2 and 3' },
      {
        label: 'DENSE_RANK partitioned by department, ordered by salary descending',
        correct: true,
      },
      { label: 'One rank across the whole company' },
      { label: 'RANK, which skips a number after the tie' },
    ],
    explain:
      'DENSE_RANK shares the rank and the next distinct salary is the next integer. The window restarts per department.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'IT ranks are 1, 2, 2, 3, 4. Who stays?',
    choices: [
      { label: 'Only the single highest-paid employee' },
      { label: 'Exactly three people, ties broken by name' },
      { label: 'Everyone whose dense rank is 1, 2, or 3. Rank 4 is dropped.', correct: true },
      { label: 'Everyone, because the department has more than three people' },
    ],
    explain: 'The filter is dense rank <= 3. Both people on rank 2 stay, and rank 4 goes.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'What is the window?',
    choices: [
      { label: 'ROW_NUMBER() OVER (ORDER BY salary DESC)' },
      {
        label: 'DENSE_RANK() OVER (PARTITION BY departmentId ORDER BY salary DESC)',
        correct: true,
      },
      { label: 'RANK() OVER (PARTITION BY salary ORDER BY departmentId)' },
      { label: 'COUNT(*) OVER (PARTITION BY departmentId)' },
    ],
    explain: 'Partition by department, order salaries high to low, then keep dense rank <= 3.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'Cy and Dee both earn the third-highest salary. Which function drops one of them?',
    choices: [
      { label: 'DENSE_RANK, because a tie must share rank 3' },
      { label: 'ROW_NUMBER, because it assigns 3 and 4 to the same salary', correct: true },
      { label: 'A department filter that drops empty departments' },
      { label: 'Ordering the final rows by employee name' },
    ],
    explain:
      'ROW_NUMBER breaks the tie. Top three distinct salaries includes every employee on those salaries.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Sorting each department by salary, what is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space — one scan, no ordering' },
      { label: 'O(n log n) time and O(n) space — sort inside each department', correct: true },
      { label: 'O(n^2) time and O(1) space — compare every pair of employees' },
      { label: 'O(1) time and O(n) space — the rank is a column already stored' },
    ],
    explain: 'Each department is ordered once. The ranked rows are the extra memory.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'dts1',
      label: 'IT + Sales',
      hint: '6 rows. IT: Max 90000, Joe 85000, Randy 85000 and Will 70000 (dense ranks 1, 2, 2, 3; Janet on 69000 is rank 4 and is dropped). Sales: Henry 80000 and Sam 60000. Row order does not matter.',
      value: {
        employees: [
          { id: 1, name: 'Joe', salary: 85000, departmentId: 1 },
          { id: 2, name: 'Henry', salary: 80000, departmentId: 2 },
          { id: 3, name: 'Sam', salary: 60000, departmentId: 2 },
          { id: 4, name: 'Max', salary: 90000, departmentId: 1 },
          { id: 5, name: 'Janet', salary: 69000, departmentId: 1 },
          { id: 6, name: 'Randy', salary: 85000, departmentId: 1 },
          { id: 7, name: 'Will', salary: 70000, departmentId: 1 },
        ],
        departments: [
          { id: 1, name: 'IT' },
          { id: 2, name: 'Sales' },
        ],
      },
    },
    {
      id: 'dts2',
      label: '2 depts, ties & <3 tiers',
      hint: '5 rows. Eng: Ann 100 and Bob 100 share rank 1 and Cal 90 is rank 2. Ops: Dan 50 and Eve 50 share rank 1. Both departments have fewer than three distinct salaries, so every employee is returned.',
      value: {
        employees: [
          { id: 1, name: 'Ann', salary: 100, departmentId: 10 },
          { id: 2, name: 'Bob', salary: 100, departmentId: 10 },
          { id: 3, name: 'Cal', salary: 90, departmentId: 10 },
          { id: 4, name: 'Dan', salary: 50, departmentId: 20 },
          { id: 5, name: 'Eve', salary: 50, departmentId: 20 },
        ],
        departments: [
          { id: 10, name: 'Eng' },
          { id: 20, name: 'Ops' },
        ],
      },
    },
    {
      id: 'dts3',
      label: 'tie at rank 3 · empty department',
      hint: '4 rows, all from Eng: Ava 300, Ben 200, Cy 100 and Dee 100 (dense ranks 1, 2, 3, 3; Eli on 50 is rank 4). Legal has no employees, so it contributes no row at all — not a row with an empty employee.',
      value: {
        employees: [
          { id: 1, name: 'Ava', salary: 300, departmentId: 1 },
          { id: 2, name: 'Ben', salary: 200, departmentId: 1 },
          { id: 3, name: 'Cy', salary: 100, departmentId: 1 },
          { id: 4, name: 'Dee', salary: 100, departmentId: 1 },
          { id: 5, name: 'Eli', salary: 50, departmentId: 1 },
        ],
        departments: [
          { id: 1, name: 'Eng' },
          { id: 2, name: 'Legal' },
        ],
      },
    },
  ] satisfies SampleInput<DeptTopThreeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DeptTopThreeState | undefined;
    const n = s?.results.length ?? 0;
    if (!s?.done) return { ok: false, label: 'incomplete' };
    return {
      ok: true,
      label: n ? `${n} row${n === 1 ? '' : 's'}` : 'empty',
    };
  },
};
