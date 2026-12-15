import type { AlternativeApproach } from './alternativeApproaches';

export const DESIGN_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-design-design-in-memory-file-system': [
    {
      id: 'flat-path-index',
      label: 'Flat path index',
      goFile: 'flat-path-index.go',
      go: `package main

import (
	"sort"
	"strings"
)

type FileSystem struct {
	directories map[string]bool
	files       map[string]string
}

func Constructor() FileSystem {
	return FileSystem{
		directories: map[string]bool{"/": true},
		files:       map[string]string{},
	}
}

func cleanPath(path string) string {
	if len(path) > 1 {
		path = strings.TrimRight(path, "/")
	}
	if path == "" {
		return "/"
	}
	return path
}

func parentPath(path string) string {
	separator := strings.LastIndex(path, "/")
	if separator <= 0 {
		return "/"
	}
	return path[:separator]
}

func (fs *FileSystem) ensureDirectories(path string) {
	path = cleanPath(path)
	fs.directories["/"] = true
	if path == "/" {
		return
	}
	current := ""
	for _, part := range strings.Split(strings.TrimPrefix(path, "/"), "/") {
		if part == "" {
			continue
		}
		current += "/" + part
		fs.directories[current] = true
	}
}

func (fs *FileSystem) Ls(path string) []string {
	path = cleanPath(path)
	if _, isFile := fs.files[path]; isFile {
		return []string{path[strings.LastIndex(path, "/")+1:]}
	}
	prefix := path
	if prefix != "/" {
		prefix += "/"
	}
	names := map[string]bool{}
	addChild := func(candidate string) {
		if !strings.HasPrefix(candidate, prefix) {
			return
		}
		remainder := strings.TrimPrefix(candidate, prefix)
		if remainder == "" {
			return
		}
		names[strings.Split(remainder, "/")[0]] = true
	}
	for directory := range fs.directories {
		addChild(directory)
	}
	for file := range fs.files {
		addChild(file)
	}
	result := make([]string, 0, len(names))
	for name := range names {
		result = append(result, name)
	}
	sort.Strings(result)
	return result
}

func (fs *FileSystem) Mkdir(path string) {
	fs.ensureDirectories(path)
}

func (fs *FileSystem) AddContentToFile(filePath string, content string) {
	filePath = cleanPath(filePath)
	fs.ensureDirectories(parentPath(filePath))
	fs.files[filePath] += content
}

func (fs *FileSystem) ReadContentFromFile(filePath string) string {
	return fs.files[cleanPath(filePath)]
}`,
      python: `class FileSystem:
    def __init__(self):
        self.directories = {"/"}
        self.files = {}
    @staticmethod
    def _clean(path: str) -> str:
        return path.rstrip("/") or "/"

    def _ensure_directories(self, path: str) -> None:
        current = ""
        self.directories.add("/")
        for part in filter(None, self._clean(path).split("/")):
            current += "/" + part
            self.directories.add(current)

    def ls(self, path: str) -> list[str]:
        path = self._clean(path)
        if path in self.files:
            return [path.rsplit("/", 1)[-1]]
        prefix = path if path == "/" else path + "/"
        names = set()
        for candidate in (*self.directories, *self.files):
            if not candidate.startswith(prefix):
                continue
            remainder = candidate[len(prefix) :]
            if remainder:
                names.add(remainder.split("/", 1)[0])
        return sorted(names)

    def mkdir(self, path: str) -> None:
        self._ensure_directories(path)

    def add_content_to_file(self, path: str, content: str) -> None:
        path = self._clean(path)
        self._ensure_directories(path.rsplit("/", 1)[0] or "/")
        self.files[path] = self.files.get(path, "") + content

    def read_content_from_file(self, path: str) -> str:
        return self.files.get(self._clean(path), "")`,
      java: `import java.util.*;

class FileSystem {
    private final Set<String> directories = new HashSet<>();
    private final Map<String, String> files = new HashMap<>();
    FileSystem() {
        directories.add("/");
    }

    List<String> ls(String path) {
        path = clean(path);
        if (files.containsKey(path)) {
            return List.of(path.substring(path.lastIndexOf('/') + 1));
        }
        String prefix = path.equals("/") ? "/" : path + "/";
        Set<String> names = new HashSet<>();
        for (String directory : directories) {
            addChild(names, prefix, directory);
        }
        for (String file : files.keySet()) {
            addChild(names, prefix, file);
        }
        List<String> result = new ArrayList<>(names);
        Collections.sort(result);
        return result;
    }

    void mkdir(String path) {
        ensureDirectories(path);
    }

    void addContentToFile(String path, String content) {
        path = clean(path);
        ensureDirectories(parent(path));
        files.merge(path, content, String::concat);
    }

    String readContentFromFile(String path) {
        return files.getOrDefault(clean(path), "");
    }

    private void ensureDirectories(String path) {
        String current = "";
        directories.add("/");
        for (String part : clean(path).split("/")) {
            if (part.isEmpty()) {
                continue;
            }
            current += "/" + part;
            directories.add(current);
        }
    }

    private static void addChild(Set<String> names, String prefix, String candidate) {
        if (!candidate.startsWith(prefix)) {
            return;
        }
        String remainder = candidate.substring(prefix.length());
        if (!remainder.isEmpty()) {
            names.add(remainder.split("/", 2)[0]);
        }
    }

    private static String clean(String path) {
        while (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path.isEmpty() ? "/" : path;
    }

    private static String parent(String path) {
        int separator = path.lastIndexOf('/');
        return separator <= 0 ? "/" : path.substring(0, separator);
    }
}`,
    },
  ],
  'prep-design-dictionary-and-spell': [
    {
      id: 'sorted-word-index',
      label: 'Sorted word index',
      goFile: 'sorted-word-index.go',
      go: `package main

import (
	"sort"
	"strings"
)

type dictionaryAndSpell struct {
	words []string
}

func newDictionaryAndSpell(words []string) *dictionaryAndSpell {
	dictionary := &dictionaryAndSpell{}
	for _, word := range words {
		dictionary.addWord(word)
	}
	return dictionary
}

func (d *dictionaryAndSpell) addWord(word string) {
	index := sort.SearchStrings(d.words, word)
	if index < len(d.words) && d.words[index] == word {
		return
	}
	d.words = append(d.words, "")
	copy(d.words[index+1:], d.words[index:])
	d.words[index] = word
}

func (d *dictionaryAndSpell) search(word string) bool {
	index := sort.SearchStrings(d.words, word)
	return index < len(d.words) && d.words[index] == word
}

func (d *dictionaryAndSpell) suggest(prefix string, limit int) []string {
	if limit <= 0 {
		return []string{}
	}
	index := sort.SearchStrings(d.words, prefix)
	result := make([]string, 0, limit)
	for ; index < len(d.words) && strings.HasPrefix(d.words[index], prefix); index++ {
		result = append(result, d.words[index])
		if len(result) == limit {
			break
		}
	}
	return result
}`,
      python: `import bisect

class Dictionary:
    def __init__(self, words: list[str] | None = None):
        self.words = sorted(set(words or []))

    def add_word(self, word: str) -> None:
        index = bisect.bisect_left(self.words, word)
        if index == len(self.words) or self.words[index] != word:
            self.words.insert(index, word)

    def search(self, word: str) -> bool:
        index = bisect.bisect_left(self.words, word)
        return index < len(self.words) and self.words[index] == word

    def suggest(self, prefix: str, limit: int) -> list[str]:
        if limit <= 0:
            return []
        index = bisect.bisect_left(self.words, prefix)
        result = []
        while index < len(self.words) and self.words[index].startswith(prefix):
            result.append(self.words[index])
            if len(result) == limit:
                break
            index += 1
        return result`,
      java: `import java.util.*;

class Dictionary {
    private final List<String> words = new ArrayList<>();
    Dictionary(Collection<String> initial) {
        for (String word : initial) {
            addWord(word);
        }
    }

    void addWord(String word) {
        int index = Collections.binarySearch(words, word);
        if (index >= 0) {
            return;
        }
        words.add(-index - 1, word);
    }

    boolean search(String word) {
        return Collections.binarySearch(words, word) >= 0;
    }

    List<String> suggest(String prefix, int limit) {
        int index = Collections.binarySearch(words, prefix);
        if (index < 0) {
            index = -index - 1;
        }
        List<String> result = new ArrayList<>();
        while (index < words.size() && words.get(index).startsWith(prefix) && result.size() < limit) {
            result.add(words.get(index++));
        }
        return result;
    }
}`,
    },
  ],
  'prep-design-design-an-expression-tree-with-evaluate-function': [
    {
      id: 'reverse-postfix-builder',
      label: 'Reverse postfix builder',
      goFile: 'reverse-postfix-builder.go',
      go: `package main

import "strconv"

type ExprNode struct {
	val         string
	left, right *ExprNode
}

func (n *ExprNode) Evaluate() int {
	type frame struct {
		node     *ExprNode
		expanded bool
	}
	values := map[*ExprNode]int{}
	stack := []frame{{node: n}}
	for len(stack) > 0 {
		current := stack[len(stack)-1]
		stack = stack[:len(stack)-1]
		if current.node.left == nil {
			value, _ := strconv.Atoi(current.node.val)
			values[current.node] = value
			continue
		}
		if current.expanded {
			left, right := values[current.node.left], values[current.node.right]
			switch current.node.val {
			case "+":
				values[current.node] = left + right
			case "-":
				values[current.node] = left - right
			case "*":
				values[current.node] = left * right
			case "/":
				values[current.node] = left / right
			}
			continue
		}
		stack = append(stack, frame{node: current.node, expanded: true})
		stack = append(stack, frame{node: current.node.right}, frame{node: current.node.left})
	}
	return values[n]
}

func buildTree(postfix []string) *ExprNode {
	index := len(postfix) - 1
	var build func() *ExprNode
	build = func() *ExprNode {
		token := postfix[index]
		index--
		node := &ExprNode{val: token}
		if token == "+" || token == "-" || token == "*" || token == "/" {
			node.right = build()
			node.left = build()
		}
		return node
	}
	return build()
}

type TreeBuilder struct{}

func (tb *TreeBuilder) BuildTree(postfix []string) *ExprNode {
	return buildTree(postfix)
}`,
      python: `class ExprNode:
    def __init__(self, value: str, left=None, right=None):
        self.value = value
        self.left = left
        self.right = right

    def evaluate(self) -> int:
        values = {}
        stack = [(self, False)]
        while stack:
            node, expanded = stack.pop()
            if node.left is None:
                values[node] = int(node.value)
                continue
            if expanded:
                left, right = values[node.left], values[node.right]
                if node.value == "+":
                    values[node] = left + right
                elif node.value == "-":
                    values[node] = left - right
                elif node.value == "*":
                    values[node] = left * right
                else:
                    quotient = abs(left) // abs(right)
                    values[node] = -quotient if (left < 0) != (right < 0) else quotient
                continue
            stack.append((node, True))
            stack.append((node.right, False))
            stack.append((node.left, False))
        return values[self]

def build_tree(postfix: list[str]) -> ExprNode:
    index = len(postfix) - 1

    def build() -> ExprNode:
        nonlocal index
        token = postfix[index]
        index -= 1
        node = ExprNode(token)
        if token in {"+", "-", "*", "/"}:
            node.right = build()
            node.left = build()
        return node
    return build()`,
      java: `import java.util.*;

class ExprNode {
    String value;
    ExprNode left, right;
    ExprNode(String value) {
        this.value = value;
    }
    ExprNode(String value, ExprNode left, ExprNode right) {
        this.value = value;
        this.left = left;
        this.right = right;
    }

    int evaluate() {
        Map<ExprNode, Integer> values = new IdentityHashMap<>();
        Deque<Frame> stack = new ArrayDeque<>();
        stack.push(new Frame(this, false));
        while (!stack.isEmpty()) {
            Frame frame = stack.pop();
            if (frame.node.left == null) {
                values.put(frame.node, Integer.parseInt(frame.node.value));
                continue;
            }
            if (frame.expanded) {
                int leftValue = values.get(frame.node.left);
                int rightValue = values.get(frame.node.right);
                int combined;
                if (frame.node.value.equals("+")) {
                    combined = leftValue + rightValue;
                } else if (frame.node.value.equals("-")) {
                    combined = leftValue - rightValue;
                } else if (frame.node.value.equals("*")) {
                    combined = leftValue * rightValue;
                } else {
                    combined = leftValue / rightValue;
                }
                values.put(frame.node, combined);
                continue;
            }
            stack.push(new Frame(frame.node, true));
            stack.push(new Frame(frame.node.right, false));
            stack.push(new Frame(frame.node.left, false));
        }
        return values.get(this);
    }

    private static class Frame {
        final ExprNode node;
        final boolean expanded;
        Frame(ExprNode node, boolean expanded) {
            this.node = node;
            this.expanded = expanded;
        }
    }
}

class TreeBuilder {
    ExprNode buildTree(String[] postfix) {
        int[] index = {postfix.length - 1};
        return build(postfix, index);
    }

    private ExprNode build(String[] postfix, int[] index) {
        String token = postfix[index[0]--];
        ExprNode node = new ExprNode(token);
        if ("+-*/".contains(token)) {
            node.right = build(postfix, index);
            node.left = build(postfix, index);
        }
        return node;
    }
}`,
    },
  ],
  'prep-design-insert-delete-getrandom-o1': [
    {
      id: 'sorted-values-baseline',
      label: 'Sorted values baseline',
      goFile: 'sorted-values-baseline.go',
      go: `package main

import (
	"math/rand"
	"sort"
)

type RandomizedSet struct {
	values []int
}

func Constructor() RandomizedSet {
	return RandomizedSet{}
}

func (s *RandomizedSet) Insert(val int) bool {
	index := sort.SearchInts(s.values, val)
	if index < len(s.values) && s.values[index] == val {
		return false
	}
	s.values = append(s.values, 0)
	copy(s.values[index+1:], s.values[index:])
	s.values[index] = val
	return true
}

func (s *RandomizedSet) Remove(val int) bool {
	index := sort.SearchInts(s.values, val)
	if index == len(s.values) || s.values[index] != val {
		return false
	}
	copy(s.values[index:], s.values[index+1:])
	s.values = s.values[:len(s.values)-1]
	return true
}

func (s *RandomizedSet) GetRandom() int {
	return s.values[rand.Intn(len(s.values))]
}`,
      python: `import bisect
import random

class RandomizedSet:
    def __init__(self):
        self.values = []

    def insert(self, value: int) -> bool:
        index = bisect.bisect_left(self.values, value)
        if index < len(self.values) and self.values[index] == value:
            return False
        self.values.insert(index, value)
        return True

    def remove(self, value: int) -> bool:
        index = bisect.bisect_left(self.values, value)
        if index == len(self.values) or self.values[index] != value:
            return False
        self.values.pop(index)
        return True

    def get_random(self) -> int:
        return random.choice(self.values)`,
      java: `import java.util.*;

class RandomizedSet {
    private final List<Integer> values = new ArrayList<>();
    private final Random random = new Random();
    boolean insert(int value) {
        int index = Collections.binarySearch(values, value);
        if (index >= 0) {
            return false;
        }
        values.add(-index - 1, value);
        return true;
    }

    boolean remove(int value) {
        int index = Collections.binarySearch(values, value);
        if (index < 0) {
            return false;
        }
        values.remove(index);
        return true;
    }

    int getRandom() {
        return values.get(random.nextInt(values.size()));
    }
}`,
    },
  ],
  'prep-design-log-analyzer': [
    {
      id: 'lazy-reporting',
      label: 'Lazy reporting',
      goFile: 'lazy-reporting.go',
      go: `package main

import "strings"

type logSummary struct {
	lines []string
}

func newLogAnalyzer() *logSummary {
	return &logSummary{}
}

func (la *logSummary) ingest(line string) {
	la.lines = append(la.lines, line)
}

func (la *logSummary) report() map[string]int {
	report := map[string]int{"TOTAL": len(la.lines)}
	for _, line := range la.lines {
		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		level := strings.ToUpper(strings.TrimSuffix(fields[0], ":"))
		report[level]++
	}
	return report
}`,
      python: `from collections import Counter

class LogAnalyzer:
    def __init__(self):
        self.lines = []

    def ingest(self, line: str) -> None:
        self.lines.append(line)

    def report(self) -> dict[str, int]:
        by_level = Counter()
        for line in self.lines:
            fields = line.split()
            if fields:
                by_level[fields[0].upper().removesuffix(":")] += 1
        return {"TOTAL": len(self.lines), **by_level}`,
      java: `import java.util.*;

class LogAnalyzer {
    private final List<String> lines = new ArrayList<>();
    void ingest(String line) {
        lines.add(line);
    }

    Map<String, Integer> report() {
        Map<String, Integer> result = new TreeMap<>();
        result.put("TOTAL", lines.size());
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) {
                continue;
            }
            String level = trimmed.split("\\\\s+", 2)[0].toUpperCase();
            if (level.endsWith(":")) {
                level = level.substring(0, level.length() - 1);
            }
            result.merge(level, 1, Integer::sum);
        }
        return result;
    }
}`,
    },
  ],
  'prep-design-stock-price-fluctuation': [
    {
      id: 'sorted-price-ledger',
      label: 'Sorted price ledger',
      goFile: 'sorted-price-ledger.go',
      go: `import "sort"

type StockPrice struct {
	prices     map[int]int
	ordered    []int
	latestTime int
}

func Constructor() StockPrice {
	return StockPrice{prices: map[int]int{}}
}

func (sp *StockPrice) Update(timestamp, price int) {
	if previous, exists := sp.prices[timestamp]; exists {
		index := sort.SearchInts(sp.ordered, previous)
		copy(sp.ordered[index:], sp.ordered[index+1:])
		sp.ordered = sp.ordered[:len(sp.ordered)-1]
	}
	index := sort.SearchInts(sp.ordered, price)
	sp.ordered = append(sp.ordered, 0)
	copy(sp.ordered[index+1:], sp.ordered[index:])
	sp.ordered[index] = price
	sp.prices[timestamp] = price
	if timestamp > sp.latestTime {
		sp.latestTime = timestamp
	}
}

func (sp *StockPrice) Current() int {
	return sp.prices[sp.latestTime]
}

func (sp *StockPrice) Maximum() int {
	return sp.ordered[len(sp.ordered)-1]
}

func (sp *StockPrice) Minimum() int {
	return sp.ordered[0]
}`,
      python: `import bisect

class StockPrice:
    def __init__(self):
        self.prices = {}
        self.ordered = []
        self.latest = 0

    def update(self, timestamp: int, price: int) -> None:
        if timestamp in self.prices:
            previous = self.prices[timestamp]
            self.ordered.pop(bisect.bisect_left(self.ordered, previous))
        bisect.insort(self.ordered, price)
        self.prices[timestamp] = price
        self.latest = max(self.latest, timestamp)

    def current(self) -> int:
        return self.prices[self.latest]

    def maximum(self) -> int:
        return self.ordered[-1]

    def minimum(self) -> int:
        return self.ordered[0]`,
      java: `import java.util.*;

class StockPrice {
    private final Map<Integer, Integer> prices = new HashMap<>();
    private final List<Integer> ordered = new ArrayList<>();
    private int latest;
    void update(int timestamp, int price) {
        Integer previous = prices.get(timestamp);
        if (previous != null) {
            ordered.remove(Collections.binarySearch(ordered, previous));
        }
        int index = Collections.binarySearch(ordered, price);
        if (index < 0) {
            index = -index - 1;
        }
        ordered.add(index, price);
        prices.put(timestamp, price);
        latest = Math.max(latest, timestamp);
    }

    int current() {
        return prices.get(latest);
    }

    int maximum() {
        return ordered.get(ordered.size() - 1);
    }

    int minimum() {
        return ordered.get(0);
    }
}`,
    },
  ],
};
