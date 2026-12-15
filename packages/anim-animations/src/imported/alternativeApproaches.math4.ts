import type { AlternativeApproach } from './alternativeApproaches';

export const MATH_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-database-department-top-three-salaries': [
    {
      id: 'bounded-salary-leaderboard',
      label: 'Bounded salary leaderboard',
      goFile: 'bounded-salary-leaderboard.go',
      go: `package main

import "sort"

type Employee struct {
	ID           int
	Name         string
	Salary       int
	DepartmentID int
}

type Department struct {
	ID   int
	Name string
}

type Result struct {
	Department string
	Employee   string
	Salary     int
}

func auditHighEarners(employees []Employee, departments []Department) []Result {
	departmentNames := make(map[int]string, len(departments))
	for _, department := range departments {
		departmentNames[department.ID] = department.Name
	}
	groups := make(map[int][]Employee)
	leaders := make(map[int][]int)
	for _, employee := range employees {
		if _, exists := departmentNames[employee.DepartmentID]; !exists {
			continue
		}
		groups[employee.DepartmentID] = append(groups[employee.DepartmentID], employee)
		leaders[employee.DepartmentID] = insertSalary(leaders[employee.DepartmentID], employee.Salary)
	}
	departmentIDs := make([]int, 0, len(groups))
	for departmentID := range groups {
		departmentIDs = append(departmentIDs, departmentID)
	}
	sort.Ints(departmentIDs)
	results := make([]Result, 0)
	for _, departmentID := range departmentIDs {
		departmentResults := make([]Result, 0)
		for _, employee := range groups[departmentID] {
			if containsSalary(leaders[departmentID], employee.Salary) {
				departmentResults = append(departmentResults, Result{
					Department: departmentNames[departmentID],
					Employee:   employee.Name,
					Salary:     employee.Salary,
				})
			}
		}
		sort.Slice(departmentResults, func(left, right int) bool {
			if departmentResults[left].Salary != departmentResults[right].Salary {
				return departmentResults[left].Salary > departmentResults[right].Salary
			}
			return departmentResults[left].Employee < departmentResults[right].Employee
		})
		results = append(results, departmentResults...)
	}
	return results
}

func insertSalary(leaders []int, salary int) []int {
	for _, current := range leaders {
		if current == salary {
			return leaders
		}
	}
	position := len(leaders)
	for index, current := range leaders {
		if salary > current {
			position = index
			break
		}
	}
	leaders = append(leaders, 0)
	copy(leaders[position+1:], leaders[position:])
	leaders[position] = salary
	if len(leaders) > 3 {
		return leaders[:3]
	}
	return leaders
}

func containsSalary(leaders []int, salary int) bool {
	for _, current := range leaders {
		if current == salary {
			return true
		}
	}
	return false
}`,
      python: `from dataclasses import dataclass

@dataclass
class Employee:
    id: int
    name: str
    salary: int
    department_id: int

def audit_high_earners(employees: list[Employee], departments) -> list[dict]:
    names = {}
    for department in departments:
        if isinstance(department, dict):
            names[department["id"]] = department["name"]
        else:
            names[department.id] = department.name
    groups: dict[int, list[Employee]] = {}
    leaders: dict[int, list[int]] = {}
    for employee in employees:
        if employee.department_id not in names:
            continue
        groups.setdefault(employee.department_id, []).append(employee)
        top = leaders.setdefault(employee.department_id, [])
        if employee.salary not in top:
            top.append(employee.salary)
            top.sort(reverse=True)
            del top[3:]
    result = []
    for department_id, group in groups.items():
        top = set(leaders[department_id])
        result.extend(
            {
                "Department": names[department_id],
                "Employee": employee.name,
                "Salary": employee.salary,
            }
            for employee in group
            if employee.salary in top
        )
    return sorted(
        result,
        key=lambda row: (row["Department"], -row["Salary"], row["Employee"]),
    )`,
      java: `import java.util.*;

class Solution {
    static class Employee {
        final int id, salary, departmentId;
        final String name;
        Employee(int id, String name, int salary, int departmentId) {
            this.id = id; this.name = name; this.salary = salary; this.departmentId = departmentId;
        }
    }
    static class Result {
        final String department, employee;
        final int salary;
        Result(String department, String employee, int salary) {
            this.department = department; this.employee = employee; this.salary = salary;
        }
    }
    List<Result> auditHighEarners(List<Employee> employees, Map<Integer, String> departments) {
        Map<Integer, List<Employee>> groups = new HashMap<>();
        Map<Integer, List<Integer>> leaders = new HashMap<>();
        for (Employee employee : employees) {
            if (!departments.containsKey(employee.departmentId)) {
                continue;
            }
            groups.computeIfAbsent(employee.departmentId, ignored -> new ArrayList<>()).add(employee);
            List<Integer> top = leaders.computeIfAbsent(employee.departmentId, ignored -> new ArrayList<>());
            if (!top.contains(employee.salary)) {
                top.add(employee.salary);
                top.sort(Comparator.reverseOrder());
                if (top.size() > 3) {
                    top.remove(top.size() - 1);
                }
            }
        }
        List<Result> result = new ArrayList<>();
        for (Map.Entry<Integer, List<Employee>> entry : groups.entrySet()) {
            List<Integer> top = leaders.get(entry.getKey());
            for (Employee employee : entry.getValue()) {
                if (top.contains(employee.salary)) {
                    result.add(new Result(
                        departments.get(entry.getKey()),
                        employee.name,
                        employee.salary
                    ));
                }
            }
        }
        result.sort(Comparator.comparing((Result row) -> row.department)
            .thenComparing((Result row) -> row.salary, Comparator.reverseOrder())
            .thenComparing(row -> row.employee));
        return result;
    }
}`,
    },
  ],
  'prep-math-minimum-cost-to-set-cooking-time': [
    {
      id: 'full-keypad-encoding-enumeration',
      label: 'Full keypad encoding enumeration',
      goFile: 'full-keypad-encoding-enumeration.go',
      go: `package main

func minCostSetTime(startAt int, moveCost int, pushCost int, targetSeconds int) int {
	best := 1 << 30
	for code := 0; code <= 9999; code++ {
		minutes, seconds := code/100, code%100
		if minutes*60+seconds != targetSeconds {
			continue
		}
		cost := encodedTimeCost(code, startAt, moveCost, pushCost)
		if cost < best {
			best = cost
		}
	}
	return best
}

func encodedTimeCost(code int, startAt int, moveCost int, pushCost int) int {
	digits := [4]int{code / 1000, code / 100 % 10, code / 10 % 10, code % 10}
	first := 0
	for first < len(digits)-1 && digits[first] == 0 {
		first++
	}
	cost, position := 0, startAt
	for _, digit := range digits[first:] {
		if digit != position {
			cost += moveCost
			position = digit
		}
		cost += pushCost
	}
	return cost
}`,
      python: `def minCostSetTime(startAt, moveCost, pushCost, targetSeconds):
    best = 1 << 30
    for code in range(10_000):
        minutes, seconds = divmod(code, 100)
        if minutes * 60 + seconds != targetSeconds:
            continue
        best = min(best, _encoded_time_cost(code, startAt, moveCost, pushCost))
    return best

def _encoded_time_cost(code, start_at, move_cost, push_cost):
    digits = [code // 1000, code // 100 % 10, code // 10 % 10, code % 10]
    first = 0
    while first < len(digits) - 1 and digits[first] == 0:
        first += 1
    cost = 0
    position = start_at
    for digit in digits[first:]:
        if digit != position:
            cost += move_cost
            position = digit
        cost += push_cost
    return cost`,
      java: `class Solution {
    public long minCostSetTime(long startAt, long moveCost, long pushCost, long targetSeconds) {
        long best = Long.MAX_VALUE;
        for (long code = 0; code <= 9999; code++) {
            long minutes = code / 100;
            long seconds = code % 100;
            if (minutes * 60 + seconds != targetSeconds) {
                continue;
            }
            best = Math.min(best, encodedTimeCost(code, startAt, moveCost, pushCost));
        }
        return best;
    }

    private long encodedTimeCost(long code, long startAt, long moveCost, long pushCost) {
        long[] digits = {code / 1000, code / 100 % 10, code / 10 % 10, code % 10};
        int first = 0;
        while (first < digits.length - 1 && digits[first] == 0) {
            first++;
        }
        long cost = 0;
        long position = startAt;
        for (int index = first; index < digits.length; index++) {
            if (digits[index] != position) {
                cost += moveCost;
                position = digits[index];
            }
            cost += pushCost;
        }
        return cost;
    }
}`,
    },
  ],
  'prep-math-multiply-string-numbers': [
    {
      id: 'base-ten-thousand-chunks',
      label: 'Base-10,000 chunks',
      goFile: 'base-ten-thousand-chunks.go',
      go: `package main

import (
	"strconv"
	"strings"
)

const decimalChunkBase = 10000

func multiplyStringNumbers(num1 string, num2 string) string {
	left := decimalChunks(num1)
	right := decimalChunks(num2)
	product := make([]int, len(left)+len(right))
	for leftIndex, leftChunk := range left {
		for rightIndex, rightChunk := range right {
			product[leftIndex+rightIndex] += leftChunk * rightChunk
		}
	}
	for index := 0; index < len(product)-1; index++ {
		product[index+1] += product[index] / decimalChunkBase
		product[index] %= decimalChunkBase
	}
	highest := len(product) - 1
	for highest > 0 && product[highest] == 0 {
		highest--
	}
	var output strings.Builder
	output.WriteString(strconv.Itoa(product[highest]))
	for index := highest - 1; index >= 0; index-- {
		chunk := strconv.Itoa(product[index])
		for padding := len(chunk); padding < 4; padding++ {
			output.WriteByte('0')
		}
		output.WriteString(chunk)
	}
	return output.String()
}

func decimalChunks(number string) []int {
	if number == "" {
		return []int{0}
	}
	chunks := make([]int, 0, (len(number)+3)/4)
	for end := len(number); end > 0; {
		start := end - 4
		if start < 0 {
			start = 0
		}
		chunk, _ := strconv.Atoi(number[start:end])
		chunks = append(chunks, chunk)
		end = start
	}
	return chunks
}`,
      python: `def multiply_string_numbers(num1: str, num2: str) -> str:
    left = _decimal_chunks(num1)
    right = _decimal_chunks(num2)
    base = 10_000
    product = [0] * (len(left) + len(right))
    for left_index, left_chunk in enumerate(left):
        for right_index, right_chunk in enumerate(right):
            product[left_index + right_index] += left_chunk * right_chunk
    for index in range(len(product) - 1):
        product[index + 1] += product[index] // base
        product[index] %= base
    while len(product) > 1 and product[-1] == 0:
        product.pop()
    return str(product[-1]) + "".join(str(chunk).zfill(4) for chunk in reversed(product[:-1]))

def _decimal_chunks(number: str) -> list[int]:
    if not number:
        return [0]
    return [int(number[max(0, end - 4) : end]) for end in range(len(number), 0, -4)]`,
      java: `class Solution {
    private static final long DECIMAL_CHUNK_BASE = 10_000L;
    String multiplyStringNumbers(String num1, String num2) {
        int[] left = decimalChunks(num1);
        int[] right = decimalChunks(num2);
        long[] product = new long[left.length + right.length];
        for (int leftIndex = 0; leftIndex < left.length; leftIndex++) {
            for (int rightIndex = 0; rightIndex < right.length; rightIndex++) {
                product[leftIndex + rightIndex] += (long) left[leftIndex] * right[rightIndex];
            }
        }
        for (int index = 0; index < product.length - 1; index++) {
            product[index + 1] += product[index] / DECIMAL_CHUNK_BASE;
            product[index] %= DECIMAL_CHUNK_BASE;
        }
        int highest = product.length - 1;
        while (highest > 0 && product[highest] == 0) {
            highest--;
        }
        StringBuilder output = new StringBuilder(Long.toString(product[highest]));
        for (int index = highest - 1; index >= 0; index--) {
            String chunk = Long.toString(product[index]);
            for (int padding = chunk.length(); padding < 4; padding++) {
                output.append('0');
            }
            output.append(chunk);
        }
        return output.toString();
    }

    private int[] decimalChunks(String number) {
        if (number.isEmpty()) {
            return new int[]{0};
        }
        int[] chunks = new int[(number.length() + 3) / 4];
        int chunkIndex = 0;
        for (int end = number.length(); end > 0;) {
            int start = Math.max(0, end - 4);
            chunks[chunkIndex++] = Integer.parseInt(number.substring(start, end));
            end = start;
        }
        return chunks;
    }
}`,
    },
  ],
  'prep-math-multiply-strings': [
    {
      id: 'shifted-partial-product-addition',
      label: 'Shifted partial-product addition',
      goFile: 'shifted-partial-product-addition.go',
      go: `package main

func multiply(num1 string, num2 string) string {
	if decimalIsZero(num1) || decimalIsZero(num2) {
		return "0"
	}
	result := "0"
	zeros := ""
	for right := len(num2) - 1; right >= 0; right-- {
		digit := int(num2[right] - '0')
		carry := 0
		partial := make([]byte, 0, len(num1)+1)
		for left := len(num1) - 1; left >= 0; left-- {
			total := int(num1[left]-'0')*digit + carry
			partial = append(partial, byte('0'+total%10))
			carry = total / 10
		}
		if carry > 0 {
			partial = append(partial, byte('0'+carry))
		}
		for start, end := 0, len(partial)-1; start < end; start, end = start+1, end-1 {
			partial[start], partial[end] = partial[end], partial[start]
		}
		result = addDecimal(result, string(partial)+zeros)
		zeros += "0"
	}
	return result
}

func decimalIsZero(number string) bool {
	for index := range number {
		if number[index] != '0' {
			return false
		}
	}
	return true
}

func addDecimal(left string, right string) string {
	digits := make([]byte, 0, maxLength(left, right)+1)
	leftIndex, rightIndex, carry := len(left)-1, len(right)-1, 0
	for leftIndex >= 0 || rightIndex >= 0 || carry > 0 {
		total := carry
		if leftIndex >= 0 {
			total += int(left[leftIndex] - '0')
			leftIndex--
		}
		if rightIndex >= 0 {
			total += int(right[rightIndex] - '0')
			rightIndex--
		}
		digits = append(digits, byte('0'+total%10))
		carry = total / 10
	}
	for start, end := 0, len(digits)-1; start < end; start, end = start+1, end-1 {
		digits[start], digits[end] = digits[end], digits[start]
	}
	return string(digits)
}

func maxLength(left string, right string) int {
	if len(left) > len(right) {
		return len(left)
	}
	return len(right)
}`,
      python: `def multiply(num1: str, num2: str) -> str:
    if _decimal_is_zero(num1) or _decimal_is_zero(num2):
        return "0"
    result = "0"
    zeros = ""
    for right in range(len(num2) - 1, -1, -1):
        digit = ord(num2[right]) - ord("0")
        carry = 0
        partial = []
        for left in range(len(num1) - 1, -1, -1):
            total = (ord(num1[left]) - ord("0")) * digit + carry
            partial.append(str(total % 10))
            carry = total // 10
        if carry:
            partial.append(str(carry))
        result = _add_decimal("".join(reversed(partial)) + zeros, result)
        zeros += "0"
    return result

def _decimal_is_zero(number: str) -> bool:
    return all(digit == "0" for digit in number)

def _add_decimal(left: str, right: str) -> str:
    digits = []
    left_index = len(left) - 1
    right_index = len(right) - 1
    carry = 0
    while left_index >= 0 or right_index >= 0 or carry:
        total = carry
        if left_index >= 0:
            total += ord(left[left_index]) - ord("0")
            left_index -= 1
        if right_index >= 0:
            total += ord(right[right_index]) - ord("0")
            right_index -= 1
        digits.append(str(total % 10))
        carry = total // 10
    return "".join(reversed(digits))`,
      java: `class Solution {
    public String multiply(String num1, String num2) {
        if (decimalIsZero(num1) || decimalIsZero(num2)) {
            return "0";
        }
        String result = "0";
        String zeros = "";
        for (int right = num2.length() - 1; right >= 0; right--) {
            int digit = num2.charAt(right) - '0';
            int carry = 0;
            StringBuilder partial = new StringBuilder();
            for (int left = num1.length() - 1; left >= 0; left--) {
                int total = (num1.charAt(left) - '0') * digit + carry;
                partial.append((char) ('0' + total % 10));
                carry = total / 10;
            }
            if (carry > 0) {
                partial.append((char) ('0' + carry));
            }
            result = addDecimal(partial.reverse().append(zeros).toString(), result);
            zeros += "0";
        }
        return result;
    }

    private boolean decimalIsZero(String number) {
        for (int index = 0; index < number.length(); index++) {
            if (number.charAt(index) != '0') {
                return false;
            }
        }
        return true;
    }

    private String addDecimal(String left, String right) {
        StringBuilder digits = new StringBuilder();
        int leftIndex = left.length() - 1;
        int rightIndex = right.length() - 1;
        int carry = 0;
        while (leftIndex >= 0 || rightIndex >= 0 || carry > 0) {
            int total = carry;
            if (leftIndex >= 0) {
                total += left.charAt(leftIndex--) - '0';
            }
            if (rightIndex >= 0) {
                total += right.charAt(rightIndex--) - '0';
            }
            digits.append((char) ('0' + total % 10));
            carry = total / 10;
        }
        return digits.reverse().toString();
    }
}`,
    },
  ],
  'prep-math-random-number': [
    {
      id: 'seeded-linear-congruential-draw',
      label: 'Seeded linear-congruential draw',
      goFile: 'seeded-linear-congruential-draw.go',
      go: `package main

func randomNumber(minVal int, maxVal int, seed int64) int {
	if minVal > maxVal {
		minVal, maxVal = maxVal, minVal
	}
	span := uint64(maxVal-minVal) + 1
	offset := int(unbiasedRandomOffset(seed, span))
	return minVal + offset
}

func unbiasedRandomOffset(seed int64, span uint64) uint64 {
	state := uint64(seed)
	threshold := (uint64(0) - span) % span
	for {
		state = state*6364136223846793005 + 1442695040888963407
		if state >= threshold {
			return state % span
		}
	}
}`,
      python: `def random_number(min_val, max_val, seed):
    if min_val > max_val:
        min_val, max_val = max_val, min_val
    return min_val + _unbiased_random_offset(seed, max_val - min_val + 1)

def _unbiased_random_offset(seed, span):
    mask = (1 << 64) - 1
    threshold = (1 << 64) % span
    state = seed & mask
    while True:
        state = (state * 6364136223846793005 + 1442695040888963407) & mask
        if state >= threshold:
            return state % span`,
      java: `class Solution {
    static long randomNumber(long minVal, long maxVal, long seed) {
        if (minVal > maxVal) {
            long swap = minVal;
            minVal = maxVal;
            maxVal = swap;
        }
        long span = maxVal - minVal + 1;
        long offset = unbiasedRandomOffset(seed, span);
        return minVal + offset;
    }

    private static long unbiasedRandomOffset(long seed, long span) {
        long threshold = Long.remainderUnsigned(-span, span);
        long state = seed;
        do {
            state = state * 6364136223846793005L + 1442695040888963407L;
        } while (Long.compareUnsigned(state, threshold) < 0);
        return Long.remainderUnsigned(state, span);
    }
}`,
    },
  ],
  'prep-math-random-number-not-in-array': [
    {
      id: 'blacklist-remapping',
      label: 'Blacklist remapping',
      goFile: 'blacklist-remapping.go',
      go: `package main

func randomNumberNotInArray(maxVal int, blocked []int, seed int64) int {
	if maxVal < 0 {
		return -1
	}
	blockedSet := make(map[int]bool, len(blocked))
	for _, value := range blocked {
		if value >= 0 && value <= maxVal {
			blockedSet[value] = true
		}
	}
	available := maxVal + 1 - len(blockedSet)
	if available <= 0 {
		return -1
	}
	remap := make(map[int]int)
	nextFree := available
	for value := 0; value < available; value++ {
		if !blockedSet[value] {
			continue
		}
		for blockedSet[nextFree] {
			nextFree++
		}
		remap[value] = nextFree
		nextFree++
	}
	pick := int(unbiasedBlacklistOffset(seed, uint64(available)))
	if mapped, exists := remap[pick]; exists {
		return mapped
	}
	return pick
}

func unbiasedBlacklistOffset(seed int64, span uint64) uint64 {
	state := uint64(seed)
	threshold := (uint64(0) - span) % span
	for {
		state = state*6364136223846793005 + 1442695040888963407
		if state >= threshold {
			return state % span
		}
	}
}`,
      python: `def random_number_not_in_array(max_val: int, blocked: list[int], seed: int) -> int:
    if max_val < 0:
        return -1
    blocked_values = {value for value in blocked if 0 <= value <= max_val}
    available = max_val + 1 - len(blocked_values)
    if available <= 0:
        return -1
    remap = {}
    next_free = available
    for value in range(available):
        if value not in blocked_values:
            continue
        while next_free in blocked_values:
            next_free += 1
        remap[value] = next_free
        next_free += 1
    pick = _unbiased_blacklist_offset(seed, available)
    return remap.get(pick, pick)

def _unbiased_blacklist_offset(seed: int, span: int) -> int:
    mask = (1 << 64) - 1
    threshold = (1 << 64) % span
    state = seed & mask
    while True:
        state = (state * 6364136223846793005 + 1442695040888963407) & mask
        if state >= threshold:
            return state % span`,
      java: `import java.util.*;

class Solution {
    static int randomNumberNotInArray(int maxVal, int[] blocked, long seed) {
        if (maxVal < 0) {
            return -1;
        }
        Set<Integer> blockedValues = new HashSet<>();
        for (int value : blocked) {
            if (value >= 0 && value <= maxVal) {
                blockedValues.add(value);
            }
        }
        int available = maxVal + 1 - blockedValues.size();
        if (available <= 0) {
            return -1;
        }
        Map<Integer, Integer> remap = new HashMap<>();
        int nextFree = available;
        for (int value = 0; value < available; value++) {
            if (!blockedValues.contains(value)) {
                continue;
            }
            while (blockedValues.contains(nextFree)) {
                nextFree++;
            }
            remap.put(value, nextFree++);
        }
        int pick = (int) unbiasedBlacklistOffset(seed, available);
        return remap.getOrDefault(pick, pick);
    }

    private static long unbiasedBlacklistOffset(long seed, long span) {
        long threshold = Long.remainderUnsigned(-span, span);
        long state = seed;
        do {
            state = state * 6364136223846793005L + 1442695040888963407L;
        } while (Long.compareUnsigned(state, threshold) < 0);
        return Long.remainderUnsigned(state, span);
    }
}`,
    },
  ],
};
