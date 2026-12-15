import type { AlternativeApproach } from './alternativeApproaches';

export const ARRAY_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-prefix-sum-array-manipulation': [
    {
      id: 'event-map-sweep',
      label: 'Event map sweep',
      goFile: 'event-map-sweep.go',
      go: `import "sort"

func arrayManipulation(n int32, queries [][]int32) int64 {
	if n <= 0 {
		return 0
	}
	events := make(map[int64]int64)
	for _, query := range queries {
		start, end, value := int64(query[0]), int64(query[1]), int64(query[2])
		events[start] += value
		events[end+1] -= value
	}
	positions := make([]int64, 0, len(events))
	for position := range events {
		positions = append(positions, position)
	}
	sort.Slice(positions, func(left, right int) bool {
		return positions[left] < positions[right]
	})
	current, maximum := int64(0), int64(-1<<63)
	previous := int64(1)
	for _, position := range positions {
		if position > previous && current > maximum {
			maximum = current
		}
		current += events[position]
		previous = position
	}
	if previous <= int64(n) && current > maximum {
		maximum = current
	}
	return maximum
}
`,
      python: `from typing import Dict, List

def arrayManipulation(n: int, queries: List[List[int]]) -> int:
    if n <= 0:
        return 0
    events: Dict[int, int] = {}
    for start, end, value in queries:
        events[start] = events.get(start, 0) + value
        events[end + 1] = events.get(end + 1, 0) - value
    current = 0
    maximum = None
    previous = 1
    for position in sorted(events):
        if position > previous:
            maximum = current if maximum is None else max(maximum, current)
        current += events[position]
        previous = position
    if previous <= n:
        maximum = current if maximum is None else max(maximum, current)
    return maximum if maximum is not None else 0
`,
      java: `import java.util.Map;
import java.util.TreeMap;

class Solution {
    public long arrayManipulation(int n, int[][] queries) {
        if (n <= 0) {
            return 0;
        }
        TreeMap<Long, Long> events = new TreeMap<>();
        for (int[] query : queries) {
            events.merge((long) query[0], (long) query[2], Long::sum);
            events.merge((long) query[1] + 1, -(long) query[2], Long::sum);
        }
        long current = 0;
        long maximum = Long.MIN_VALUE;
        long previous = 1;
        for (Map.Entry<Long, Long> event : events.entrySet()) {
            if (event.getKey() > previous) {
                maximum = Math.max(maximum, current);
            }
            current += event.getValue();
            previous = event.getKey();
        }
        if (previous <= n) {
            maximum = Math.max(maximum, current);
        }
        return maximum;
    }
}
`,
    },
  ],
  'prep-prefix-sum-continuous-subarray-sum': [
    {
      id: 'eligible-remainder-set',
      label: 'Eligible remainder set',
      goFile: 'eligible-remainder-set.go',
      go: `func checkSubarraySum(nums []int, k int) bool {
	prefix := make([]int, len(nums)+1)
	sum := 0
	for index, value := range nums {
		sum += value
		if k == 0 {
			prefix[index+1] = sum
			continue
		}
		remainder := sum % k
		if remainder < 0 {
			remainder += k
		}
		prefix[index+1] = remainder
	}
	eligible := make(map[int]bool)
	for end := 2; end <= len(nums); end++ {
		eligible[prefix[end-2]] = true
		if eligible[prefix[end]] {
			return true
		}
	}
	return false
}
`,
      python: `from typing import List, Set

class Solution:
    def checkSubarraySum(self, nums: List[int], k: int) -> bool:
        prefix = [0] * (len(nums) + 1)
        total = 0
        for index, value in enumerate(nums):
            total += value
            prefix[index + 1] = total if k == 0 else total % k
        eligible: Set[int] = set()
        for end in range(2, len(nums) + 1):
            eligible.add(prefix[end - 2])
            if prefix[end] in eligible:
                return True
        return False
`,
      java: `import java.util.HashSet;
import java.util.Set;

class Solution {
    public boolean checkSubarraySum(int[] nums, int k) {
        long[] prefix = new long[nums.length + 1];
        long total = 0;
        for (int index = 0; index < nums.length; index++) {
            total += nums[index];
            if (k == 0) {
                prefix[index + 1] = total;
            } else {
                long remainder = total % k;
                if (remainder < 0) {
                    remainder += k;
                }
                prefix[index + 1] = remainder;
            }
        }
        Set<Long> eligible = new HashSet<>();
        for (int end = 2; end <= nums.length; end++) {
            eligible.add(prefix[end - 2]);
            if (eligible.contains(prefix[end])) {
                return true;
            }
        }
        return false;
    }
}
`,
    },
  ],
  'prep-prefix-sum-subarray-sum-equals-k': [
    {
      id: 'prefix-pair-scan',
      label: 'Prefix-pair scan',
      goFile: 'prefix-pair-scan.go',
      go: `func subarraySum(nums []int, k int) int {
	prefix := make([]int, len(nums)+1)
	for index, value := range nums {
		prefix[index+1] = prefix[index] + value
	}
	count := 0
	for left := 0; left < len(nums); left++ {
		for right := left + 1; right <= len(nums); right++ {
			if prefix[right]-prefix[left] == k {
				count++
			}
		}
	}
	return count
}
`,
      python: `from typing import List

def subarraySum(nums: List[int], k: int) -> int:
    prefix = [0] * (len(nums) + 1)
    for index, value in enumerate(nums):
        prefix[index + 1] = prefix[index] + value
    count = 0
    for left in range(len(nums)):
        for right in range(left + 1, len(nums) + 1):
            if prefix[right] - prefix[left] == k:
                count += 1
    return count
`,
      java: `class Solution {
    public long subarraySum(long[] nums, long k) {
        long[] prefix = new long[nums.length + 1];
        for (int index = 0; index < nums.length; index++) {
            prefix[index + 1] = prefix[index] + nums[index];
        }
        long count = 0;
        for (int left = 0; left < nums.length; left++) {
            for (int right = left + 1; right <= nums.length; right++) {
                if (prefix[right] - prefix[left] == k) {
                    count++;
                }
            }
        }
        return count;
    }
}
`,
    },
  ],
  'prep-sliding-window-minimum-window-substring': [
    {
      id: 'requirement-window-map',
      label: 'Requirement window map',
      goFile: 'requirement-window-map.go',
      go: `func minWindow(s string, t string) string {
	if len(t) == 0 || len(s) < len(t) {
		return ""
	}
	required := make(map[byte]int)
	for index := 0; index < len(t); index++ {
		required[t[index]]++
	}
	window := make(map[byte]int)
	satisfied := 0
	bestStart, bestLength := 0, len(s)+1
	left := 0
	for right := 0; right < len(s); right++ {
		character := s[right]
		window[character]++
		if required[character] > 0 && window[character] == required[character] {
			satisfied++
		}
		for satisfied == len(required) {
			if right-left+1 < bestLength {
				bestStart = left
				bestLength = right - left + 1
			}
			leftCharacter := s[left]
			if required[leftCharacter] > 0 && window[leftCharacter] == required[leftCharacter] {
				satisfied--
			}
			window[leftCharacter]--
			left++
		}
	}
	if bestLength == len(s)+1 {
		return ""
	}
	return s[bestStart : bestStart+bestLength]
}
`,
      python: `from typing import Dict

def min_window(s: str, t: str) -> str:
    source = s.encode("utf-8")
    target = t.encode("utf-8")
    if not target or len(source) < len(target):
        return ""
    required: Dict[int, int] = {}
    for character in target:
        required[character] = required.get(character, 0) + 1
    window: Dict[int, int] = {}
    satisfied = 0
    best_start = 0
    best_length = len(source) + 1
    left = 0
    for right, character in enumerate(source):
        window[character] = window.get(character, 0) + 1
        if character in required and window[character] == required[character]:
            satisfied += 1
        while satisfied == len(required):
            if right - left + 1 < best_length:
                best_start = left
                best_length = right - left + 1
            left_character = source[left]
            if (
                left_character in required
                and window[left_character] == required[left_character]
            ):
                satisfied -= 1
            window[left_character] -= 1
            left += 1
    if best_length == len(source) + 1:
        return ""
    return source[best_start:best_start + best_length].decode("utf-8")
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

class Solution {
    public String minWindow(String s, String t) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        byte[] target = t.getBytes(StandardCharsets.UTF_8);
        if (target.length == 0 || source.length < target.length) {
            return "";
        }
        Map<Byte, Integer> required = new HashMap<>();
        for (byte character : target) {
            required.merge(character, 1, Integer::sum);
        }
        Map<Byte, Integer> window = new HashMap<>();
        int satisfied = 0;
        int bestStart = 0;
        int bestLength = source.length + 1;
        int left = 0;
        for (int right = 0; right < source.length; right++) {
            byte character = source[right];
            window.merge(character, 1, Integer::sum);
            Integer need = required.get(character);
            if (need != null && window.get(character).intValue() == need.intValue()) {
                satisfied++;
            }
            while (satisfied == required.size()) {
                if (right - left + 1 < bestLength) {
                    bestStart = left;
                    bestLength = right - left + 1;
                }
                byte leftCharacter = source[left];
                Integer leftNeed = required.get(leftCharacter);
                if (
                    leftNeed != null
                        && window.get(leftCharacter).intValue() == leftNeed.intValue()
                ) {
                    satisfied--;
                }
                window.merge(leftCharacter, -1, Integer::sum);
                left++;
            }
        }
        if (bestLength == source.length + 1) {
            return "";
        }
        return new String(source, bestStart, bestLength, StandardCharsets.UTF_8);
    }
}
`,
    },
  ],
  'prep-strings-shortest-subarray-contains-all': [
    {
      id: 'monotonic-prefix-deque',
      label: 'Monotonic prefix deque',
      goFile: 'monotonic-prefix-deque.go',
      go: `func shortestSubarrayContainsAll(nums []int, target int) int {
	prefix := make([]int, len(nums)+1)
	for index, value := range nums {
		prefix[index+1] = prefix[index] + value
	}
	deque := make([]int, 0, len(prefix))
	best := len(nums) + 1
	for index := range prefix {
		for len(deque) > 0 && prefix[index]-prefix[deque[0]] >= target {
			if index-deque[0] < best {
				best = index - deque[0]
			}
			deque = deque[1:]
		}
		for len(deque) > 0 && prefix[index] <= prefix[deque[len(deque)-1]] {
			deque = deque[:len(deque)-1]
		}
		deque = append(deque, index)
	}
	if best == len(nums)+1 {
		return 0
	}
	return best
}
`,
      python: `from collections import deque
from typing import List

def shortest_subarray_contains_all(nums: List[int], target: int) -> int:
    prefix = [0] * (len(nums) + 1)
    for index, value in enumerate(nums):
        prefix[index + 1] = prefix[index] + value
    candidates = deque()
    best = len(nums) + 1
    for index, value in enumerate(prefix):
        while candidates and value - prefix[candidates[0]] >= target:
            best = min(best, index - candidates.popleft())
        while candidates and value <= prefix[candidates[-1]]:
            candidates.pop()
        candidates.append(index)
    return 0 if best == len(nums) + 1 else best
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    long shortestSubarrayContainsAll(long[] nums, long target) {
        long[] prefix = new long[nums.length + 1];
        for (int index = 0; index < nums.length; index++) {
            prefix[index + 1] = prefix[index] + nums[index];
        }
        Deque<Integer> candidates = new ArrayDeque<>();
        long best = nums.length + 1L;
        for (int index = 0; index < prefix.length; index++) {
            while (
                !candidates.isEmpty()
                    && prefix[index] - prefix[candidates.peekFirst()] >= target
            ) {
                best = Math.min(best, index - candidates.removeFirst());
            }
            while (
                !candidates.isEmpty()
                    && prefix[index] <= prefix[candidates.peekLast()]
            ) {
                candidates.removeLast();
            }
            candidates.addLast(index);
        }
        return best == nums.length + 1L ? 0 : best;
    }
}
`,
    },
  ],
  'prep-strings-swap-adjacent-in-lr-string': [
    {
      id: 'piece-position-lists',
      label: 'Piece position lists',
      goFile: 'piece-position-lists.go',
      go: `func canTransform(start string, target string) bool {
	if len(start) != len(target) {
		return false
	}
	type piece struct {
		symbol   byte
		position int
	}
	sourcePieces := make([]piece, 0)
	targetPieces := make([]piece, 0)
	for index := 0; index < len(start); index++ {
		if start[index] != 'X' {
			sourcePieces = append(sourcePieces, piece{start[index], index})
		}
		if target[index] != 'X' {
			targetPieces = append(targetPieces, piece{target[index], index})
		}
	}
	if len(sourcePieces) != len(targetPieces) {
		return false
	}
	for index := range sourcePieces {
		sourcePiece := sourcePieces[index]
		targetPiece := targetPieces[index]
		if sourcePiece.symbol != targetPiece.symbol {
			return false
		}
		if sourcePiece.symbol == 'L' && sourcePiece.position < targetPiece.position {
			return false
		}
		if sourcePiece.symbol == 'R' && sourcePiece.position > targetPiece.position {
			return false
		}
	}
	return true
}
`,
      python: `from typing import List, Tuple

def can_transform(start: str, target: str) -> bool:
    source = start.encode("utf-8")
    destination = target.encode("utf-8")
    if len(source) != len(destination):
        return False
    source_pieces: List[Tuple[int, int]] = [
        (character, index)
        for index, character in enumerate(source)
        if character != ord("X")
    ]
    target_pieces: List[Tuple[int, int]] = [
        (character, index)
        for index, character in enumerate(destination)
        if character != ord("X")
    ]
    if len(source_pieces) != len(target_pieces):
        return False
    for (source_character, source_index), (target_character, target_index) in zip(
        source_pieces, target_pieces
    ):
        if source_character != target_character:
            return False
        if source_character == ord("L") and source_index < target_index:
            return False
        if source_character == ord("R") and source_index > target_index:
            return False
    return True
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

class Solution {
    private static final class Piece {
        byte symbol;
        int position;
        Piece(byte symbol, int position) {
            this.symbol = symbol;
            this.position = position;
        }
    }

    boolean canTransform(String start, String target) {
        byte[] source = start.getBytes(StandardCharsets.UTF_8);
        byte[] destination = target.getBytes(StandardCharsets.UTF_8);
        if (source.length != destination.length) {
            return false;
        }
        List<Piece> sourcePieces = new ArrayList<>();
        List<Piece> targetPieces = new ArrayList<>();
        for (int index = 0; index < source.length; index++) {
            if (source[index] != 'X') {
                sourcePieces.add(new Piece(source[index], index));
            }
            if (destination[index] != 'X') {
                targetPieces.add(new Piece(destination[index], index));
            }
        }
        if (sourcePieces.size() != targetPieces.size()) {
            return false;
        }
        for (int index = 0; index < sourcePieces.size(); index++) {
            Piece sourcePiece = sourcePieces.get(index);
            Piece targetPiece = targetPieces.get(index);
            if (sourcePiece.symbol != targetPiece.symbol) {
                return false;
            }
            if (
                sourcePiece.symbol == 'L'
                    && sourcePiece.position < targetPiece.position
            ) {
                return false;
            }
            if (
                sourcePiece.symbol == 'R'
                    && sourcePiece.position > targetPiece.position
            ) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
};
