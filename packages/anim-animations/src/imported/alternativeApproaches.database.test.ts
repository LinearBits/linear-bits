import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { DATABASE_INTERVIEW_CONFIGS } from './prepSimulators/databaseInterviewCases';
import { DATABASE_ALTERNATIVE_APPROACHES } from './alternativeApproaches.database';

const specs: Record<string, { name: string; keys: string[]; goFields: string }> = {
  'prep-database-customer-order-counts': {
    name: 'customerOrderCounts',
    keys: ['customers', 'orders'],
    goFields: 'Customers []Customer; Orders []Order',
  },
  'prep-database-customers-above-average-spend': {
    name: 'customersAboveAverageSpend',
    keys: ['customers', 'orders'],
    goFields: 'Customers []Customer; Orders []Order',
  },
  'prep-database-customers-without-orders': {
    name: 'customersWithoutOrders',
    keys: ['customers', 'orders'],
    goFields: 'Customers []Customer; Orders []Order',
  },
  'prep-database-duplicate-active-emails': {
    name: 'duplicateActiveEmails',
    keys: ['users'],
    goFields: 'Users []User',
  },
  'prep-database-employee-department-roster': {
    name: 'employeeDepartmentRoster',
    keys: ['employees', 'departments'],
    goFields: 'Employees []Employee; Departments []Department',
  },
  'prep-database-latest-order-per-customer': {
    name: 'latestOrderPerCustomer',
    keys: ['orders'],
    goFields: 'Orders []Order',
  },
  'prep-database-managers-with-two-reports': {
    name: 'managersWithTwoReports',
    keys: ['employees'],
    goFields: 'Employees []Employee',
  },
  'prep-database-monthly-payment-totals': {
    name: 'monthlyPaymentTotals',
    keys: ['payments'],
    goFields: 'Payments []Payment',
  },
  'prep-database-reporting-hierarchy-depth': {
    name: 'reportingHierarchyDepth',
    keys: ['employees'],
    goFields: 'Employees []Employee',
  },
  'prep-database-second-highest-distinct-salary': {
    name: 'secondHighestDistinctSalary',
    keys: ['employees'],
    goFields: 'Employees []Employee',
  },
};

const normalized = (rows: readonly Record<string, unknown>[]) =>
  rows.map((row) => JSON.stringify(row, Object.keys(row).sort())).sort();

it('runs every database alternate in Go and Python against its authored cases', () => {
  expect(Object.keys(DATABASE_ALTERNATIVE_APPROACHES).sort()).toEqual(
    Object.keys(DATABASE_INTERVIEW_CONFIGS).sort(),
  );
  const directory = mkdtempSync(join(tmpdir(), 'linear-database-alternatives-'));
  try {
    for (const config of Object.values(DATABASE_INTERVIEW_CONFIGS)) {
      const approach = DATABASE_ALTERNATIVE_APPROACHES[config.id]?.[0];
      const spec = specs[config.id];
      expect(approach?.go, config.id).toBeTruthy();
      expect(approach?.python, config.id).toBeTruthy();
      expect(spec, config.id).toBeTruthy();
      if (!approach?.go || !approach.python || !spec) continue;

      const payload = config.cases.map((sample) => sample.value);
      const pythonName = spec.name.replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());
      const pythonArgs = spec.keys.map((key) => `case[${JSON.stringify(key)}]`).join(', ');
      const pythonSource = `${approach.python}
import json
import sys
cases = json.load(sys.stdin)
print(json.dumps([${pythonName}(${pythonArgs}) for case in cases]))
`;
      const pythonRows = JSON.parse(
        execFileSync('python3', ['-c', pythonSource], {
          input: JSON.stringify(payload),
          encoding: 'utf8',
        }),
      ) as Record<string, unknown>[][];

      const goArgs = spec.keys
        .map((key) => `item.${key[0]!.toUpperCase()}${key.slice(1)}`)
        .join(', ');
      const goSource = `package main
import ("encoding/json"; "os")
${approach.go}
type Input struct { ${spec.goFields} }
func main() {
    var input []Input
    if err := json.NewDecoder(os.Stdin).Decode(&input); err != nil { panic(err) }
    output := make([]any, 0, len(input))
    for _, item := range input { output = append(output, ${spec.name}(${goArgs})) }
    if err := json.NewEncoder(os.Stdout).Encode(output); err != nil { panic(err) }
}
`;
      const goFile = join(directory, `${config.id}.go`);
      writeFileSync(goFile, goSource);
      const goRows = JSON.parse(
        execFileSync('go', ['run', goFile], {
          input: JSON.stringify(payload),
          encoding: 'utf8',
        }),
      ) as Record<string, unknown>[][];

      config.cases.forEach((sample, index) => {
        const expected = normalized(sample.expected);
        expect(normalized(pythonRows[index]!), `${config.id}:${sample.id}:python`).toEqual(
          expected,
        );
        expect(normalized(goRows[index]!), `${config.id}:${sample.id}:go`).toEqual(expected);
      });
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}, 120_000);
