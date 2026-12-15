import type { RequiredLanguagePorts } from './coreCompletion';

const port = (python: string, java: string): RequiredLanguagePorts => ({
  python: python.trim(),
  java: java.trim(),
});

export const STREAM_COMPLETION_PORTS: Record<string, RequiredLanguagePorts> = {
  'prep-streams-io-add-spaces-around-parentheses-in': port(
    String.raw`
def add_spaces_around_parentheses(text: str) -> str:
    output = []
    prev_space = True
    for char in text:
        if char in "()":
            if not prev_space:
                output.append(" ")
            output.extend((char, " "))
            prev_space = True
        elif char == " ":
            if not prev_space:
                output.append(" ")
            prev_space = True
        else:
            output.append(char)
            prev_space = False
    return "".join(output).strip()
`,
    String.raw`
class Solution {
    String addSpacesAroundParentheses(String text) {
        StringBuilder output = new StringBuilder();
        boolean prevSpace = true;
        for (char ch : text.toCharArray()) {
            if (ch == '(' || ch == ')') {
                if (!prevSpace) output.append(' ');
                output.append(ch).append(' ');
                prevSpace = true;
            } else if (ch == ' ') {
                if (!prevSpace) output.append(' ');
                prevSpace = true;
            } else {
                output.append(ch);
                prevSpace = false;
            }
        }
        return output.toString().trim();
    }
}
`,
  ),
  'prep-streams-io-binary-tree-in-order-iterator': port(
    String.raw`
class TreeNode:
    def __init__(self, val: int = 0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

class BinaryTreeInOrderIterator:
    def __init__(self, root):
        self.stack = []
        self._push_left(root)

    def _push_left(self, node) -> None:
        while node:
            self.stack.append(node)
            node = node.left

    def has_next(self) -> bool:
        return bool(self.stack)

    def next(self) -> int:
        node = self.stack.pop()
        self._push_left(node.right)
        return node.val
`,
    String.raw`
import java.util.*;

class BinaryTreeInOrderIterator {
    static class TreeNode {
        int value;
        TreeNode left, right;
    }

    private final Deque<TreeNode> stack = new ArrayDeque<>();
    BinaryTreeInOrderIterator(TreeNode root) { pushLeft(root); }
    boolean hasNext() { return !stack.isEmpty(); }

    int next() {
        TreeNode node = stack.pop();
        pushLeft(node.right);
        return node.value;
    }

    private void pushLeft(TreeNode node) {
        while (node != null) {
            stack.push(node);
            node = node.left;
        }
    }
}
`,
  ),
  'prep-streams-io-check-palindrome-in-stream': port(
    String.raw`
class PalindromeStream:
    def __init__(self):
        self.characters = []

    def letter(self, char: str) -> None:
        self.characters.append(char)

    def is_palindrome(self) -> bool:
        left, right = 0, len(self.characters) - 1
        while left < right:
            if self.characters[left] != self.characters[right]:
                return False
            left += 1
            right -= 1
        return True

def check_palindrome_in_stream(characters: str) -> bool:
    stream = PalindromeStream()
    for char in characters:
        stream.letter(char)
    return stream.is_palindrome()
`,
    String.raw`
class PalindromeStream {
    private final StringBuilder characters = new StringBuilder();
    void letter(char ch) {
        characters.append(ch);
    }

    boolean isPalindrome() {
        for (int left = 0, right = characters.length() - 1; left < right; left++, right--) {
            if (characters.charAt(left) != characters.charAt(right)) return false;
        }
        return true;
    }

    static boolean checkPalindromeInStream(String input) {
        PalindromeStream stream = new PalindromeStream();
        for (char ch : input.toCharArray()) stream.letter(ch);
        return stream.isPalindrome();
    }
}
`,
  ),
  'prep-streams-io-clean-directories-recursively': port(
    String.raw`
import os

def clean_directories_recursively(root: str) -> None:
    with os.scandir(root) as entries:
        subdirectories = [entry.path for entry in entries if entry.is_dir(follow_symlinks=False)]
    for subdirectory in subdirectories:
        clean_directories_recursively(subdirectory)
    if not os.listdir(root):
        os.rmdir(root)
`,
    String.raw`
import java.io.*;
import java.nio.file.*;
import java.util.*;

class Solution {
    void cleanDirectoriesRecursively(Path root) throws IOException {
        List<Path> subdirectories = new ArrayList<>();
        try (DirectoryStream<Path> entries = Files.newDirectoryStream(root)) {
            for (Path entry : entries) {
                if (Files.isDirectory(entry, LinkOption.NOFOLLOW_LINKS)) subdirectories.add(entry);
            }
        }
        for (Path subdirectory : subdirectories) cleanDirectoriesRecursively(subdirectory);
        boolean empty;
        try (DirectoryStream<Path> remaining = Files.newDirectoryStream(root)) {
            empty = !remaining.iterator().hasNext();
        }
        if (empty) Files.delete(root);
    }
}
`,
  ),
  'prep-streams-io-count-words-in-file': port(
    String.raw`
def count_words_in_file(path: str) -> int:
    count = 0
    in_word = False
    with open(path, encoding="utf-8") as source:
        while chunk := source.read(4096):
            for char in chunk:
                if char.isspace():
                    in_word = False
                elif not in_word:
                    in_word = True
                    count += 1
    return count
`,
    String.raw`
import java.io.*;
import java.nio.file.*;
import java.util.Scanner;

class Solution {
    long countWordsInFile(Path path) throws IOException {
        long count = 0;
        try (Scanner scanner = new Scanner(Files.newBufferedReader(path))) {
            while (scanner.hasNext()) {
                scanner.next();
                count++;
            }
        }
        return count;
    }
}
`,
  ),
  'prep-streams-io-file-line-iterator': port(
    String.raw`
class FileLineIterator:
    def __init__(self, path: str):
        self.file = open(path, encoding="utf-8")
        self.parked = None

    def has_next(self) -> bool:
        if self.parked is None:
            line = self.file.readline()
            if line != "":
                self.parked = line.rstrip("\n")
        return self.parked is not None

    def next(self) -> str:
        if not self.has_next():
            raise StopIteration
        line, self.parked = self.parked, None
        return line

    def close(self) -> None:
        self.file.close()
`,
    String.raw`
import java.io.*;
import java.nio.file.*;

class FileLineIterator implements AutoCloseable {
    private final BufferedReader reader;
    private String parked;
    FileLineIterator(Path path) throws IOException {
        reader = Files.newBufferedReader(path);
    }

    boolean hasNext() throws IOException {
        if (parked == null) parked = reader.readLine();
        return parked != null;
    }

    String next() throws IOException {
        if (!hasNext()) throw new java.util.NoSuchElementException();
        String line = parked;
        parked = null;
        return line;
    }

    public void close() throws IOException { reader.close(); }
}
`,
  ),
  'prep-streams-io-find-files-size-larger-than-5m': port(
    String.raw`
from pathlib import Path

def find_files_size_larger_than_5m(root: str) -> list[str]:
    threshold = 5 * 1024 * 1024
    return sorted(
        str(path)
        for path in Path(root).rglob("*")
        if path.is_file() and path.stat().st_size > threshold
    )
`,
    String.raw`
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.stream.*;

class Solution {
    List<Path> findFilesSizeLargerThan5m(Path root) throws IOException {
        long threshold = 5L * 1024 * 1024;
        try (Stream<Path> paths = Files.walk(root)) {
            return paths.filter(Files::isRegularFile).filter(path -> {
                try { return Files.size(path) > threshold; }
                catch (IOException error) { throw new UncheckedIOException(error); }
            }).sorted().collect(Collectors.toList());
        }
    }
}
`,
  ),
  'prep-streams-io-find-kth-largest-in-stream': port(
    String.raw`
import heapq

class KthLargest:
    def __init__(self, k: int, nums: list[int]):
        self.k, self.heap = k, list(nums)
        heapq.heapify(self.heap)
        while len(self.heap) > k:
            heapq.heappop(self.heap)

    def add(self, value: int) -> int:
        heapq.heappush(self.heap, value)
        if len(self.heap) > self.k:
            heapq.heappop(self.heap)
        return self.heap[0]
`,
    String.raw`
import java.util.*;

class KthLargest {
    private final int k;
    private final PriorityQueue<Integer> heap = new PriorityQueue<>();
    KthLargest(int k, int[] nums) {
        this.k = k;
        for (int value : nums) add(value);
    }

    int add(int value) {
        heap.add(value);
        if (heap.size() > k) heap.remove();
        return heap.element();
    }
}
`,
  ),
  'prep-streams-io-find-median-in-stream': port(
    String.raw`
import heapq

class MedianStream:
    def __init__(self):
        self.low, self.high = [], []

    def add(self, value: int) -> float:
        heapq.heappush(self.low, -value)
        heapq.heappush(self.high, -heapq.heappop(self.low))
        if len(self.high) > len(self.low):
            heapq.heappush(self.low, -heapq.heappop(self.high))
        if len(self.low) > len(self.high):
            return float(-self.low[0])
        return (-self.low[0] + self.high[0]) / 2
`,
    String.raw`
import java.util.*;

class MedianStream {
    private final PriorityQueue<Integer> low = new PriorityQueue<>(Comparator.reverseOrder());
    private final PriorityQueue<Integer> high = new PriorityQueue<>();
    double add(int value) {
        low.add(value);
        high.add(low.remove());
        if (high.size() > low.size()) low.add(high.remove());
        if (low.size() > high.size()) return low.element();
        return ((long) low.element() + high.element()) / 2.0;
    }
}
`,
  ),
  'prep-streams-io-merge-k-sorted-streams-in-one': port(
    String.raw`
import heapq

def merge_k_sorted_streams(streams: list[list[int]]) -> list[int]:
    heap = [(stream[0], index, 0) for index, stream in enumerate(streams) if stream]
    heapq.heapify(heap)
    result = []
    while heap:
        value, stream_index, item_index = heapq.heappop(heap)
        result.append(value)
        item_index += 1
        if item_index < len(streams[stream_index]):
            heapq.heappush(heap, (streams[stream_index][item_index], stream_index, item_index))
    return result
`,
    String.raw`
import java.util.*;

class Solution {
    List<Integer> mergeKSortedStreams(List<List<Integer>> streams) {
        PriorityQueue<int[]> heap = new PriorityQueue<>(Comparator.comparingInt(item -> item[0]));
        for (int stream = 0; stream < streams.size(); stream++) {
            if (!streams.get(stream).isEmpty()) heap.add(new int[]{streams.get(stream).get(0), stream, 0});
        }
        List<Integer> result = new ArrayList<>();
        while (!heap.isEmpty()) {
            int[] item = heap.remove();
            result.add(item[0]);
            int index = item[2] + 1;
            if (index < streams.get(item[1]).size()) {
                heap.add(new int[]{streams.get(item[1]).get(index), item[1], index});
            }
        }
        return result;
    }
}
`,
  ),
  'prep-streams-io-rate-limiter-iterator': port(
    String.raw`
import time

class RateLimiterIterator:
    def __init__(self, source: list[int], rate_per_second: float, burst: float):
        self.source, self.index = source, 0
        self.rate, self.capacity, self.tokens = rate_per_second, burst, burst
        self.updated = time.monotonic()

    def has_next(self) -> bool:
        return self.index < len(self.source)

    def next(self) -> int | None:
        if not self.has_next():
            return None
        while True:
            now = time.monotonic()
            self.tokens = min(self.capacity, self.tokens + (now - self.updated) * self.rate)
            self.updated = now
            if self.tokens >= 1:
                self.tokens -= 1
                value = self.source[self.index]
                self.index += 1
                return value
            time.sleep(0.01)
`,
    String.raw`
import java.util.*;

class RateLimiterIterator {
    private final List<Integer> source;
    private final double rate, capacity;
    private int index;
    private double tokens;
    private long updated = System.nanoTime();
    RateLimiterIterator(List<Integer> source, double ratePerSecond, double burst) {
        this.source = source;
        rate = ratePerSecond;
        capacity = tokens = burst;
    }

    boolean hasNext() { return index < source.size(); }

    Integer next() {
        if (!hasNext()) return null;
        while (true) {
            long now = System.nanoTime();
            tokens = Math.min(capacity, tokens + (now - updated) / 1_000_000_000.0 * rate);
            updated = now;
            if (tokens >= 1) {
                tokens--;
                return source.get(index++);
            }
            try {
                Thread.sleep(10);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                return null;
            }
        }
    }
}
`,
  ),
  'prep-streams-io-reverse-content-of-file-in-place': port(
    String.raw`
def reverse_content_of_file_in_place(path: str) -> None:
    with open(path, "rb") as file:
        data = bytearray(file.read())
    left, right = 0, len(data) - 1
    while left < right:
        data[left], data[right] = data[right], data[left]
        left += 1
        right -= 1
    with open(path, "wb") as file:
        file.write(data)
`,
    String.raw`
import java.io.*;
import java.nio.file.*;

class Solution {
    void reverseContentOfFileInPlace(Path path) throws IOException {
        byte[] data = Files.readAllBytes(path);
        for (int left = 0, right = data.length - 1; left < right; left++, right--) {
            byte value = data[left];
            data[left] = data[right];
            data[right] = value;
        }
        Files.write(path, data);
    }
}
`,
  ),
};
