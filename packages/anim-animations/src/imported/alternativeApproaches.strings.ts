import type { AlternativeApproach } from './alternativeApproaches';

export const STRING_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-strings-is-anagram': [
    {
      id: 'sorted-byte-comparison',
      label: 'Sorted byte comparison',
      goFile: 'sorted-bytes.go',
      go: `import "sort"

func isAnagram(s, t string) bool {
	if len(s) != len(t) {
		return false
	}
	left, right := []byte(s), []byte(t)
	sort.Slice(left, func(i, j int) bool { return left[i] < left[j] })
	sort.Slice(right, func(i, j int) bool { return right[i] < right[j] })
	for index := range left {
		if left[index] != right[index] {
			return false
		}
	}
	return true
}
`,
      python: `def is_anagram(s: str, t: str) -> bool:
    left = sorted(s.encode('utf-8'))
    right = sorted(t.encode('utf-8'))
    return left == right
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.Arrays;

class Solution {
    boolean isAnagram(String s, String t) {
        byte[] left = s.getBytes(StandardCharsets.UTF_8);
        byte[] right = t.getBytes(StandardCharsets.UTF_8);
        if (left.length != right.length) {
            return false;
        }
        Arrays.sort(left);
        Arrays.sort(right);
        return Arrays.equals(left, right);
    }
}
`,
    },
  ],
  'prep-strings-is-palindrome': [
    {
      id: 'normalize-and-reverse',
      label: 'Normalize and reverse',
      goFile: 'normalize-and-reverse.go',
      go: `func isPalindrome(s string) bool {
	filtered := make([]byte, 0, len(s))
	for i := 0; i < len(s); i++ {
		if palindromeASCIIAlnum(s[i]) {
			filtered = append(filtered, palindromeLower(s[i]))
		}
	}
	for left, right := 0, len(filtered)-1; left < right; left, right = left+1, right-1 {
		if filtered[left] != filtered[right] {
			return false
		}
	}
	return true
}

func palindromeASCIIAlnum(value byte) bool {
	return (value >= 'a' && value <= 'z') || (value >= 'A' && value <= 'Z') || (value >= '0' && value <= '9')
}

func palindromeLower(value byte) byte {
	if value >= 'A' && value <= 'Z' {
		return value - 'A' + 'a'
	}
	return value
}
`,
      python: `def is_palindrome(s: str) -> bool:
    filtered = bytearray()
    for value in s.encode('utf-8'):
        if _ascii_alnum(value):
            filtered.append(_ascii_lower(value))
    return filtered == filtered[::-1]

def _ascii_alnum(value: int) -> bool:
    return (
        ord('a') <= value <= ord('z')
        or ord('A') <= value <= ord('Z')
        or ord('0') <= value <= ord('9')
    )

def _ascii_lower(value: int) -> int:
    if ord('A') <= value <= ord('Z'):
        return value - ord('A') + ord('a')
    return value
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    boolean isPalindrome(String s) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        byte[] filtered = new byte[source.length];
        int length = 0;
        for (byte value : source) {
            if (asciiAlnum(value)) {
                filtered[length++] = asciiLower(value);
            }
        }
        for (int left = 0, right = length - 1; left < right; left++, right--) {
            if (filtered[left] != filtered[right]) {
                return false;
            }
        }
        return true;
    }

    private boolean asciiAlnum(byte value) {
        int character = value & 0xFF;
        return (character >= 'a' && character <= 'z')
            || (character >= 'A' && character <= 'Z')
            || (character >= '0' && character <= '9');
    }

    private byte asciiLower(byte value) {
        int character = value & 0xFF;
        if (character >= 'A' && character <= 'Z') {
            return (byte) (character - 'A' + 'a');
        }
        return value;
    }
}
`,
    },
  ],
  'prep-strings-longest-common-prefix': [
    {
      id: 'lexicographic-endpoints',
      label: 'Lexicographic endpoints',
      goFile: 'lexicographic-endpoints.go',
      go: `func longestCommonPrefix(strs []string) string {
	if len(strs) == 0 {
		return ""
	}
	smallest, largest := strs[0], strs[0]
	for _, value := range strs[1:] {
		if value < smallest {
			smallest = value
		}
		if value > largest {
			largest = value
		}
	}
	index := 0
	for index < len(smallest) && index < len(largest) && smallest[index] == largest[index] {
		index++
	}
	return smallest[:index]
}
`,
      python: `def longest_common_prefix(strs: list[str]) -> str:
    if len(strs) == 0:
        return ""
    smallest, largest = min(strs), max(strs)
    index = 0
    while index < len(smallest) and index < len(largest) and smallest[index] == largest[index]:
        index += 1
    return smallest[:index]
`,
      java: `class Solution {
    String longestCommonPrefix(String[] strs) {
        if (strs.length == 0) {
            return "";
        }
        String smallest = strs[0];
        String largest = strs[0];
        for (int index = 1; index < strs.length; index++) {
            if (strs[index].compareTo(smallest) < 0) {
                smallest = strs[index];
            }
            if (strs[index].compareTo(largest) > 0) {
                largest = strs[index];
            }
        }
        int prefixLength = 0;
        while (
            prefixLength < smallest.length()
                && prefixLength < largest.length()
                && smallest.charAt(prefixLength) == largest.charAt(prefixLength)
        ) {
            prefixLength++;
        }
        return smallest.substring(0, prefixLength);
    }
}
`,
    },
  ],
  'prep-strings-find-first-unique-character': [
    {
      id: 'nested-byte-scan',
      label: 'Nested byte scan',
      goFile: 'nested-scan.go',
      go: `func findFirstUniqueCharacter(s string) int {
	for index := 0; index < len(s); index++ {
		unique := true
		for other := 0; other < len(s); other++ {
			if index != other && s[index] == s[other] {
				unique = false
				break
			}
		}
		if unique {
			return index
		}
	}
	return -1
}
`,
      python: `def find_first_unique_character(s: str) -> int:
    value = s.encode('utf-8')
    for index, character in enumerate(value):
        unique = True
        for other_index, other_character in enumerate(value):
            if index != other_index and character == other_character:
                unique = False
                break
        if unique:
            return index
    return -1
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    int findFirstUniqueCharacter(String s) {
        byte[] value = s.getBytes(StandardCharsets.UTF_8);
        for (int index = 0; index < value.length; index++) {
            boolean unique = true;
            for (int other = 0; other < value.length; other++) {
                if (index != other && value[index] == value[other]) {
                    unique = false;
                    break;
                }
            }
            if (unique) {
                return index;
            }
        }
        return -1;
    }
}
`,
    },
  ],
  'prep-strings-ransom-note': [
    {
      id: 'sorted-two-pointers',
      label: 'Sorted two pointers',
      goFile: 'sorted-two-pointers.go',
      go: `import "sort"

func ransomNote(ransomNote, magazine string) bool {
	note := []byte(ransomNote)
	letters := []byte(magazine)
	if len(note) > len(letters) {
		return false
	}
	sort.Slice(note, func(i, j int) bool { return note[i] < note[j] })
	sort.Slice(letters, func(i, j int) bool { return letters[i] < letters[j] })
	letterIndex := 0
	for _, needed := range note {
		for letterIndex < len(letters) && letters[letterIndex] < needed {
			letterIndex++
		}
		if letterIndex == len(letters) || letters[letterIndex] != needed {
			return false
		}
		letterIndex++
	}
	return true
}
`,
      python: `def ransom_note(ransom_note: str, magazine: str) -> bool:
    note = sorted(ransom_note.encode('utf-8'))
    letters = sorted(magazine.encode('utf-8'))
    if len(note) > len(letters):
        return False
    letter_index = 0
    for needed in note:
        while letter_index < len(letters) and letters[letter_index] < needed:
            letter_index += 1
        if letter_index == len(letters) or letters[letter_index] != needed:
            return False
        letter_index += 1
    return True
`,
      java: `import java.nio.charset.StandardCharsets;
import java.util.Arrays;

class Solution {
    boolean ransomNote(String ransomNote, String magazine) {
        byte[] note = ransomNote.getBytes(StandardCharsets.UTF_8);
        byte[] letters = magazine.getBytes(StandardCharsets.UTF_8);
        if (note.length > letters.length) {
            return false;
        }
        Arrays.sort(note);
        Arrays.sort(letters);
        int letterIndex = 0;
        for (byte needed : note) {
            while (letterIndex < letters.length && letters[letterIndex] < needed) {
                letterIndex++;
            }
            if (letterIndex == letters.length || letters[letterIndex] != needed) {
                return false;
            }
            letterIndex++;
        }
        return true;
    }
}
`,
    },
  ],
  'prep-strings-rotate-string': [
    {
      id: 'exhaustive-rotation-check',
      label: 'Exhaustive rotation check',
      goFile: 'exhaustive-rotations.go',
      go: `func rotateString(s, goal string) bool {
	if len(s) != len(goal) {
		return false
	}
	if len(s) == 0 {
		return true
	}
	for shift := 0; shift < len(s); shift++ {
		matches := true
		for index := 0; index < len(s); index++ {
			if s[(index+shift)%len(s)] != goal[index] {
				matches = false
				break
			}
		}
		if matches {
			return true
		}
	}
	return false
}
`,
      python: `def rotate_string(s: str, goal: str) -> bool:
    source = s.encode('utf-8')
    target = goal.encode('utf-8')
    if len(source) != len(target):
        return False
    if not source:
        return True
    for shift in range(len(source)):
        if all(source[(index + shift) % len(source)] == target[index] for index in range(len(source))):
            return True
    return False
`,
      java: `import java.nio.charset.StandardCharsets;

class Solution {
    boolean rotateString(String s, String goal) {
        byte[] source = s.getBytes(StandardCharsets.UTF_8);
        byte[] target = goal.getBytes(StandardCharsets.UTF_8);
        if (source.length != target.length) {
            return false;
        }
        if (source.length == 0) {
            return true;
        }
        for (int shift = 0; shift < source.length; shift++) {
            boolean matches = true;
            for (int index = 0; index < source.length; index++) {
                if (source[(index + shift) % source.length] != target[index]) {
                    matches = false;
                    break;
                }
            }
            if (matches) {
                return true;
            }
        }
        return false;
    }
}
`,
    },
  ],
};
