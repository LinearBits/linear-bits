import {
  createPrepRecorder,
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type QuizQuestion,
  type SampleInput,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from './types';

type Row = Record<string, string | number | boolean | null>;
type Tables = Record<string, Row[]>;

export interface DatabaseCase {
  id: string;
  label: string;
  hint: string;
  value: Tables;
  expected: Row[];
}

export interface DatabaseInterviewConfig {
  id: string;
  cases: DatabaseCase[];
  operation: [string, string];
  condition: [string, string];
  quiz: QuizQuestion[];
}

interface DatabaseState {
  input: Tables;
  phase: 'source' | 'operation' | 'condition' | 'result';
  results: Row[];
}

function table(input: Tables, name: string): Row[] {
  return input[name] ?? [];
}

export function solveDatabaseInterviewProblem(id: string, input: Tables): Row[] {
  switch (id) {
    case 'prep-database-employee-department-roster': {
      const departments = new Map(table(input, 'departments').map((row) => [row.id, row.name]));
      return table(input, 'employees').flatMap((employee) => {
        const name = departments.get(employee.departmentId);
        return name === undefined
          ? []
          : [{ Employee: String(employee.name), Department: String(name) }];
      });
    }
    case 'prep-database-customer-order-counts': {
      const counts = new Map<number, number>();
      for (const order of table(input, 'orders')) {
        const id = Number(order.customerId);
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
      return table(input, 'customers').map((customer) => ({
        Customer: String(customer.name),
        OrderCount: counts.get(Number(customer.id)) ?? 0,
      }));
    }
    case 'prep-database-customers-without-orders': {
      const ordered = new Set(table(input, 'orders').map((order) => order.customerId));
      return table(input, 'customers')
        .filter((customer) => !ordered.has(customer.id))
        .map((customer) => ({ Customer: String(customer.name) }));
    }
    case 'prep-database-managers-with-two-reports': {
      const counts = new Map<number, number>();
      for (const employee of table(input, 'employees')) {
        const managerId = Number(employee.managerId);
        if (managerId !== 0) counts.set(managerId, (counts.get(managerId) ?? 0) + 1);
      }
      return table(input, 'employees')
        .filter((employee) => (counts.get(Number(employee.id)) ?? 0) >= 2)
        .map((employee) => ({
          Manager: String(employee.name),
          ReportCount: counts.get(Number(employee.id)) ?? 0,
        }));
    }
    case 'prep-database-duplicate-active-emails': {
      const counts = new Map<string, number>();
      for (const user of table(input, 'users')) {
        const email = String(user.email);
        if (user.isActive === true && email) counts.set(email, (counts.get(email) ?? 0) + 1);
      }
      return [...counts]
        .filter(([, count]) => count >= 2)
        .map(([Email, Count]) => ({ Email, Count }));
    }
    case 'prep-database-second-highest-distinct-salary': {
      const salaries = [...new Set(table(input, 'employees').map((row) => Number(row.salary)))];
      salaries.sort((a, b) => b - a);
      return salaries.length >= 2 ? [{ Salary: salaries[1]! }] : [];
    }
    case 'prep-database-latest-order-per-customer': {
      const latest = new Map<number, Row>();
      for (const order of table(input, 'orders')) {
        const id = Number(order.customerId);
        const old = latest.get(id);
        if (
          !old ||
          String(order.placedAt) > String(old.placedAt) ||
          (order.placedAt === old.placedAt && Number(order.id) > Number(old.id))
        )
          latest.set(id, order);
      }
      return [...latest].map(([CustomerId, order]) => ({
        CustomerId,
        OrderId: Number(order.id),
        PlacedAt: String(order.placedAt),
      }));
    }
    case 'prep-database-monthly-payment-totals': {
      const totals = new Map<string, { Month: string; PaidTotal: number; RefundedTotal: number }>();
      for (const payment of table(input, 'payments')) {
        const month = String(payment.month);
        const row = totals.get(month) ?? { Month: month, PaidTotal: 0, RefundedTotal: 0 };
        if (payment.status === 'paid') row.PaidTotal += Number(payment.amount);
        if (payment.status === 'refunded') row.RefundedTotal += Number(payment.amount);
        totals.set(month, row);
      }
      return [...totals.values()];
    }
    case 'prep-database-customers-above-average-spend': {
      const customers = table(input, 'customers');
      if (!customers.length) return [];
      const totals = new Map<number, number>();
      for (const order of table(input, 'orders')) {
        const id = Number(order.customerId);
        totals.set(id, (totals.get(id) ?? 0) + Number(order.amount));
      }
      const sum = customers.reduce((n, customer) => n + (totals.get(Number(customer.id)) ?? 0), 0);
      const average = sum / customers.length;
      return customers.flatMap((customer) => {
        const total = totals.get(Number(customer.id)) ?? 0;
        return total > average ? [{ Customer: String(customer.name), Total: total }] : [];
      });
    }
    case 'prep-database-reporting-hierarchy-depth': {
      const children = new Map<number, Row[]>();
      const queue: Array<{ employee: Row; depth: number }> = [];
      const seen = new Set<number>();
      for (const employee of table(input, 'employees')) {
        const empId = Number(employee.id);
        const managerId = Number(employee.managerId);
        if (managerId === 0) {
          if (!seen.has(empId)) {
            seen.add(empId);
            queue.push({ employee, depth: 0 });
          }
        } else {
          children.set(managerId, [...(children.get(managerId) ?? []), employee]);
        }
      }
      const result: Row[] = [];
      for (let head = 0; head < queue.length; head++) {
        const { employee, depth } = queue[head]!;
        result.push({ Employee: String(employee.name), Depth: depth });
        for (const child of children.get(Number(employee.id)) ?? []) {
          const childId = Number(child.id);
          if (seen.has(childId)) continue;
          seen.add(childId);
          queue.push({ employee: child, depth: depth + 1 });
        }
      }
      return result;
    }
    default:
      throw new Error(`Unknown database interview problem: ${id}`);
  }
}

function DataTable({ title, rows }: { title: string; rows: Row[] }) {
  const columns = rows.length ? Object.keys(rows[0]!) : [];
  return (
    <div className="min-w-0 rounded-lg border border-edge p-2">
      <div className="mb-1 text-xs font-semibold text-ink">{title}</div>
      {rows.length ? (
        <div className="overflow-x-auto">
          <table className={`${vizText.sm} w-full border-collapse font-mono`}>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column}
                    className="border-b border-edge px-2 py-1 text-left font-normal text-ink3"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {columns.map((column) => (
                    <td key={column} className="border-b border-edge/50 px-2 py-1 text-ink">
                      {String(row[column] ?? 'NULL')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="text-xs text-ink3">No rows</div>
      )}
    </div>
  );
}

function View({ frame }: PluginViewProps<DatabaseState>) {
  const state = frame.state;
  return (
    <div className="board-area space-y-2">
      <div className="grid gap-2 md:grid-cols-2">
        {Object.entries(state.input).map(([name, rows]) => (
          <DataTable key={name} title={name} rows={rows} />
        ))}
      </div>
      {state.phase === 'result' && <DataTable title="Query result" rows={state.results} />}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DatabaseState>) {
  if (!frame) return <VizEmpty />;
  return (
    <VizInspector>
      <VizStatRow k="stage" v={frame.state.phase} />
      <VizStatRow
        k="source rows"
        v={Object.values(frame.state.input).reduce((sum, rows) => sum + rows.length, 0)}
      />
      <VizStatRow k="result rows" v={frame.state.results.length} />
    </VizInspector>
  );
}

export function makeDatabaseInterviewSimulator(config: DatabaseInterviewConfig): ProblemSimulator {
  const inputs: SampleInput<Tables>[] = config.cases.map(({ id, label, hint, value }) => ({
    id,
    label,
    hint,
    value,
  }));
  const record = (input: Tables): Frame<DatabaseState>[] => {
    const result = solveDatabaseInterviewProblem(config.id, input);
    const { emit, frames } = createPrepRecorder<DatabaseState>(() => ({
      input,
      phase: 'source',
      results: [],
    }));
    emit('SOURCE', 'Read source tables', 'Begin with the rows shown in each source table.', {
      phase: 'source',
    });
    emit('OPERATION', config.operation[0], config.operation[1], { phase: 'operation' });
    emit('CONDITION', config.condition[0], config.condition[1], { phase: 'condition' });
    emit(
      'RESULT',
      `${result.length} row(s)`,
      `The query returns ${result.length} row${result.length === 1 ? '' : 's'} after the relational operation and filter.`,
      { phase: 'result', results: result },
      'good',
    );
    return frames;
  };
  return {
    inputs,
    runnerCases: config.cases.map(({ id, expected }) => ({
      id,
      inputId: id,
      comparator: { kind: 'unordered', expected },
    })),
    record,
    View,
    Inspector,
    verdict: (frames) => ({
      ok: true,
      label: JSON.stringify(
        (frames[frames.length - 1]?.state as DatabaseState | undefined)?.results ?? [],
      ),
    }),
    practice: { quiz: config.quiz },
  };
}
