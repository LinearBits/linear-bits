import type { AlternativeApproach } from './alternativeApproaches';

export const MISC_THIRD_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-design-version-control-snapshot': [
    {
      id: 'per-key-change-log',
      label: 'Per-key change log',
      goFile: 'per-key-change-log.go',
      go: `type versionedSnapshotValue struct {
	version int
	value   int
}

type versionControlSnapshot struct {
	version int
	values  map[string][]versionedSnapshotValue
}

func newVersionControlSnapshot() *versionControlSnapshot {
	return &versionControlSnapshot{values: make(map[string][]versionedSnapshotValue)}
}

func (vc *versionControlSnapshot) set(key string, value int) {
	vc.version++
	vc.values[key] = append(vc.values[key], versionedSnapshotValue{
		version: vc.version,
		value:   value,
	})
}

func (vc *versionControlSnapshot) get(key string, version int) (int, bool) {
	if version < 0 || version > vc.version {
		return 0, false
	}
	values := vc.values[key]
	for index := len(values) - 1; index >= 0; index-- {
		if values[index].version <= version {
			return values[index].value, true
		}
	}
	return 0, false
}

func (vc *versionControlSnapshot) currentVersion() int {
	return vc.version
}
`,
      python: `class VersionControl:
    def __init__(self):
        self._version = 0
        self._values = {}

    def set(self, key, value):
        self._version += 1
        self._values.setdefault(key, []).append((self._version, value))

    def get(self, key, version):
        if version < 0 or version > self._version:
            return [0, False]
        for saved_version, value in reversed(self._values.get(key, [])):
            if saved_version <= version:
                return [value, True]
        return [0, False]

    def current_version(self):
        return self._version
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class VersionControl {
    private int version;
    private final Map<String, List<Change>> values = new HashMap<>();
    void set(String key, int value) {
        version++;
        values.computeIfAbsent(key, ignored -> new ArrayList<>()).add(new Change(version, value));
    }

    Object[] get(String key, int targetVersion) {
        if (targetVersion < 0 || targetVersion > version) {
            return new Object[]{0, false};
        }
        List<Change> changes = values.get(key);
        if (changes != null) {
            for (int index = changes.size() - 1; index >= 0; index--) {
                Change change = changes.get(index);
                if (change.version <= targetVersion) {
                    return new Object[]{change.value, true};
                }
            }
        }
        return new Object[]{0, false};
    }

    int currentVersion() {
        return version;
    }

    private static final class Change {
        final int version;
        final int value;
        Change(int version, int value) {
            this.version = version;
            this.value = value;
        }
    }
}
`,
    },
  ],
  'prep-hash-maps-find-top-k-tweet-words-in-last': [
    {
      id: 'frequency-bucket-ranking',
      label: 'Frequency bucket ranking',
      goFile: 'frequency-bucket-ranking.go',
      go: `import "sort"

type Tweet struct {
	Word string
	Time int
}

func findTopKTweetWordsInLast(tweets []Tweet, now int, window int, k int) []string {
	if k <= 0 {
		return []string{}
	}
	counts := make(map[string]int)
	for _, tweet := range tweets {
		if tweet.Time < now-window || tweet.Time > now {
			continue
		}
		counts[tweet.Word]++
	}
	buckets := make([][]string, len(tweets)+1)
	for word, count := range counts {
		buckets[count] = append(buckets[count], word)
	}
	result := make([]string, 0, k)
	for count := len(buckets) - 1; count > 0 && len(result) < k; count-- {
		sort.Strings(buckets[count])
		for _, word := range buckets[count] {
			result = append(result, word)
			if len(result) == k {
				return result
			}
		}
	}
	return result
}
`,
      python: `def find_top_k_tweet_words_in_last(tweets, now, window, k):
    if k <= 0:
        return []
    counts = {}
    for tweet in tweets:
        word, timestamp = tweet["word"], tweet["time"]
        if now - window <= timestamp <= now:
            counts[word] = counts.get(word, 0) + 1
    buckets = [[] for _ in range(len(tweets) + 1)]
    for word, count in counts.items():
        buckets[count].append(word)
    result = []
    for count in range(len(buckets) - 1, 0, -1):
        for word in sorted(buckets[count]):
            result.append(word)
            if len(result) == k:
                return result
    return result
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

class Solution {
    static class Tweet {
        final String word;
        final int time;

        Tweet(String word, int time) {
            this.word = word;
            this.time = time;
        }
    }

    List<String> findTopKTweetWordsInLast(List<Tweet> tweets, int now, int window, int k) {
        List<String> result = new ArrayList<>();
        if (k <= 0) {
            return result;
        }
        Map<String, Integer> counts = new HashMap<>();
        for (Tweet tweet : tweets) {
            if (tweet.time >= now - window && tweet.time <= now) {
                counts.merge(tweet.word, 1, Integer::sum);
            }
        }
        List<List<String>> buckets = new ArrayList<>();
        for (int count = 0; count <= tweets.size(); count++) {
            buckets.add(new ArrayList<>());
        }
        for (Map.Entry<String, Integer> entry : counts.entrySet()) {
            buckets.get(entry.getValue()).add(entry.getKey());
        }
        for (int count = buckets.size() - 1; count > 0 && result.size() < k; count--) {
            List<String> words = buckets.get(count);
            Collections.sort(words);
            for (String word : words) {
                result.add(word);
                if (result.size() == k) {
                    return result;
                }
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-hash-maps-object-as-key': [
    {
      id: 'requested-key-set',
      label: 'Requested key set',
      goFile: 'requested-key-set.go',
      go: `type Student struct {
	ID   int
	Name string
}

type Graded struct {
	Student Student
	Grade   int
}

func objectAsKey(students []Student, grades []Graded) []Graded {
	requested := make(map[Student]bool, len(students))
	for _, student := range students {
		requested[student] = true
	}
	gradeOf := make(map[Student]int, len(requested))
	for _, row := range grades {
		if requested[row.Student] {
			gradeOf[row.Student] = row.Grade
		}
	}
	result := make([]Graded, 0, len(students))
	for _, student := range students {
		if grade, ok := gradeOf[student]; ok {
			result = append(result, Graded{Student: student, Grade: grade})
		}
	}
	return result
}
`,
      python: `from typing import Dict, List, Tuple

def object_as_key(students: List[dict], grades: List[dict]) -> List[dict]:
    requested = {(student["ID"], student["Name"]) for student in students}
    grade_of: Dict[Tuple[int, str], int] = {}
    for row in grades:
        key = (row["Student"]["ID"], row["Student"]["Name"])
        if key in requested:
            grade_of[key] = row["Grade"]
    result: List[dict] = []
    for student in students:
        key = (student["ID"], student["Name"])
        if key in grade_of:
            result.append({"Student": {"ID": key[0], "Name": key[1]}, "Grade": grade_of[key]})
    return result
`,
      java: `import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

class Solution {
    static final class Student {
        final long id;
        final String name;
        Student(long id, String name) {
            this.id = id;
            this.name = name;
        }

        @Override
        public boolean equals(Object other) {
            if (this == other) {
                return true;
            }
            if (!(other instanceof Student)) {
                return false;
            }
            Student student = (Student) other;
            return id == student.id && Objects.equals(name, student.name);
        }

        @Override
        public int hashCode() {
            return Objects.hash(id, name);
        }
    }

    static final class Graded {
        final Student student;
        final long grade;
        Graded(Student student, long grade) {
            this.student = student;
            this.grade = grade;
        }
    }

    List<Graded> objectAsKey(List<Student> students, List<Graded> grades) {
        Set<Student> requested = new HashSet<>(students);
        Map<Student, Long> gradeOf = new HashMap<>();
        for (Graded row : grades) {
            if (requested.contains(row.student)) {
                gradeOf.put(row.student, row.grade);
            }
        }
        List<Graded> result = new ArrayList<>();
        for (Student student : students) {
            Long grade = gradeOf.get(student);
            if (grade != null) {
                result.add(new Graded(student, grade));
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-math-integer-to-english-words': [
    {
      id: 'iterative-thousand-groups',
      label: 'Iterative thousand groups',
      goFile: 'iterative-thousand-groups.go',
      go: `import "strings"

func numberToWords(num int) string {
	if num == 0 {
		return "Zero"
	}
	if num < 0 {
		return ""
	}
	scales := []string{"", "Thousand", "Million", "Billion"}
	parts := []string{}
	for group := 0; num > 0; group++ {
		chunk := num % 1000
		if chunk != 0 {
			words := thousandGroupWords(chunk)
			if scales[group] != "" {
				words += " " + scales[group]
			}
			parts = append(parts, words)
		}
		num /= 1000
	}
	for left, right := 0, len(parts)-1; left < right; left, right = left+1, right-1 {
		parts[left], parts[right] = parts[right], parts[left]
	}
	return strings.Join(parts, " ")
}

func thousandGroupWords(value int) string {
	belowTwenty := []string{
		"", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
		"Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
		"Seventeen", "Eighteen", "Nineteen",
	}
	tens := []string{
		"", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety",
	}
	words := []string{}
	if value >= 100 {
		words = append(words, belowTwenty[value/100], "Hundred")
		value %= 100
	}
	if value >= 20 {
		words = append(words, tens[value/10])
		value %= 10
	}
	if value > 0 {
		words = append(words, belowTwenty[value])
	}
	return strings.Join(words, " ")
}
`,
      python: `class Solution:
    BELOW_TWENTY = [
        "",
        "One",
        "Two",
        "Three",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
        "Ten",
        "Eleven",
        "Twelve",
        "Thirteen",
        "Fourteen",
        "Fifteen",
        "Sixteen",
        "Seventeen",
        "Eighteen",
        "Nineteen",
    ]
    TENS = [
        "",
        "",
        "Twenty",
        "Thirty",
        "Forty",
        "Fifty",
        "Sixty",
        "Seventy",
        "Eighty",
        "Ninety",
    ]
    SCALES = ("", "Thousand", "Million", "Billion")

    def numberToWords(self, num):
        if num == 0:
            return "Zero"
        if num < 0:
            return ""
        parts = []
        scale_index = 0
        while num:
            chunk = num % 1000
            if chunk:
                words = self._thousand_group_words(chunk)
                if self.SCALES[scale_index]:
                    words += " " + self.SCALES[scale_index]
                parts.append(words)
            num //= 1000
            scale_index += 1
        return " ".join(reversed(parts))

    def _thousand_group_words(self, value):
        words = []
        if value >= 100:
            words.extend((self.BELOW_TWENTY[value // 100], "Hundred"))
            value %= 100
        if value >= 20:
            words.append(self.TENS[value // 10])
            value %= 10
        if value:
            words.append(self.BELOW_TWENTY[value])
        return " ".join(words)
`,
      java: `import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class Solution {
    private static final String[] BELOW_TWENTY = {
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
        "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
        "Seventeen", "Eighteen", "Nineteen"
    };
    private static final String[] TENS = {
        "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"
    };
    private static final String[] SCALES = {"", "Thousand", "Million", "Billion"};
    public String numberToWords(int num) {
        if (num == 0) {
            return "Zero";
        }
        if (num < 0) {
            return "";
        }
        List<String> parts = new ArrayList<>();
        int scaleIndex = 0;
        while (num > 0) {
            int chunk = num % 1000;
            if (chunk != 0) {
                String words = thousandGroupWords(chunk);
                if (!SCALES[scaleIndex].isEmpty()) {
                    words += " " + SCALES[scaleIndex];
                }
                parts.add(words);
            }
            num /= 1000;
            scaleIndex++;
        }
        Collections.reverse(parts);
        return String.join(" ", parts);
    }

    private String thousandGroupWords(int value) {
        List<String> words = new ArrayList<>();
        if (value >= 100) {
            words.add(BELOW_TWENTY[value / 100]);
            words.add("Hundred");
            value %= 100;
        }
        if (value >= 20) {
            words.add(TENS[value / 10]);
            value %= 10;
        }
        if (value > 0) {
            words.add(BELOW_TWENTY[value]);
        }
        return String.join(" ", words);
    }
}
`,
    },
  ],
  'prep-math-is-strobogrammatic-number': [
    {
      id: 'rotated-string-build',
      label: 'Rotated string build',
      goFile: 'rotated-string-build.go',
      go: `func isStrobogrammaticNumber(s string) bool {
	rotated := make([]byte, len(s))
	for source := len(s) - 1; source >= 0; source-- {
		var value byte
		switch s[source] {
		case '0', '1', '8':
			value = s[source]
		case '6':
			value = '9'
		case '9':
			value = '6'
		default:
			return false
		}
		rotated[len(s)-1-source] = value
	}
	return string(rotated) == s
}
`,
      python: `def is_strobogrammatic_number(text):
    rotation = {"0": "0", "1": "1", "6": "9", "8": "8", "9": "6"}
    rotated = []
    for character in reversed(text):
        value = rotation.get(character)
        if value is None:
            return False
        rotated.append(value)
    return "".join(rotated) == text
`,
      java: `class Solution {
    boolean isStrobogrammaticNumber(String text) {
        StringBuilder rotated = new StringBuilder(text.length());
        for (int index = text.length() - 1; index >= 0; index--) {
            char value;
            switch (text.charAt(index)) {
                case '0':
                case '1':
                case '8':
                    value = text.charAt(index);
                    break;
                case '6':
                    value = '9';
                    break;
                case '9':
                    value = '6';
                    break;
                default:
                    return false;
            }
            rotated.append(value);
        }
        return rotated.toString().equals(text);
    }
}
`,
    },
  ],
  'prep-math-log-two': [
    {
      id: 'integer-bit-length',
      label: 'Integer bit length',
      goFile: 'integer-bit-length.go',
      go: `import "math/bits"

func logTwo(n int) int {
	if n <= 0 {
		return -1
	}
	return bits.Len(uint(n)) - 1
}
`,
      python: `def log_two(n):
    if n <= 0:
        return -1
    return n.bit_length() - 1
`,
      java: `class Solution {
    static long logTwo(long n) {
        if (n <= 0) {
            return -1;
        }
        return Long.SIZE - 1 - Long.numberOfLeadingZeros(n);
    }
}
`,
    },
  ],
};
