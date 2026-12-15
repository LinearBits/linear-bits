import type { RequiredLanguagePorts } from './coreCompletion';

const port = (python: string, java: string): RequiredLanguagePorts => ({
  python: python.trim(),
  java: java.trim(),
});

export const DATABASE_INTERVIEW_PORTS: Record<string, RequiredLanguagePorts> = {
  'prep-database-employee-department-roster': port(
    String.raw`
def employee_department_roster(employees: list[dict], departments: list[dict]) -> list[dict]:
    names = {row['id']: row['name'] for row in departments}
    return [{'Employee': row['name'], 'Department': names[row['departmentId']]}
            for row in employees if row['departmentId'] in names]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> employeeDepartmentRoster(List<Map<String, Object>> employees, List<Map<String, Object>> departments) {
        Map<Integer, String> names = new HashMap<>();
        for (Map<String, Object> d : departments) names.put(((Number)d.get("id")).intValue(), (String)d.get("name"));
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> e : employees) {
            String name = names.get(((Number)e.get("departmentId")).intValue());
            if (name != null) result.add(Map.of("Employee", e.get("name"), "Department", name));
        }
        return result;
    }
}
`,
  ),
  'prep-database-customer-order-counts': port(
    String.raw`
def customer_order_counts(customers: list[dict], orders: list[dict]) -> list[dict]:
    counts = {}
    for order in orders:
        key = order['customerId']
        counts[key] = counts.get(key, 0) + 1
    return [{'Customer': customer['name'], 'OrderCount': counts.get(customer['id'], 0)}
            for customer in customers]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> customerOrderCounts(List<Map<String, Object>> customers, List<Map<String, Object>> orders) {
        Map<Integer, Integer> counts = new HashMap<>();
        for (Map<String, Object> order : orders) {
            int id = ((Number)order.get("customerId")).intValue();
            counts.put(id, counts.getOrDefault(id, 0) + 1);
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> customer : customers) {
            int id = ((Number)customer.get("id")).intValue();
            result.add(Map.of("Customer", customer.get("name"), "OrderCount", counts.getOrDefault(id, 0)));
        }
        return result;
    }
}
`,
  ),
  'prep-database-customers-without-orders': port(
    String.raw`
def customers_without_orders(customers: list[dict], orders: list[dict]) -> list[dict]:
    ordered = {order['customerId'] for order in orders}
    return [{'Customer': customer['name']} for customer in customers
            if customer['id'] not in ordered]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> customersWithoutOrders(List<Map<String, Object>> customers, List<Map<String, Object>> orders) {
        Set<Integer> ordered = new HashSet<>();
        for (Map<String, Object> order : orders) ordered.add(((Number)order.get("customerId")).intValue());
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> customer : customers) {
            int id = ((Number)customer.get("id")).intValue();
            if (!ordered.contains(id)) result.add(Map.of("Customer", customer.get("name")));
        }
        return result;
    }
}
`,
  ),
  'prep-database-managers-with-two-reports': port(
    String.raw`
def managers_with_two_reports(employees: list[dict]) -> list[dict]:
    counts = {}
    for employee in employees:
        manager_id = employee['managerId']
        if manager_id != 0:
            counts[manager_id] = counts.get(manager_id, 0) + 1
    return [{'Manager': employee['name'], 'ReportCount': counts[employee['id']]}
            for employee in employees if counts.get(employee['id'], 0) >= 2]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> managersWithTwoReports(List<Map<String, Object>> employees) {
        Map<Integer, Integer> counts = new HashMap<>();
        for (Map<String, Object> employee : employees) {
            int managerId = ((Number)employee.get("managerId")).intValue();
            if (managerId != 0) counts.put(managerId, counts.getOrDefault(managerId, 0) + 1);
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> employee : employees) {
            int id = ((Number)employee.get("id")).intValue();
            if (counts.getOrDefault(id, 0) >= 2)
                result.add(Map.of("Manager", employee.get("name"), "ReportCount", counts.get(id)));
        }
        return result;
    }
}
`,
  ),
  'prep-database-duplicate-active-emails': port(
    String.raw`
def duplicate_active_emails(users: list[dict]) -> list[dict]:
    counts = {}
    for user in users:
        email = user['email']
        if user['isActive'] and email:
            counts[email] = counts.get(email, 0) + 1
    return [{'Email': email, 'Count': count} for email, count in counts.items() if count >= 2]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> duplicateActiveEmails(List<Map<String, Object>> users) {
        Map<String, Integer> counts = new HashMap<>();
        for (Map<String, Object> user : users) {
            String email = (String)user.get("email");
            if (Boolean.TRUE.equals(user.get("isActive")) && !email.isEmpty())
                counts.put(email, counts.getOrDefault(email, 0) + 1);
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<String, Integer> item : counts.entrySet())
            if (item.getValue() >= 2) result.add(Map.of("Email", item.getKey(), "Count", item.getValue()));
        return result;
    }
}
`,
  ),
  'prep-database-second-highest-distinct-salary': port(
    String.raw`
def second_highest_distinct_salary(employees: list[dict]) -> list[dict]:
    if not employees:
        return []
    highest = max(employee['salary'] for employee in employees)
    second = None
    for employee in employees:
        salary = employee['salary']
        if salary < highest and (second is None or salary > second):
            second = salary
    return [{'Salary': second}] if second is not None else []
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> secondHighestDistinctSalary(List<Map<String, Object>> employees) {
        Integer highest = null, second = null;
        for (Map<String, Object> employee : employees) {
            int salary = ((Number)employee.get("salary")).intValue();
            if (highest == null || salary > highest) { second = highest; highest = salary; }
            else if (salary < highest && (second == null || salary > second)) second = salary;
        }
        return second == null ? List.of() : List.of(Map.of("Salary", second));
    }
}
`,
  ),
  'prep-database-latest-order-per-customer': port(
    String.raw`
def latest_order_per_customer(orders: list[dict]) -> list[dict]:
    latest = {}
    for order in orders:
        key = order['customerId']
        old = latest.get(key)
        if old is None or (order['placedAt'], order['id']) > (old['placedAt'], old['id']):
            latest[key] = order
    return [{'CustomerId': key, 'OrderId': order['id'], 'PlacedAt': order['placedAt']}
            for key, order in latest.items()]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> latestOrderPerCustomer(List<Map<String, Object>> orders) {
        Map<Integer, Map<String, Object>> latest = new HashMap<>();
        for (Map<String, Object> order : orders) {
            int id = ((Number)order.get("customerId")).intValue();
            Map<String, Object> old = latest.get(id);
            int dateOrder = old == null ? 1 : ((String)order.get("placedAt")).compareTo((String)old.get("placedAt"));
            if (old == null || dateOrder > 0 ||
                (dateOrder == 0 && ((Number)order.get("id")).intValue() > ((Number)old.get("id")).intValue()))
                latest.put(id, order);
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<Integer, Map<String, Object>> item : latest.entrySet()) {
            Map<String, Object> order = item.getValue();
            result.add(Map.of("CustomerId", item.getKey(), "OrderId", order.get("id"), "PlacedAt", order.get("placedAt")));
        }
        return result;
    }
}
`,
  ),
  'prep-database-monthly-payment-totals': port(
    String.raw`
def monthly_payment_totals(payments: list[dict]) -> list[dict]:
    totals = {}
    for payment in payments:
        row = totals.setdefault(payment['month'], {'Month': payment['month'], 'PaidTotal': 0, 'RefundedTotal': 0})
        if payment['status'] == 'paid':
            row['PaidTotal'] += payment['amount']
        elif payment['status'] == 'refunded':
            row['RefundedTotal'] += payment['amount']
    return list(totals.values())
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> monthlyPaymentTotals(List<Map<String, Object>> payments) {
        Map<String, int[]> totals = new LinkedHashMap<>();
        for (Map<String, Object> payment : payments) {
            String month = (String)payment.get("month");
            int[] row = totals.computeIfAbsent(month, ignored -> new int[2]);
            int amount = ((Number)payment.get("amount")).intValue();
            if ("paid".equals(payment.get("status"))) row[0] += amount;
            else if ("refunded".equals(payment.get("status"))) row[1] += amount;
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map.Entry<String, int[]> item : totals.entrySet())
            result.add(Map.of("Month", item.getKey(), "PaidTotal", item.getValue()[0], "RefundedTotal", item.getValue()[1]));
        return result;
    }
}
`,
  ),
  'prep-database-customers-above-average-spend': port(
    String.raw`
def customers_above_average_spend(customers: list[dict], orders: list[dict]) -> list[dict]:
    if not customers:
        return []
    totals = {}
    for order in orders:
        key = order['customerId']
        totals[key] = totals.get(key, 0) + order['amount']
    all_spend = sum(totals.get(customer['id'], 0) for customer in customers)
    average = all_spend / len(customers)
    return [{'Customer': customer['name'], 'Total': totals.get(customer['id'], 0)}
            for customer in customers if totals.get(customer['id'], 0) > average]
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> customersAboveAverageSpend(List<Map<String, Object>> customers, List<Map<String, Object>> orders) {
        if (customers.isEmpty()) return List.of();
        Map<Integer, Integer> totals = new HashMap<>();
        for (Map<String, Object> order : orders) {
            int id = ((Number)order.get("customerId")).intValue();
            totals.put(id, totals.getOrDefault(id, 0) + ((Number)order.get("amount")).intValue());
        }
        long all = 0;
        for (Map<String, Object> customer : customers) all += totals.getOrDefault(((Number)customer.get("id")).intValue(), 0);
        double average = (double)all / customers.size();
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> customer : customers) {
            int total = totals.getOrDefault(((Number)customer.get("id")).intValue(), 0);
            if (total > average) result.add(Map.of("Customer", customer.get("name"), "Total", total));
        }
        return result;
    }
}
`,
  ),
  'prep-database-reporting-hierarchy-depth': port(
    String.raw`
from collections import deque

def reporting_hierarchy_depth(employees: list[dict]) -> list[dict]:
    children = {}
    queue = deque()
    for employee in employees:
        if employee['managerId'] == 0:
            queue.append((employee, 0))
        else:
            children.setdefault(employee['managerId'], []).append(employee)
    result = []
    while queue:
        employee, depth = queue.popleft()
        result.append({'Employee': employee['name'], 'Depth': depth})
        for child in children.get(employee['id'], []):
            queue.append((child, depth + 1))
    return result
`,
    String.raw`
import java.util.*;
class Solution {
    List<Map<String, Object>> reportingHierarchyDepth(List<Map<String, Object>> employees) {
        Map<Integer, List<Map<String, Object>>> children = new HashMap<>();
        Deque<Map<String, Object>> queue = new ArrayDeque<>();
        Deque<Integer> depths = new ArrayDeque<>();
        for (Map<String, Object> employee : employees) {
            int managerId = ((Number)employee.get("managerId")).intValue();
            if (managerId == 0) { queue.add(employee); depths.add(0); }
            else children.computeIfAbsent(managerId, ignored -> new ArrayList<>()).add(employee);
        }
        List<Map<String, Object>> result = new ArrayList<>();
        while (!queue.isEmpty()) {
            Map<String, Object> employee = queue.remove();
            int depth = depths.remove();
            result.add(Map.of("Employee", employee.get("name"), "Depth", depth));
            for (Map<String, Object> child : children.getOrDefault(((Number)employee.get("id")).intValue(), List.of())) {
                queue.add(child); depths.add(depth + 1);
            }
        }
        return result;
    }
}
`,
  ),
};
