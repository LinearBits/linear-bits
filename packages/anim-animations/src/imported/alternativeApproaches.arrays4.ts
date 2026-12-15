import type { AlternativeApproach } from './alternativeApproaches';

export const ARRAY_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-hash-maps-sort-pairs': [
    {
      id: 'reverse-link-reconstruction',
      label: 'Reverse-link reconstruction',
      goFile: 'reverse-link-reconstruction.go',
      go: `package main

func sortPairs(inputMap map[string]string) []string {
	reverse := make(map[string]string, len(inputMap))
	for from, to := range inputMap {
		reverse[to] = from
	}
	end := ""
	for _, to := range inputMap {
		if _, continues := inputMap[to]; !continues {
			end = to
			break
		}
	}
	reversedRoute := make([]string, 0, len(inputMap))
	for current := end; ; {
		previous, exists := reverse[current]
		if !exists {
			break
		}
		reversedRoute = append(reversedRoute, previous+"-"+current)
		current = previous
	}
	for left, right := 0, len(reversedRoute)-1; left < right; left, right = left+1, right-1 {
		reversedRoute[left], reversedRoute[right] = reversedRoute[right], reversedRoute[left]
	}
	return reversedRoute
}`,
      python: `def sort_pairs(input_map: dict[str, str]) -> list[str]:
    reverse = {destination: source for source, destination in input_map.items()}
    end = next(
        (destination for destination in input_map.values() if destination not in input_map),
        "",
    )
    reversed_route = []
    current = end
    while current in reverse:
        previous = reverse[current]
        reversed_route.append(f"{previous}-{current}")
        current = previous
    return list(reversed(reversed_route))`,
      java: `java.util.List<String> sortPairs(java.util.Map<String, String> inputMap) {
    java.util.Map<String, String> reverse = new java.util.HashMap<>();
    for (java.util.Map.Entry<String, String> entry : inputMap.entrySet()) {
        reverse.put(entry.getValue(), entry.getKey());
    }
    String end = "";
    for (String destination : inputMap.values()) {
        if (!inputMap.containsKey(destination)) {
            end = destination;
            break;
        }
    }
    java.util.List<String> reversedRoute = new java.util.ArrayList<>();
    for (String current = end; reverse.containsKey(current); current = reverse.get(current)) {
        String previous = reverse.get(current);
        reversedRoute.add(previous + "-" + current);
    }
    java.util.Collections.reverse(reversedRoute);
    return reversedRoute;
}`,
    },
  ],
  'prep-strings-strings-differ-by-one-character': [
    {
      id: 'pairwise-mismatch-count',
      label: 'Pairwise mismatch count',
      goFile: 'pairwise-mismatch-count.go',
      go: `package main

func differByOne(dict []string) bool {
	for first := 0; first < len(dict); first++ {
		for second := first + 1; second < len(dict); second++ {
			if len(dict[first]) != len(dict[second]) {
				continue
			}
			differences := 0
			for index := 0; index < len(dict[first]); index++ {
				if dict[first][index] != dict[second][index] {
					differences++
					if differences > 1 {
						break
					}
				}
			}
			if differences == 1 {
				return true
			}
		}
	}
	return false
}`,
      python: `def differByOne(dict_: list[str]) -> bool:
    words = [word.encode() for word in dict_]
    for first, left in enumerate(words):
        for right in words[first + 1 :]:
            if len(left) != len(right):
                continue
            differences = 0
            for left_character, right_character in zip(left, right):
                if left_character != right_character:
                    differences += 1
                    if differences > 1:
                        break
            if differences == 1:
                return True
    return False`,
      java: `boolean differByOne(String[] dict) {
    byte[][] words = new byte[dict.length][];
    for (int index = 0; index < dict.length; index++) {
        words[index] = dict[index].getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }
    for (int first = 0; first < words.length; first++) {
        for (int second = first + 1; second < words.length; second++) {
            if (words[first].length != words[second].length) {
                continue;
            }
            int differences = 0;
            for (int index = 0; index < words[first].length; index++) {
                if (words[first][index] != words[second][index]) {
                    differences++;
                    if (differences > 1) {
                        break;
                    }
                }
            }
            if (differences == 1) {
                return true;
            }
        }
    }
    return false;
}`,
    },
  ],
  'prep-strings-sum-of-prefix-scores-of-strings': [
    {
      id: 'prefix-frequency-map',
      label: 'Prefix frequency map',
      goFile: 'prefix-frequency-map.go',
      go: `package main

func sumPrefixScores(words []string) []int {
	prefixCounts := make(map[string]int)
	for _, word := range words {
		for length := 1; length <= len(word); length++ {
			prefixCounts[word[:length]]++
		}
	}
	scores := make([]int, len(words))
	for index, word := range words {
		for length := 1; length <= len(word); length++ {
			scores[index] += prefixCounts[word[:length]]
		}
	}
	return scores
}`,
      python: `def sumPrefixScores(words: list[str]) -> list[int]:
    prefix_counts: dict[bytes, int] = {}
    encoded_words = [word.encode() for word in words]
    for word in encoded_words:
        for length in range(1, len(word) + 1):
            prefix = word[:length]
            prefix_counts[prefix] = prefix_counts.get(prefix, 0) + 1
    return [
        sum(prefix_counts[word[:length]] for length in range(1, len(word) + 1))
        for word in encoded_words
    ]`,
      java: `public long[] sumPrefixScores(String[] words) {
    java.util.Map<String, Long> prefixCounts = new java.util.HashMap<>();
    for (String word : words) {
        for (int length = 1; length <= word.length(); length++) {
            String prefix = word.substring(0, length);
            prefixCounts.put(prefix, prefixCounts.getOrDefault(prefix, 0L) + 1);
        }
    }
    long[] scores = new long[words.length];
    for (int index = 0; index < words.length; index++) {
        for (int length = 1; length <= words[index].length(); length++) {
            scores[index] += prefixCounts.get(words[index].substring(0, length));
        }
    }
    return scores;
}`,
    },
  ],
  'prep-math-minimum-moves-to-equal-array-elements': [
    {
      id: 'sorted-minimum',
      label: 'Sorted minimum',
      goFile: 'sorted-minimum.go',
      go: `package main

import "sort"

func minMoves(nums []int) int {
	values := append([]int(nil), nums...)
	sort.Ints(values)
	moves := 0
	for _, value := range values {
		moves += value - values[0]
	}
	return moves
}`,
      python: `def min_moves(nums: list[int]) -> int:
    values = sorted(nums)
    return sum(value - values[0] for value in values)`,
      java: `public long minMoves(int[] nums) {
    int[] values = nums.clone();
    java.util.Arrays.sort(values);
    long moves = 0;
    for (int value : values) {
        moves += (long) value - values[0];
    }
    return moves;
}`,
    },
  ],
  'prep-math-next-greater-element-iii': [
    {
      id: 'digit-count-rebuild',
      label: 'Digit-count rebuild',
      goFile: 'digit-count-rebuild.go',
      go: `package main

import (
	"math"
	"strconv"
)

func nextGreaterElement(n int) int {
	digits := []byte(strconv.Itoa(n))
	pivot := len(digits) - 2
	for pivot >= 0 && digits[pivot] >= digits[pivot+1] {
		pivot--
	}
	if pivot < 0 {
		return -1
	}
	counts := [10]int{}
	for index := pivot + 1; index < len(digits); index++ {
		counts[digits[index]-'0']++
	}
	original := digits[pivot] - '0'
	replacement := original + 1
	for replacement < 10 && counts[replacement] == 0 {
		replacement++
	}
	counts[replacement]--
	counts[original]++
	digits[pivot] = replacement + '0'
	write := pivot + 1
	for digit := byte(0); digit < 10; digit++ {
		for counts[digit] > 0 {
			digits[write] = digit + '0'
			counts[digit]--
			write++
		}
	}
	value := int64(0)
	for _, digit := range digits {
		value = value*10 + int64(digit-'0')
		if value > math.MaxInt32 {
			return -1
		}
	}
	return int(value)
}`,
      python: `def next_greater_element(n: int) -> int:
    digits = list(str(n))
    pivot = len(digits) - 2
    while pivot >= 0 and digits[pivot] >= digits[pivot + 1]:
        pivot -= 1
    if pivot < 0:
        return -1
    counts = [0] * 10
    for character in digits[pivot + 1 :]:
        counts[int(character)] += 1
    original = int(digits[pivot])
    replacement = next(
        digit for digit in range(original + 1, 10) if counts[digit] > 0
    )
    counts[replacement] -= 1
    counts[original] += 1
    digits[pivot] = str(replacement)
    suffix = []
    for digit, count in enumerate(counts):
        suffix.extend(str(digit) for _ in range(count))
    value = int("".join(digits[: pivot + 1] + suffix))
    return value if value <= 2**31 - 1 else -1`,
      java: `public int nextGreaterElement(int n) {
    char[] digits = Integer.toString(n).toCharArray();
    int pivot = digits.length - 2;
    while (pivot >= 0 && digits[pivot] >= digits[pivot + 1]) {
        pivot--;
    }
    if (pivot < 0) {
        return -1;
    }
    int[] counts = new int[10];
    for (int index = pivot + 1; index < digits.length; index++) {
        counts[digits[index] - '0']++;
    }
    int original = digits[pivot] - '0';
    int replacement = original + 1;
    while (counts[replacement] == 0) {
        replacement++;
    }
    counts[replacement]--;
    counts[original]++;
    digits[pivot] = (char) ('0' + replacement);
    int write = pivot + 1;
    for (int digit = 0; digit < counts.length; digit++) {
        while (counts[digit] > 0) {
            digits[write++] = (char) ('0' + digit);
            counts[digit]--;
        }
    }
    long value = 0;
    for (char digit : digits) {
        value = value * 10 + digit - '0';
        if (value > Integer.MAX_VALUE) {
            return -1;
        }
    }
    return (int) value;
}`,
    },
  ],
  'prep-math-sum-of-digits': [
    {
      id: 'string-digit-scan',
      label: 'String digit scan',
      goFile: 'string-digit-scan.go',
      go: `package main

import "strconv"

func sumOfDigits(n int) int {
	total := 0
	for _, digit := range strconv.Itoa(n) {
		if digit != '-' {
			total += int(digit - '0')
		}
	}
	return total
}`,
      python: `def sum_of_digits(n: int) -> int:
    return sum(int(digit) for digit in str(abs(n)))`,
      java: `long sumOfDigits(long n) {
    long total = 0;
    for (char digit : Long.toString(n).toCharArray()) {
        if (digit != '-') {
            total += digit - '0';
        }
    }
    return total;
}`,
    },
  ],
};
