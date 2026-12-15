import type { AlternativeApproach } from './alternativeApproaches';

export const DATABASE_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-database-customer-order-counts': [
    {
      id: 'scan-orders-per-customer',
      label: 'Scan orders for each customer',
      goFile: 'scan-orders-per-customer.go',
      go: `type Customer struct { ID int; Name string }
type Order struct { ID int; CustomerID int }
type Result struct { Customer string; OrderCount int }

func customerOrderCounts(customers []Customer, orders []Order) []Result {
    result := []Result{}
    for _, customer := range customers {
        count := 0
        for _, order := range orders {
            if order.CustomerID == customer.ID { count++ }
        }
        result = append(result, Result{Customer: customer.Name, OrderCount: count})
    }
    return result
}
`,
      python: `def customer_order_counts(customers: list[dict], orders: list[dict]) -> list[dict]:
    return [
        {'Customer': customer['name'],
         'OrderCount': sum(order['customerId'] == customer['id'] for order in orders)}
        for customer in customers
    ]
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> customerOrderCounts(List<Map<String, Object>> customers, List<Map<String, Object>> orders) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> customer : customers) {
            int id = ((Number) customer.get("id")).intValue();
            int count = 0;
            for (Map<String, Object> order : orders)
                if (((Number) order.get("customerId")).intValue() == id) count++;
            result.add(Map.of("Customer", customer.get("name"), "OrderCount", count));
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-customers-above-average-spend': [
    {
      id: 'scan-orders-per-customer',
      label: 'Scan orders for each customer total',
      goFile: 'scan-orders-per-customer.go',
      go: `type Customer struct { ID int; Name string }
type Order struct { ID int; CustomerID int; Amount int }
type Result struct { Customer string; Total int }

func customersAboveAverageSpend(customers []Customer, orders []Order) []Result {
    totals := make([]int, len(customers))
    var all int64
    for i, customer := range customers {
        for _, order := range orders {
            if order.CustomerID == customer.ID { totals[i] += order.Amount }
        }
        all += int64(totals[i])
    }
    result := []Result{}
    for i, customer := range customers {
        if int64(totals[i])*int64(len(customers)) > all {
            result = append(result, Result{Customer: customer.Name, Total: totals[i]})
        }
    }
    return result
}
`,
      python: `def customers_above_average_spend(customers: list[dict], orders: list[dict]) -> list[dict]:
    totals = [
        sum(order['amount'] for order in orders if order['customerId'] == customer['id'])
        for customer in customers
    ]
    all_spend = sum(totals)
    return [
        {'Customer': customer['name'], 'Total': total}
        for customer, total in zip(customers, totals)
        if total * len(customers) > all_spend
    ]
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> customersAboveAverageSpend(List<Map<String, Object>> customers, List<Map<String, Object>> orders) {
        int[] totals = new int[customers.size()];
        long all = 0;
        for (int i = 0; i < customers.size(); i++) {
            int id = ((Number) customers.get(i).get("id")).intValue();
            for (Map<String, Object> order : orders)
                if (((Number) order.get("customerId")).intValue() == id)
                    totals[i] += ((Number) order.get("amount")).longValue();
            all += totals[i];
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (int i = 0; i < customers.size(); i++)
            if ((long) totals[i] * customers.size() > all)
                result.add(Map.of("Customer", customers.get(i).get("name"), "Total", totals[i]));
        return result;
    }
}
`,
    },
  ],
  'prep-database-customers-without-orders': [
    {
      id: 'nested-anti-join',
      label: 'Nested-loop anti join',
      goFile: 'nested-anti-join.go',
      go: `type Customer struct { ID int; Name string }
type Order struct { ID int; CustomerID int }
type Result struct { Customer string }

func customersWithoutOrders(customers []Customer, orders []Order) []Result {
    result := []Result{}
    for _, customer := range customers {
        found := false
        for _, order := range orders {
            if order.CustomerID == customer.ID { found = true; break }
        }
        if !found { result = append(result, Result{Customer: customer.Name}) }
    }
    return result
}
`,
      python: `def customers_without_orders(customers: list[dict], orders: list[dict]) -> list[dict]:
    return [
        {'Customer': customer['name']}
        for customer in customers
        if not any(order['customerId'] == customer['id'] for order in orders)
    ]
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> customersWithoutOrders(List<Map<String, Object>> customers, List<Map<String, Object>> orders) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> customer : customers) {
            int id = ((Number) customer.get("id")).intValue();
            boolean found = false;
            for (Map<String, Object> order : orders)
                if (((Number) order.get("customerId")).intValue() == id) { found = true; break; }
            if (!found) result.add(Map.of("Customer", customer.get("name")));
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-duplicate-active-emails': [
    {
      id: 'sort-and-count-runs',
      label: 'Sort active emails and count runs',
      goFile: 'sort-and-count-runs.go',
      go: `import "sort"

type User struct { ID int; Email string; IsActive bool }
type Result struct { Email string; Count int }

func duplicateActiveEmails(users []User) []Result {
    emails := []string{}
    for _, user := range users {
        if user.IsActive && user.Email != "" { emails = append(emails, user.Email) }
    }
    sort.Strings(emails)
    result := []Result{}
    for start := 0; start < len(emails); {
        end := start + 1
        for end < len(emails) && emails[end] == emails[start] { end++ }
        if end-start >= 2 { result = append(result, Result{Email: emails[start], Count: end-start}) }
        start = end
    }
    return result
}
`,
      python: `def duplicate_active_emails(users: list[dict]) -> list[dict]:
    emails = sorted(user['email'] for user in users if user['isActive'] and user['email'])
    result = []
    start = 0
    while start < len(emails):
        end = start + 1
        while end < len(emails) and emails[end] == emails[start]:
            end += 1
        if end - start >= 2:
            result.append({'Email': emails[start], 'Count': end - start})
        start = end
    return result
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> duplicateActiveEmails(List<Map<String, Object>> users) {
        List<String> emails = new ArrayList<>();
        for (Map<String, Object> user : users) {
            String email = (String) user.get("email");
            if (Boolean.TRUE.equals(user.get("isActive")) && email != null && !email.isEmpty())
                emails.add(email);
        }
        Collections.sort(emails);
        List<Map<String, Object>> result = new ArrayList<>();
        for (int start = 0; start < emails.size();) {
            int end = start + 1;
            while (end < emails.size() && emails.get(end).equals(emails.get(start))) end++;
            if (end - start >= 2) result.add(Map.of("Email", emails.get(start), "Count", end - start));
            start = end;
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-employee-department-roster': [
    {
      id: 'nested-key-join',
      label: 'Nested-loop key join',
      goFile: 'nested-key-join.go',
      go: `type Employee struct { ID int; Name string; DepartmentID int }
type Department struct { ID int; Name string }
type Result struct { Employee string; Department string }

func employeeDepartmentRoster(employees []Employee, departments []Department) []Result {
    result := []Result{}
    for _, employee := range employees {
        for _, department := range departments {
            if employee.DepartmentID == department.ID {
                result = append(result, Result{Employee: employee.Name, Department: department.Name})
                break
            }
        }
    }
    return result
}
`,
      python: `def employee_department_roster(employees: list[dict], departments: list[dict]) -> list[dict]:
    return [
        {'Employee': employee['name'], 'Department': department['name']}
        for employee in employees for department in departments
        if employee['departmentId'] == department['id']
    ]
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> employeeDepartmentRoster(List<Map<String, Object>> employees, List<Map<String, Object>> departments) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> employee : employees)
            for (Map<String, Object> department : departments)
                if (((Number) employee.get("departmentId")).intValue() == ((Number) department.get("id")).intValue()) {
                    result.add(Map.of("Employee", employee.get("name"), "Department", department.get("name")));
                    break;
                }
        return result;
    }
}
`,
    },
  ],
  'prep-database-latest-order-per-customer': [
    {
      id: 'sort-and-take-first',
      label: 'Sort by customer and newest order',
      goFile: 'sort-and-take-first.go',
      go: `import "sort"

