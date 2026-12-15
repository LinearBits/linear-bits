import type { AlternativeApproach } from './alternativeApproaches';

export const BACKTRACKING_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-32-generate-binary-strings': [
    {
      id: 'iterative-bit-expansion',
      label: 'Iterative bit expansion',
      goFile: 'iterative-bit-expansion.go',
      go: `func genBinStrings(n int) []string {
	strings := []string{""}
	for length := 0; length < n; length++ {
		next := make([]string, 0, len(strings)*2)
		for _, prefix := range strings {
			next = append(next, prefix+"0", prefix+"1")
		}
		strings = next
	}
	return strings
}`,
      python: `def gen_bin_strings(n: int) -> list[str]:
    strings = [""]
    for _ in range(n):
        strings = [prefix + bit for prefix in strings for bit in ("0", "1")]
    return strings`,
      java: `import java.util.*;

class Solution {
    List<String> genBinStrings(int n) {
        List<String> strings = new ArrayList<>();
        strings.add("");
        for (int length = 0; length < n; length++) {
            List<String> next = new ArrayList<>(strings.size() * 2);
            for (String prefix : strings) {
                next.add(prefix + "0");
                next.add(prefix + "1");
            }
            strings = next;
        }
        return strings;
    }
}`,
    },
  ],
  'imp-33-strobogrammatic-number-ii': [
    {
      id: 'center-out-construction',
      label: 'Center-out construction',
      goFile: 'center-out-construction.go',
      go: `func genStroboNums(n int) []string {
	if n == 0 {
		return []string{}
	}
	values := []string{""}
	length := 0
	if n%2 == 1 {
		values = []string{"0", "1", "8"}
		length = 1
	}
	pairs := [][2]string{{"0", "0"}, {"1", "1"}, {"8", "8"}, {"6", "9"}, {"9", "6"}}
	for length < n {
		next := make([]string, 0, len(values)*len(pairs))
		for _, pair := range pairs {
			if length+2 == n && pair[0] == "0" {
				continue
			}
			for _, value := range values {
				next = append(next, pair[0]+value+pair[1])
			}
		}
		values = next
		length += 2
	}
	return values
}`,
      python: `def gen_strobo_nums(n: int) -> list[str]:
    if n == 0:
        return []
    values = [""]
    length = 0
    if n % 2:
        values = ["0", "1", "8"]
        length = 1
    pairs = (("0", "0"), ("1", "1"), ("8", "8"), ("6", "9"), ("9", "6"))
    while length < n:
        values = [
            left + value + right
            for left, right in pairs
            if not (length + 2 == n and left == "0")
            for value in values
        ]
        length += 2
    return values`,
      java: `import java.util.*;

class Solution {
    List<String> genStroboNums(int n) {
        if (n == 0) {
            return new ArrayList<>();
        }
        List<String> values = new ArrayList<>();
        values.add("");
        int length = 0;
        if (n % 2 == 1) {
            values = new ArrayList<>(List.of("0", "1", "8"));
            length = 1;
        }
        String[][] pairs = {{"0", "0"}, {"1", "1"}, {"8", "8"}, {"6", "9"}, {"9", "6"}};
        while (length < n) {
            List<String> next = new ArrayList<>();
            for (String[] pair : pairs) {
                if (length + 2 == n && pair[0].equals("0")) {
                    continue;
                }
                for (String value : values) {
                    next.add(pair[0] + value + pair[1]);
                }
            }
            values = next;
            length += 2;
        }
        return values;
    }
}`,
    },
  ],
  'imp-34-generate-parentheses': [
    {
      id: 'catalan-composition',
      label: 'Catalan composition',
      goFile: 'catalan-composition.go',
      go: `func genValidParen(n int) []string {
	combinations := make([][]string, n+1)
	combinations[0] = []string{""}
	for pairs := 1; pairs <= n; pairs++ {
		for inside := 0; inside < pairs; inside++ {
			for _, left := range combinations[inside] {
				for _, right := range combinations[pairs-1-inside] {
					combinations[pairs] = append(combinations[pairs], "("+left+")"+right)
				}
			}
		}
	}
	return combinations[n]
}`,
      python: `def gen_valid_paren(n: int) -> list[str]:
    combinations = [[""]]
    for pairs in range(1, n + 1):
        current = []
        for inside in range(pairs):
            for left in combinations[inside]:
                for right in combinations[pairs - 1 - inside]:
                    current.append("(" + left + ")" + right)
        combinations.append(current)
    return combinations[n]`,
      java: `import java.util.*;

class Solution {
    List<String> genValidParen(int n) {
        List<List<String>> combinations = new ArrayList<>();
        combinations.add(List.of(""));
        for (int pairs = 1; pairs <= n; pairs++) {
            List<String> current = new ArrayList<>();
            for (int inside = 0; inside < pairs; inside++) {
                for (String left : combinations.get(inside)) {
                    for (String right : combinations.get(pairs - 1 - inside)) {
                        current.add("(" + left + ")" + right);
                    }
                }
            }
            combinations.add(current);
        }
        return combinations.get(n);
    }
}`,
    },
  ],
  'imp-36-letter-combinations-of-a-phone-number': [
    {
      id: 'iterative-cartesian-product',
      label: 'Iterative cartesian product',
      goFile: 'iterative-cartesian-product.go',
      go: `func letterCombinations(digits string) []string {
	if len(digits) == 0 {
		return []string{}
	}
	phonePad := []string{"0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"}
	combinations := []string{""}
	for index := 0; index < len(digits); index++ {
		letters := phonePad[digits[index]-'0']
		next := make([]string, 0, len(combinations)*len(letters))
		for _, prefix := range combinations {
			for letterIndex := 0; letterIndex < len(letters); letterIndex++ {
				next = append(next, prefix+string(letters[letterIndex]))
			}
		}
		combinations = next
	}
	return combinations
}`,
      python: `def letter_combinations(digits: str) -> list[str]:
    if not digits:
        return []
    phone_pad = ("0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz")
    combinations = [""]
    for digit in digits:
        combinations = [
            prefix + letter for prefix in combinations for letter in phone_pad[int(digit)]
        ]
    return combinations`,
      java: `import java.util.*;

class Solution {
    List<String> letterCombinations(String digits) {
        if (digits.isEmpty()) {
            return new ArrayList<>();
        }
        String[] phonePad = {"0", "1", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"};
        List<String> combinations = new ArrayList<>();
        combinations.add("");
        for (int index = 0; index < digits.length(); index++) {
            String letters = phonePad[digits.charAt(index) - '0'];
            List<String> next = new ArrayList<>(combinations.size() * letters.length());
            for (String prefix : combinations) {
                for (int letterIndex = 0; letterIndex < letters.length(); letterIndex++) {
                    next.add(prefix + letters.charAt(letterIndex));
                }
            }
            combinations = next;
        }
        return combinations;
    }
}`,
    },
  ],
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': [
    {
      id: 'mask-state-dynamic-programming',
      label: 'Mask-state dynamic programming',
      goFile: 'mask-state-dynamic-programming.go',
      go: `func maxLength(arr []string) int {
	type state struct {
		mask   uint
		length int
	}
	states := []state{{}}
	best := 0
	for _, word := range arr {
		mask := uint(0)
		valid := true
		for index := 0; index < len(word); index++ {
			bit := uint(1) << (word[index] - 'a')
			if mask&bit != 0 {
				valid = false
				break
			}
			mask |= bit
		}
		if !valid {
			continue
		}
		originalStates := len(states)
		for index := 0; index < originalStates; index++ {
			if states[index].mask&mask != 0 {
				continue
			}
			next := state{mask: states[index].mask | mask, length: states[index].length + len(word)}
			states = append(states, next)
			if next.length > best {
				best = next.length
			}
		}
	}
	return best
}`,
      python: `def max_length(arr: list[str]) -> int:
    states = [(0, 0)]
    best = 0
    for word in arr:
        mask = 0
        for character in word:
            bit = 1 << (ord(character) - ord("a"))
            if mask & bit:
                break
            mask |= bit
        else:
            for state_mask, state_length in states[:]:
                if state_mask & mask:
                    continue
                next_length = state_length + len(word)
                states.append((state_mask | mask, next_length))
                best = max(best, next_length)
    return best`,
      java: `import java.util.*;

class Solution {
    int maxLength(String[] arr) {
        List<int[]> states = new ArrayList<>();
        states.add(new int[] {0, 0});
        int best = 0;
        for (String word : arr) {
            int mask = 0;
            boolean valid = true;
            for (int index = 0; index < word.length(); index++) {
                int bit = 1 << (word.charAt(index) - 'a');
                if ((mask & bit) != 0) {
                    valid = false;
                    break;
                }
                mask |= bit;
            }
            if (!valid) {
                continue;
            }
            int originalStates = states.size();
            for (int index = 0; index < originalStates; index++) {
                int[] state = states.get(index);
                if ((state[0] & mask) != 0) {
                    continue;
                }
                int length = state[1] + word.length();
                states.add(new int[] {state[0] | mask, length});
                best = Math.max(best, length);
            }
        }
        return best;
    }
}`,
    },
  ],
  'imp-38-nested-list-weight-sum': [
    {
      id: 'breadth-first-depth-sum',
      label: 'Breadth-first depth sum',
      goFile: 'breadth-first-depth-sum.go',
      go: `type NestedInteger struct {
	Integer bool
	Val     int
	List    []*NestedInteger
}

func depthSum(list []*NestedInteger) int {
	queue := append([]*NestedInteger(nil), list...)
	total := 0
	for depth := 1; len(queue) > 0; depth++ {
		levelSize := len(queue)
		for index := 0; index < levelSize; index++ {
			item := queue[0]
			queue = queue[1:]
			if item.Integer {
				total += item.Val * depth
			} else {
				queue = append(queue, item.List...)
			}
		}
	}
	return total
}`,
      python: `from typing import Optional

class NestedInteger:
    def __init__(
        self, integer: bool, val: int = 0, lst: Optional[list["NestedInteger"]] = None
    ):
        self.integer = integer
        self.val = val
        self.list = lst if lst is not None else []

def depth_sum(nested_list: list[NestedInteger]) -> int:
    queue = list(nested_list)
    total = 0
    depth = 1
    while queue:
        level_size = len(queue)
        for _ in range(level_size):
            item = queue.pop(0)
            if item.integer:
                total += item.val * depth
            else:
                queue.extend(item.list)
        depth += 1
    return total`,
      java: `import java.util.*;

class Solution {
    static class NestedInteger {
        boolean integer;
        int val;
        List<NestedInteger> list;
        NestedInteger(boolean integer, int val, List<NestedInteger> list) {
            this.integer = integer;
            this.val = val;
            this.list = list != null ? list : new ArrayList<>();
        }
    }

    public int depthSum(List<NestedInteger> nestedList) {
        ArrayDeque<NestedInteger> queue = new ArrayDeque<>(nestedList);
        int total = 0;
        for (int depth = 1; !queue.isEmpty(); depth++) {
            int levelSize = queue.size();
            for (int index = 0; index < levelSize; index++) {
                NestedInteger item = queue.remove();
                if (item.integer) {
                    total += item.val * depth;
                } else {
                    queue.addAll(item.list);
                }
            }
        }
        return total;
    }
}`,
    },
  ],
};
