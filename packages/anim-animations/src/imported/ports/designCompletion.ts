import type { RequiredLanguagePorts } from './coreCompletion';

const port = (python: string, java: string): RequiredLanguagePorts => ({
  python: python.trim(),
  java: java.trim(),
});

export const DESIGN_COMPLETION_PORTS: Record<string, RequiredLanguagePorts> = {
  'prep-design-amount-of-new-area-painted-each-day': port(
    String.raw`
def amount_painted(paint: list[list[int]]) -> list[int]:
    max_end = max((end for _, end in paint), default=0)
    jump = [0] * (max_end + 1)
    result = []
    for start, end in paint:
        added, position = 0, start
        while position < end:
            if jump[position] == 0:
                jump[position] = position + 1
                added += 1
                position += 1
            else:
                next_position = jump[position]
                jump[position] = end
                position = next_position
        result.append(added)
    return result
`,
    String.raw`
class Solution {
    int[] amountPainted(int[][] paint) {
        int maxEnd = 0;
        for (int[] segment : paint) maxEnd = Math.max(maxEnd, segment[1]);
        int[] jump = new int[maxEnd + 1];
        int[] result = new int[paint.length];
        for (int day = 0; day < paint.length; day++) {
            int end = paint[day][1];
            int position = paint[day][0];
            while (position < end) {
                if (jump[position] == 0) {
                    jump[position] = position + 1;
                    result[day]++;
                    position++;
                } else {
                    int next = jump[position];
                    jump[position] = end;
                    position = next;
                }
            }
        }
        return result;
    }
}
`,
  ),
  'prep-design-design-in-memory-file-system': port(
    String.raw`
class Node:
    def __init__(self):
        self.children: dict[str, Node] = {}
        self.content: list[str] = []

class FileSystem:
    def __init__(self):
        self.root = Node()

    def _find(self, path: str, create: bool = False) -> Node:
        node = self.root
        for part in filter(None, path.split("/")):
            if create:
                node = node.children.setdefault(part, Node())
            else:
                node = node.children[part]
        return node

    def ls(self, path: str) -> list[str]:
        node = self._find(path)
        if node.content:
            return [path.rsplit("/", 1)[-1]]
        return sorted(node.children)

    def mkdir(self, path: str) -> None:
        self._find(path, True)

    def add_content_to_file(self, path: str, content: str) -> None:
        self._find(path, True).content.append(content)

    def read_content_from_file(self, path: str) -> str:
        return "".join(self._find(path).content)
`,
    String.raw`
import java.util.*;

class FileSystem {
    static class Node {
        Map<String, Node> children = new HashMap<>();
        StringBuilder content = new StringBuilder();
    }

    private final Node root = new Node();
    List<String> ls(String path) {
        Node node = find(path, false);
        if (!node.content.isEmpty()) return List.of(path.substring(path.lastIndexOf('/') + 1));
        List<String> names = new ArrayList<>(node.children.keySet());
        Collections.sort(names);
        return names;
    }

    void mkdir(String path) { find(path, true); }

    void addContentToFile(String path, String content) {
        find(path, true).content.append(content);
    }

    String readContentFromFile(String path) {
        return find(path, false).content.toString();
    }

    private Node find(String path, boolean create) {
        Node node = root;
        for (String part : path.split("/")) {
            if (part.isEmpty()) continue;
            if (create) node = node.children.computeIfAbsent(part, ignored -> new Node());
            else node = node.children.get(part);
        }
        return node;
    }
}
`,
  ),
  'prep-design-design-parking-system': port(
    String.raw`
class ParkingSystem:
    def __init__(self, big: int, medium: int, small: int):
        self.slots = [0, big, medium, small]

    def add_car(self, car_type: int) -> bool:
        if self.slots[car_type] == 0:
            return False
        self.slots[car_type] -= 1
        return True
`,
    String.raw`
class ParkingSystem {
    private final int[] slots;
    ParkingSystem(int big, int medium, int small) {
        slots = new int[]{0, big, medium, small};
    }

    boolean addCar(int carType) {
        if (slots[carType] == 0) return false;
        slots[carType]--;
        return true;
    }
}
`,
  ),
  'prep-design-design-tic-tac-toe': port(
    String.raw`
class TicTacToe:
    def __init__(self, size: int):
        self.size = size
        self.rows = [0] * size
        self.columns = [0] * size
        self.diagonal = self.anti_diagonal = 0

    def move(self, row: int, column: int, player: int) -> int:
        value = 1 if player == 1 else -1
        self.rows[row] += value
        self.columns[column] += value
        if row == column:
            self.diagonal += value
        if row + column == self.size - 1:
            self.anti_diagonal += value
        if self.size in map(abs, (self.rows[row], self.columns[column], self.diagonal, self.anti_diagonal)):
            return player
        return 0
`,
    String.raw`
class TicTacToe {
    private final int size;
    private final int[] rows, columns;
    private int diagonal, antiDiagonal;
    TicTacToe(int size) {
        this.size = size;
        rows = new int[size];
        columns = new int[size];
    }

    int move(int row, int column, int player) {
        int value = player == 1 ? 1 : -1;
        rows[row] += value;
        columns[column] += value;
        if (row == column) diagonal += value;
        if (row + column == size - 1) antiDiagonal += value;
        if (Math.abs(rows[row]) == size || Math.abs(columns[column]) == size
            || Math.abs(diagonal) == size || Math.abs(antiDiagonal) == size) return player;
        return 0;
    }
}
`,
  ),
  'prep-design-detect-squares': port(
    String.raw`
from collections import Counter

class DetectSquares:
    def __init__(self):
        self.counts = Counter()

    def add(self, point: list[int]) -> None:
        self.counts[tuple(point)] += 1

    def count(self, point: list[int]) -> int:
        x, y = point
        total = 0
        for (other_x, other_y), frequency in self.counts.items():
            if other_x == x or abs(other_x - x) != abs(other_y - y):
                continue
            total += frequency * self.counts[(other_x, y)] * self.counts[(x, other_y)]
        return total
`,
    String.raw`
import java.util.*;

class DetectSquares {
    private final Map<Integer, Map<Integer, Integer>> counts = new HashMap<>();
    void add(int[] point) {
        counts.computeIfAbsent(point[0], ignored -> new HashMap<>()).merge(point[1], 1, Integer::sum);
    }

    int count(int[] point) {
        int x = point[0], y = point[1], total = 0;
        for (Map.Entry<Integer, Map<Integer, Integer>> column : counts.entrySet()) {
            int otherX = column.getKey();
            if (otherX == x) continue;
            for (Map.Entry<Integer, Integer> cell : column.getValue().entrySet()) {
                int otherY = cell.getKey();
                if (Math.abs(otherX - x) != Math.abs(otherY - y)) continue;
                total += cell.getValue() * at(otherX, y) * at(x, otherY);
            }
        }
        return total;
    }

    private int at(int x, int y) {
        return counts.getOrDefault(x, Map.of()).getOrDefault(y, 0);
    }
}
`,
  ),
  'prep-design-dictionary-and-spell': port(
    String.raw`
class TrieNode:
    def __init__(self):
        self.children: dict[str, "TrieNode"] = {}
        self.is_word = False

class Dictionary:
    def __init__(self, words: list[str] | None = None):
        self.root = TrieNode()
        for word in words or []:
            self.add_word(word)

    def add_word(self, word: str) -> None:
        node = self.root
        for ch in word:
            node = node.children.setdefault(ch, TrieNode())
        node.is_word = True

    def _walk(self, text: str) -> TrieNode | None:
        node = self.root
        for ch in text:
            node = node.children.get(ch)
            if node is None:
                return None
        return node

    def search(self, word: str) -> bool:
        node = self._walk(word)
        return node is not None and node.is_word

    def suggest(self, prefix: str, limit: int) -> list[str]:
        result: list[str] = []
        start = self._walk(prefix)
        if start is None:
            return result
        stack = [(start, prefix)]
        while stack and len(result) < limit:
            node, path = stack.pop()
            if node.is_word:
                result.append(path)
            for ch in sorted(node.children, reverse=True):
                stack.append((node.children[ch], path + ch))
        return result
`,
    String.raw`
import java.util.*;

class Dictionary {
    private static final class Node {
        final TreeMap<Character, Node> children = new TreeMap<>();
        boolean word;
    }

    private final Node root = new Node();

    Dictionary(Collection<String> initial) {
        for (String word : initial) addWord(word);
    }

    void addWord(String word) {
        Node node = root;
        for (char ch : word.toCharArray()) {
            node = node.children.computeIfAbsent(ch, ignored -> new Node());
        }
        node.word = true;
    }

    boolean search(String word) {
        Node node = walk(word);
        return node != null && node.word;
    }

    List<String> suggest(String prefix, int limit) {
        List<String> result = new ArrayList<>();
        Node start = walk(prefix);
        if (start != null) collect(start, new StringBuilder(prefix), limit, result);
        return result;
    }

    private Node walk(String text) {
        Node node = root;
        for (char ch : text.toCharArray()) {
            node = node.children.get(ch);
            if (node == null) return null;
        }
        return node;
    }

    private void collect(Node node, StringBuilder path, int limit, List<String> result) {
        if (result.size() >= limit) return;
        if (node.word) result.add(path.toString());
        for (Map.Entry<Character, Node> child : node.children.entrySet()) {
            path.append(child.getKey());
            collect(child.getValue(), path, limit, result);
            path.setLength(path.length() - 1);
        }
    }
}
`,
  ),
  'prep-design-dot-product-of-two-sparse-vectors': port(
    String.raw`
class SparseVector:
    def __init__(self, nums: list[int]):
        self.pairs = [(index, value) for index, value in enumerate(nums) if value]

    def dot_product(self, other: "SparseVector") -> int:
        total = i = j = 0
        while i < len(self.pairs) and j < len(other.pairs):
            left_index, left_value = self.pairs[i]
            right_index, right_value = other.pairs[j]
            if left_index == right_index:
                total += left_value * right_value
                i += 1
                j += 1
            elif left_index < right_index:
                i += 1
            else:
                j += 1
        return total
`,
    String.raw`
import java.util.*;

class SparseVector {
    private final List<int[]> pairs = new ArrayList<>();

    SparseVector(int[] nums) {
        for (int i = 0; i < nums.length; i++) {
            if (nums[i] != 0) pairs.add(new int[]{i, nums[i]});
        }
    }

    int dotProduct(SparseVector other) {
        int total = 0, i = 0, j = 0;
        while (i < pairs.size() && j < other.pairs.size()) {
            int[] left = pairs.get(i), right = other.pairs.get(j);
            if (left[0] == right[0]) {
                total += left[1] * right[1];
                i++;
                j++;
            } else if (left[0] < right[0]) {
                i++;
            } else {
                j++;
            }
        }
        return total;
    }
}
`,
  ),
  'prep-design-exclusive-time-of-functions': port(
    String.raw`
def exclusive_time(count: int, logs: list[str]) -> list[int]:
    result, stack, previous = [0] * count, [], 0
    for log in logs:
        function, event, timestamp = log.split(":")
        timestamp = int(timestamp)
        if event == "start":
            if stack:
                result[stack[-1]] += timestamp - previous
            stack.append(int(function))
            previous = timestamp
        else:
            result[stack.pop()] += timestamp - previous + 1
            previous = timestamp + 1
    return result
`,
    String.raw`
import java.util.*;

class Solution {
    int[] exclusiveTime(int count, List<String> logs) {
        int[] result = new int[count];
        Deque<Integer> stack = new ArrayDeque<>();
        int previous = 0;
        for (String log : logs) {
            String[] parts = log.split(":");
            int function = Integer.parseInt(parts[0]), time = Integer.parseInt(parts[2]);
            if (parts[1].equals("start")) {
                if (!stack.isEmpty()) result[stack.peek()] += time - previous;
                stack.push(function);
                previous = time;
            } else {
                result[stack.pop()] += time - previous + 1;
                previous = time + 1;
            }
        }
        return result;
    }
}
`,
  ),
  'prep-design-design-an-expression-tree-with-evaluate-function': port(
    String.raw`
class ExprNode:
    def __init__(self, value: str, left=None, right=None):
        self.value, self.left, self.right = value, left, right

    def evaluate(self) -> int:
        if self.left is None:
            return int(self.value)
        left, right = self.left.evaluate(), self.right.evaluate()
        if self.value == "+":
            return left + right
        if self.value == "-":
            return left - right
        if self.value == "*":
            return left * right
        quotient = abs(left) // abs(right)
        return quotient if (left < 0) == (right < 0) else -quotient

def build_tree(postfix: list[str]) -> ExprNode:
    stack = []
    for token in postfix:
        if token in {"+", "-", "*", "/"}:
            right, left = stack.pop(), stack.pop()
            stack.append(ExprNode(token, left, right))
        else:
            stack.append(ExprNode(token))
    return stack[-1]
`,
    String.raw`
import java.util.*;

class ExprNode {
    String value;
    ExprNode left, right;
    ExprNode(String value) { this.value = value; }
    ExprNode(String value, ExprNode left, ExprNode right) {
        this.value = value;
        this.left = left;
        this.right = right;
    }

    int evaluate() {
        if (left == null) return Integer.parseInt(value);
        int a = left.evaluate(), b = right.evaluate();
        if (value.equals("+")) return a + b;
        if (value.equals("-")) return a - b;
        if (value.equals("*")) return a * b;
        return a / b;
    }
}

class TreeBuilder {
    ExprNode buildTree(String[] postfix) {
        Deque<ExprNode> stack = new ArrayDeque<>();
        for (String token : postfix) {
            if ("+-*/".contains(token)) {
                ExprNode right = stack.pop(), left = stack.pop();
                stack.push(new ExprNode(token, left, right));
            } else stack.push(new ExprNode(token));
        }
        return stack.pop();
    }
}
`,
  ),
  'prep-design-find-median-from-data-stream': port(
    String.raw`
import heapq

class MedianFinder:
    def __init__(self):
        self.low, self.high = [], []

    def add_num(self, value: int) -> None:
        heapq.heappush(self.low, -value)
        heapq.heappush(self.high, -heapq.heappop(self.low))
        if len(self.high) > len(self.low):
            heapq.heappush(self.low, -heapq.heappop(self.high))

    def find_median(self) -> float:
        if len(self.low) > len(self.high):
            return float(-self.low[0])
        return (-self.low[0] + self.high[0]) / 2
`,
    String.raw`
import java.util.*;

class MedianFinder {
    private final PriorityQueue<Integer> low = new PriorityQueue<>(Comparator.reverseOrder());
    private final PriorityQueue<Integer> high = new PriorityQueue<>();
    void addNum(int value) {
        low.add(value);
        high.add(low.remove());
        if (high.size() > low.size()) low.add(high.remove());
    }

    double findMedian() {
        if (low.size() > high.size()) return low.element();
        return ((long) low.element() + high.element()) / 2.0;
    }
}
`,
  ),
  'prep-design-find-servers-that-handled-most-number-of-requests': port(
    String.raw`
import heapq

def busiest_servers(k: int, arrival: list[int], load: list[int]) -> list[int]:
    tree = [0] + [i & -i for i in range(1, k + 1)]

    def add(index: int, delta: int) -> None:
        i = index + 1
        while i < len(tree):
            tree[i] += delta
            i += i & -i

    def prefix(end: int) -> int:
        total = 0
        while end > 0:
            total += tree[end]
            end -= end & -end
        return total

    def kth(order: int) -> int:
        index, step = 0, 1
        while step << 1 < len(tree):
            step <<= 1
        while step > 0:
            nxt = index + step
            if nxt < len(tree) and tree[nxt] < order:
                index, order = nxt, order - tree[nxt]
            step >>= 1
        return index
    busy: list[tuple[int, int]] = []
    handled = [0] * k
    for request, time in enumerate(arrival):
        while busy and busy[0][0] <= time:
            add(heapq.heappop(busy)[1], 1)
        total = prefix(k)
        if total == 0:
            continue
        before = prefix(request % k)
        server = kth(1 if before == total else before + 1)
        add(server, -1)
        handled[server] += 1
        heapq.heappush(busy, (time + load[request], server))
    best = max(handled)
    return [server for server, count in enumerate(handled) if count == best]
`,
    String.raw`
import java.util.*;

class Solution {
    List<Integer> busiestServers(int k, int[] arrival, int[] load) {
        int[] tree = new int[k + 1];
        for (int i = 1; i <= k; i++) tree[i] = i & -i;
        PriorityQueue<int[]> busy = new PriorityQueue<>(Comparator.comparingInt(item -> item[0]));
        int[] handled = new int[k];
        for (int request = 0; request < arrival.length; request++) {
            while (!busy.isEmpty() && busy.element()[0] <= arrival[request]) {
                add(tree, busy.remove()[1], 1);
            }
            int total = prefix(tree, k);
            if (total == 0) continue;
            int before = prefix(tree, request % k);
            int server = kth(tree, before == total ? 1 : before + 1);
            add(tree, server, -1);
            handled[server]++;
            busy.add(new int[]{arrival[request] + load[request], server});
        }
        int best = 0;
        for (int count : handled) best = Math.max(best, count);
        List<Integer> result = new ArrayList<>();
        for (int server = 0; server < k; server++) if (handled[server] == best) result.add(server);
        return result;
    }

    private static void add(int[] tree, int index, int delta) {
        for (int i = index + 1; i < tree.length; i += i & -i) tree[i] += delta;
    }

    private static int prefix(int[] tree, int end) {
        int total = 0;
        for (int i = end; i > 0; i -= i & -i) total += tree[i];
        return total;
    }

    private static int kth(int[] tree, int order) {
        int index = 0;
        int step = 1;
        while (step << 1 < tree.length) step <<= 1;
        for (; step > 0; step >>= 1) {
            int next = index + step;
            if (next < tree.length && tree[next] < order) {
                index = next;
                order -= tree[next];
            }
        }
        return index;
    }
}
`,
  ),
  'prep-design-guess-the-word': port(
    String.raw`
def find_secret_word(words: list[str], master) -> None:
    candidates = list(words)
    for _ in range(10):
        if not candidates:
            return
        guess = min(candidates, key=lambda option: largest_group(option, candidates))
        score = master.guess(guess)
        if score == len(guess):
            return
        candidates = [word for word in candidates if word != guess and matches(word, guess) == score]

def largest_group(option: str, candidates: list[str]) -> int:
    groups = [0] * (len(option) + 1)
    for word in candidates:
        groups[matches(option, word)] += 1
    return max(groups)

def matches(first: str, second: str) -> int:
    return sum(a == b for a, b in zip(first, second))
`,
    String.raw`
import java.util.*;

class Solution {
    boolean findSecretWord(String secret, String[] words) {
        List<String> candidates = new ArrayList<>(List.of(words));
        for (int turn = 0; turn < 10 && !candidates.isEmpty(); turn++) {
            String guess = candidates.get(0);
            int fewest = candidates.size() + 1;
            for (String option : candidates) {
                int largest = largestGroup(option, candidates);
                if (largest < fewest) {
                    fewest = largest;
                    guess = option;
                }
            }
            int score = matches(guess, secret);
            if (score == guess.length()) return true;
            String selected = guess;
            candidates.removeIf(word -> matches(word, selected) != score);
        }
        return false;
    }

    private int largestGroup(String option, List<String> candidates) {
        int[] groups = new int[option.length() + 1];
        int largest = 0;
        for (String word : candidates) largest = Math.max(largest, ++groups[matches(option, word)]);
        return largest;
    }

    private int matches(String first, String second) {
        int count = 0;
        for (int i = 0; i < first.length(); i++) if (first.charAt(i) == second.charAt(i)) count++;
        return count;
    }
}
`,
  ),
  'prep-design-insert-delete-getrandom-o1': port(
    String.raw`
import random

class RandomizedSet:
    def __init__(self):
        self.values, self.indices = [], {}

    def insert(self, value: int) -> bool:
        if value in self.indices:
            return False
        self.indices[value] = len(self.values)
        self.values.append(value)
        return True

    def remove(self, value: int) -> bool:
        if value not in self.indices:
            return False
        index = self.indices.pop(value)
        last = self.values.pop()
        if index < len(self.values):
            self.values[index] = last
            self.indices[last] = index
        return True

    def get_random(self) -> int:
        return random.choice(self.values)
`,
    String.raw`
import java.util.*;

class RandomizedSet {
    private final List<Integer> values = new ArrayList<>();
    private final Map<Integer, Integer> indices = new HashMap<>();
    private final Random random = new Random();
    boolean insert(int value) {
        if (indices.containsKey(value)) return false;
        indices.put(value, values.size());
        values.add(value);
        return true;
    }

    boolean remove(int value) {
        Integer index = indices.remove(value);
        if (index == null) return false;
        int last = values.remove(values.size() - 1);
        if (index < values.size()) {
            values.set(index, last);
            indices.put(last, index);
        }
        return true;
    }

    int getRandom() { return values.get(random.nextInt(values.size())); }
}
`,
  ),
  'prep-design-load-balancer': port(
    String.raw`
class LoadBalancer:
    def __init__(self, servers: list[str]):
        self.servers, self.index = list(servers), 0

    def next_server(self) -> str | None:
        if not self.servers:
            return None
        server = self.servers[self.index]
        self.index = (self.index + 1) % len(self.servers)
        return server

    def add_server(self, server: str) -> None:
        if server not in self.servers:
            self.servers.append(server)

    def remove_server(self, server: str) -> None:
        if server not in self.servers:
            return
        position = self.servers.index(server)
        self.servers.pop(position)
        if position < self.index:
            self.index -= 1
        if self.index >= len(self.servers):
            self.index = 0
`,
    String.raw`
import java.util.*;

class LoadBalancer {
    private final List<String> servers;
    private int index;
    LoadBalancer(Collection<String> servers) { this.servers = new ArrayList<>(servers); }

    String nextServer() {
        if (servers.isEmpty()) return null;
        String server = servers.get(index);
        index = (index + 1) % servers.size();
        return server;
    }

    void addServer(String server) {
        if (!servers.contains(server)) servers.add(server);
    }

    void removeServer(String server) {
        int position = servers.indexOf(server);
        if (position < 0) return;
        servers.remove(position);
        if (position < index) index--;
        if (index >= servers.size()) index = 0;
    }
}
`,
  ),
  'prep-design-log-analyzer': port(
    String.raw`
from collections import Counter

class LogAnalyzer:
    def __init__(self):
        self.total = 0
        self.by_level = Counter()

    def ingest(self, line: str) -> None:
        self.total += 1
        fields = line.split()
        if not fields:
            return
        level = fields[0].upper().removesuffix(":")
        self.by_level[level] += 1

    def report(self) -> dict[str, int]:
        return {"TOTAL": self.total, **self.by_level}
`,
    String.raw`
import java.util.*;

class LogAnalyzer {
    private int total;
    private final Map<String, Integer> byLevel = new HashMap<>();
    void ingest(String line) {
        total++;
        String[] fields = line.trim().split("\\s+");
        if (fields.length == 0 || fields[0].isEmpty()) return;
        String level = fields[0].toUpperCase();
        if (level.endsWith(":")) level = level.substring(0, level.length() - 1);
        byLevel.merge(level, 1, Integer::sum);
    }

    Map<String, Integer> report() {
        Map<String, Integer> result = new TreeMap<>();
        result.putAll(byLevel);
        result.put("TOTAL", total);
        return result;
    }
}
`,
  ),
  'prep-design-logger-rate-limiter': port(
    String.raw`
class Logger:
    def __init__(self):
        self.next_allowed: dict[str, int] = {}

    def should_print_message(self, timestamp: int, message: str) -> bool:
        if timestamp < self.next_allowed.get(message, 0):
            return False
        self.next_allowed[message] = timestamp + 10
        return True
`,
    String.raw`
import java.util.*;

class Logger {
    private final Map<String, Integer> nextAllowed = new HashMap<>();
    boolean shouldPrintMessage(int timestamp, String message) {
        if (timestamp < nextAllowed.getOrDefault(message, 0)) return false;
        nextAllowed.put(message, timestamp + 10);
        return true;
    }
}
`,
  ),
  'prep-design-lru-cache': port(
    String.raw`
from collections import OrderedDict

class LRUCache:
    def __init__(self, capacity: int):
        self.capacity = capacity
        self.values = OrderedDict()

    def get(self, key: int) -> int:
        if key not in self.values:
            return -1
        self.values.move_to_end(key)
        return self.values[key]

    def put(self, key: int, value: int) -> None:
        if key in self.values:
            self.values.move_to_end(key)
        self.values[key] = value
        if len(self.values) > self.capacity:
            self.values.popitem(last=False)
`,
    String.raw`
import java.util.*;

class LRUCache {
    private final int capacity;
    private final LinkedHashMap<Integer, Integer> values;
    LRUCache(int capacity) {
        this.capacity = capacity;
        values = new LinkedHashMap<>(capacity, 0.75f, true);
    }

    int get(int key) { return values.getOrDefault(key, -1); }

    void put(int key, int value) {
        values.put(key, value);
        if (values.size() > capacity) {
            int oldest = values.keySet().iterator().next();
            values.remove(oldest);
        }
    }
}
`,
  ),
  'prep-design-meeting-rooms-iii': port(
    String.raw`
import heapq

def most_booked(count: int, meetings: list[list[int]]) -> int:
    available = list(range(count))
    busy, used = [], [0] * count
    for start, end in sorted(meetings):
        while busy and busy[0][0] <= start:
            _, room = heapq.heappop(busy)
            heapq.heappush(available, room)
        if available:
            room = heapq.heappop(available)
            finish = end
        else:
            finish, room = heapq.heappop(busy)
            finish += end - start
        used[room] += 1
        heapq.heappush(busy, (finish, room))
    return max(range(count), key=lambda room: (used[room], -room))
`,
    String.raw`
import java.util.*;

class Solution {
    int mostBooked(int count, int[][] meetings) {
        Arrays.sort(meetings, Comparator.comparingInt(meeting -> meeting[0]));
        PriorityQueue<Integer> available = new PriorityQueue<>();
        PriorityQueue<long[]> busy = new PriorityQueue<>(
            Comparator.<long[]>comparingLong(item -> item[0]).thenComparingLong(item -> item[1])
        );
        for (int room = 0; room < count; room++) available.add(room);
        int[] used = new int[count];
        for (int[] meeting : meetings) {
            while (!busy.isEmpty() && busy.element()[0] <= meeting[0]) {
                available.add((int) busy.remove()[1]);
            }
            long finish;
            int room;
            if (!available.isEmpty()) {
                room = available.remove();
                finish = meeting[1];
            } else {
                long[] next = busy.remove();
                room = (int) next[1];
                finish = next[0] + meeting[1] - meeting[0];
            }
            used[room]++;
            busy.add(new long[]{finish, room});
        }
        int best = 0;
        for (int room = 1; room < count; room++) if (used[room] > used[best]) best = room;
        return best;
    }
}
`,
  ),
  'prep-design-my-calendar-i': port(
    String.raw`
class MyCalendar:
    def __init__(self):
        self.events: list[tuple[int, int]] = []

    def book(self, start: int, end: int) -> bool:
        if any(start < right and left < end for left, right in self.events):
            return False
        self.events.append((start, end))
        return True
`,
    String.raw`
import java.util.*;

class MyCalendar {
    private final List<int[]> events = new ArrayList<>();
    boolean book(int start, int end) {
        for (int[] event : events) {
            if (start < event[1] && event[0] < end) return false;
        }
        events.add(new int[]{start, end});
        return true;
    }
}
`,
  ),
  'prep-design-phone-directory': port(
    String.raw`
class PhoneNode:
    def __init__(self):
        self.children: dict[str, "PhoneNode"] = {}
        self.names: list[str] = []

class PhoneDirectory:
    def __init__(self):
        self.root = PhoneNode()
        self.contacts: dict[str, str] = {}

    def add_contact(self, number: str, name: str) -> None:
        self.contacts[number] = name
        node = self.root
        node.names.append(name)
        for digit in number:
            node = node.children.setdefault(digit, PhoneNode())
            node.names.append(name)

    def lookup(self, number: str) -> str | None:
        return self.contacts.get(number)

    def suggest(self, prefix: str) -> list[str]:
        node = self.root
        for digit in prefix:
            node = node.children.get(digit)
            if node is None:
                return []
        return list(node.names)
`,
    String.raw`
import java.util.*;

class PhoneDirectory {
    private static final class Node {
        final Map<Character, Node> children = new HashMap<>();
        final List<String> names = new ArrayList<>();
    }

    private final Node root = new Node();
    private final Map<String, String> contacts = new HashMap<>();

    void addContact(String number, String name) {
        contacts.put(number, name);
        Node node = root;
        node.names.add(name);
        for (char digit : number.toCharArray()) {
            node = node.children.computeIfAbsent(digit, ignored -> new Node());
            node.names.add(name);
        }
    }

    String lookup(String number) { return contacts.get(number); }

    List<String> suggest(String prefix) {
        Node node = root;
        for (char digit : prefix.toCharArray()) {
            node = node.children.get(digit);
            if (node == null) return new ArrayList<>();
        }
        return new ArrayList<>(node.names);
    }
}
`,
  ),
  'prep-design-random-pick-index': port(
    String.raw`
import random

class Solution:
    def __init__(self, nums: list[int]):
        self.nums = nums

    def pick(self, target: int) -> int:
        selected, seen = -1, 0
        for index, value in enumerate(self.nums):
            if value == target:
                seen += 1
                if random.randrange(seen) == 0:
                    selected = index
        return selected
`,
    String.raw`
import java.util.*;

class Solution {
    private final int[] nums;
    private final Random random = new Random();
    Solution(int[] nums) { this.nums = nums; }

    int pick(int target) {
        int selected = -1, seen = 0;
        for (int i = 0; i < nums.length; i++) {
            if (nums[i] == target && random.nextInt(++seen) == 0) selected = i;
        }
        return selected;
    }
}
`,
  ),
  'prep-design-random-pick-with-weight': port(
    String.raw`
import bisect
import random

class Solution:
    def __init__(self, weights: list[int]):
        self.prefix = []
        total = 0
        for weight in weights:
            total += weight
            self.prefix.append(total)

    def pick_index(self) -> int:
        return bisect.bisect_left(self.prefix, random.randint(1, self.prefix[-1]))
`,
    String.raw`
import java.util.*;

class Solution {
    private final int[] prefix;
    private final Random random = new Random();
    Solution(int[] weights) {
        prefix = weights.clone();
        for (int i = 1; i < prefix.length; i++) prefix[i] += prefix[i - 1];
    }

    int pickIndex() {
        int target = random.nextInt(prefix[prefix.length - 1]) + 1;
        int low = 0, high = prefix.length - 1;
        while (low < high) {
            int mid = low + (high - low) / 2;
            if (prefix[mid] < target) low = mid + 1;
            else high = mid;
        }
        return low;
    }
}
`,
  ),
  'prep-design-range-module': port(
    String.raw`
class RangeModule:
    def __init__(self):
        self.intervals: list[list[int]] = []

    def add_range(self, left: int, right: int) -> None:
        result = []
        for start, end in self.intervals:
            if end < left:
                result.append([start, end])
            elif right < start:
                result.append([left, right])
                left, right = start, end
            else:
                left, right = min(left, start), max(right, end)
        result.append([left, right])
        self.intervals = result

    def query_range(self, left: int, right: int) -> bool:
        low, high = 0, len(self.intervals)
        while low < high:
            mid = low + (high - low) // 2
            if self.intervals[mid][1] <= left:
                low = mid + 1
            else:
                high = mid
        return low < len(self.intervals) and self.intervals[low][0] <= left and right <= self.intervals[low][1]

    def remove_range(self, left: int, right: int) -> None:
        result = []
        for start, end in self.intervals:
            if end <= left or right <= start:
                result.append([start, end])
            else:
                if start < left:
                    result.append([start, left])
                if right < end:
                    result.append([right, end])
        self.intervals = result
`,
    String.raw`
import java.util.*;

class RangeModule {
    private List<int[]> intervals = new ArrayList<>();
    void addRange(int left, int right) {
        List<int[]> result = new ArrayList<>();
        for (int[] interval : intervals) {
            if (interval[1] < left) result.add(interval);
            else if (right < interval[0]) {
                result.add(new int[]{left, right});
                left = interval[0];
                right = interval[1];
            } else {
                left = Math.min(left, interval[0]);
                right = Math.max(right, interval[1]);
            }
        }
        result.add(new int[]{left, right});
        intervals = result;
    }

    boolean queryRange(int left, int right) {
        int low = 0, high = intervals.size();
        while (low < high) {
            int mid = low + (high - low) / 2;
            if (intervals.get(mid)[1] <= left) low = mid + 1;
            else high = mid;
        }
        return low < intervals.size()
            && intervals.get(low)[0] <= left
            && right <= intervals.get(low)[1];
    }

    void removeRange(int left, int right) {
        List<int[]> result = new ArrayList<>();
        for (int[] interval : intervals) {
            if (interval[1] <= left || right <= interval[0]) result.add(interval);
            else {
                if (interval[0] < left) result.add(new int[]{interval[0], left});
                if (right < interval[1]) result.add(new int[]{right, interval[1]});
            }
        }
        intervals = result;
    }
}
`,
  ),
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': port(
    String.raw`
class Reader:
    def __init__(self, read4):
        self.read4 = read4
        self.buffer, self.index = [], 0

    def read(self, output: list[str], count: int) -> int:
        written = 0
        while written < count:
            if self.index == len(self.buffer):
                block = [""] * 4
                size = self.read4(block)
                self.buffer, self.index = block[:size], 0
                if size == 0:
                    break
            character = self.buffer[self.index]
            if written < len(output):
                output[written] = character
            else:
                output.append(character)
            self.index += 1
            written += 1
        return written
`,
    String.raw`
class Reader {
    interface Read4 { int read(char[] buffer); }

    private final Read4 source;
    private final char[] cache = new char[4];
    private int index, size;
    Reader(Read4 source) { this.source = source; }

    int read(char[] output, int count) {
        int written = 0;
        while (written < count) {
            if (index == size) {
                size = source.read(cache);
                index = 0;
                if (size == 0) break;
            }
            output[written++] = cache[index++];
        }
        return written;
    }
}
`,
  ),
  'prep-design-rle-iterator': port(
    String.raw`
class RLEIterator:
    def __init__(self, encoding: list[int]):
        self.encoding, self.index = encoding, 0

    def next(self, count: int) -> int:
        while self.index < len(self.encoding) and count > self.encoding[self.index]:
            count -= self.encoding[self.index]
            self.index += 2
        if self.index == len(self.encoding):
            return -1
        self.encoding[self.index] -= count
        return self.encoding[self.index + 1]
`,
    String.raw`
class RLEIterator {
    private final int[] encoding;
    private int index;
    RLEIterator(int[] encoding) { this.encoding = encoding; }

    int next(int count) {
        while (index < encoding.length && count > encoding[index]) {
            count -= encoding[index];
            index += 2;
        }
        if (index == encoding.length) return -1;
        encoding[index] -= count;
        return encoding[index + 1];
    }
}
`,
  ),
  'prep-design-sequentially-ordinal-rank-tracker': port(
    String.raw`
import heapq

class _WorstFirst:
    def __init__(self, name: str, score: int):
        self.name = name
        self.score = score

    def __lt__(self, other: "_WorstFirst") -> bool:
        if self.score != other.score:
            return self.score < other.score
        return self.name > other.name

class _BestFirst:
    def __init__(self, name: str, score: int):
        self.name = name
        self.score = score

    def __lt__(self, other: "_BestFirst") -> bool:
        if self.score != other.score:
            return self.score > other.score
        return self.name < other.name

class SORTracker:
    def __init__(self):
        self.selected: list[_WorstFirst] = []
        self.candidates: list[_BestFirst] = []
        self.queries = 0

    @staticmethod
    def _better(name: str, score: int, other: _WorstFirst) -> bool:
        return score > other.score or (score == other.score and name < other.name)

    def add(self, name: str, score: int) -> None:
        entry = _WorstFirst(name, score)
        if len(self.selected) < self.queries + 1:
            heapq.heappush(self.selected, entry)
        elif self._better(name, score, self.selected[0]):
            displaced = heapq.heapreplace(self.selected, entry)
            heapq.heappush(self.candidates, _BestFirst(displaced.name, displaced.score))
        else:
            heapq.heappush(self.candidates, _BestFirst(name, score))

    def get(self) -> str:
        name = self.selected[0].name
        self.queries += 1
        if self.candidates:
            candidate = heapq.heappop(self.candidates)
            heapq.heappush(self.selected, _WorstFirst(candidate.name, candidate.score))
        return name
`,
    String.raw`
import java.util.*;

class SORTracker {
    private static final class Location {
        final String name;
        final int score;
        Location(String name, int score) { this.name = name; this.score = score; }
    }

    private final PriorityQueue<Location> selected = new PriorityQueue<>((a, b) -> {
        if (a.score != b.score) return Integer.compare(a.score, b.score);
        return b.name.compareTo(a.name);
    });
    private final PriorityQueue<Location> candidates = new PriorityQueue<>((a, b) -> {
        if (a.score != b.score) return Integer.compare(b.score, a.score);
        return a.name.compareTo(b.name);
    });
    private int queries;

    private static boolean better(Location a, Location b) {
        return a.score > b.score || (a.score == b.score && a.name.compareTo(b.name) < 0);
    }

    void add(String name, int score) {
        Location entry = new Location(name, score);
        if (selected.size() < queries + 1) {
            selected.add(entry);
        } else if (better(entry, selected.peek())) {
            candidates.add(selected.remove());
            selected.add(entry);
        } else {
            candidates.add(entry);
        }
    }

    String get() {
        String name = selected.peek().name;
        queries++;
        if (!candidates.isEmpty()) selected.add(candidates.remove());
        return name;
    }
}
`,
  ),
  'prep-design-snapshot-array': port(
    String.raw`
import bisect

class SnapshotArray:
    def __init__(self, length: int):
        self.snapshots = [[(0, 0)] for _ in range(length)]
        self.snap_id = 0

    def set(self, index: int, value: int) -> None:
        if self.snapshots[index][-1][0] == self.snap_id:
            self.snapshots[index][-1] = (self.snap_id, value)
        else:
            self.snapshots[index].append((self.snap_id, value))

    def snap(self) -> int:
        self.snap_id += 1
        return self.snap_id - 1

    def get(self, index: int, snap_id: int) -> int:
        position = bisect.bisect_right(self.snapshots[index], (snap_id, float("inf"))) - 1
        return self.snapshots[index][position][1]
`,
    String.raw`
import java.util.*;

class SnapshotArray {
    private final List<int[]>[] history;
    private int snapId;
    @SuppressWarnings("unchecked")
    SnapshotArray(int length) {
        history = new List[length];
        for (int i = 0; i < length; i++) {
            history[i] = new ArrayList<>();
            history[i].add(new int[]{0, 0});
        }
    }

    void set(int index, int value) {
        List<int[]> values = history[index];
        if (values.get(values.size() - 1)[0] == snapId) values.get(values.size() - 1)[1] = value;
        else values.add(new int[]{snapId, value});
    }

    int snap() { return snapId++; }

    int get(int index, int id) {
        List<int[]> values = history[index];
        int low = 0, high = values.size() - 1;
        while (low < high) {
            int mid = low + (high - low + 1) / 2;
            if (values.get(mid)[0] <= id) low = mid;
            else high = mid - 1;
        }
        return values.get(low)[1];
    }
}
`,
  ),
  'prep-design-stock-price-fluctuation': port(
    String.raw`
import heapq

class StockPrice:
    def __init__(self):
        self.prices: dict[int, int] = {}
        self.latest = 0
        self.max_heap: list[tuple[int, int]] = []
        self.min_heap: list[tuple[int, int]] = []

    def update(self, timestamp: int, price: int) -> None:
        self.prices[timestamp] = price
        self.latest = max(self.latest, timestamp)
        heapq.heappush(self.max_heap, (-price, timestamp))
        heapq.heappush(self.min_heap, (price, timestamp))

    def current(self) -> int:
        return self.prices[self.latest]

    def maximum(self) -> int:
        while self.prices[self.max_heap[0][1]] != -self.max_heap[0][0]:
            heapq.heappop(self.max_heap)
        return -self.max_heap[0][0]

    def minimum(self) -> int:
        while self.prices[self.min_heap[0][1]] != self.min_heap[0][0]:
            heapq.heappop(self.min_heap)
        return self.min_heap[0][0]
`,
    String.raw`
import java.util.*;

class StockPrice {
    private final Map<Integer, Integer> prices = new HashMap<>();
    private final PriorityQueue<int[]> maxHeap = new PriorityQueue<>((a, b) -> Integer.compare(b[0], a[0]));
    private final PriorityQueue<int[]> minHeap = new PriorityQueue<>((a, b) -> Integer.compare(a[0], b[0]));
    private int latest;

    void update(int timestamp, int price) {
        prices.put(timestamp, price);
        latest = Math.max(latest, timestamp);
        maxHeap.add(new int[]{price, timestamp});
        minHeap.add(new int[]{price, timestamp});
    }

    int current() { return prices.get(latest); }

    int maximum() {
        while (prices.get(maxHeap.peek()[1]) != maxHeap.peek()[0]) maxHeap.poll();
        return maxHeap.peek()[0];
    }

    int minimum() {
        while (prices.get(minHeap.peek()[1]) != minHeap.peek()[0]) minHeap.poll();
        return minHeap.peek()[0];
    }
}
`,
  ),
  'prep-design-tiny-url': port(
    String.raw`
class TinyUrl:
    digits = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"

    def __init__(self, host: str):
        self.host, self.next_id = host.rstrip("/"), 0
        self.to_short, self.to_long = {}, {}

    def encode(self, long_url: str) -> str:
        if long_url in self.to_short:
            return self.to_short[long_url]
        self.next_id += 1
        value, code = self.next_id, []
        while value:
            code.append(self.digits[value % 62])
            value //= 62
        short = self.host + "/" + "".join(reversed(code))
        self.to_short[long_url] = short
        self.to_long[short] = long_url
        return short

    def decode(self, short_url: str) -> str | None:
        return self.to_long.get(short_url)
`,
    String.raw`
import java.util.*;

class TinyUrl {
    private static final String DIGITS = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private final String host;
    private final Map<String, String> toShort = new HashMap<>(), toLong = new HashMap<>();
    private int nextId;
    TinyUrl(String host) { this.host = host.replaceAll("/+$", ""); }

    String encode(String longUrl) {
        if (toShort.containsKey(longUrl)) return toShort.get(longUrl);
        int value = ++nextId;
        StringBuilder code = new StringBuilder();
        while (value > 0) {
            code.append(DIGITS.charAt(value % 62));
            value /= 62;
        }
        String shortUrl = host + "/" + code.reverse();
        toShort.put(longUrl, shortUrl);
        toLong.put(shortUrl, longUrl);
        return shortUrl;
    }

    String decode(String shortUrl) { return toLong.get(shortUrl); }
}
`,
  ),
  'prep-design-version-control-snapshot': port(
    String.raw`
class VersionControl:
    def __init__(self):
        self.history = [{}]

    def set(self, key: str, value: int) -> None:
        current = dict(self.history[-1])
        current[key] = value
        self.history.append(current)

    def get(self, key: str, version: int) -> list:
        if version < 0 or version >= len(self.history):
            return [0, False]
        snapshot = self.history[version]
        if key in snapshot:
            return [snapshot[key], True]
        return [0, False]

    def current_version(self) -> int:
        return len(self.history) - 1
`,
    String.raw`
import java.util.*;

class VersionControl {
    private final List<Map<String, Integer>> history = new ArrayList<>();
    VersionControl() { history.add(new HashMap<>()); }

    void set(String key, int value) {
        Map<String, Integer> current = new HashMap<>(history.get(history.size() - 1));
        current.put(key, value);
        history.add(current);
    }

    Object[] get(String key, int version) {
        if (version < 0 || version >= history.size()) return new Object[]{0, false};
        Map<String, Integer> snapshot = history.get(version);
        if (snapshot.containsKey(key)) return new Object[]{snapshot.get(key), true};
        return new Object[]{0, false};
    }

    int currentVersion() { return history.size() - 1; }
}
`,
  ),
};