type Order struct { ID int; CustomerID int; PlacedAt string }
type Result struct { CustomerId int; OrderId int; PlacedAt string }

func latestOrderPerCustomer(orders []Order) []Result {
    sorted := append([]Order(nil), orders...)
    sort.Slice(sorted, func(i, j int) bool {
        a, b := sorted[i], sorted[j]
        if a.CustomerID != b.CustomerID { return a.CustomerID < b.CustomerID }
        if a.PlacedAt != b.PlacedAt { return a.PlacedAt > b.PlacedAt }
        return a.ID > b.ID
    })
    result := []Result{}
    for i, order := range sorted {
        if i == 0 || sorted[i-1].CustomerID != order.CustomerID {
            result = append(result, Result{CustomerId: order.CustomerID, OrderId: order.ID, PlacedAt: order.PlacedAt})
        }
    }
    return result
}
`,
      python: `def latest_order_per_customer(orders: list[dict]) -> list[dict]:
    sorted_orders = sorted(orders, key=lambda order: (
        order['customerId'], -int(order['placedAt'].replace('-', '')), -order['id']))
    result = []
    for index, order in enumerate(sorted_orders):
        if index == 0 or sorted_orders[index - 1]['customerId'] != order['customerId']:
            result.append({'CustomerId': order['customerId'],
                           'OrderId': order['id'], 'PlacedAt': order['placedAt']})
    return result
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> latestOrderPerCustomer(List<Map<String, Object>> orders) {
        List<Map<String, Object>> sorted = new ArrayList<>(orders);
        sorted.sort((a, b) -> {
            int byCustomer = Integer.compare(((Number) a.get("customerId")).intValue(), ((Number) b.get("customerId")).intValue());
            if (byCustomer != 0) return byCustomer;
            int byDate = ((String) b.get("placedAt")).compareTo((String) a.get("placedAt"));
            if (byDate != 0) return byDate;
            return Integer.compare(((Number) b.get("id")).intValue(), ((Number) a.get("id")).intValue());
        });
        List<Map<String, Object>> result = new ArrayList<>();
        Integer previousCustomer = null;
        for (Map<String, Object> order : sorted) {
            int customerId = ((Number) order.get("customerId")).intValue();
            if (previousCustomer == null || previousCustomer != customerId)
                result.add(Map.of("CustomerId", customerId, "OrderId", order.get("id"), "PlacedAt", order.get("placedAt")));
            previousCustomer = customerId;
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-managers-with-two-reports': [
    {
      id: 'scan-direct-reports',
      label: 'Scan direct reports per manager',
      goFile: 'scan-direct-reports.go',
      go: `type Employee struct { ID int; Name string; ManagerID int }
type Result struct { Manager string; ReportCount int }

func managersWithTwoReports(employees []Employee) []Result {
    result := []Result{}
    for _, manager := range employees {
        count := 0
        for _, report := range employees {
            if report.ManagerID == manager.ID { count++ }
        }
        if count >= 2 { result = append(result, Result{Manager: manager.Name, ReportCount: count}) }
    }
    return result
}
`,
      python: `def managers_with_two_reports(employees: list[dict]) -> list[dict]:
    result = []
    for manager in employees:
        count = sum(report['managerId'] == manager['id'] for report in employees)
        if count >= 2:
            result.append({'Manager': manager['name'], 'ReportCount': count})
    return result
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> managersWithTwoReports(List<Map<String, Object>> employees) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> manager : employees) {
            int id = ((Number) manager.get("id")).intValue();
            int count = 0;
            for (Map<String, Object> report : employees)
                if (((Number) report.get("managerId")).intValue() == id) count++;
            if (count >= 2) result.add(Map.of("Manager", manager.get("name"), "ReportCount", count));
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-monthly-payment-totals': [
    {
      id: 'sort-and-reduce-month-runs',
      label: 'Sort payments and reduce month runs',
      goFile: 'sort-and-reduce-month-runs.go',
      go: `import "sort"

type Payment struct { ID int; Month string; Status string; Amount int }
type Result struct { Month string; PaidTotal int; RefundedTotal int }

func monthlyPaymentTotals(payments []Payment) []Result {
    sorted := append([]Payment(nil), payments...)
    sort.Slice(sorted, func(i, j int) bool { return sorted[i].Month < sorted[j].Month })
    result := []Result{}
    for start := 0; start < len(sorted); {
        row := Result{Month: sorted[start].Month}
        end := start
        for end < len(sorted) && sorted[end].Month == row.Month {
            if sorted[end].Status == "paid" { row.PaidTotal += sorted[end].Amount }
            if sorted[end].Status == "refunded" { row.RefundedTotal += sorted[end].Amount }
            end++
        }
        result = append(result, row)
        start = end
    }
    return result
}
`,
      python: `def monthly_payment_totals(payments: list[dict]) -> list[dict]:
    result = []
    for payment in sorted(payments, key=lambda row: row['month']):
        if not result or result[-1]['Month'] != payment['month']:
            result.append({'Month': payment['month'], 'PaidTotal': 0, 'RefundedTotal': 0})
        if payment['status'] == 'paid':
            result[-1]['PaidTotal'] += payment['amount']
        elif payment['status'] == 'refunded':
            result[-1]['RefundedTotal'] += payment['amount']
    return result
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> monthlyPaymentTotals(List<Map<String, Object>> payments) {
        List<Map<String, Object>> sorted = new ArrayList<>(payments);
        sorted.sort(Comparator.comparing(row -> (String) row.get("month")));
        List<Map<String, Object>> result = new ArrayList<>();
        for (int start = 0; start < sorted.size();) {
            String month = (String) sorted.get(start).get("month");
            int paid = 0, refunded = 0, end = start;
            while (end < sorted.size() && month.equals(sorted.get(end).get("month"))) {
                Map<String, Object> payment = sorted.get(end++);
                if ("paid".equals(payment.get("status"))) paid += ((Number) payment.get("amount")).intValue();
                if ("refunded".equals(payment.get("status"))) refunded += ((Number) payment.get("amount")).intValue();
            }
            result.add(Map.of("Month", month, "PaidTotal", paid, "RefundedTotal", refunded));
            start = end;
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-reporting-hierarchy-depth': [
    {
      id: 'follow-parent-chains',
      label: 'Follow each employee’s parent chain',
      goFile: 'follow-parent-chains.go',
      go: `type Employee struct { ID int; Name string; ManagerID int }
type Result struct { Employee string; Depth int }

func reportingHierarchyDepth(employees []Employee) []Result {
    byID := make(map[int]Employee, len(employees))
    for _, employee := range employees { byID[employee.ID] = employee }
    result := []Result{}
    for _, employee := range employees {
        depth, current, reachable := 0, employee, true
        for current.ManagerID != 0 {
            parent, ok := byID[current.ManagerID]
            if !ok { reachable = false; break }
            depth++
            current = parent
        }
        if reachable { result = append(result, Result{Employee: employee.Name, Depth: depth}) }
    }
    return result
}
`,
      python: `def reporting_hierarchy_depth(employees: list[dict]) -> list[dict]:
    by_id = {employee['id']: employee for employee in employees}
    result = []
    for employee in employees:
        current, depth = employee, 0
        while current['managerId'] != 0 and current['managerId'] in by_id:
            current = by_id[current['managerId']]
            depth += 1
        if current['managerId'] == 0:
            result.append({'Employee': employee['name'], 'Depth': depth})
    return result
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> reportingHierarchyDepth(List<Map<String, Object>> employees) {
        Map<Integer, Map<String, Object>> byId = new HashMap<>();
        for (Map<String, Object> employee : employees)
            byId.put(((Number) employee.get("id")).intValue(), employee);
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> employee : employees) {
            Map<String, Object> current = employee;
            int depth = 0;
            while (((Number) current.get("managerId")).intValue() != 0) {
                current = byId.get(((Number) current.get("managerId")).intValue());
                if (current == null) break;
                depth++;
            }
            if (current != null && ((Number) current.get("managerId")).intValue() == 0)
                result.add(Map.of("Employee", employee.get("name"), "Depth", depth));
        }
        return result;
    }
}
`,
    },
  ],
  'prep-database-second-highest-distinct-salary': [
    {
      id: 'sort-distinct-salaries',
      label: 'Sort distinct salaries descending',
      goFile: 'sort-distinct-salaries.go',
      go: `import "sort"

type Employee struct { ID int; Salary int }
type Result struct { Salary int }

func secondHighestDistinctSalary(employees []Employee) []Result {
    seen := make(map[int]struct{})
    for _, employee := range employees { seen[employee.Salary] = struct{}{} }
    salaries := make([]int, 0, len(seen))
    for salary := range seen { salaries = append(salaries, salary) }
    sort.Sort(sort.Reverse(sort.IntSlice(salaries)))
    if len(salaries) < 2 { return []Result{} }
    return []Result{{Salary: salaries[1]}}
}
`,
      python: `def second_highest_distinct_salary(employees: list[dict]) -> list[dict]:
    salaries = sorted({employee['salary'] for employee in employees}, reverse=True)
    return [{'Salary': salaries[1]}] if len(salaries) >= 2 else []
`,
      java: `import java.util.*;
class Solution {
    List<Map<String, Object>> secondHighestDistinctSalary(List<Map<String, Object>> employees) {
        TreeSet<Integer> salaries = new TreeSet<>(Comparator.reverseOrder());
        for (Map<String, Object> employee : employees)
            salaries.add(((Number) employee.get("salary")).intValue());
        if (salaries.size() < 2) return List.of();
        Iterator<Integer> values = salaries.iterator();
        values.next();
        return List.of(Map.of("Salary", values.next()));
    }
}
`,
    },
  ],
};
