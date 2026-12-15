import type { AlternativeApproach } from './alternativeApproaches';

export const STRING_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-strings-custom-sort-string': [
    {
      id: 'rank-comparator',
      label: 'Rank comparator sort',
      goFile: 'rank-comparator.go',
      go: `import "sort"

func customSortString(order string, s string) string {
	rank := [26]int{}
	for index := range rank {
		rank[index] = len(order) + index
	}
	for index := 0; index < len(order); index++ {
		rank[order[index]-'a'] = index
	}
	characters := []byte(s)
	sort.Slice(characters, func(left, right int) bool {
		return rank[characters[left]-'a'] < rank[characters[right]-'a']
	})
	return string(characters)
}
`,
      python: `def customSortString(order: str, s: str) -> str:
    rank = {character: index for index, character in enumerate(order)}
    default_rank = len(order)
    return "".join(
        sorted(
            s,
            key=lambda character: rank.get(
                character, default_rank + ord(character) - ord("a")
            ),
        )
    )
`,
      java: `import java.util.Arrays;

class Solution {
    public String customSortString(String order, String s) {
        int[] rank = new int[26];
        for (int index = 0; index < rank.length; index++) {
            rank[index] = order.length() + index;
        }
        for (int index = 0; index < order.length(); index++) {
            rank[order.charAt(index) - 'a'] = index;
        }
        Character[] characters = new Character[s.length()];
        for (int index = 0; index < s.length(); index++) {
            characters[index] = s.charAt(index);
        }
        Arrays.sort(
            characters,
            (left, right) -> Integer.compare(rank[left - 'a'], rank[right - 'a'])
        );
        StringBuilder result = new StringBuilder(s.length());
        for (char character : characters) {
            result.append(character);
        }
        return result.toString();
    }
}
`,
    },
  ],
  'prep-strings-find-all-subset-words': [
    {
      id: 'sorted-multiset-scan',
      label: 'Sorted multiset scan',
      goFile: 'sorted-multiset-scan.go',
      go: `import "sort"

func findAllSubsetWords(text string, words []string) []string {
	available := []byte(text)
	sort.Slice(available, func(left, right int) bool {
		return available[left] < available[right]
	})
	result := make([]string, 0)
	for _, word := range words {
		letters := []byte(word)
		sort.Slice(letters, func(left, right int) bool {
			return letters[left] < letters[right]
		})
		availableIndex := 0
		fits := true
		for _, letter := range letters {
			for availableIndex < len(available) && available[availableIndex] < letter {
				availableIndex++
			}
			if availableIndex == len(available) || available[availableIndex] != letter {
				fits = false
				break
			}
			availableIndex++
		}
		if fits {
			result = append(result, word)
		}
	}
	return result
}
`,
      python: `from typing import List

def find_all_subset_words(text: str, words: List[str]) -> List[str]:
    available = sorted(text.encode("utf-8"))
    result: List[str] = []
    for word in words:
        letters = sorted(word.encode("utf-8"))
        available_index = 0
        fits = True
        for letter in letters:
            while (
                available_index < len(available)
                and available[available_index] < letter
            ):
                available_index += 1
            if (
                available_index == len(available)
                or available[available_index] != letter
            ):
                fits = False
                break
            available_index += 1
        if fits:
            result.append(word)
    return result
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

class Solution {
    List<String> findAllSubsetWords(String text, String[] words) {
        byte[] available = text.getBytes(StandardCharsets.UTF_8);
        Arrays.sort(available);
        List<String> result = new ArrayList<>();
        for (String word : words) {
            byte[] letters = word.getBytes(StandardCharsets.UTF_8);
            Arrays.sort(letters);
            int availableIndex = 0;
            boolean fits = true;
            for (byte letter : letters) {
                while (
                    availableIndex < available.length
                        && available[availableIndex] < letter
                ) {
                    availableIndex++;
                }
                if (
                    availableIndex == available.length
                        || available[availableIndex] != letter
                ) {
                    fits = false;
                    break;
                }
                availableIndex++;
            }
            if (fits) {
                result.add(word);
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-strings-find-anagram-substring-indices': [
    {
      id: 'missing-character-counter',
      label: 'Missing-character counter',
      goFile: 'missing-character-counter.go',
      go: `func findAnagramSubstringIndices(s, p string) []int {
	if len(p) > len(s) {
		return []int{}
	}
	needed := [26]int{}
	for index := 0; index < len(p); index++ {
		needed[p[index]-'a']++
	}
	missing := len(p)
	left := 0
	result := make([]int, 0)
	for right := 0; right < len(s); right++ {
		character := s[right] - 'a'
		if needed[character] > 0 {
			missing--
		}
		needed[character]--
		if right-left+1 > len(p) {
			character = s[left] - 'a'
			needed[character]++
			if needed[character] > 0 {
				missing++
			}
			left++
		}
		if right-left+1 == len(p) && missing == 0 {
			result = append(result, left)
		}
	}
	return result
}
`,
      python: `from typing import List

def findAnagramSubstringIndices(s: str, p: str) -> List[int]:
    source = s.encode("utf-8")
    pattern = p.encode("utf-8")
    if len(pattern) > len(source):
        return []
    needed = [0] * 26
    for character in pattern:
        needed[character - ord("a")] += 1
    missing = len(pattern)
    left = 0
    result: List[int] = []
    for right, character in enumerate(source):
        character -= ord("a")
        if needed[character] > 0:
            missing -= 1
        needed[character] -= 1
        if right - left + 1 > len(pattern):
            character = source[left] - ord("a")
            needed[character] += 1
            if needed[character] > 0:
                missing += 1
            left += 1
        if right - left + 1 == len(pattern) and missing == 0:
            result.append(left)
    return result
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

class Solution {
    int[] findAnagramSubstringIndices(String s, String p) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        byte[] pattern = p.getBytes(StandardCharsets.UTF_8);
        if (pattern.length > source.length) {
            return new int[0];
        }
        int[] needed = new int[26];
        for (byte character : pattern) {
            needed[(character & 0xFF) - 'a']++;
        }
        int missing = pattern.length;
        int left = 0;
        List<Integer> indices = new ArrayList<>();
        for (int right = 0; right < source.length; right++) {
            int character = (source[right] & 0xFF) - 'a';
            if (needed[character] > 0) {
                missing--;
            }
            needed[character]--;
            if (right - left + 1 > pattern.length) {
                character = (source[left] & 0xFF) - 'a';
                needed[character]++;
                if (needed[character] > 0) {
                    missing++;
                }
                left++;
            }
            if (right - left + 1 == pattern.length && missing == 0) {
                indices.add(left);
            }
        }
        int[] result = new int[indices.size()];
        for (int index = 0; index < result.length; index++) {
            result[index] = indices.get(index);
        }
        return result;
    }
}
`,
    },
  ],
  'prep-strings-find-and-replace-in-string': [
    {
      id: 'right-to-left-replacements',
      label: 'Right-to-left replacements',
      goFile: 'right-to-left-replacements.go',
      go: `import "sort"

func findReplaceString(s string, indices []int, sources []string, targets []string) string {
	type operation struct {
		index  int
		source string
		target string
	}
	byIndex := map[int]operation{}
	for index, position := range indices {
		end := position + len(sources[index])
		if position >= 0 && end <= len(s) && s[position:end] == sources[index] {
			byIndex[position] = operation{position, sources[index], targets[index]}
		}
	}
	operations := make([]operation, 0, len(byIndex))
	for _, operation := range byIndex {
		operations = append(operations, operation)
	}
	sort.Slice(operations, func(left, right int) bool {
		return operations[left].index > operations[right].index
	})
	result := s
	for _, operation := range operations {
		end := operation.index + len(operation.source)
		result = result[:operation.index] + operation.target + result[end:]
	}
	return result
}
`,
      python: `from typing import List

def find_replace_string(
    s: str, indices: List[int], sources: List[str], targets: List[str]
) -> str:
    result = s.encode("utf-8")
    by_index = {}
    for index, position in enumerate(indices):
        source = sources[index].encode("utf-8")
        if position >= 0 and result.startswith(source, position):
            by_index[position] = (source, targets[index].encode("utf-8"))
    for position in sorted(by_index, reverse=True):
        source, target = by_index[position]
        result = result[:position] + target + result[position + len(source):]
    return result.decode("utf-8")
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    public String findReplaceString(
        String s, int[] indices, String[] sources, String[] targets
    ) {
        byte[] result = s.getBytes(StandardCharsets.UTF_8);
        Map<Integer, Integer> operationByIndex = new HashMap<>();
        for (int index = 0; index < indices.length; index++) {
            int position = indices[index];
            byte[] source = sources[index].getBytes(StandardCharsets.UTF_8);
            if (
                position >= 0
                    && position + source.length <= result.length
                    && matchesAt(result, position, source)
            ) {
                operationByIndex.put(position, index);
            }
        }
        List<Integer> positions = new ArrayList<>(operationByIndex.keySet());
        positions.sort(Comparator.reverseOrder());
        for (int position : positions) {
            int operation = operationByIndex.get(position);
            byte[] source = sources[operation].getBytes(StandardCharsets.UTF_8);
            int end = position + source.length;
            byte[] target = targets[operation].getBytes(StandardCharsets.UTF_8);
            byte[] replaced = new byte[result.length - source.length + target.length];
            System.arraycopy(result, 0, replaced, 0, position);
            System.arraycopy(target, 0, replaced, position, target.length);
            System.arraycopy(
                result,
                end,
                replaced,
                position + target.length,
                result.length - end
            );
            result = replaced;
        }
        return new String(result, StandardCharsets.UTF_8);
    }

    private boolean matchesAt(byte[] value, int position, byte[] source) {
        for (int index = 0; index < source.length; index++) {
            if (value[position + index] != source[index]) {
                return false;
            }
        }
        return true;
    }
}
`,
    },
  ],
  'prep-strings-is-isomorphic': [
    {
      id: 'last-seen-pairing',
      label: 'Last-seen pairing',
      goFile: 'last-seen-pairing.go',
      go: `func isIsomorphic(s, t string) bool {
	if len(s) != len(t) {
		return false
	}
	lastInSource := [256]int{}
	lastInTarget := [256]int{}
	for index := 0; index < len(s); index++ {
		sourceCharacter := s[index]
		targetCharacter := t[index]
		if lastInSource[sourceCharacter] != lastInTarget[targetCharacter] {
			return false
		}
		lastInSource[sourceCharacter] = index + 1
		lastInTarget[targetCharacter] = index + 1
	}
	return true
}
`,
      python: `def is_isomorphic(s: str, t: str) -> bool:
    source = s.encode("utf-8")
    target = t.encode("utf-8")
    if len(source) != len(target):
        return False
    last_in_source = [0] * 256
    last_in_target = [0] * 256
    for index, (source_character, target_character) in enumerate(
        zip(source, target), start=1
    ):
        if last_in_source[source_character] != last_in_target[target_character]:
            return False
        last_in_source[source_character] = index
        last_in_target[target_character] = index
    return True
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    boolean isIsomorphic(String s, String t) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        byte[] target = t.getBytes(StandardCharsets.UTF_8);
        if (source.length != target.length) {
            return false;
        }
        int[] lastInSource = new int[256];
        int[] lastInTarget = new int[256];
        for (int index = 0; index < source.length; index++) {
            int sourceCharacter = source[index] & 0xFF;
            int targetCharacter = target[index] & 0xFF;
            if (lastInSource[sourceCharacter] != lastInTarget[targetCharacter]) {
                return false;
            }
            lastInSource[sourceCharacter] = index + 1;
            lastInTarget[targetCharacter] = index + 1;
        }
        return true;
    }
}
`,
    },
  ],
  'prep-strings-longest-substring-with-unique': [
    {
      id: 'set-window',
      label: 'Set-backed sliding window',
      goFile: 'set-window.go',
      go: `func longestSubstringWithUnique(s string) int {
	inWindow := [256]bool{}
	left, longest := 0, 0
	for right := 0; right < len(s); right++ {
		for inWindow[s[right]] {
			inWindow[s[left]] = false
			left++
		}
		inWindow[s[right]] = true
		if width := right - left + 1; width > longest {
			longest = width
		}
	}
	return longest
}
`,
      python: `def longest_substring_with_unique(s: str) -> int:
    source = s.encode("utf-8")
    in_window = set()
    left = 0
    longest = 0
    for right, character in enumerate(source):
        while character in in_window:
            in_window.remove(source[left])
            left += 1
        in_window.add(character)
        longest = max(longest, right - left + 1)
    return longest
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    static int longestSubstringWithUnique(String s) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        boolean[] inWindow = new boolean[256];
        int left = 0;
        int longest = 0;
        for (int right = 0; right < source.length; right++) {
            int character = source[right] & 0xFF;
            while (inWindow[character]) {
                inWindow[source[left] & 0xFF] = false;
                left++;
            }
            inWindow[character] = true;
            longest = Math.max(longest, right - left + 1);
        }
        return longest;
    }
}
`,
    },
  ],
};
