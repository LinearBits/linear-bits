import type { AlternativeApproach } from './alternativeApproaches';

export const BACKTRACKING_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-26-subsets': [
    {
      id: 'binary-mask-enumeration',
      label: 'Binary-mask enumeration',
      goFile: 'binary-mask-enumeration.go',
      go: `func allSubsets(values []int) [][]int {
	total := 1 << len(values)
	subsets := make([][]int, 0, total)
	for mask := 0; mask < total; mask++ {
		subset := []int{}
		for index, value := range values {
			if mask&(1<<index) != 0 {
				subset = append(subset, value)
			}
		}
		subsets = append(subsets, subset)
	}
	return subsets
}
`,
      python: `def all_subsets(values):
    subsets = []
    for mask in range(1 << len(values)):
        subset = []
        for index, value in enumerate(values):
            if mask >> index & 1:
                subset.append(value)
        subsets.append(subset)
    return subsets
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public List<List<Integer>> allSubsets(int[] values) {
        List<List<Integer>> subsets = new ArrayList<>();
        int total = 1 << values.length;
        for (int mask = 0; mask < total; mask++) {
            List<Integer> subset = new ArrayList<>();
            for (int index = 0; index < values.length; index++) {
                if ((mask & (1 << index)) != 0) {
                    subset.add(values[index]);
                }
            }
            subsets.add(subset);
        }
        return subsets;
    }
}
`,
    },
  ],
  'imp-27-combinations': [
    {
      id: 'lexicographic-index-advance',
      label: 'Lexicographic index advance',
      goFile: 'lexicographic-index-advance.go',
      go: `func combinationNums(n int, k int) [][]int {
	if k < 0 || k > n {
		return [][]int{}
	}
	if k == 0 {
		return [][]int{{}}
	}
	combination := make([]int, k)
	for index := range combination {
		combination[index] = index + 1
	}
	combinations := [][]int{}
	for {
		combinations = append(combinations, append([]int(nil), combination...))
		pivot := k - 1
		for pivot >= 0 && combination[pivot] == n-k+pivot+1 {
			pivot--
		}
		if pivot < 0 {
			break
		}
		combination[pivot]++
		for index := pivot + 1; index < k; index++ {
			combination[index] = combination[index-1] + 1
		}
	}
	return combinations
}
`,
      python: `def combination_nums(n, k):
    if k < 0 or k > n:
        return []
    if k == 0:
        return [[]]
    combination = list(range(1, k + 1))
    combinations = []
    while True:
        combinations.append(combination.copy())
        pivot = k - 1
        while pivot >= 0 and combination[pivot] == n - k + pivot + 1:
            pivot -= 1
        if pivot < 0:
            break
        combination[pivot] += 1
        for index in range(pivot + 1, k):
            combination[index] = combination[index - 1] + 1
    return combinations
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    List<List<Integer>> combinationNums(int n, int k) {
        List<List<Integer>> combinations = new ArrayList<>();
        if (k < 0 || k > n) {
            return combinations;
        }
        if (k == 0) {
            combinations.add(new ArrayList<>());
            return combinations;
        }
        int[] combination = new int[k];
        for (int index = 0; index < k; index++) {
            combination[index] = index + 1;
        }
        while (true) {
            List<Integer> row = new ArrayList<>();
            for (int value : combination) {
                row.add(value);
            }
            combinations.add(row);
            int pivot = k - 1;
            while (pivot >= 0 && combination[pivot] == n - k + pivot + 1) {
                pivot--;
            }
            if (pivot < 0) {
                break;
            }
            combination[pivot]++;
            for (int index = pivot + 1; index < k; index++) {
                combination[index] = combination[index - 1] + 1;
            }
        }
        return combinations;
    }
}
`,
    },
  ],
  'imp-28-combination-of-subset-strings': [
    {
      id: 'base-n-string-counter',
      label: 'Base-N string counter',
      goFile: 'base-n-string-counter.go',
      go: `func combinationSubsetStr(str string, k int) []string {
	chars := []byte(str)
	if k == 0 {
		return []string{""}
	}
	if len(chars) == 0 {
		return []string{}
	}
	total := 1
	for count := 0; count < k; count++ {
		total *= len(chars)
	}
	combinations := make([]string, 0, total)
	for code := 0; code < total; code++ {
		value := code
		word := make([]byte, k)
		for index := k - 1; index >= 0; index-- {
			word[index] = chars[value%len(chars)]
			value /= len(chars)
		}
		combinations = append(combinations, string(word))
	}
	return combinations
}
`,
      python: `def combination_subset_str(text, k):
    if k == 0:
        return [""]
    if not text:
        return []
    total = len(text) ** k
    combinations = []
    for code in range(total):
        value = code
        chars = [""] * k
        for index in range(k - 1, -1, -1):
            chars[index] = text[value % len(text)]
            value //= len(text)
        combinations.append("".join(chars))
    return combinations
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    List<String> combinationSubsetStr(String text, int k) {
        List<String> combinations = new ArrayList<>();
        if (k == 0) {
            combinations.add("");
            return combinations;
        }
        if (text.isEmpty()) {
            return combinations;
        }
        int total = 1;
        for (int count = 0; count < k; count++) {
            total *= text.length();
        }
        for (int code = 0; code < total; code++) {
            int value = code;
            char[] word = new char[k];
            for (int index = k - 1; index >= 0; index--) {
                word[index] = text.charAt(value % text.length());
                value /= text.length();
            }
            combinations.add(new String(word));
        }
        return combinations;
    }
}
`,
    },
  ],
  'imp-29-combination-sum-ii': [
    {
      id: 'duplicate-group-selection',
      label: 'Duplicate-group selection',
      goFile: 'duplicate-group-selection.go',
      go: `import "sort"

func combinationSumK(values []int, target int) [][]int {
	sorted := append([]int(nil), values...)
	sort.Ints(sorted)
	combinations := [][]int{}
	path := []int{}
	var search func(int, int)
	search = func(index int, remaining int) {
		if remaining == 0 {
			combinations = append(combinations, append([]int(nil), path...))
			return
		}
		if index == len(sorted) || remaining < 0 {
			return
		}
		next := index
		for next < len(sorted) && sorted[next] == sorted[index] {
			next++
		}
		count := next - index
		value := sorted[index]
		baseLength := len(path)
		for used := 0; used <= count && used*value <= remaining; used++ {
			search(next, remaining-used*value)
			if used < count {
				path = append(path, value)
			}
		}
		path = path[:baseLength]
	}
	search(0, target)
	return combinations
}
`,
      python: `def combination_sum_k(values, target):
    values = sorted(values)
    combinations = []
    path = []

    def search(index, remaining):
        if remaining == 0:
            combinations.append(path.copy())
            return
        if index == len(values) or remaining < 0:
            return
        next_index = index
        while next_index < len(values) and values[next_index] == values[index]:
            next_index += 1
        count = next_index - index
        value = values[index]
        base_length = len(path)
        for used in range(count + 1):
            if used * value > remaining:
                break
            search(next_index, remaining - used * value)
            if used < count:
                path.append(value)
        del path[base_length:]
    search(0, target)
    return combinations
`,
      java: `import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

class Solution {
    static List<List<Integer>> combinationSumK(int[] values, int target) {
        int[] sorted = values.clone();
        Arrays.sort(sorted);
        List<List<Integer>> combinations = new ArrayList<>();
        selectGroups(sorted, 0, target, new ArrayList<>(), combinations);
        return combinations;
    }

    private static void selectGroups(
        int[] values,
        int index,
        int remaining,
        List<Integer> path,
        List<List<Integer>> combinations
    ) {
        if (remaining == 0) {
            combinations.add(new ArrayList<>(path));
            return;
        }
        if (index == values.length || remaining < 0) {
            return;
        }
        int next = index;
        while (next < values.length && values[next] == values[index]) {
            next++;
        }
        int count = next - index;
        int value = values[index];
        int baseSize = path.size();
        for (int used = 0; used <= count && used * value <= remaining; used++) {
            selectGroups(values, next, remaining - used * value, path, combinations);
            if (used < count) {
                path.add(value);
            }
        }
        path.subList(baseSize, path.size()).clear();
    }
}
`,
    },
  ],
  'imp-30-decode-numbers': [
    {
      id: 'bottom-up-decoding-table',
      label: 'Bottom-up decoding table',
      goFile: 'bottom-up-decoding-table.go',
      go: `import "strconv"

func decodeNumbers(digits string) []string {
	ways := make([][]string, len(digits)+1)
	ways[len(digits)] = []string{""}
	for index := len(digits) - 1; index >= 0; index-- {
		for width := 1; width <= 2 && index+width <= len(digits); width++ {
			key := digits[index : index+width]
			if key[0] == '0' {
				continue
			}
			value, _ := strconv.Atoi(key)
			if value < 1 || value > 26 {
				continue
			}
			character := byte('a' + value - 1)
			for _, suffix := range ways[index+len(key)] {
				ways[index] = append(ways[index], string(character)+suffix)
			}
		}
	}
	if ways[0] == nil {
		return []string{}
	}
	return ways[0]
}
`,
      python: `def decode_numbers(digits, dict_map):
    ways = [[] for _ in range(len(digits) + 1)]
    ways[len(digits)] = [""]
    for index in range(len(digits) - 1, -1, -1):
        for key, character in dict_map.items():
            if not digits.startswith(key, index):
                continue
            for suffix in ways[index + len(key)]:
                ways[index].append(str(character) + suffix)
    return ways[0]
`,
      java: `import java.util.ArrayList;
import java.util.List;
import java.util.Map;

class Solution {
    public List<String> decodeNumbers(String digits, Map<String, Character> dict) {
        List<List<String>> ways = new ArrayList<>();
        for (int index = 0; index <= digits.length(); index++) {
            ways.add(new ArrayList<>());
        }
        ways.get(digits.length()).add("");
        for (int index = digits.length() - 1; index >= 0; index--) {
            for (Map.Entry<String, Character> entry : dict.entrySet()) {
                String key = entry.getKey();
                if (!digits.startsWith(key, index)) {
                    continue;
                }
                for (String suffix : ways.get(index + key.length())) {
                    ways.get(index).add(entry.getValue() + suffix);
                }
            }
        }
        return ways.get(0);
    }
}
`,
    },
  ],
  'imp-31-expression-add-operators': [
    {
      id: 'deferred-stack-evaluation',
      label: 'Deferred stack evaluation',
      goFile: 'deferred-stack-evaluation.go',
      go: `func addOperators(num string, target int) []string {
	expressions := []string{}
	var build func(int, string)
	build = func(index int, expression string) {
		if index == len(num) {
			if evaluateExpression(expression) == target {
				expressions = append(expressions, expression)
			}
			return
		}
		for end := index; end < len(num); end++ {
			if end > index && num[index] == '0' {
				break
			}
			value := num[index : end+1]
			if index == 0 {
				build(end+1, value)
				continue
			}
			build(end+1, expression+"+"+value)
			build(end+1, expression+"-"+value)
			build(end+1, expression+"*"+value)
		}
	}
	build(0, "")
	return expressions
}

func evaluateExpression(expression string) int {
	terms := []int{}
	value := 0
	operation := byte('+')
	for index := 0; index <= len(expression); index++ {
		if index < len(expression) && expression[index] >= '0' && expression[index] <= '9' {
			value = value*10 + int(expression[index]-'0')
			continue
		}
		switch operation {
		case '+':
			terms = append(terms, value)
		case '-':
			terms = append(terms, -value)
		case '*':
			terms[len(terms)-1] *= value
		}
		if index < len(expression) {
			operation = expression[index]
		}
		value = 0
	}
	total := 0
	for _, term := range terms {
		total += term
	}
	return total
}
`,
      python: `def add_operators(num, target):
    expressions = []

    def build(index, expression):
        if index == len(num):
            if evaluate_expression(expression) == target:
                expressions.append(expression)
            return
        for end in range(index, len(num)):
            if end > index and num[index] == "0":
                break
            value = num[index : end + 1]
            if index == 0:
                build(end + 1, value)
            else:
                build(end + 1, expression + "+" + value)
                build(end + 1, expression + "-" + value)
                build(end + 1, expression + "*" + value)
    build(0, "")
    return expressions

def evaluate_expression(expression):
    terms = []
    value = 0
    operation = "+"
    for index in range(len(expression) + 1):
        if index < len(expression) and expression[index].isdigit():
            value = value * 10 + int(expression[index])
            continue
        if operation == "+":
            terms.append(value)
        elif operation == "-":
            terms.append(-value)
        else:
            terms[-1] *= value
        if index < len(expression):
            operation = expression[index]
        value = 0
    return sum(terms)
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public List<String> addOperators(String num, long target) {
        List<String> expressions = new ArrayList<>();
        build(num, target, 0, "", expressions);
        return expressions;
    }

    private void build(String num, long target, int index, String expression, List<String> expressions) {
        if (index == num.length()) {
            if (evaluateExpression(expression) == target) {
                expressions.add(expression);
            }
            return;
        }
        for (int end = index; end < num.length(); end++) {
            if (end > index && num.charAt(index) == '0') {
                break;
            }
            String value = num.substring(index, end + 1);
            if (index == 0) {
                build(num, target, end + 1, value, expressions);
            } else {
                build(num, target, end + 1, expression + "+" + value, expressions);
                build(num, target, end + 1, expression + "-" + value, expressions);
                build(num, target, end + 1, expression + "*" + value, expressions);
            }
        }
    }

    private long evaluateExpression(String expression) {
        List<Long> terms = new ArrayList<>();
        long value = 0;
        char operation = '+';
        for (int index = 0; index <= expression.length(); index++) {
            if (index < expression.length() && Character.isDigit(expression.charAt(index))) {
                value = value * 10 + expression.charAt(index) - '0';
                continue;
            }
            if (operation == '+') {
                terms.add(value);
            } else if (operation == '-') {
                terms.add(-value);
            } else {
                terms.set(terms.size() - 1, terms.get(terms.size() - 1) * value);
            }
            if (index < expression.length()) {
                operation = expression.charAt(index);
            }
            value = 0;
        }
        long total = 0;
        for (long term : terms) {
            total += term;
        }
        return total;
    }
}
`,
    },
  ],
};
