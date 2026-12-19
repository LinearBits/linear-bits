const sqlNotes = (schema, query, edge) =>
  `Schema: ${schema}\n\nPostgreSQL reference query:\n${query.trim()}\n\nEdge case: ${edge}`;

function problem({
  slug,
  title,
  ask,
  difficulty,
  tags = [],
  pattern,
  visual,
  memorize,
  scene,
  time,
  space,
  schema,
  sql,
  edge,
  code,
}) {
  return {
    id: `prep-database-${slug}`,
    topic: 'database',
    topicTitle: 'Database',
    course: 'Database · prep library',
    courseIcon: 'Database',
    slug,
    number: '',
    title,
    ask,
    difficulty,
    tags: ['database', 'sql', ...tags],
    pattern,
    visual,
    memorize,
    scene,
    acquired: memorize,
    time,
    space,
    code: code.trim() + '\n',
    sql: sql.trim() + '\n',
    notes: sqlNotes(schema, sql, edge),
    approaches: `SQL reference: ${pattern}. The Go solution models the same relational operation for the code runner.`,
    variants: [],
  };
}

export const DATABASE_INTERVIEW_PROBLEMS = [
  problem({
    slug: 'employee-department-roster',
    title: 'Employee Department Roster',
    ask: 'Given Employee(id, name, departmentId) and Department(id, name), return Employee and Department for each employee with a matching department. Return no row for an unmatched employee or an empty department; row order does not matter.',
    difficulty: 'Easy',
    tags: ['joins'],
    pattern: 'INNER JOIN on department ID',
    visual:
      'Match each employee foreign key to one department primary key; unmatched employees disappear.',
    memorize: 'Start at Employee; INNER JOIN Department ON departmentId = id; project both names.',
    scene: 'Name cards cross a bridge only when their department key fits the matching doorway.',
    time: 'O(e + d)',
    space: 'O(e + d)',
    schema:
      'Employee(id INT PRIMARY KEY, name TEXT, departmentId INT); Department(id INT PRIMARY KEY, name TEXT).',
    sql: `SELECT e.name AS "Employee", d.name AS "Department"
FROM Employee AS e
INNER JOIN Department AS d ON d.id = e.departmentId;`,
    edge: 'An employee referencing a missing department does not survive the inner join.',
    code: `type Employee struct { ID int; Name string; DepartmentID int }
type Department struct { ID int; Name string }
type Result struct { Employee string; Department string }

func employeeDepartmentRoster(employees []Employee, departments []Department) []Result {
    names := make(map[int]string, len(departments))
    for _, d := range departments { names[d.ID] = d.Name }
    result := []Result{}
    for _, e := range employees {
        if department, ok := names[e.DepartmentID]; ok {
            result = append(result, Result{Employee: e.Name, Department: department})
        }
    }
    return result
}`,
  }),
  problem({
    slug: 'customer-order-counts',
    title: 'Customer Order Counts',
    ask: 'Given Customer(id, name) and Orders(id, customerId), return Customer and OrderCount for every customer, including customers with zero orders. Count orders, not joined rows with a missing order; row order does not matter.',
    difficulty: 'Easy',
    tags: ['joins', 'aggregation'],
    pattern: 'LEFT JOIN plus COUNT of right-side ID',
    visual:
      'Preserve every customer row, then count only non-null order IDs inside each customer group.',
    memorize: 'LEFT JOIN Orders; GROUP BY customer key; COUNT(o.id), never COUNT(*).',
    scene:
      'Every customer keeps a seat at the table; order tickets stack beside some seats while empty seats show zero.',
    time: 'O(c + o)',
    space: 'O(c + o)',
    schema: 'Customer(id INT PRIMARY KEY, name TEXT); Orders(id INT PRIMARY KEY, customerId INT).',
    sql: `SELECT c.name AS "Customer", COUNT(o.id) AS "OrderCount"
FROM Customer AS c
LEFT JOIN Orders AS o ON o.customerId = c.id
GROUP BY c.id, c.name;`,
    edge: 'COUNT(*) would incorrectly count the null-extended row of a customer with no orders as one.',
    code: `type Customer struct { ID int; Name string }
type Order struct { ID int; CustomerID int }
type Result struct { Customer string; OrderCount int }

func customerOrderCounts(customers []Customer, orders []Order) []Result {
    counts := make(map[int]int, len(customers))
    for _, o := range orders { counts[o.CustomerID]++ }
    result := make([]Result, 0, len(customers))
    for _, c := range customers {
        result = append(result, Result{Customer: c.Name, OrderCount: counts[c.ID]})
    }
    return result
}`,
  }),
  problem({
    slug: 'customers-without-orders',
    title: 'Customers Without Orders',
    ask: 'Given Customer(id, name) and Orders(id, customerId), return the Customer name for every customer with no order. Keep distinct customer rows even if names repeat; row order does not matter.',
    difficulty: 'Easy',
    tags: ['anti-join', 'subquery'],
    pattern: 'Correlated NOT EXISTS anti join',
    visual: 'A customer qualifies only when no order row can be found for that customer key.',
    memorize: 'For each customer, reject if EXISTS a matching order; keep the rest.',
    scene:
      'A customer walks past the order shelf; an empty slot lets them through, while any ticket blocks the path.',
    time: 'O(c + o)',
    space: 'O(c + o)',
    schema: 'Customer(id INT PRIMARY KEY, name TEXT); Orders(id INT PRIMARY KEY, customerId INT).',
    sql: `SELECT c.name AS "Customer"
FROM Customer AS c
WHERE NOT EXISTS (
  SELECT 1 FROM Orders AS o WHERE o.customerId = c.id
);`,
    edge: 'Do not use NOT IN if Orders.customerId can be NULL; a single NULL can make every comparison unknown.',
    code: `type Customer struct { ID int; Name string }
type Order struct { ID int; CustomerID int }
type Result struct { Customer string }

func customersWithoutOrders(customers []Customer, orders []Order) []Result {
    ordered := make(map[int]bool, len(orders))
    for _, o := range orders { ordered[o.CustomerID] = true }
    result := []Result{}
    for _, c := range customers {
        if !ordered[c.ID] { result = append(result, Result{Customer: c.Name}) }
    }
    return result
}`,
  }),
  problem({
    slug: 'managers-with-two-reports',
    title: 'Managers With Two Reports',
    ask: 'Given Employee(id, name, managerId), return Manager and ReportCount for managers with at least two direct reports. A managerId of 0 means no manager. Count only direct reports, not the entire reporting tree; row order does not matter.',
    difficulty: 'Medium',
    tags: ['joins', 'aggregation'],
    pattern: 'Self JOIN plus GROUP BY and HAVING',
    visual:
      'Join each report to its manager row, group by manager ID, and keep groups of size at least two.',
    memorize:
      'Self JOIN report.managerId = manager.id; GROUP BY manager; HAVING COUNT(report.id) >= 2.',
    scene:
      'Two or more direct-report badges hang from a manager card; grandchildren stay on a separate level.',
    time: 'O(e)',
    space: 'O(e)',
    schema:
      'Employee(id INT PRIMARY KEY, name TEXT, managerId INT); managerId = 0 denotes no manager.',
    sql: `SELECT m.name AS "Manager", COUNT(r.id) AS "ReportCount"
FROM Employee AS m
JOIN Employee AS r ON r.managerId = m.id
GROUP BY m.id, m.name
HAVING COUNT(r.id) >= 2;`,
    edge: 'A subordinate of a subordinate is not a direct report and must not increment the manager count.',
    code: `type Employee struct { ID int; Name string; ManagerID int }
type Result struct { Manager string; ReportCount int }

func managersWithTwoReports(employees []Employee) []Result {
    counts := make(map[int]int, len(employees))
    for _, e := range employees { if e.ManagerID != 0 { counts[e.ManagerID]++ } }
    result := []Result{}
    for _, e := range employees {
        if counts[e.ID] >= 2 {
            result = append(result, Result{Manager: e.Name, ReportCount: counts[e.ID]})
        }
    }
    return result
}`,
  }),
  problem({
    slug: 'duplicate-active-emails',
    title: 'Duplicate Active Emails',
    ask: 'Given Users(id, email, isActive), return Email and Count for every non-empty email used by at least two active users. Compare email strings exactly, ignore inactive users and empty emails, and return rows in any order.',
    difficulty: 'Easy',
    tags: ['aggregation'],
    pattern: 'WHERE before GROUP BY, then HAVING',
    visual: 'Filter to active rows with a real email before counting each email group.',
    memorize: 'WHERE active and email present; GROUP BY email; HAVING COUNT(*) >= 2.',
    scene:
      'Inactive name cards fall away before matching email stamps are stacked into duplicate piles.',
    time: 'O(u)',
    space: 'O(u)',
    schema:
      'Users(id INT PRIMARY KEY, email TEXT, isActive BOOLEAN); an empty string means no email.',
    sql: `SELECT email AS "Email", COUNT(*) AS "Count"
FROM Users
WHERE isActive = TRUE AND email <> ''
GROUP BY email
HAVING COUNT(*) >= 2;`,
    edge: 'Filtering after grouping can let inactive users create a false duplicate.',
    code: `type User struct { ID int; Email string; IsActive bool }
type Result struct { Email string; Count int }

func duplicateActiveEmails(users []User) []Result {
    counts := make(map[string]int)
    for _, u := range users {
        if u.IsActive && u.Email != "" { counts[u.Email]++ }
    }
    result := []Result{}
    for email, count := range counts {
        if count >= 2 { result = append(result, Result{Email: email, Count: count}) }
    }
    return result
}`,
  }),
  problem({
    slug: 'second-highest-distinct-salary',
    title: 'Second Highest Distinct Salary',
    ask: 'Given Employee(id, salary), return one Salary row containing the second highest distinct salary. Return no rows when fewer than two distinct salaries exist.',
    difficulty: 'Easy',
    tags: ['subquery'],
    pattern: 'Scalar subquery below the maximum',
    visual:
      'Find the maximum salary, then find the maximum value strictly below it; ties at the top do not count twice.',
    memorize:
      'MAX(salary) WHERE salary < (SELECT MAX(salary)); require at least one qualifying row.',
    scene:
      'The highest salary podium is sealed off; the tallest remaining salary takes the second step.',
    time: 'O(n)',
    space: 'O(1)',
    schema: 'Employee(id INT PRIMARY KEY, salary INT).',
    sql: `SELECT MAX(salary) AS "Salary"
FROM Employee
WHERE salary < (SELECT MAX(salary) FROM Employee)
HAVING COUNT(*) > 0;`,
    edge: 'Two employees tied at the highest salary still leave no second salary if no lower salary exists.',
    code: `type Employee struct { ID int; Salary int }
type Result struct { Salary int }

func secondHighestDistinctSalary(employees []Employee) []Result {
    if len(employees) == 0 { return []Result{} }
    highest := employees[0].Salary
    for _, e := range employees { if e.Salary > highest { highest = e.Salary } }
    found := false
    second := 0
    for _, e := range employees {
        if e.Salary < highest && (!found || e.Salary > second) {
            second = e.Salary
            found = true
        }
    }
    if !found { return []Result{} }
    return []Result{{Salary: second}}
}`,
  }),
  problem({
    slug: 'latest-order-per-customer',
    title: 'Latest Order Per Customer',
    ask: 'Given Orders(id, customerId, placedAt), return CustomerId, OrderId, and PlacedAt for each customer’s latest order. Dates are ISO YYYY-MM-DD strings; break same-day ties by larger order ID. Row order does not matter.',
    difficulty: 'Medium',
    tags: ['window-functions'],
    pattern: 'ROW_NUMBER within each customer partition',
    visual:
      'Order each customer partition by date descending and ID descending, then keep row number one.',
    memorize: 'ROW_NUMBER() OVER (PARTITION BY customerId ORDER BY placedAt DESC, id DESC) = 1.',
    scene:
      'Each customer timeline pins its newest ticket at the front; a higher ticket number wins a same-day tie.',
    time: 'O(o)',
    space: 'O(o)',
    schema: 'Orders(id INT PRIMARY KEY, customerId INT, placedAt DATE).',
    sql: `WITH ranked AS (
  SELECT o.*, ROW_NUMBER() OVER (
    PARTITION BY customerId ORDER BY placedAt DESC, id DESC
  ) AS rn
  FROM Orders AS o
)
SELECT customerId AS "CustomerId", id AS "OrderId", placedAt AS "PlacedAt"
FROM ranked WHERE rn = 1;`,
    edge: 'Without ID as a second ordering key, same-day ties produce a nondeterministic winner.',
    code: `type Order struct { ID int; CustomerID int; PlacedAt string }
type Result struct { CustomerId int; OrderId int; PlacedAt string }

func latestOrderPerCustomer(orders []Order) []Result {
    latest := make(map[int]Order)
    for _, o := range orders {
        old, ok := latest[o.CustomerID]
        if !ok || o.PlacedAt > old.PlacedAt || (o.PlacedAt == old.PlacedAt && o.ID > old.ID) {
            latest[o.CustomerID] = o
        }
    }
    result := []Result{}
    for customerID, o := range latest {
        result = append(result, Result{CustomerId: customerID, OrderId: o.ID, PlacedAt: o.PlacedAt})
    }
    return result
}`,
  }),
  problem({
    slug: 'monthly-payment-totals',
    title: 'Monthly Payment Totals',
    ask: 'Given Payments(id, month, status, amount), return Month, PaidTotal, and RefundedTotal for every month present. The month is YYYY-MM; status is paid, refunded, or pending. Pending payments contribute zero; row order does not matter.',
    difficulty: 'Medium',
    tags: ['aggregation'],
    pattern: 'Conditional aggregation with CASE',
    visual: 'Group by month, then add an amount only to the bucket selected by its status.',
    memorize: 'SUM(CASE WHEN status = paid THEN amount ELSE 0 END) for each status bucket.',
    scene:
      'Each monthly drawer has separate paid and refunded trays; pending slips remain on the desk.',
    time: 'O(p)',
    space: 'O(m)',
    schema:
      'Payments(id INT PRIMARY KEY, month TEXT, status TEXT, amount INT); amount is a nonnegative integer.',
    sql: `SELECT month AS "Month",
  SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) AS "PaidTotal",
  SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END) AS "RefundedTotal"
FROM Payments
GROUP BY month;`,
    edge: 'A month with only pending payments must still appear with both totals equal to zero.',
    code: `type Payment struct { ID int; Month string; Status string; Amount int }
type Result struct { Month string; PaidTotal int; RefundedTotal int }

func monthlyPaymentTotals(payments []Payment) []Result {
    totals := make(map[string]Result)
    for _, p := range payments {
        row := totals[p.Month]
        row.Month = p.Month
        if p.Status == "paid" { row.PaidTotal += p.Amount }
        if p.Status == "refunded" { row.RefundedTotal += p.Amount }
        totals[p.Month] = row
    }
    result := []Result{}
    for _, row := range totals { result = append(result, row) }
    return result
}`,
  }),
  problem({
    slug: 'customers-above-average-spend',
    title: 'Customers Above Average Spend',
    ask: 'Given Customer(id, name) and Orders(id, customerId, amount), total each customer’s orders, including zero for a customer with none. Return Customer and Total for customers whose total is strictly above the average customer total; row order does not matter.',
    difficulty: 'Medium',
    tags: ['cte', 'aggregation'],
    pattern: 'CTE totals plus scalar aggregate',
    visual:
      'First reduce orders to one total per customer, including zero, then compare each total with the average of those customer totals.',
    memorize: 'CTE with LEFT JOIN and COALESCE(SUM(amount), 0); compare total > AVG(total).',
    scene:
      'Every customer receives a spending stack, including an empty stack; a level average line selects only stacks above it.',
    time: 'O(c + o)',
    space: 'O(c)',
    schema:
      'Customer(id INT PRIMARY KEY, name TEXT); Orders(id INT PRIMARY KEY, customerId INT, amount INT).',
    sql: `WITH totals AS (
  SELECT c.id, c.name, COALESCE(SUM(o.amount), 0) AS total
  FROM Customer AS c
  LEFT JOIN Orders AS o ON o.customerId = c.id
  GROUP BY c.id, c.name
)
SELECT name AS "Customer", total AS "Total"
FROM totals
WHERE total > (SELECT AVG(total) FROM totals);`,
    edge: 'A zero-order customer must be included in the average denominator.',
    code: `type Customer struct { ID int; Name string }
type Order struct { ID int; CustomerID int; Amount int }
type Result struct { Customer string; Total int }

func customersAboveAverageSpend(customers []Customer, orders []Order) []Result {
    totals := make(map[int]int, len(customers))
    for _, o := range orders { totals[o.CustomerID] += o.Amount }
    if len(customers) == 0 { return []Result{} }
    all := 0
    for _, c := range customers { all += totals[c.ID] }
    average := float64(all) / float64(len(customers))
    result := []Result{}
    for _, c := range customers {
        if float64(totals[c.ID]) > average {
            result = append(result, Result{Customer: c.Name, Total: totals[c.ID]})
        }
    }
    return result
}`,
  }),
  problem({
    slug: 'reporting-hierarchy-depth',
    title: 'Reporting Hierarchy Depth',
    ask: 'Given an acyclic Employee(id, name, managerId) forest where managerId=0 marks a root, return Employee and Depth for every employee reachable from a root. A root has depth zero and a direct report has depth one; row order does not matter.',
    difficulty: 'Hard',
    tags: ['recursive-cte'],
    pattern: 'Recursive CTE over manager edges',
    visual:
      'Seed the roots at depth zero, then repeatedly join direct reports and increment depth.',
    memorize: 'WITH RECURSIVE roots UNION ALL reports JOIN hierarchy ON managerId = id.',
    scene:
      'A chain of reporting cards grows one level at a time from each root, with a numbered rung for depth.',
    time: 'O(n)',
    space: 'O(n)',
    schema:
      'Employee(id INT PRIMARY KEY, name TEXT, managerId INT); managerId = 0 denotes a root; the graph is acyclic.',
    sql: `WITH RECURSIVE hierarchy AS (
  SELECT id, name, 0 AS depth FROM Employee WHERE managerId = 0
  UNION ALL
  SELECT e.id, e.name, h.depth + 1
  FROM Employee AS e JOIN hierarchy AS h ON e.managerId = h.id
)
SELECT name AS "Employee", depth AS "Depth" FROM hierarchy;`,
    edge: 'An orphan whose manager ID does not exist is not reachable from a root and yields no row.',
    code: `type Employee struct { ID int; Name string; ManagerID int }
type Result struct { Employee string; Depth int }
type QueueItem struct { Employee Employee; Depth int }

func reportingHierarchyDepth(employees []Employee) []Result {
    children := make(map[int][]Employee)
    queue := []QueueItem{}
    for _, e := range employees {
        if e.ManagerID == 0 { queue = append(queue, QueueItem{Employee: e, Depth: 0}) }
        if e.ManagerID != 0 { children[e.ManagerID] = append(children[e.ManagerID], e) }
    }
    result := []Result{}
    for head := 0; head < len(queue); head++ {
        item := queue[head]
        result = append(result, Result{Employee: item.Employee.Name, Depth: item.Depth})
        for _, child := range children[item.Employee.ID] {
            queue = append(queue, QueueItem{Employee: child, Depth: item.Depth + 1})
        }
    }
    return result
}`,
  }),
];
