import type { AlternativeApproach } from './alternativeApproaches';

export const STRING_EXTRA_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-strings-group-anagrams': [
    {
      id: 'sorted-byte-signature',
      label: 'Sorted-byte signature',
      goFile: 'sorted-signature.go',
      go: `import "sort"

func groupAnagrams(strs []string) [][]string {
	groups := make(map[string][]string)
	order := make([]string, 0)
	for _, value := range strs {
		bytes := []byte(value)
		sort.Slice(bytes, func(left, right int) bool {
			return bytes[left] < bytes[right]
		})
		signature := string(bytes)
		if _, exists := groups[signature]; !exists {
			order = append(order, signature)
		}
		groups[signature] = append(groups[signature], value)
	}
	result := make([][]string, 0, len(order))
	for _, signature := range order {
		result = append(result, groups[signature])
	}
	return result
}
`,
      python: `from typing import List

def groupAnagrams(strs: List[str]) -> List[List[str]]:
    groups: dict[bytes, List[str]] = {}
    for value in strs:
        signature = bytes(sorted(value.encode("utf-8")))
        groups.setdefault(signature, []).append(value)
    return list(groups.values())
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

class Solution {
    List<List<String>> groupAnagrams(String[] strs) {
        Map<String, List<String>> groups = new LinkedHashMap<>();
        for (String value : strs) {
            byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
            Arrays.sort(bytes);
            String signature = new String(bytes, StandardCharsets.ISO_8859_1);
            groups.computeIfAbsent(signature, ignored -> new ArrayList<>()).add(value);
        }
        return new ArrayList<>(groups.values());
    }
}
`,
    },
  ],
  'prep-strings-longest-palindromic-substring': [
    {
      id: 'dynamic-programming-table',
      label: 'Dynamic-programming table',
      goFile: 'dynamic-programming.go',
      go: `func longestPalindromicSubstring(s string) string {
	length := len(s)
	if length < 2 {
		return s
	}
	palindrome := make([][]bool, length)
	for index := range palindrome {
		palindrome[index] = make([]bool, length)
		palindrome[index][index] = true
	}
	bestStart, bestLength := 0, 1
	for windowLength := 2; windowLength <= length; windowLength++ {
		for left := 0; left+windowLength <= length; left++ {
			right := left + windowLength - 1
			if s[left] != s[right] || (windowLength > 2 && !palindrome[left+1][right-1]) {
				continue
			}
			palindrome[left][right] = true
			if windowLength > bestLength {
				bestStart, bestLength = left, windowLength
			}
		}
	}
	return s[bestStart : bestStart+bestLength]
}
`,
      python: `def longest_palindromic_substring(s: str) -> str:
    data = s.encode("utf-8")
    length = len(data)
    if length < 2:
        return s
    palindrome = [[False] * length for _ in range(length)]
    for index in range(length):
        palindrome[index][index] = True
    best_start, best_length = 0, 1
    for window_length in range(2, length + 1):
        for left in range(length - window_length + 1):
            right = left + window_length - 1
            if data[left] != data[right]:
                continue
            if window_length > 2 and not palindrome[left + 1][right - 1]:
                continue
            palindrome[left][right] = True
            if window_length > best_length:
                best_start, best_length = left, window_length
    return data[best_start:best_start + best_length].decode("utf-8")
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    public String longestPalindromicSubstring(String s) {
        byte[] data = s.getBytes(StandardCharsets.UTF_8);
        int length = data.length;
        if (length < 2) {
            return s;
        }
        boolean[][] palindrome = new boolean[length][length];
        for (int index = 0; index < length; index++) {
            palindrome[index][index] = true;
        }
        int bestStart = 0;
        int bestLength = 1;
        for (int windowLength = 2; windowLength <= length; windowLength++) {
            for (int left = 0; left + windowLength <= length; left++) {
                int right = left + windowLength - 1;
                if (data[left] != data[right]) {
                    continue;
                }
                if (windowLength > 2 && !palindrome[left + 1][right - 1]) {
                    continue;
                }
                palindrome[left][right] = true;
                if (windowLength > bestLength) {
                    bestStart = left;
                    bestLength = windowLength;
                }
            }
        }
        return new String(data, bestStart, bestLength, StandardCharsets.UTF_8);
    }
}
`,
    },
  ],
  'prep-strings-min-window-substring': [
    {
      id: 'filtered-index-window',
      label: 'Filtered-index window',
      goFile: 'filtered-window.go',
      go: `func minWindowSubstring(s, t string) string {
	if len(t) == 0 {
		return ""
	}
	need := make([]int, 256)
	required := 0
	for index := 0; index < len(t); index++ {
		if need[t[index]] == 0 {
			required++
		}
		need[t[index]]++
	}
	type entry struct {
		index int
		byte  byte
	}
	filtered := make([]entry, 0)
	for index := 0; index < len(s); index++ {
		if need[s[index]] > 0 {
			filtered = append(filtered, entry{index: index, byte: s[index]})
		}
	}
	have := make([]int, 256)
	formed, left := 0, 0
	bestStart, bestLength := 0, len(s)+1
	for _, current := range filtered {
		have[current.byte]++
		if have[current.byte] == need[current.byte] {
			formed++
		}
		for formed == required {
			start := filtered[left].index
			length := current.index - start + 1
			if length < bestLength {
				bestStart, bestLength = start, length
			}
			outgoing := filtered[left].byte
			have[outgoing]--
			if have[outgoing] < need[outgoing] {
				formed--
			}
			left++
		}
	}
	if bestLength == len(s)+1 {
		return ""
	}
	return s[bestStart : bestStart+bestLength]
}
`,
      python: `from typing import Dict, List, Tuple

def min_window_substring(s: str, t: str) -> str:
    source = s.encode("utf-8")
    target = t.encode("utf-8")
    if not target:
        return ""
    need: Dict[int, int] = {}
    for byte in target:
        need[byte] = need.get(byte, 0) + 1
    filtered: List[Tuple[int, int]] = [
        (index, byte) for index, byte in enumerate(source) if byte in need
    ]
    have: Dict[int, int] = {}
    formed = 0
    left = 0
    best_start = 0
    best_length = len(source) + 1
    for right, (index, byte) in enumerate(filtered):
        have[byte] = have.get(byte, 0) + 1
        if have[byte] == need[byte]:
            formed += 1
        while formed == len(need):
            start, outgoing = filtered[left]
            length = index - start + 1
            if length < best_length:
                best_start, best_length = start, length
            have[outgoing] -= 1
            if have[outgoing] < need[outgoing]:
                formed -= 1
            left += 1
    if best_length == len(source) + 1:
        return ""
    return source[best_start:best_start + best_length].decode("utf-8")
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

class Solution {
    String minWindowSubstring(String s, String t) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        byte[] target = t.getBytes(StandardCharsets.UTF_8);
        if (target.length == 0) {
            return "";
        }
        int[] need = new int[256];
        int required = 0;
        for (byte value : target) {
            int index = value & 0xFF;
            if (need[index] == 0) {
                required++;
            }
            need[index]++;
        }
        List<int[]> filtered = new ArrayList<>();
        for (int index = 0; index < source.length; index++) {
            int value = source[index] & 0xFF;
            if (need[value] > 0) {
                filtered.add(new int[]{index, value});
            }
        }
        int[] have = new int[256];
        int formed = 0;
        int left = 0;
        int bestStart = 0;
        int bestLength = source.length + 1;
        for (int right = 0; right < filtered.size(); right++) {
            int[] current = filtered.get(right);
            have[current[1]]++;
            if (have[current[1]] == need[current[1]]) {
                formed++;
            }
            while (formed == required) {
                int[] first = filtered.get(left);
                int length = current[0] - first[0] + 1;
                if (length < bestLength) {
                    bestStart = first[0];
                    bestLength = length;
                }
                have[first[1]]--;
                if (have[first[1]] < need[first[1]]) {
                    formed--;
                }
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
  'prep-strings-valid-number': [
    {
      id: 'regular-expression-validator',
      label: 'Regular-expression validator',
      goFile: 'regular-expression.go',
      go: `import "regexp"

var validNumberPattern = regexp.MustCompile("^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$")

func isNumber(s string) bool {
	return validNumberPattern.MatchString(s)
}
`,
      python: `import re

def is_number(s: str) -> bool:
    return re.fullmatch(r"[+-]?(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)(?:[eE][+-]?[0-9]+)?", s) is not None
`,
      java: `class Solution {
    public boolean isNumber(String s) {
        return s.matches("[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?");
    }
}
`,
    },
  ],
  'prep-strings-run-length-encoding': [
    {
      id: 'run-boundary-scan',
      label: 'Run-boundary scan',
      goFile: 'run-boundary.go',
      go: `import "strconv"

func runLengthEncoding(s string) string {
	encoded := make([]byte, 0, len(s)*2)
	for start := 0; start < len(s); {
		end := start + 1
		for end < len(s) && s[end] == s[start] {
			end++
		}
		encoded = append(encoded, s[start])
		encoded = strconv.AppendInt(encoded, int64(end-start), 10)
		start = end
	}
	return string(encoded)
}
`,
      python: `def run_length_encoding(s: str) -> str:
    data = s.encode("utf-8")
    encoded = bytearray()
    start = 0
    while start < len(data):
        end = start + 1
        while end < len(data) and data[end] == data[start]:
            end += 1
        encoded.append(data[start])
        encoded += str(end - start).encode("ascii")
        start = end
    return encoded.decode("latin-1")
`,
      java: `import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

class Solution {
    String runLengthEncoding(String s) {
        byte[] data = s.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream encoded = new ByteArrayOutputStream(data.length * 2);
        for (int start = 0; start < data.length;) {
            int end = start + 1;
            while (end < data.length && data[end] == data[start]) {
                end++;
            }
            encoded.write(data[start]);
            byte[] count = Integer.toString(end - start).getBytes(StandardCharsets.US_ASCII);
            encoded.write(count, 0, count.length);
            start = end;
        }
        return new String(encoded.toByteArray(), StandardCharsets.ISO_8859_1);
    }
}
`,
    },
  ],
  'prep-strings-find-repeated-substrings-size-k': [
    {
      id: 'collision-checked-rolling-hash',
      label: 'Collision-checked rolling hash',
      goFile: 'rolling-hash.go',
      go: `func findRepeatedSubstringsSizeK(s string, k int) []string {
	if k <= 0 || len(s) < k {
		return []string{}
	}
	const base uint64 = 257
	var power uint64 = 1
	for count := 1; count < k; count++ {
		power *= base
	}
	var fingerprint uint64
	for index := 0; index < k; index++ {
		fingerprint = fingerprint*base + uint64(s[index]) + 1
	}
	counts := make(map[uint64]map[string]int)
	result := make([]string, 0)
	for start := 0; start+k <= len(s); start++ {
		if start > 0 {
			outgoing := uint64(s[start-1]) + 1
			incoming := uint64(s[start+k-1]) + 1
			fingerprint = (fingerprint-outgoing*power)*base + incoming
		}
		substring := s[start : start+k]
		bucket := counts[fingerprint]
		if bucket == nil {
			bucket = make(map[string]int)
			counts[fingerprint] = bucket
		}
		bucket[substring]++
		if bucket[substring] == 2 {
			result = append(result, substring)
		}
	}
	return result
}
`,
      python: `from typing import Dict, List

def find_repeated_substrings_size_k(s: str, k: int) -> List[str]:
    data = s.encode("utf-8")
    if k <= 0 or len(data) < k:
        return []
    base = 257
    mask = (1 << 64) - 1
    power = 1
    for _ in range(1, k):
        power = (power * base) & mask
    fingerprint = 0
    for index in range(k):
        fingerprint = (fingerprint * base + data[index] + 1) & mask
    counts: Dict[int, Dict[bytes, int]] = {}
    result: List[str] = []
    for start in range(len(data) - k + 1):
        if start:
            outgoing = data[start - 1] + 1
            incoming = data[start + k - 1] + 1
            fingerprint = ((fingerprint - outgoing * power) * base + incoming) & mask
        substring = data[start:start + k]
        bucket = counts.setdefault(fingerprint, {})
        bucket[substring] = bucket.get(substring, 0) + 1
        if bucket[substring] == 2:
            result.append(substring.decode("utf-8"))
    return result
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    List<String> findRepeatedSubstringsSizeK(String s, int k) {
        byte[] data = s.getBytes(StandardCharsets.UTF_8);
        if (k <= 0 || data.length < k) {
            return new ArrayList<>();
        }
        long base = 257;
        long power = 1;
        for (int count = 1; count < k; count++) {
            power *= base;
        }
        long fingerprint = 0;
        for (int index = 0; index < k; index++) {
            fingerprint = fingerprint * base + (data[index] & 0xFF) + 1;
        }
        Map<Long, Map<String, Integer>> counts = new HashMap<>();
        List<String> result = new ArrayList<>();
        for (int start = 0; start + k <= data.length; start++) {
            if (start > 0) {
                long outgoing = (data[start - 1] & 0xFF) + 1L;
                long incoming = (data[start + k - 1] & 0xFF) + 1L;
                fingerprint = (fingerprint - outgoing * power) * base + incoming;
            }
            byte[] substring = Arrays.copyOfRange(data, start, start + k);
            String exactKey = new String(substring, StandardCharsets.ISO_8859_1);
            Map<String, Integer> bucket = counts.computeIfAbsent(fingerprint, ignored -> new HashMap<>());
            int seen = bucket.getOrDefault(exactKey, 0) + 1;
            bucket.put(exactKey, seen);
            if (seen == 2) {
                result.add(new String(substring, StandardCharsets.UTF_8));
            }
        }
        return result;
    }
}
`,
    },
  ],
};
