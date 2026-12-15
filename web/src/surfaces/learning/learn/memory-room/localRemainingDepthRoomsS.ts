import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  x: number;
  y: number;
}>;

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> &
  Readonly<{ stages: readonly [Stage, Stage, Stage] }>;

function build(seed: Seed): DepthRoom {
  const { stages, ...room } = seed;
  return {
    ...room,
    facts: stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: stages.map(({ id, label, value, code, x, y }) => ({
      id,
      label,
      x,
      y,
      detail: value,
      characterId: room.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
  };
}

export const remainingDepthRoomsS: Readonly<Record<string, DepthRoom>> = {
  'prep-database-customer-order-counts': build({
    roomId: 'database-customer-order-counts-depth-v3-2026-10-27',
    canonicalName: 'Customer Order Counts',
    domain: 'SQL · LEFT JOIN and COUNT',
    imagePath:
      '/assets/memory-scene-previews/database-customer-order-counts-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'preserve left rows and count non-null right IDs',
    turn: 'Ness keeps Cy’s empty customer slot beside Ada’s two receipts and Ben’s one.',
    action: 'Ness points to Cy’s empty order pouch without removing Cy’s customer card.',
    stages: [
      {
        id: 'customers',
        slot: 'data',
        label: 'Keep every customer slot',
        value: 'Ada, Ben, and Cy each have a named slot before any orders are matched.',
        detail:
          'Customer IDs 1, 2, 3 are the left table; order IDs 10 and 11 belong to Ada, 12 to Ben.',
        code: 'SELECT c.name AS Customer FROM Customer AS c',
        x: 20,
        y: 66,
      },
      {
        id: 'join',
        slot: 'anchor',
        label: 'Match receipts when present',
        value: 'Ada has two receipts, Ben has one, and Cy keeps an empty pouch.',
        detail: 'A LEFT JOIN preserves Cy even though no Orders row has customerId 3.',
        code: 'LEFT JOIN Orders AS o ON o.customerId = c.id',
        x: 48,
        y: 65,
      },
      {
        id: 'count',
        slot: 'turn',
        label: 'Count only real order IDs',
        value: 'The output cubbies read Ada 2, Ben 1, Cy 0.',
        detail:
          'COUNT(o.id) ignores Cy’s null right side; COUNT(*) would incorrectly give Cy one joined row.',
        code: 'SELECT c.name AS Customer, COUNT(o.id) AS OrderCount ... GROUP BY c.id, c.name',
        x: 79,
        y: 32,
      },
    ],
    probe: {
      room: 'a miniature neighborhood order ledger room with three customer slots and three count cubbies',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible: 'Cy’s empty order pouch still has a customer card and a zero output cubby.',
      means:
        'LEFT JOIN keeps every customer; group by customer key and COUNT only the non-null order ID.',
    },
  }),
  'prep-database-customers-above-average-spend': build({
    roomId: 'database-customers-above-average-spend-depth-v3-2026-10-27',
    canonicalName: 'Customers Above Average Spend',
    domain: 'SQL · grouped totals and scalar average',
    imagePath:
      '/assets/memory-scene-previews/database-customers-above-average-spend-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'customer totals including zero, then strict average filter',
    turn: 'Ness lifts Ada’s 100 receipt bundle across the 40 average bar while Cy’s zero pouch still weighs into the mean.',
    action: 'Ness compares Ada’s total against the 40 marker after counting all three customers.',
    stages: [
      {
        id: 'totals',
        slot: 'data',
        label: 'Total each customer first',
        value: 'Ada’s receipts are 70 and 30, Ben’s is 20, and Cy has none.',
        detail: 'The full sample customer totals are 100, 20, and 0.',
        code: 'WITH totals AS (SELECT c.id, c.name, COALESCE(SUM(o.amount), 0) AS total FROM Customer c LEFT JOIN Orders o ON o.customerId = c.id GROUP BY c.id, c.name)',
        x: 22,
        y: 56,
      },
      {
        id: 'average',
        slot: 'anchor',
        label: 'Average the customer totals',
        value: 'The brass threshold marker reads 40 because (100 + 20 + 0) / 3 = 40.',
        detail:
          'Cy’s zero must remain in the denominator; averaging order rows would answer a different question.',
        code: 'SELECT AVG(total) FROM totals',
        x: 52,
        y: 58,
      },
      {
        id: 'filter',
        slot: 'turn',
        label: 'Keep totals strictly above the marker',
        value: 'Only Ada’s 100 bundle clears the 40 bar; Ben and Cy remain below.',
        detail:
          'Return [{Customer:"Ada",Total:100}]. A total equal to the average does not qualify.',
        code: 'SELECT name AS Customer, total AS Total FROM totals WHERE total > (SELECT AVG(total) FROM totals)',
        x: 79,
        y: 44,
      },
    ],
    probe: {
      room: 'a miniature accountant office with three customer receipt bundles and a brass average bar',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible: 'Cy has no receipt but still contributes a zero that sets the average threshold.',
      means:
        'Reduce orders to one total per customer including zero, average those totals, then keep only strictly larger totals.',
    },
  }),
  'prep-database-customers-without-orders': build({
    roomId: 'database-customers-without-orders-depth-v3-2026-10-27',
    canonicalName: 'Customers Without Orders',
    domain: 'SQL · correlated NOT EXISTS',
    imagePath:
      '/assets/memory-scene-previews/database-customers-without-orders-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'anti join on customer key',
    turn: 'Ness sets Ada aside after finding her order receipt, then keeps Ben and Cy’s unmatched files.',
    action: 'Ness tries a brass key against Ben’s file and finds no matching order receipt.',
    stages: [
      {
        id: 'files',
        slot: 'data',
        label: 'Inspect each distinct customer file',
        value: 'Ada, Ben, and Cy have separate customer IDs even if names could repeat.',
        detail: 'The example has customer IDs 1, 2, 3 and one order for ID 1.',
        code: 'SELECT c.name AS Customer FROM Customer AS c',
        x: 21,
        y: 67,
      },
      {
        id: 'absence',
        slot: 'anchor',
        label: 'Search by key for any order',
        value: 'Ada’s key finds a receipt; Ben and Cy’s keys find no matching order.',
        detail: 'NOT EXISTS tests for absence per customer key rather than filtering by name.',
        code: 'WHERE NOT EXISTS (SELECT 1 FROM Orders AS o WHERE o.customerId = c.id)',
        x: 51,
        y: 60,
      },
      {
        id: 'survivors',
        slot: 'turn',
        label: 'Retain only unmatched files',
        value: 'Ben and Cy remain in the output slots; Ada does not.',
        detail:
          'Return [{Customer:"Ben"},{Customer:"Cy"}]. Distinct customer rows survive even if their names repeat.',
        code: 'SELECT c.name AS Customer FROM Customer AS c WHERE NOT EXISTS (SELECT 1 FROM Orders AS o WHERE o.customerId = c.id)',
        x: 79,
        y: 49,
      },
    ],
    probe: {
      room: 'a miniature municipal registry with customer files, a brass key, and an order rack',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible:
        'An absent receipt is the very evidence that lets Ben and Cy remain in the output.',
      means: 'For each customer ID, keep the row only when no order exists with that customer key.',
    },
  }),
  'prep-database-duplicate-active-emails': build({
    roomId: 'database-duplicate-active-emails-depth-v3-2026-10-27',
    canonicalName: 'Duplicate Active Emails',
    domain: 'SQL · WHERE, GROUP BY, HAVING',
    imagePath:
      '/assets/memory-scene-previews/database-duplicate-active-emails-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'filter before email frequency grouping',
    turn: 'Ness discards the inactive and blank cards before releasing the two active a@example.com files.',
    action: 'Ness places the third active but unique email in a held cubby.',
    stages: [
      {
        id: 'users',
        slot: 'data',
        label: 'Start with six user cards',
        value:
          'Two active users have a@example.com; active and inactive users each have b@example.com; two active emails are blank.',
        detail:
          'The sample has IDs 1 through 6. Only the two active non-empty a@example.com cards form a valid duplicate.',
        code: 'FROM Users',
        x: 21,
        y: 73,
      },
      {
        id: 'filter',
        slot: 'anchor',
        label: 'Discard invalid cards first',
        value:
          'The inactive b@example.com card and both blank-email cards leave the counting tray.',
        detail: 'WHERE happens before GROUP BY, so blanks cannot become a duplicate email group.',
        code: "WHERE isActive = TRUE AND email <> ''",
        x: 51,
        y: 52,
      },
      {
        id: 'having',
        slot: 'turn',
        label: 'Keep groups with at least two',
        value: 'The a@example.com cubby releases Count 2; b@example.com holds at Count 1.',
        detail: 'Return [{Email:"a@example.com",Count:2}] and compare email strings exactly.',
        code: "SELECT email AS Email, COUNT(*) AS Count FROM Users WHERE isActive = TRUE AND email <> '' GROUP BY email HAVING COUNT(*) >= 2",
        x: 82,
        y: 31,
      },
    ],
    probe: {
      room: 'a miniature identity registry with status stamps and email cubbies',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible: 'Two empty email cards look duplicate yet never enter the duplicate result.',
      means:
        'Filter to active rows with a non-empty email before grouping by exact email and applying HAVING COUNT >= 2.',
    },
  }),
  'prep-database-employee-department-roster': build({
    roomId: 'database-employee-department-roster-depth-v3-2026-10-27',
    canonicalName: 'Employee Department Roster',
    domain: 'SQL · INNER JOIN',
    imagePath:
      '/assets/memory-scene-previews/database-employee-department-roster-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'foreign-key inner join',
    turn: 'Ness fits Ava and Ben into real department locks while Cy’s missing key 9 stays outside.',
    action: 'Ness matches Ben’s department 20 key to the Sales lock.',
    stages: [
      {
        id: 'files',
        slot: 'data',
        label: 'Inspect employee foreign keys',
        value: 'Ava points to 10, Ben to 20, and Cy to 9.',
        detail: 'The Department table contains only Engineering 10 and Sales 20.',
        code: 'FROM Employee AS e',
        x: 34,
        y: 72,
      },
      {
        id: 'match',
        slot: 'anchor',
        label: 'Fit a key to a real department',
        value: 'Keys 10 and 20 open department locks; key 9 has no matching lock.',
        detail: 'An INNER JOIN omits Cy rather than attaching a null department.',
        code: 'INNER JOIN Department AS d ON e.departmentId = d.id',
        x: 40,
        y: 35,
      },
      {
        id: 'roster',
        slot: 'turn',
        label: 'Project the matched names',
        value: 'The output has Ava / Engineering and Ben / Sales, with no Cy row.',
        detail: 'Return exactly the two matched employee-department pairs.',
        code: 'SELECT e.name AS Employee, d.name AS Department FROM Employee AS e INNER JOIN Department AS d ON e.departmentId = d.id',
        x: 81,
        y: 48,
      },
    ],
    probe: {
      room: 'a miniature personnel registry with employee key tabs and department locks',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible:
        'Cy is a real employee but vanishes from a roster because department 9 is absent.',
      means:
        'INNER JOIN admits only employee rows whose departmentId equals an existing Department ID.',
    },
  }),
  'prep-database-latest-order-per-customer': build({
    roomId: 'database-latest-order-per-customer-depth-v3-2026-10-27',
    canonicalName: 'Latest Order per Customer',
    domain: 'SQL · partitioned ROW_NUMBER',
    imagePath:
      '/assets/memory-scene-previews/database-latest-order-per-customer-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'date-descending partition with ID tie-break',
    turn: 'Ness promotes order 12 above same-day order 11 in customer 1’s tray.',
    action: 'Ness points at the larger same-day order ID 12 before closing the winner drawer.',
    stages: [
      {
        id: 'orders',
        slot: 'data',
        label: 'Keep customer lanes separate',
        value:
          'Customer 1 owns Jan 1 order 10 and Jan 3 orders 11 and 12; customer 2 owns Jan 2 order 20.',
        detail: 'Dates are ISO YYYY-MM-DD strings; output one order per customer.',
        code: 'PARTITION BY customerId',
        x: 34,
        y: 73,
      },
      {
        id: 'rank',
        slot: 'anchor',
        label: 'Sort date, then order ID',
        value: 'Orders 11 and 12 tie on Jan 3, so order 12 wins by larger ID.',
        detail: 'A date-only maximum leaves an unresolved tie; ROW_NUMBER orders both keys.',
        code: 'ROW_NUMBER() OVER (PARTITION BY customerId ORDER BY placedAt DESC, id DESC) AS rn',
        x: 47,
        y: 68,
      },
      {
        id: 'winner',
        slot: 'turn',
        label: 'Take rank one in each lane',
        value: 'The two winner slots show customer 1 order 12 Jan 3 and customer 2 order 20 Jan 2.',
        detail: 'Return two rows: (1,12,2026-01-03) and (2,20,2026-01-02).',
        code: 'SELECT customerId AS CustomerId, id AS OrderId, placedAt AS PlacedAt FROM ranked WHERE rn = 1',
        x: 83,
        y: 38,
      },
    ],
    probe: {
      room: 'a miniature parcel office with two customer lanes and dated order cards',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible: 'Two orders share the latest date, yet only order 12 leaves customer 1’s lane.',
      means:
        'Partition by customer, order by date descending and ID descending, then keep ROW_NUMBER 1.',
    },
  }),
  'prep-database-managers-with-two-reports': build({
    roomId: 'database-managers-with-two-reports-depth-v3-2026-10-27',
    canonicalName: 'Managers with Two Reports',
    domain: 'SQL · self JOIN and HAVING',
    imagePath:
      '/assets/memory-scene-previews/database-managers-with-two-reports-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'direct-report self join and group',
    turn: 'Ness files Ben and Cy as Ada’s two direct reports and Dee only under Ben.',
    action: 'Ness places Cy beside Ben in Ada’s direct-report tray.',
    stages: [
      {
        id: 'staff',
        slot: 'data',
        label: 'Read immediate manager IDs',
        value: 'Ada is root; Ben and Cy report to Ada; Dee reports to Ben.',
        detail: 'The sample manager IDs are Ada 0, Ben 1, Cy 1, Dee 2.',
        code: 'FROM Employee AS manager JOIN Employee AS report ON report.managerId = manager.id',
        x: 22,
        y: 44,
      },
      {
        id: 'direct',
        slot: 'anchor',
        label: 'Group only direct reports',
        value: 'Ada’s tray has Ben and Cy; Ben’s tray has Dee.',
        detail: 'Dee is below Ada in the hierarchy but is not Ada’s direct report.',
        code: 'GROUP BY manager.id, manager.name',
        x: 51,
        y: 67,
      },
      {
        id: 'threshold',
        slot: 'turn',
        label: 'Keep managers with two or more',
        value: 'Only Ada’s tray reaches ReportCount 2.',
        detail: 'Return [{Manager:"Ada",ReportCount:2}].',
        code: 'SELECT manager.name AS Manager, COUNT(report.id) AS ReportCount ... HAVING COUNT(report.id) >= 2',
        x: 82,
        y: 39,
      },
    ],
    probe: {
      room: 'a miniature company records office with named employee files and report trays',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible: 'Dee belongs below Ada but cannot raise Ada’s direct-report count.',
      means:
        'Self-join each report to its immediate manager, group by manager ID, and keep counts at least two.',
    },
  }),
  'prep-database-monthly-payment-totals': build({
    roomId: 'database-monthly-payment-totals-depth-v3-2026-10-27',
    canonicalName: 'Monthly Payment Totals',
    domain: 'SQL · conditional aggregation',
    imagePath:
      '/assets/memory-scene-previews/database-monthly-payment-totals-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'per-month status buckets',
    turn: 'Ness files February’s pending 50 outside both paid and refunded pouches.',
    action: 'Ness moves January’s paid 100 receipt into the paid status gate.',
    stages: [
      {
        id: 'months',
        slot: 'data',
        label: 'Keep months separate',
        value: 'January has paid 100, paid 20, refunded 30; February has paid 20, pending 50.',
        detail: 'Both months are present and must have output rows.',
        code: 'FROM Payments GROUP BY month',
        x: 24,
        y: 74,
      },
      {
        id: 'bucket',
        slot: 'anchor',
        label: 'Route amounts by status',
        value:
          'Paid amounts enter paid pouches, refunds enter refunded pouches, and pending contributes zero.',
        detail: 'Never add pending 50 to either February total.',
        code: "SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS PaidTotal",
        x: 53,
        y: 61,
      },
      {
        id: 'totals',
        slot: 'turn',
        label: 'Read one row per month',
        value: 'January reads paid 120/refunded 30; February reads paid 20/refunded 0.',
        detail: 'Return (2026-01,120,30) and (2026-02,20,0).',
        code: "SELECT month AS Month, SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS PaidTotal, SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS RefundedTotal FROM Payments GROUP BY month",
        x: 81,
        y: 31,
      },
    ],
    probe: {
      room: 'a miniature payments office with two month trays and two status pouches each',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible: 'February contains a pending 50 receipt but its paid total stays 20.',
      means:
        'Group by month; add each amount only to the CASE bucket matching its status, with zero for all other statuses.',
    },
  }),
  'prep-database-reporting-hierarchy-depth': build({
    roomId: 'database-reporting-hierarchy-depth-v3-2026-10-27',
    canonicalName: 'Reporting Hierarchy Depth',
    domain: 'SQL · recursive CTE',
    imagePath: '/assets/memory-scene-previews/database-reporting-hierarchy-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'root-seeded recursive expansion',
    turn: 'Ness moves Dee to depth two while Eve’s missing-manager file stays unattached.',
    action: 'Ness clips Dee’s file above Ben’s depth-one card.',
    stages: [
      {
        id: 'roots',
        slot: 'data',
        label: 'Seed only roots at depth zero',
        value: 'Ada has managerId 0 and starts at depth 0; Eve points to absent manager 99.',
        detail: 'Only root-reachable employees belong in the result.',
        code: 'WITH RECURSIVE hierarchy AS (SELECT id, name, 0 AS depth FROM Employee WHERE managerId = 0',
        x: 28,
        y: 75,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: 'Add direct reports one step deeper',
        value: 'Ben and Cy attach to Ada at depth 1; Dee attaches to Ben at depth 2.',
        detail: 'Each recursive join follows report.managerId = parent.id.',
        code: 'UNION ALL SELECT child.id, child.name, parent.depth + 1 FROM Employee child JOIN hierarchy parent ON child.managerId = parent.id)',
        x: 50,
        y: 58,
      },
      {
        id: 'results',
        slot: 'turn',
        label: 'Read reachable depths only',
        value: 'The board shows Ada 0, Ben 1, Cy 1, Dee 2; Eve is absent.',
        detail:
          'The sample has one disconnected employee, so a whole-table depth guess would be wrong.',
        code: 'SELECT name AS Employee, depth AS Depth FROM hierarchy',
        x: 83,
        y: 31,
      },
    ],
    probe: {
      room: 'a miniature records office with employee file steps and an unattached file shelf',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible:
        'Eve exists in the employee table but cannot enter the depth ledger without a path from a root.',
      means:
        'Seed managerId 0 roots at depth zero, recursively join their children and increment depth; only reached rows emerge.',
    },
  }),
  'prep-database-second-highest-distinct-salary': build({
    roomId: 'database-second-highest-distinct-salary-depth-v3-2026-10-27',
    canonicalName: 'Second Highest Distinct Salary',
    domain: 'SQL · scalar subquery below MAX',
    imagePath:
      '/assets/memory-scene-previews/database-second-highest-distinct-salary-depth-v4-2026-10-28.png',
    imageWidth: 1536,
    imageHeight: 1024,
    codeLanguage: 'sql',
    plateApproved: true,
    performer: 'ness',
    mode: 'maximum value strictly below the maximum',
    turn: 'Ness points to the 80 rung beneath two envelopes sharing the 100 rung.',
    action:
      'Ness selects the 80 pay envelope after treating both 100 envelopes as one distinct rung.',
    stages: [
      {
        id: 'envelopes',
        slot: 'data',
        label: 'See all pay envelopes',
        value: 'The four salary envelopes read 100, 100, 80, and 50.',
        detail: 'Two employees earn 100, but that is only one distinct salary.',
        code: 'SELECT MAX(salary) FROM Employee',
        x: 24,
        y: 25,
      },
      {
        id: 'below',
        slot: 'anchor',
        label: 'Exclude the top value',
        value:
          'Both 100 envelopes stay on one top rung; 80 is the highest rung strictly below them.',
        detail: 'A second row after sorting would wrongly return 100.',
        code: 'WHERE salary < (SELECT MAX(salary) FROM Employee)',
        x: 47,
        y: 48,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Take the maximum below the top',
        value: 'The answer window shows 80 only.',
        detail: 'Return [{Salary:80}]. If fewer than two distinct salaries exist, return no rows.',
        code: 'SELECT MAX(salary) AS Salary FROM Employee WHERE salary < (SELECT MAX(salary) FROM Employee) HAVING COUNT(*) > 0',
        x: 83,
        y: 69,
      },
    ],
    probe: {
      room: 'a miniature payroll archive with shared salary rungs and one answer window',
      who: 'canonical dark-curled detective Ness in black coat and brass badge',
      impossible:
        'The second physical envelope is 100, yet the second distinct salary answer is 80.',
      means:
        'Find the global maximum, then find the maximum salary strictly below it; ties at the top are one value.',
    },
  }),
};
