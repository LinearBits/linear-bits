import type { AlternativeApproach } from './alternativeApproaches';

export const DESIGN_FIFTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'imp-84-student-attendance-record-ii': [
    {
      id: 'split-around-single-absence',
      label: 'Split around the single absence',
      goFile: 'split-around-single-absence.go',
      go: `func checkRecord(n int) int {
	const mod int64 = 1_000_000_007
	withoutAbsence := make([]int64, n+1)
	withoutAbsence[0] = 1
	if n >= 1 {
		withoutAbsence[1] = 2
	}
	if n >= 2 {
		withoutAbsence[2] = 4
	}
	for length := 3; length <= n; length++ {
		withoutAbsence[length] = (withoutAbsence[length-1] + withoutAbsence[length-2] + withoutAbsence[length-3]) % mod
	}
	total := withoutAbsence[n]
	for before := 0; before < n; before++ {
		total = (total + withoutAbsence[before]*withoutAbsence[n-1-before]) % mod
	}
	return int(total)
}
`,
      python: `def check_record(n: int) -> int:
    modulus = 1_000_000_007
    without_absence = [0] * (n + 1)
    without_absence[0] = 1
    if n >= 1:
        without_absence[1] = 2
    if n >= 2:
        without_absence[2] = 4
    for length in range(3, n + 1):
        without_absence[length] = (
            without_absence[length - 1]
            + without_absence[length - 2]
            + without_absence[length - 3]
        ) % modulus
    total = without_absence[n]
    for before in range(n):
        total = (total + without_absence[before] * without_absence[n - 1 - before]) % modulus
    return total
`,
      java: `class Solution {
    public int checkRecord(int n) {
        long modulus = 1_000_000_007L;
        long[] withoutAbsence = new long[n + 1];
        withoutAbsence[0] = 1;
        if (n >= 1) {
            withoutAbsence[1] = 2;
        }
        if (n >= 2) {
            withoutAbsence[2] = 4;
        }
        for (int length = 3; length <= n; length++) {
            withoutAbsence[length] = (
                withoutAbsence[length - 1]
                + withoutAbsence[length - 2]
                + withoutAbsence[length - 3]
            ) % modulus;
        }
        long total = withoutAbsence[n];
        for (int before = 0; before < n; before++) {
            total = (total + withoutAbsence[before] * withoutAbsence[n - 1 - before]) % modulus;
        }
        return (int) total;
    }
}
`,
    },
  ],
  'imp-85-valid-palindrome-iii': [
    {
      id: 'interval-minimum-deletions-dp',
      label: 'Interval minimum-deletions DP',
      goFile: 'interval-minimum-deletions-dp.go',
      go: `func isValidPalindrome(s string, k int) bool {
	n := len(s)
	deletions := make([][]int, n)
	for index := range deletions {
		deletions[index] = make([]int, n)
	}
	for length := 2; length <= n; length++ {
		for left := 0; left+length <= n; left++ {
			right := left + length - 1
			if s[left] == s[right] {
				deletions[left][right] = deletions[left+1][right-1]
			} else {
				removeLeft := deletions[left+1][right]
				removeRight := deletions[left][right-1]
				if removeLeft < removeRight {
					deletions[left][right] = removeLeft + 1
				} else {
					deletions[left][right] = removeRight + 1
				}
			}
		}
	}
	return n == 0 || deletions[0][n-1] <= k
}
`,
      python: `def is_valid_palindrome(s: str, k: int) -> bool:
    n = len(s)
    deletions = [[0] * n for _ in range(n)]
    for length in range(2, n + 1):
        for left in range(n - length + 1):
            right = left + length - 1
            if s[left] == s[right]:
                deletions[left][right] = deletions[left + 1][right - 1]
            else:
                deletions[left][right] = 1 + min(deletions[left + 1][right], deletions[left][right - 1])
    return n == 0 or deletions[0][n - 1] <= k
`,
      java: `class Solution {
    public boolean isValidPalindrome(String s, int k) {
        int n = s.length();
        int[][] deletions = new int[n][n];
        for (int length = 2; length <= n; length++) {
            for (int left = 0; left + length <= n; left++) {
                int right = left + length - 1;
                if (s.charAt(left) == s.charAt(right)) {
                    deletions[left][right] = deletions[left + 1][right - 1];
                } else {
                    deletions[left][right] = 1 + Math.min(deletions[left + 1][right], deletions[left][right - 1]);
                }
            }
        }
        return n == 0 || deletions[0][n - 1] <= k;
    }
}
`,
    },
  ],
  'prep-design-guess-the-word': [
    {
      id: 'expected-survivors-guessing',
      label: 'Fewest expected survivors (average-case pick)',
      goFile: 'expected-survivors-guessing.go',
      go: `type Master interface {
	Guess(word string) int
}

type FakeMaster struct {
	secret string
	calls  int
}

func (m *FakeMaster) Guess(word string) int {
	m.calls++
	return matchingPositions(word, m.secret)
}

func matchingPositions(first string, second string) int {
	count := 0
	for index := range first {
		if first[index] == second[index] {
			count++
		}
	}
	return count
}

// findSecretWord guesses the candidate whose match-count groups have the
// smallest sum of squared sizes: the fewest survivors on average when the
// secret could be any remaining candidate.
func findSecretWord(words []string, master Master) {
	candidates := append([]string(nil), words...)
	for turn := 0; turn < 10 && len(candidates) > 0; turn++ {
		guess, fewest := candidates[0], len(candidates)*len(candidates)+1
		for _, option := range candidates {
			groups := make([]int, len(option)+1)
			for _, candidate := range candidates {
				groups[matchingPositions(option, candidate)]++
			}
			weight := 0
			for _, size := range groups {
				weight += size * size
			}
			if weight < fewest {
				guess, fewest = option, weight
			}
		}
		score := master.Guess(guess)
		if score == len(guess) {
			return
		}
		next := make([]string, 0)
		for _, candidate := range candidates {
			if matchingPositions(candidate, guess) == score {
				next = append(next, candidate)
			}
		}
		candidates = next
	}
}
`,
      python: `from typing import List

class Master:
    def guess(self, word: str) -> int:
        raise NotImplementedError

def find_secret_word(words: List[str], master: Master) -> None:
    candidates = list(words)

    def matches(first: str, second: str) -> int:
        return sum(left == right for left, right in zip(first, second))

    def squared_group_sizes(option: str) -> int:
        groups = [0] * (len(option) + 1)
        for candidate in candidates:
            groups[matches(option, candidate)] += 1
        return sum(size * size for size in groups)
    for _ in range(10):
        if not candidates:
            return
        guess = min(candidates, key=squared_group_sizes)
        score = master.guess(guess)
        if score == len(guess):
            return
        candidates = [candidate for candidate in candidates if matches(candidate, guess) == score]`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    boolean findSecretWord(String secret, String[] words) {
        List<String> candidates = new ArrayList<>(List.of(words));
        for (int turn = 0; turn < 10 && !candidates.isEmpty(); turn++) {
            String guess = candidates.get(0);
            int fewest = candidates.size() * candidates.size() + 1;
            for (String option : candidates) {
                int[] groups = new int[option.length() + 1];
                for (String candidate : candidates) {
                    groups[matches(option, candidate)]++;
                }
                int weight = 0;
                for (int size : groups) {
                    weight += size * size;
                }
                if (weight < fewest) {
                    fewest = weight;
                    guess = option;
                }
            }
            int score = matches(guess, secret);
            if (score == guess.length()) {
                return true;
            }
            List<String> next = new ArrayList<>();
            for (String candidate : candidates) {
                if (matches(candidate, guess) == score) {
                    next.add(candidate);
                }
            }
            candidates = next;
        }
        return false;
    }

    private int matches(String first, String second) {
        int count = 0;
        for (int index = 0; index < first.length(); index++) {
            if (first.charAt(index) == second.charAt(index)) {
                count++;
            }
        }
        return count;
    }
}
`,
    },
  ],
  'prep-design-sequentially-ordinal-rank-tracker': [
    {
      id: 'deferred-full-ranking-sort',
      label: 'Deferred full-ranking sort',
      goFile: 'deferred-full-ranking-sort.go',
      go: `import "sort"

type location struct {
	name  string
	score int
}

type SORTracker struct {
	locations []location
	requests  int
}

func Constructor() SORTracker {
	return SORTracker{}
}

func (t *SORTracker) Add(name string, score int) {
	t.locations = append(t.locations, location{name: name, score: score})
}

func (t *SORTracker) Get() string {
	ranked := append([]location(nil), t.locations...)
	sort.Slice(ranked, func(i int, j int) bool {
		if ranked[i].score == ranked[j].score {
			return ranked[i].name < ranked[j].name
		}
		return ranked[i].score > ranked[j].score
	})
	result := ranked[t.requests].name
	t.requests++
	return result
}
`,
      python: `from dataclasses import dataclass

@dataclass
class _Location:
    name: str
    score: int

class SORTracker:
    def __init__(self):
        self.locations: list[_Location] = []
        self.requests = 0

    def add(self, name: str, score: int) -> None:
        self.locations.append(_Location(name, score))

    def get(self) -> str:
        ranked = sorted(self.locations, key=lambda location: (-location.score, location.name))
        result = ranked[self.requests].name
        self.requests += 1
        return result
`,
      java: `import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

class SORTracker {
    private static final class Location {
        final String name;
        final int score;
        Location(String name, int score) {
            this.name = name;
            this.score = score;
        }
    }

    private final List<Location> locations = new ArrayList<>();
    private int requests;
    public void add(String name, int score) {
        locations.add(new Location(name, score));
    }

    public String get() {
        List<Location> ranked = new ArrayList<>(locations);
        ranked.sort(
            Comparator.comparingInt((Location location) -> location.score)
                .reversed()
                .thenComparing(location -> location.name)
        );
        return ranked.get(requests++).name;
    }
}
`,
    },
  ],
  'prep-design-tiny-url': [
    {
      id: 'decimal-counter-short-codes',
      label: 'Decimal counter short codes',
      goFile: 'decimal-counter-short-codes.go',
      go: `import (
	"strconv"
	"strings"
)

type tinyUrl struct {
	nextID  int
	toShort map[string]string
	toLong  map[string]string
	base    string
}

func newTinyUrl(host string) *tinyUrl {
	return &tinyUrl{
		toShort: map[string]string{},
		toLong:  map[string]string{},
		base:    strings.TrimRight(host, "/"),
	}
}

func (t *tinyUrl) encode(longURL string) string {
	if short, found := t.toShort[longURL]; found {
		return short
	}
	t.nextID++
	short := t.base + "/" + strconv.Itoa(t.nextID)
	t.toShort[longURL] = short
	t.toLong[short] = longURL
	return short
}

func (t *tinyUrl) decode(shortURL string) (string, bool) {
	longURL, found := t.toLong[shortURL]
	return longURL, found
}
`,
      python: `class TinyUrl:
    def __init__(self, host: str):
        self.next_id = 0
        self.to_short: dict[str, str] = {}
        self.to_long: dict[str, str] = {}
        self.host = host.rstrip("/")

    def encode(self, long_url: str) -> str:
        if long_url in self.to_short:
            return self.to_short[long_url]
        self.next_id += 1
        short_url = f"{self.host}/{self.next_id}"
        self.to_short[long_url] = short_url
        self.to_long[short_url] = long_url
        return short_url

    def decode(self, short_url: str) -> str | None:
        return self.to_long.get(short_url)
`,
      java: `import java.util.HashMap;
import java.util.Map;

class TinyUrl {
    private int nextId;
    private final Map<String, String> toShort = new HashMap<>();
    private final Map<String, String> toLong = new HashMap<>();
    private final String host;
    TinyUrl(String host) {
        this.host = host.replaceAll("/+$", "");
    }

    public String encode(String longUrl) {
        String existing = toShort.get(longUrl);
        if (existing != null) {
            return existing;
        }
        nextId++;
        String shortUrl = host + "/" + nextId;
        toShort.put(longUrl, shortUrl);
        toLong.put(shortUrl, longUrl);
        return shortUrl;
    }

    public String decode(String shortUrl) {
        return toLong.get(shortUrl);
    }
}
`,
    },
  ],
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': [
    {
      id: 'dynamic-pending-character-queue',
      label: 'Dynamic pending-character queue',
      goFile: 'dynamic-pending-character-queue.go',
      go: `var read4 func(buf4 []byte) int

type Solution struct {
	pending []byte
}

func Constructor() Solution {
	return Solution{}
}

func (s *Solution) Read(buf []byte, n int) int {
	for len(s.pending) < n {
		chunk := make([]byte, 4)
		count := read4(chunk)
		s.pending = append(s.pending, chunk[:count]...)
		if count < 4 {
			break
		}
	}
	count := n
	if len(s.pending) < count {
		count = len(s.pending)
	}
	copy(buf[:count], s.pending[:count])
	s.pending = s.pending[count:]
	return count
}

func solution(read4In func([]byte) int) func([]byte, int) int {
	read4 = read4In
	reader := Constructor()
	return reader.Read
}
`,
      python: `from collections import deque
from typing import Callable

class Reader:
    def __init__(self, read4: Callable[[list[str]], int]):
        self.read4 = read4
        self.pending: deque[str] = deque()

    def read(self, output: list[str], count: int) -> int:
        while len(self.pending) < count:
            chunk = [""] * 4
            size = self.read4(chunk)
            self.pending.extend(chunk[:size])
            if size < 4:
                break
        written = min(count, len(self.pending))
        for index in range(written):
            character = self.pending.popleft()
            if index < len(output):
                output[index] = character
            else:
                output.append(character)
        return written
`,
      java: `import java.util.ArrayDeque;

class Reader {
    interface Read4 { int read(char[] buffer); }

    private final Read4 source;
    private final ArrayDeque<Character> pending = new ArrayDeque<>();
    Reader(Read4 source) { this.source = source; }

    int read(char[] output, int count) {
        while (pending.size() < count) {
            char[] chunk = new char[4];
            int size = source.read(chunk);
            for (int index = 0; index < size; index++) {
                pending.addLast(chunk[index]);
            }
            if (size < 4) {
                break;
            }
        }
        int written = Math.min(count, pending.size());
        for (int index = 0; index < written; index++) {
            output[index] = pending.removeFirst();
        }
        return written;
    }
}
`,
    },
  ],
};
