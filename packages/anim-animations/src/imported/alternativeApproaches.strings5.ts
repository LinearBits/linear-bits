import type { AlternativeApproach } from './alternativeApproaches';

export const STRING_FIFTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-strings-count-words-obtained-after-adding-a-letter': [
    {
      id: 'sorted-deletion-lookup',
      label: 'Sorted deletion lookup',
      goFile: 'sorted-deletion-lookup.go',
      go: `import "sort"

func wordCount(startWords []string, targetWords []string) int {
	normalize := func(word string) string {
		letters := []byte(word)
		sort.Slice(letters, func(left, right int) bool {
			return letters[left] < letters[right]
		})
		return string(letters)
	}
	starts := make(map[string]struct{}, len(startWords))
	for _, word := range startWords {
		starts[normalize(word)] = struct{}{}
	}
	count := 0
	for _, target := range targetWords {
		normalized := normalize(target)
		for index := 0; index < len(normalized); index++ {
			candidate := normalized[:index] + normalized[index+1:]
			if _, found := starts[candidate]; found {
				count++
				break
			}
		}
	}
	return count
}
`,
      python: `from typing import List

def word_count(start_words: List[str], target_words: List[str]) -> int:
    starts = {"".join(sorted(word)) for word in start_words}
    count = 0
    for target in target_words:
        normalized = "".join(sorted(target))
        if any(
            normalized[:index] + normalized[index + 1 :] in starts
            for index in range(len(normalized))
        ):
            count += 1
    return count
`,
      java: `import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

class Solution {
    public int wordCount(String[] startWords, String[] targetWords) {
        Set<String> starts = new HashSet<>();
        for (String word : startWords) {
            starts.add(normalize(word));
        }
        int count = 0;
        for (String target : targetWords) {
            String normalized = normalize(target);
            for (int index = 0; index < normalized.length(); index++) {
                String candidate = normalized.substring(0, index) + normalized.substring(index + 1);
                if (starts.contains(candidate)) {
                    count++;
                    break;
                }
            }
        }
        return count;
    }

    private String normalize(String word) {
        char[] letters = word.toCharArray();
        Arrays.sort(letters);
        return new String(letters);
    }
}
`,
    },
  ],
  'prep-strings-group-shifted-strings': [
    {
      id: 'first-letter-normalization',
      label: 'First-letter normalization',
      goFile: 'first-letter-normalization.go',
      go: `func groupStrings(words []string) [][]string {
	groups := make(map[string][]string)
	for _, word := range words {
		key := normalizeShift(word)
		groups[key] = append(groups[key], word)
	}
	result := make([][]string, 0, len(groups))
	for _, group := range groups {
		result = append(result, group)
	}
	return result
}

func normalizeShift(word string) string {
	if len(word) == 0 {
		return ""
	}
	normalized := make([]byte, len(word))
	offset := int(word[0] - 'a')
	for index := range word {
		normalized[index] = byte((int(word[index]-'a')-offset+26)%26) + 'a'
	}
	return string(normalized)
}
`,
      python: `from typing import Dict, List

def group_strings(words: List[str]) -> List[List[str]]:
    groups: Dict[str, List[str]] = {}
    for word in words:
        key = normalize_shift(word)
        groups.setdefault(key, []).append(word)
    return list(groups.values())

def normalize_shift(word: str) -> str:
    if not word:
        return ""
    offset = ord(word[0]) - ord("a")
    return "".join(
        chr((ord(character) - ord("a") - offset) % 26 + ord("a"))
        for character in word
    )
`,
      java: `import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

class Solution {
    public List<List<String>> groupStrings(String[] strings) {
        Map<String, List<String>> groups = new LinkedHashMap<>();
        for (String word : strings) {
            String key = normalizeShift(word);
            groups.computeIfAbsent(key, ignored -> new ArrayList<>()).add(word);
        }
        return new ArrayList<>(groups.values());
    }

    private String normalizeShift(String word) {
        if (word.isEmpty()) {
            return "";
        }
        char[] normalized = new char[word.length()];
        int offset = word.charAt(0) - 'a';
        for (int index = 0; index < word.length(); index++) {
            normalized[index] = (char) ((word.charAt(index) - 'a' - offset + 26) % 26 + 'a');
        }
        return new String(normalized);
    }
}
`,
    },
  ],
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation': [
    {
      id: 'mutable-binary-simulation',
      label: 'Mutable binary simulation',
      goFile: 'mutable-binary-simulation.go',
      go: `func numSteps(s string) int {
	digits := []byte(s)
	steps := 0
	for len(digits) > 1 {
		last := len(digits) - 1
		if digits[last] == '0' {
			digits = digits[:last]
		} else {
			index := last
			for index >= 0 && digits[index] == '1' {
				digits[index] = '0'
				index--
			}
			if index < 0 {
				digits = append([]byte{'1'}, digits...)
			} else {
				digits[index] = '1'
			}
		}
		steps++
	}
	return steps
}
`,
      python: `def num_steps(s: str) -> int:
    digits = list(s)
    steps = 0
    while len(digits) > 1:
        if digits[-1] == "0":
            digits.pop()
        else:
            index = len(digits) - 1
            while index >= 0 and digits[index] == "1":
                digits[index] = "0"
                index -= 1
            if index < 0:
                digits.insert(0, "1")
            else:
                digits[index] = "1"
        steps += 1
    return steps
`,
      java: `class Solution {
    public int numSteps(String s) {
        StringBuilder digits = new StringBuilder(s);
        int steps = 0;
        while (digits.length() > 1) {
            int last = digits.length() - 1;
            if (digits.charAt(last) == '0') {
                digits.deleteCharAt(last);
            } else {
                int index = last;
                while (index >= 0 && digits.charAt(index) == '1') {
                    digits.setCharAt(index, '0');
                    index--;
                }
                if (index < 0) {
                    digits.insert(0, '1');
                } else {
                    digits.setCharAt(index, '1');
                }
            }
            steps++;
        }
        return steps;
    }
}
`,
    },
  ],
  'prep-strings-reverse-words-in-a-string': [
    {
      id: 'backward-word-scan',
      label: 'Backward word scan',
      goFile: 'backward-word-scan.go',
      go: `import "strings"

func reverseWords(s string) string {
	words := make([]string, 0)
	for end := len(s) - 1; end >= 0; {
		for end >= 0 && s[end] == ' ' {
			end--
		}
		if end < 0 {
			break
		}
		start := end
		for start >= 0 && s[start] != ' ' {
			start--
		}
		words = append(words, s[start+1:end+1])
		end = start - 1
	}
	return strings.Join(words, " ")
}
`,
      python: `def reverse_words(s: str) -> str:
    words = []
    end = len(s) - 1
    while end >= 0:
        while end >= 0 and s[end] == " ":
            end -= 1
        if end < 0:
            break
        start = end
        while start >= 0 and s[start] != " ":
            start -= 1
        words.append(s[start + 1 : end + 1])
        end = start - 1
    return " ".join(words)
`,
      java: `class Solution {
    public String reverseWords(String s) {
        StringBuilder result = new StringBuilder(s.length());
        int end = s.length() - 1;
        while (end >= 0) {
            while (end >= 0 && s.charAt(end) == ' ') {
                end--;
            }
            if (end < 0) {
                break;
            }
            int start = end;
            while (start >= 0 && s.charAt(start) != ' ') {
                start--;
            }
            if (result.length() > 0) {
                result.append(' ');
            }
            result.append(s, start + 1, end + 1);
            end = start - 1;
        }
        return result.toString();
    }
}
`,
    },
  ],
  'prep-strings-swap-even-odd': [
    {
      id: 'index-partner-reconstruction',
      label: 'Index-partner reconstruction',
      goFile: 'index-partner-reconstruction.go',
      go: `func swapEvenOdd(s string) string {
	source := []byte(s)
	result := make([]byte, len(source))
	for index := range source {
		partner := index - 1
		if index%2 == 0 {
			partner = index + 1
		}
		if partner >= 0 && partner < len(source) {
			result[index] = source[partner]
		} else {
			result[index] = source[index]
		}
	}
	return string(result)
}
`,
      python: `def swap_even_odd(s: str) -> str:
    source = list(s)
    result = source.copy()
    for index in range(len(source)):
        partner = index + 1 if index % 2 == 0 else index - 1
        if 0 <= partner < len(source):
            result[index] = source[partner]
    return "".join(result)
`,
      java: `class Solution {
    public String swapEvenOdd(String s) {
        char[] source = s.toCharArray();
        char[] result = source.clone();
        for (int index = 0; index < source.length; index++) {
            int partner = index % 2 == 0 ? index + 1 : index - 1;
            if (partner >= 0 && partner < source.length) {
                result[index] = source[partner];
            }
        }
        return new String(result);
    }
}
`,
    },
  ],
  'prep-strings-text-justification': [
    {
      id: 'cyclic-gap-distribution',
      label: 'Cyclic gap distribution',
      goFile: 'cyclic-gap-distribution.go',
      go: `import "strings"

func fullJustify(words []string, maxWidth int) []string {
	result := make([]string, 0)
	for start := 0; start < len(words); {
		end := start
		letters := 0
		for end < len(words) && letters+len(words[end])+(end-start) <= maxWidth {
			letters += len(words[end])
			end++
		}
		gaps := end - start - 1
		if end == len(words) || gaps == 0 {
			line := strings.Join(words[start:end], " ")
			result = append(result, line+strings.Repeat(" ", maxWidth-len(line)))
		} else {
			gapSizes := make([]int, gaps)
			for space := 0; space < maxWidth-letters; space++ {
				gapSizes[space%gaps]++
			}
			var line strings.Builder
			line.Grow(maxWidth)
			for index := start; index < end; index++ {
				line.WriteString(words[index])
				if index < end-1 {
					line.WriteString(strings.Repeat(" ", gapSizes[index-start]))
				}
			}
			result = append(result, line.String())
		}
		start = end
	}
	return result
}
`,
      python: `from typing import List

def full_justify(words: List[str], max_width: int) -> List[str]:
    result: List[str] = []
    start = 0
    while start < len(words):
        end = start
        letters = 0
        while end < len(words) and letters + len(words[end]) + end - start <= max_width:
            letters += len(words[end])
            end += 1
        gaps = end - start - 1
        if end == len(words) or gaps == 0:
            line = " ".join(words[start:end])
            result.append(line + " " * (max_width - len(line)))
        else:
            gap_sizes = [0] * gaps
            for space in range(max_width - letters):
                gap_sizes[space % gaps] += 1
            parts = []
            for index in range(start, end):
                parts.append(words[index])
                if index < end - 1:
                    parts.append(" " * gap_sizes[index - start])
            result.append("".join(parts))
        start = end
    return result
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public List<String> fullJustify(String[] words, int maxWidth) {
        List<String> result = new ArrayList<>();
        int start = 0;
        while (start < words.length) {
            int end = start;
            int letters = 0;
            while (end < words.length && letters + words[end].length() + end - start <= maxWidth) {
                letters += words[end].length();
                end++;
            }
            int gaps = end - start - 1;
            if (end == words.length || gaps == 0) {
                StringBuilder line = new StringBuilder(maxWidth);
                for (int index = start; index < end; index++) {
                    if (index > start) {
                        line.append(' ');
                    }
                    line.append(words[index]);
                }
                while (line.length() < maxWidth) {
                    line.append(' ');
                }
                result.add(line.toString());
            } else {
                int[] gapSizes = new int[gaps];
                for (int space = 0; space < maxWidth - letters; space++) {
                    gapSizes[space % gaps]++;
                }
                StringBuilder line = new StringBuilder(maxWidth);
                for (int index = start; index < end; index++) {
                    line.append(words[index]);
                    if (index < end - 1) {
                        appendSpaces(line, gapSizes[index - start]);
                    }
                }
                result.add(line.toString());
            }
            start = end;
        }
        return result;
    }

    private void appendSpaces(StringBuilder line, int count) {
        for (int index = 0; index < count; index++) {
            line.append(' ');
        }
    }
}
`,
    },
  ],
};
