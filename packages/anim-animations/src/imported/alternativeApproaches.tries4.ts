import type { AlternativeApproach } from './alternativeApproaches';

export const TRIE_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-streams-io-find-files-size-larger-than-5m': [
    {
      id: 'walk-dir-size-filter',
      label: 'WalkDir size filter',
      goFile: 'walk-dir-size-filter.go',
      go: `import (
	"os"
	"path/filepath"
	"sort"
)

func findFilesSizeLargerThan5m(root string) ([]string, error) {
	const limit int64 = 5 * 1024 * 1024
	matches := []string{}
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if !entry.Type().IsRegular() {
			return nil
		}
		info, err := entry.Info()
		if err != nil {
			return err
		}
		if info.Size() > limit {
			matches = append(matches, path)
		}
		return nil
	})
	sort.Strings(matches)
	return matches, err
}
`,
      python: `import os

def find_files_size_larger_than_5m(root):
    threshold = 5 * 1024 * 1024
    matches = []
    for directory, _, files in os.walk(root):
        for name in files:
            path = os.path.join(directory, name)
            if not os.path.islink(path) and os.path.isfile(path) and os.path.getsize(path) > threshold:
                matches.append(path)
    return sorted(matches)
`,
      java: `import java.io.IOException;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

class Solution {
    List<Path> findFilesSizeLargerThan5m(Path root) throws IOException {
        long threshold = 5L * 1024 * 1024;
        List<Path> matches = new ArrayList<>();
        Files.walkFileTree(root, new SimpleFileVisitor<Path>() {
            @Override
            public FileVisitResult visitFile(Path file, BasicFileAttributes attributes) {
                if (attributes.isRegularFile() && attributes.size() > threshold) {
                    matches.add(file);
                }
                return FileVisitResult.CONTINUE;
            }
        });
        Collections.sort(matches);
        return matches;
    }
}
`,
    },
  ],
  'prep-streams-io-rate-limiter-iterator': [
    {
      id: 'calculated-token-wait',
      label: 'Calculated token wait',
      goFile: 'calculated-token-wait.go',
      go: `import "time"

type rateLimiterIterator struct {
	source   []int
	index    int
	rate     float64
	burst    float64
	tokens   float64
	lastTime time.Time
}

func newRateLimiterIterator(source []int, ratePerSec float64, burst float64) *rateLimiterIterator {
	return &rateLimiterIterator{
		source:   source,
		rate:     ratePerSec,
		burst:    burst,
		tokens:   burst,
		lastTime: time.Now(),
	}
}

func (it *rateLimiterIterator) hasNext() bool {
	return it.index < len(it.source)
}

func (it *rateLimiterIterator) next() (int, bool) {
	if !it.hasNext() {
		return 0, false
	}
	for {
		now := time.Now()
		it.tokens += now.Sub(it.lastTime).Seconds() * it.rate
		if it.tokens > it.burst {
			it.tokens = it.burst
		}
		it.lastTime = now
		if it.tokens >= 1 {
			it.tokens--
			value := it.source[it.index]
			it.index++
			return value, true
		}
		if it.rate <= 0 {
			return 0, false
		}
		wait := time.Duration((1 - it.tokens) / it.rate * float64(time.Second))
		if wait <= 0 {
			wait = time.Nanosecond
		}
		time.Sleep(wait)
	}
}
`,
      python: `import time

class RateLimiterIterator:
    def __init__(self, source, rate_per_second, burst):
        self.source = source
        self.index = 0
        self.rate = rate_per_second
        self.capacity = burst
        self.tokens = burst
        self.updated = time.monotonic()

    def has_next(self):
        return self.index < len(self.source)

    def _refill(self):
        now = time.monotonic()
        self.tokens = min(
            self.capacity, self.tokens + (now - self.updated) * self.rate
        )
        self.updated = now

    def next(self):
        if not self.has_next():
            return None
        while True:
            self._refill()
            if self.tokens >= 1:
                self.tokens -= 1
                value = self.source[self.index]
                self.index += 1
                return value
            if self.rate <= 0:
                return None
            time.sleep((1 - self.tokens) / self.rate)
`,
      java: `import java.util.List;

class RateLimiterIterator {
    private final List<Integer> source;
    private final double rate;
    private final double capacity;
    private int index;
    private double tokens;
    private long updated = System.nanoTime();
    RateLimiterIterator(List<Integer> source, double ratePerSecond, double burst) {
        this.source = source;
        rate = ratePerSecond;
        capacity = burst;
        tokens = burst;
    }

    boolean hasNext() {
        return index < source.size();
    }

    Integer next() {
        if (!hasNext()) {
            return null;
        }
        while (true) {
            refill();
            if (tokens >= 1) {
                tokens--;
                return source.get(index++);
            }
            if (rate <= 0) {
                return null;
            }
            long waitNanos = Math.max(1L, (long) Math.ceil((1 - tokens) / rate * 1_000_000_000.0));
            try {
                Thread.sleep(waitNanos / 1_000_000L, (int) (waitNanos % 1_000_000L));
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
    }

    private void refill() {
        long now = System.nanoTime();
        tokens = Math.min(capacity, tokens + (now - updated) * rate / 1_000_000_000.0);
        updated = now;
    }
}
`,
    },
  ],
  'prep-streams-io-reverse-content-of-file-in-place': [
    {
      id: 'random-access-byte-swap',
      label: 'Random-access byte swap',
      goFile: 'random-access-byte-swap.go',
      go: `import "os"

func reverseContentOfFileInPlace(path string) error {
	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		return err
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil {
		return err
	}
	left, right := int64(0), info.Size()-1
	first := []byte{0}
	second := []byte{0}
	for left < right {
		if _, err = file.ReadAt(first, left); err != nil {
			return err
		}
		if _, err = file.ReadAt(second, right); err != nil {
			return err
		}
		if _, err = file.WriteAt(second, left); err != nil {
			return err
		}
		if _, err = file.WriteAt(first, right); err != nil {
			return err
		}
		left++
		right--
	}
	return file.Sync()
}
`,
      python: `import mmap

def reverse_content_of_file_in_place(path):
    with open(path, "r+b") as file:
        if file.seek(0, 2) < 2:
            return
        with mmap.mmap(file.fileno(), 0, access=mmap.ACCESS_WRITE) as contents:
            left = 0
            right = len(contents) - 1
            while left < right:
                contents[left], contents[right] = contents[right], contents[left]
                left += 1
                right -= 1
            contents.flush()
`,
      java: `import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.file.Path;

class Solution {
    void reverseContentOfFileInPlace(Path path) throws IOException {
        try (RandomAccessFile file = new RandomAccessFile(path.toFile(), "rw")) {
            long left = 0;
            long right = file.length() - 1;
            while (left < right) {
                file.seek(left);
                int first = file.read();
                file.seek(right);
                int second = file.read();
                file.seek(left);
                file.write(second);
                file.seek(right);
                file.write(first);
                left++;
                right--;
            }
        }
    }
}
`,
    },
  ],
  'prep-tries-find-distinct-palindromic-sub': [
    {
      id: 'center-expansion-set',
      label: 'Center expansion set',
      goFile: 'center-expansion-set.go',
      go: `func findDistinctPalindromicSub(text string) int {
	palindromes := make(map[string]bool)
	addPalindromesAround := func(left int, right int) {
		for left >= 0 && right < len(text) && text[left] == text[right] {
			palindromes[text[left:right+1]] = true
			left--
			right++
		}
	}
	for center := 0; center < len(text); center++ {
		addPalindromesAround(center, center)
		addPalindromesAround(center, center+1)
	}
	return len(palindromes)
}
`,
      python: `def find_distinct_palindromic_sub(text):
    palindromes = set()

    def add_around(left, right):
        while left >= 0 and right < len(text) and text[left] == text[right]:
            palindromes.add(text[left : right + 1])
            left -= 1
            right += 1
    for center in range(len(text)):
        add_around(center, center)
        add_around(center, center + 1)
    return len(palindromes)
`,
      java: `import java.util.HashSet;
import java.util.Set;

class Solution {
    static int findDistinctPalindromicSub(String text) {
        Set<String> palindromes = new HashSet<>();
        for (int center = 0; center < text.length(); center++) {
            addAround(text, center, center, palindromes);
            addAround(text, center, center + 1, palindromes);
        }
        return palindromes.size();
    }

    private static void addAround(String text, int left, int right, Set<String> palindromes) {
        while (left >= 0 && right < text.length() && text.charAt(left) == text.charAt(right)) {
            palindromes.add(text.substring(left, right + 1));
            left--;
            right++;
        }
    }
}
`,
    },
  ],
  'prep-tries-implement-trie-methods': [
    {
      id: 'sparse-child-map-trie',
      label: 'Sparse child-map trie',
      goFile: 'sparse-child-map-trie.go',
      go: `type TrieNode struct {
	children map[byte]*TrieNode
	isEnd    bool
}

type Trie struct {
	root *TrieNode
}

func newTrie() *Trie {
	return &Trie{root: &TrieNode{children: make(map[byte]*TrieNode)}}
}

func (t *Trie) insert(word string) {
	node := t.root
	for index := 0; index < len(word); index++ {
		character := word[index]
		if node.children[character] == nil {
			node.children[character] = &TrieNode{children: make(map[byte]*TrieNode)}
		}
		node = node.children[character]
	}
	node.isEnd = true
}

func (t *Trie) search(word string) bool {
	node := t.walk(word)
	return node != nil && node.isEnd
}

func (t *Trie) startsWith(prefix string) bool {
	return t.walk(prefix) != nil
}

func (t *Trie) walk(text string) *TrieNode {
	node := t.root
	for index := 0; index < len(text); index++ {
		node = node.children[text[index]]
		if node == nil {
			return nil
		}
	}
	return node
}
`,
      python: `class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_end = False

class Trie:
    def __init__(self):
        self.root = TrieNode()

    def insert(self, word):
        node = self.root
        for character in word:
            node = node.children.setdefault(character, TrieNode())
        node.is_end = True

    def search(self, word):
        node = self._walk(word)
        return node is not None and node.is_end

    def starts_with(self, prefix):
        return self._walk(prefix) is not None

    def _walk(self, text):
        node = self.root
        for character in text:
            node = node.children.get(character)
            if node is None:
                return None
        return node
`,
      java: `import java.util.HashMap;
import java.util.Map;

class Solution {
    static class TrieNode {
        final Map<Character, TrieNode> children = new HashMap<>();
        boolean isEnd;
    }

    static class Trie {
        private final TrieNode root = new TrieNode();
        void insert(String word) {
            TrieNode node = root;
            for (int index = 0; index < word.length(); index++) {
                char character = word.charAt(index);
                node = node.children.computeIfAbsent(character, ignored -> new TrieNode());
            }
            node.isEnd = true;
        }

        boolean search(String word) {
            TrieNode node = walk(word);
            return node != null && node.isEnd;
        }

        boolean startsWith(String prefix) {
            return walk(prefix) != null;
        }

        private TrieNode walk(String text) {
            TrieNode node = root;
            for (int index = 0; index < text.length(); index++) {
                node = node.children.get(text.charAt(index));
                if (node == null) {
                    return null;
                }
            }
            return node;
        }
    }
}
`,
    },
  ],
  'prep-tries-longest-repeated-substring': [
    {
      id: 'descending-window-duplicate-scan',
      label: 'Descending-window duplicate scan',
      goFile: 'descending-window-duplicate-scan.go',
      go: `func longestRepeatedSubstring(text string) string {
	for width := len(text) - 1; width >= 1; width-- {
		seen := make(map[string]bool)
		for start := 0; start+width <= len(text); start++ {
			candidate := text[start : start+width]
			if seen[candidate] {
				return candidate
			}
			seen[candidate] = true
		}
	}
	return ""
}
`,
      python: `def longest_repeated_substring(text):
    for width in range(len(text) - 1, 0, -1):
        seen = set()
        for start in range(len(text) - width + 1):
            candidate = text[start : start + width]
            if candidate in seen:
                return candidate
            seen.add(candidate)
    return ""
`,
      java: `import java.util.HashSet;
import java.util.Set;

class Solution {
    String longestRepeatedSubstring(String text) {
        for (int width = text.length() - 1; width >= 1; width--) {
            Set<String> seen = new HashSet<>();
            for (int start = 0; start + width <= text.length(); start++) {
                String candidate = text.substring(start, start + width);
                if (!seen.add(candidate)) {
                    return candidate;
                }
            }
        }
        return "";
    }
}
`,
    },
  ],
};
