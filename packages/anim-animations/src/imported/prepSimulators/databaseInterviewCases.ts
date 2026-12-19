import type { QuizQuestion } from '@linear-anim/runtime';
import type { DatabaseCase, DatabaseInterviewConfig } from './databaseInterviewSimulator';

function question(
  id: string,
  difficulty: 'Easy' | 'Medium' | 'Hard',
  prompt: string,
  options: [string, string, string, string],
  answer: number,
  explain: string,
): QuizQuestion {
  return {
    id,
    difficulty,
    prompt,
    choices: options.map((label, index) =>
      index === answer ? { label, correct: true } : { label },
    ),
    explain,
  };
}

function config(
  id: string,
  operation: [string, string],
  condition: [string, string],
  cases: DatabaseCase[],
  quiz: QuizQuestion[],
): DatabaseInterviewConfig {
  return { id, operation, condition, cases, quiz };
}

export const DATABASE_INTERVIEW_CONFIGS: Record<string, DatabaseInterviewConfig> = {
  'prep-database-employee-department-roster': config(
    'prep-database-employee-department-roster',
    [
      'Match keys',
      'Join Employee.departmentId to Department.id. Each successful key match pairs one employee with one department.',
    ],
    [
      'Project matched rows',
      'An INNER JOIN removes employees without a matching department and departments without employees.',
    ],
    [
      {
        id: 'edr1',
        label: 'Matched and missing departments',
        hint: 'Ava and Ben match department rows; Cy points to department 9, which is absent.',
        value: {
          employees: [
            { id: 1, name: 'Ava', departmentId: 10 },
            { id: 2, name: 'Ben', departmentId: 20 },
            { id: 3, name: 'Cy', departmentId: 9 },
          ],
          departments: [
            { id: 10, name: 'Engineering' },
            { id: 20, name: 'Sales' },
          ],
        },
        expected: [
          { Employee: 'Ava', Department: 'Engineering' },
          { Employee: 'Ben', Department: 'Sales' },
        ],
      },
      {
        id: 'edr2',
        label: 'Unused department',
        hint: 'Both employees belong to Operations. Legal has no employee and contributes no row.',
        value: {
          employees: [
            { id: 4, name: 'Dee', departmentId: 30 },
            { id: 5, name: 'Eve', departmentId: 30 },
          ],
          departments: [
            { id: 30, name: 'Operations' },
            { id: 40, name: 'Legal' },
          ],
        },
        expected: [
          { Employee: 'Dee', Department: 'Operations' },
          { Employee: 'Eve', Department: 'Operations' },
        ],
      },
    ],
    [
      question(
        'join-key',
        'Easy',
        'Which predicate connects an employee with the correct department?',
        ['e.id = d.id', 'e.departmentId = d.id', 'e.name = d.name', 'e.departmentId = d.name'],
        1,
        'The foreign key on Employee references the primary key on Department.',
      ),
      question(
        'unmatched',
        'Medium',
        'What happens to an employee whose departmentId has no Department row?',
        [
          'A row with a null department is returned',
          'The employee is removed by the INNER JOIN',
          'The employee is paired with every department',
          'The query fails',
        ],
        1,
        'Only matching key pairs survive an inner join.',
      ),
      question(
        'unused',
        'Hard',
        'How many rows does a department with no employees add to this query?',
        ['Zero', 'One null-extended row', 'One row per other department', 'One row per employee'],
        0,
        'The query starts from Employee and uses an inner join, so an unused department cannot create a result row.',
      ),
    ],
  ),
  'prep-database-customer-order-counts': config(
    'prep-database-customer-order-counts',
    [
      'Preserve customers',
      'LEFT JOIN keeps one customer row even when that customer has no matching order.',
    ],
    [
      'Count real orders',
      'COUNT(o.id) ignores the null placeholder on a zero-order customer; COUNT(*) would count it.',
    ],
    [
      {
        id: 'coc1',
        label: 'One customer has no orders',
        hint: 'Ada has two orders, Ben has one, and Cy remains with a zero count.',
        value: {
          customers: [
            { id: 1, name: 'Ada' },
            { id: 2, name: 'Ben' },
            { id: 3, name: 'Cy' },
          ],
          orders: [
            { id: 10, customerId: 1 },
            { id: 11, customerId: 1 },
            { id: 12, customerId: 2 },
          ],
        },
        expected: [
          { Customer: 'Ada', OrderCount: 2 },
          { Customer: 'Ben', OrderCount: 1 },
          { Customer: 'Cy', OrderCount: 0 },
        ],
      },
      {
        id: 'coc2',
        label: 'All zero counts',
        hint: 'With no order rows, both customers still appear with zero.',
        value: {
          customers: [
            { id: 5, name: 'Dee' },
            { id: 6, name: 'Eve' },
          ],
          orders: [],
        },
        expected: [
          { Customer: 'Dee', OrderCount: 0 },
          { Customer: 'Eve', OrderCount: 0 },
        ],
      },
    ],
    [
      question(
        'join-kind',
        'Easy',
        'Which join preserves customers who have no orders?',
        ['INNER JOIN', 'LEFT JOIN from Customer to Orders', 'CROSS JOIN', 'SELF JOIN'],
        1,
        'The left side is retained even when no right-side order matches.',
      ),
      question(
        'count-column',
        'Medium',
        'What should be counted to give an empty customer zero orders?',
        ['COUNT(*)', 'COUNT(c.id)', 'COUNT(o.id)', 'COUNT(DISTINCT c.name)'],
        2,
        'The right-side order ID is null on the placeholder row, so COUNT(o.id) returns zero.',
      ),
      question(
        'grain',
        'Hard',
        'After grouping, what is the grain of the result?',
        [
          'One row per order',
          'One row per customer key',
          'One row per customer name character',
          'One row for all customers',
        ],
        1,
        'GROUP BY the customer ID produces one row per customer, including zero-order customers.',
      ),
    ],
  ),
  'prep-database-customers-without-orders': config(
    'prep-database-customers-without-orders',
    ['Probe order keys', 'For each customer ID, check whether a matching order exists.'],
    [
      'Keep only absence',
      'NOT EXISTS retains a customer only if its correlated order query finds no row.',
    ],
    [
      {
        id: 'cwo1',
        label: 'One customer without orders',
        hint: 'Ada has an order. Ben and Cy have none, so both names are returned.',
        value: {
          customers: [
            { id: 1, name: 'Ada' },
            { id: 2, name: 'Ben' },
            { id: 3, name: 'Cy' },
          ],
          orders: [{ id: 10, customerId: 1 }],
        },
        expected: [{ Customer: 'Ben' }, { Customer: 'Cy' }],
      },
      {
        id: 'cwo2',
        label: 'All customers ordered',
        hint: 'Both customer IDs appear in Orders, so the anti join returns an empty result.',
        value: {
          customers: [
            { id: 4, name: 'Dee' },
            { id: 5, name: 'Eve' },
          ],
          orders: [
            { id: 11, customerId: 4 },
            { id: 12, customerId: 5 },
          ],
        },
        expected: [],
      },
    ],
    [
      question(
        'anti-join',
        'Easy',
        'Which condition finds customers with no matching order?',
        [
          'EXISTS a matching order',
          'NOT EXISTS a matching order',
          'COUNT(*) > 0',
          'INNER JOIN to Orders',
        ],
        1,
        'NOT EXISTS is true only when the correlated order search is empty.',
      ),
      question(
        'correlation',
        'Medium',
        'What connects the subquery to the current customer?',
        ['o.customerId = c.id', 'o.id = c.id', 'o.customerId = o.id', 'c.name = o.id'],
        0,
        'The order foreign key is compared with the outer customer primary key.',
      ),
      question(
        'null-trap',
        'Hard',
        'Why is NOT EXISTS safer than NOT IN when an order customerId may be NULL?',
        [
          'NOT EXISTS sorts automatically',
          'NOT IN can become UNKNOWN for every customer',
          'NOT EXISTS counts duplicate orders twice',
          'NOT IN requires GROUP BY',
        ],
        1,
        'A NULL inside a NOT IN list can make comparisons unknown, while NOT EXISTS checks actual matched rows.',
      ),
    ],
  ),
  'prep-database-managers-with-two-reports': config(
    'prep-database-managers-with-two-reports',
    [
      'Self join',
      'Treat one Employee row as the manager and another as a direct report linked by managerId.',
    ],
    [
      'Filter groups',
      'Group by manager ID and use HAVING to retain counts of at least two direct reports.',
    ],
    [
      {
        id: 'mtr1',
        label: 'Direct versus indirect reports',
        hint: 'Ada manages Ben and Cy directly. Dee reports to Ben, so Ada has two direct reports.',
        value: {
          employees: [
            { id: 1, name: 'Ada', managerId: 0 },
            { id: 2, name: 'Ben', managerId: 1 },
            { id: 3, name: 'Cy', managerId: 1 },
            { id: 4, name: 'Dee', managerId: 2 },
          ],
        },
        expected: [{ Manager: 'Ada', ReportCount: 2 }],
      },
      {
        id: 'mtr2',
        label: 'No qualifying manager',
        hint: 'Each manager has only one direct report, so no row reaches the threshold.',
        value: {
          employees: [
            { id: 10, name: 'Eve', managerId: 0 },
            { id: 11, name: 'Fox', managerId: 10 },
            { id: 12, name: 'Gia', managerId: 11 },
          ],
        },
        expected: [],
      },
    ],
    [
      question(
        'self-join',
        'Easy',
        'Which relationship finds direct reports?',
        [
          'report.managerId = manager.id',
          'report.id = manager.id',
          'report.name = manager.name',
          'report.managerId = manager.managerId',
        ],
        0,
        'A report points to its manager by managerId.',
      ),
      question(
        'having',
        'Medium',
        'Where does the count threshold belong?',
        [
          'WHERE COUNT(r.id) >= 2',
          'HAVING COUNT(r.id) >= 2',
          'ORDER BY COUNT(r.id) >= 2',
          'JOIN COUNT(r.id) >= 2',
        ],
        1,
        'HAVING filters groups after aggregation; WHERE filters individual rows before grouping.',
      ),
      question(
        'depth',
        'Hard',
        'Ada manages Ben, and Ben manages Cy. How many direct reports does Ada have?',
        ['Zero', 'One', 'Two', 'Three'],
        1,
        'Only Ben has managerId equal to Ada’s ID; Cy is a second-level report.',
      ),
    ],
  ),
  'prep-database-duplicate-active-emails': config(
    'prep-database-duplicate-active-emails',
    ['Filter rows', 'Remove inactive users and blank emails before creating email groups.'],
    [
      'Find duplicates',
      'Group the remaining rows by exact email and keep groups with COUNT(*) at least two.',
    ],
    [
      {
        id: 'dae1',
        label: 'Inactive and blank emails',
        hint: 'Only two active users share a@example.com. The inactive copy of b@example.com and blank emails are ignored.',
        value: {
          users: [
            { id: 1, email: 'a@example.com', isActive: true },
            { id: 2, email: 'a@example.com', isActive: true },
            { id: 3, email: 'b@example.com', isActive: true },
            { id: 4, email: 'b@example.com', isActive: false },
            { id: 5, email: '', isActive: true },
            { id: 6, email: '', isActive: true },
          ],
        },
        expected: [{ Email: 'a@example.com', Count: 2 }],
      },
      {
        id: 'dae2',
        label: 'Two duplicate groups',
        hint: 'Both exact-case email groups have two active users.',
        value: {
          users: [
            { id: 7, email: 'x@test.io', isActive: true },
            { id: 8, email: 'x@test.io', isActive: true },
            { id: 9, email: 'Y@test.io', isActive: true },
            { id: 10, email: 'Y@test.io', isActive: true },
          ],
        },
        expected: [
          { Email: 'x@test.io', Count: 2 },
          { Email: 'Y@test.io', Count: 2 },
        ],
      },
    ],
    [
      question(
        'pre-filter',
        'Easy',
        'When should inactive users be removed?',
        ['Before grouping', 'After HAVING', 'After sorting', 'Never'],
        0,
        'WHERE selects eligible rows before GROUP BY counts them.',
      ),
      question(
        'having',
        'Medium',
        'What identifies duplicate email groups?',
        ['WHERE COUNT(*) >= 2', 'HAVING COUNT(*) >= 2', 'LIMIT 2', 'ORDER BY email'],
        1,
        'HAVING applies a condition to each aggregated email group.',
      ),
      question(
        'blank',
        'Hard',
        'Two active users have an empty email string. Should they appear?',
        [
          'Yes, as a duplicate',
          'Yes, once per user',
          'No, empty emails are excluded before grouping',
          'Only if an inactive user also has an empty email',
        ],
        2,
        'The problem excludes empty emails, so they never enter the count.',
      ),
    ],
  ),
  'prep-database-second-highest-distinct-salary': config(
    'prep-database-second-highest-distinct-salary',
    ['Find the ceiling', 'Determine the highest salary across all employee rows.'],
    [
      'Step below it',
      'Among salaries strictly lower than the maximum, select the largest; no qualifying salary means no row.',
    ],
    [
      {
        id: 'shs1',
        label: 'Tie at the top',
        hint: 'Two employees earn 100, but that is one distinct salary. The second highest distinct salary is 80.',
        value: {
          employees: [
            { id: 1, salary: 100 },
            { id: 2, salary: 100 },
            { id: 3, salary: 80 },
            { id: 4, salary: 50 },
          ],
        },
        expected: [{ Salary: 80 }],
      },
      {
        id: 'shs2',
        label: 'No second salary',
        hint: 'Both employees earn the same salary, leaving no second distinct value and no result row.',
        value: {
          employees: [
            { id: 5, salary: 40 },
            { id: 6, salary: 40 },
          ],
        },
        expected: [],
      },
    ],
    [
      question(
        'distinct',
        'Easy',
        'Salaries are 100, 100, and 80. What is second highest distinct?',
        ['100', '80', 'No result', '180'],
        1,
        'The tied 100 values count as one distinct tier, so 80 is next.',
      ),
      question(
        'strict',
        'Medium',
        'What condition finds candidates for the second tier?',
        ['salary <= maximum', 'salary < maximum', 'salary = maximum', 'salary > maximum'],
        1,
        'Strict inequality excludes every row tied at the maximum.',
      ),
      question(
        'missing',
        'Hard',
        'Why does the query use HAVING COUNT(*) > 0?',
        [
          'To sort salaries',
          'To suppress the aggregate row with NULL when no lower salary exists',
          'To count only distinct employees',
          'To make MAX run faster',
        ],
        1,
        'An aggregate without a group normally emits one row even over empty input; HAVING removes that no-answer row.',
      ),
    ],
  ),
  'prep-database-latest-order-per-customer': config(
    'prep-database-latest-order-per-customer',
    ['Partition orders', 'Start a separate date ordering for each customer ID.'],
    ['Choose one row', 'ROW_NUMBER ranks newest date first, then larger order ID; keep rn = 1.'],
    [
      {
        id: 'loc1',
        label: 'Same-day tie',
        hint: 'Customer 1 has two orders on the latest date; order 12 wins over 11 by ID. Customer 2 keeps order 20.',
        value: {
          orders: [
            { id: 10, customerId: 1, placedAt: '2026-01-01' },
            { id: 11, customerId: 1, placedAt: '2026-01-03' },
            { id: 12, customerId: 1, placedAt: '2026-01-03' },
            { id: 20, customerId: 2, placedAt: '2026-01-02' },
          ],
        },
        expected: [
          { CustomerId: 1, OrderId: 12, PlacedAt: '2026-01-03' },
          { CustomerId: 2, OrderId: 20, PlacedAt: '2026-01-02' },
        ],
      },
      {
        id: 'loc2',
        label: 'Later date beats larger old ID',
        hint: 'Order 3 is later in time, so it wins even though old order 99 has a larger ID.',
        value: {
          orders: [
            { id: 99, customerId: 7, placedAt: '2025-12-31' },
            { id: 3, customerId: 7, placedAt: '2026-01-01' },
          ],
        },
        expected: [{ CustomerId: 7, OrderId: 3, PlacedAt: '2026-01-01' }],
      },
    ],
    [
      question(
        'partition',
        'Easy',
        'What should ROW_NUMBER partition by?',
        ['Order ID', 'Customer ID', 'Placed date', 'No partition'],
        1,
        'Each customer needs an independent newest-order choice.',
      ),
      question(
        'tie-break',
        'Medium',
        'Two orders share the newest date. Which one wins?',
        ['The smaller ID', 'The larger ID', 'Both orders', 'Neither order'],
        1,
        'The second ordering term is id DESC, so the larger ID receives row number one.',
      ),
      question(
        'filter-window',
        'Hard',
        'Where can rn = 1 be filtered after ROW_NUMBER is calculated?',
        [
          'In the same SELECT WHERE clause',
          'In an outer query or CTE consumer',
          'Inside GROUP BY',
          'Only in ORDER BY',
        ],
        1,
        'A window result is produced after WHERE; an outer query can filter the computed rank.',
      ),
    ],
  ),
  'prep-database-monthly-payment-totals': config(
    'prep-database-monthly-payment-totals',
    [
      'Group by month',
      'Every payment month becomes a group, including a month with only pending payments.',
    ],
    [
      'Add conditionally',
      'Each CASE expression contributes amount to exactly its matching status bucket and zero otherwise.',
    ],
    [
      {
        id: 'mpt1',
        label: 'Mixed statuses',
        hint: 'January has 120 paid and 30 refunded. February has 20 paid; pending rows add nothing.',
        value: {
          payments: [
            { id: 1, month: '2026-01', status: 'paid', amount: 100 },
            { id: 2, month: '2026-01', status: 'paid', amount: 20 },
            { id: 3, month: '2026-01', status: 'refunded', amount: 30 },
            { id: 4, month: '2026-02', status: 'paid', amount: 20 },
            { id: 5, month: '2026-02', status: 'pending', amount: 50 },
          ],
        },
        expected: [
          { Month: '2026-01', PaidTotal: 120, RefundedTotal: 30 },
          { Month: '2026-02', PaidTotal: 20, RefundedTotal: 0 },
        ],
      },
      {
        id: 'mpt2',
        label: 'Pending-only month',
        hint: 'March is present even though its only payment is pending; both totals are zero.',
        value: { payments: [{ id: 6, month: '2026-03', status: 'pending', amount: 70 }] },
        expected: [{ Month: '2026-03', PaidTotal: 0, RefundedTotal: 0 }],
      },
    ],
    [
      question(
        'case',
        'Easy',
        'Which amount contributes to PaidTotal?',
        [
          'Every payment amount',
          'Only rows with status paid',
          'Only pending rows',
          'Only refunded rows',
        ],
        1,
        'The paid CASE expression returns amount only for paid status.',
      ),
      question(
        'zero',
        'Medium',
        'Why does CASE use ELSE 0 inside SUM?',
        [
          'To keep unmatched statuses from contributing an amount',
          'To delete pending rows',
          'To sort months',
          'To count payment IDs',
        ],
        0,
        'Zero makes nonmatching rows harmless while preserving the month group.',
      ),
      question(
        'pending-only',
        'Hard',
        'What should a month containing only pending payments return?',
        [
          'No row',
          'PaidTotal equals pending amount',
          'One row with both totals zero',
          'A NULL month',
        ],
        2,
        'GROUP BY still creates the month; both conditional sums receive zeros.',
      ),
    ],
  ),
  'prep-database-customers-above-average-spend': config(
    'prep-database-customers-above-average-spend',
    [
      'Build customer totals',
      'LEFT JOIN includes customers with no orders; COALESCE turns their missing sum into zero.',
    ],
    [
      'Compare with average',
      'Average the one-row-per-customer totals, then retain only totals strictly above that value.',
    ],
    [
      {
        id: 'cas1',
        label: 'Zero-order customer affects average',
        hint: 'Totals are Ada 100, Ben 20, and Cy 0; average is 40, so only Ada qualifies.',
        value: {
          customers: [
            { id: 1, name: 'Ada' },
            { id: 2, name: 'Ben' },
            { id: 3, name: 'Cy' },
          ],
          orders: [
            { id: 10, customerId: 1, amount: 70 },
            { id: 11, customerId: 1, amount: 30 },
            { id: 12, customerId: 2, amount: 20 },
          ],
        },
        expected: [{ Customer: 'Ada', Total: 100 }],
      },
      {
        id: 'cas2',
        label: 'All totals equal',
        hint: 'Both totals are zero, equal to the average, so strictly above returns no rows.',
        value: {
          customers: [
            { id: 4, name: 'Dee' },
            { id: 5, name: 'Eve' },
          ],
          orders: [],
        },
        expected: [],
      },
    ],
    [
      question(
        'grain',
        'Easy',
        'What is the grain of the totals CTE?',
        [
          'One row per order',
          'One row per customer',
          'One row per month',
          'One row for the whole database',
        ],
        1,
        'The CTE groups by customer ID, yielding one total for each customer.',
      ),
      question(
        'zero-customer',
        'Medium',
        'How should a customer with no orders affect the average?',
        [
          'Be excluded',
          'Contribute zero as one customer total',
          'Contribute NULL and count twice',
          'Contribute the highest total',
        ],
        1,
        'The contract includes every customer, so zero-order customers must enter the denominator with total zero.',
      ),
      question(
        'strict-above',
        'Hard',
        'A customer total equals the average exactly. Is it returned?',
        [
          'Yes, equality qualifies',
          'No, the predicate is strictly greater than',
          'Only when the customer has two orders',
          'Only if the average is zero',
        ],
        1,
        'The comparison uses >, not >=.',
      ),
    ],
  ),
  'prep-database-reporting-hierarchy-depth': config(
    'prep-database-reporting-hierarchy-depth',
    ['Seed roots', 'The anchor query starts each managerId=0 employee at depth zero.'],
    [
      'Expand reports',
      'The recursive term joins direct reports to the current level and increments depth by one.',
    ],
    [
      {
        id: 'rhd1',
        label: 'Branch and orphan',
        hint: 'Ada is depth 0, Ben and Cy depth 1, Dee depth 2. Eve points to missing manager 99 and is excluded.',
        value: {
          employees: [
            { id: 1, name: 'Ada', managerId: 0 },
            { id: 2, name: 'Ben', managerId: 1 },
            { id: 3, name: 'Cy', managerId: 1 },
            { id: 4, name: 'Dee', managerId: 2 },
            { id: 5, name: 'Eve', managerId: 99 },
          ],
        },
        expected: [
          { Employee: 'Ada', Depth: 0 },
          { Employee: 'Ben', Depth: 1 },
          { Employee: 'Cy', Depth: 1 },
          { Employee: 'Dee', Depth: 2 },
        ],
      },
      {
        id: 'rhd2',
        label: 'Two roots',
        hint: 'Both root employees have depth zero; Fox is one level below Erin.',
        value: {
          employees: [
            { id: 10, name: 'Erin', managerId: 0 },
            { id: 11, name: 'Fox', managerId: 10 },
            { id: 12, name: 'Gia', managerId: 0 },
          ],
        },
        expected: [
          { Employee: 'Erin', Depth: 0 },
          { Employee: 'Gia', Depth: 0 },
          { Employee: 'Fox', Depth: 1 },
        ],
      },
    ],
    [
      question(
        'anchor',
        'Easy',
        'Which rows seed the recursive hierarchy?',
        [
          'Employees with managerId = 0',
          'Every employee',
          'Only leaf employees',
          'Employees whose depth is already stored',
        ],
        0,
        'Roots are the anchor rows, each beginning at depth zero.',
      ),
      question(
        'recursive-join',
        'Medium',
        'How does the recursive term find the next level?',
        ['e.id = h.id', 'e.managerId = h.id', 'e.name = h.name', 'e.managerId = 0'],
        1,
        'A child’s managerId points to an employee already present in the hierarchy.',
      ),
      question(
        'orphan',
        'Hard',
        'What happens to an employee whose managerId is missing from the table?',
        [
          'It becomes a root',
          'It appears with NULL depth',
          'It is unreachable from the anchor and absent',
          'It appears twice',
        ],
        2,
        'The recursive expansion can reach only rows connected to a root through existing manager IDs.',
      ),
    ],
  ),
};
