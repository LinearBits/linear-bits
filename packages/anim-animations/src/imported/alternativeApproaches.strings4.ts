import type { AlternativeApproach } from './alternativeApproaches';

export const STRING_FOURTH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-strings-longest-happy-string': [
    {
      id: 'priority-queue',
      label: 'Priority queue',
      goFile: 'priority-queue.go',
      go: `package main

import "container/heap"

type happyPair struct {
	count int
	char  byte
}

type happyMaxHeap []happyPair

func (h happyMaxHeap) Len() int {
	return len(h)
}

func (h happyMaxHeap) Less(left int, right int) bool {
	return h[left].count > h[right].count
}

func (h happyMaxHeap) Swap(left int, right int) {
	h[left], h[right] = h[right], h[left]
}

func (h *happyMaxHeap) Push(value any) {
	*h = append(*h, value.(happyPair))
}

func (h *happyMaxHeap) Pop() any {
	previous := *h
	last := len(previous) - 1
	value := previous[last]
	*h = previous[:last]
	return value
}

func longestDiverseString(a int, b int, c int) string {
	choices := &happyMaxHeap{}
	if a > 0 {
		heap.Push(choices, happyPair{count: a, char: 'a'})
	}
	if b > 0 {
		heap.Push(choices, happyPair{count: b, char: 'b'})
	}
	if c > 0 {
		heap.Push(choices, happyPair{count: c, char: 'c'})
	}
	result := make([]byte, 0, a+b+c)
	for choices.Len() > 0 {
		first := heap.Pop(choices).(happyPair)
		if len(result) >= 2 && result[len(result)-1] == first.char && result[len(result)-2] == first.char {
			if choices.Len() == 0 {
				break
			}
			second := heap.Pop(choices).(happyPair)
			result = append(result, second.char)
			second.count--
			if second.count > 0 {
				heap.Push(choices, second)
			}
			heap.Push(choices, first)
			continue
		}
		result = append(result, first.char)
		first.count--
		if first.count > 0 {
			heap.Push(choices, first)
		}
	}
	return string(result)
}`,
      python: `import heapq

def longestDiverseString(a: int, b: int, c: int) -> str:
    choices = []
    for count, char in ((a, "a"), (b, "b"), (c, "c")):
        if count > 0:
            heapq.heappush(choices, (-count, char))
    result = []
    while choices:
        negative_count, char = heapq.heappop(choices)
        if len(result) >= 2 and result[-1] == char and result[-2] == char:
            if not choices:
                break
            backup_negative_count, backup_char = heapq.heappop(choices)
            result.append(backup_char)
            backup_negative_count += 1
            if backup_negative_count < 0:
                heapq.heappush(choices, (backup_negative_count, backup_char))
            heapq.heappush(choices, (negative_count, char))
            continue
        result.append(char)
        negative_count += 1
        if negative_count < 0:
            heapq.heappush(choices, (negative_count, char))
    return "".join(result)`,
      java: `import java.util.PriorityQueue;

public String longestDiverseString(int a, int b, int c) {
    PriorityQueue<int[]> choices = new PriorityQueue<>(
        (left, right) -> Integer.compare(right[0], left[0])
    );
    if (a > 0) {
        choices.offer(new int[] {a, 'a'});
    }
    if (b > 0) {
        choices.offer(new int[] {b, 'b'});
    }
    if (c > 0) {
        choices.offer(new int[] {c, 'c'});
    }
    StringBuilder result = new StringBuilder(a + b + c);
    while (!choices.isEmpty()) {
        int[] first = choices.poll();
        char character = (char) first[1];
        int length = result.length();
        if (length >= 2 && result.charAt(length - 1) == character && result.charAt(length - 2) == character) {
            if (choices.isEmpty()) {
                break;
            }
            int[] second = choices.poll();
            result.append((char) second[1]);
            second[0]--;
            if (second[0] > 0) {
                choices.offer(second);
            }
            choices.offer(first);
            continue;
        }
        result.append(character);
        first[0]--;
        if (first[0] > 0) {
            choices.offer(first);
        }
    }
    return result.toString();
}`,
    },
  ],
  'prep-strings-min-insertions-to-form-palin': [
    {
      id: 'rolling-interval-dp',
      label: 'Rolling interval DP',
      goFile: 'rolling-interval-dp.go',
      go: `package main

func minInsertionsToFormPalin(s string) int {
	if len(s) < 2 {
		return 0
	}
	dp := make([]int, len(s))
	for left := len(s) - 2; left >= 0; left-- {
		previous := 0
		for right := left + 1; right < len(s); right++ {
			saved := dp[right]
			if s[left] == s[right] {
				dp[right] = previous
			} else if dp[right] < dp[right-1] {
				dp[right]++
			} else {
				dp[right] = dp[right-1] + 1
			}
			previous = saved
		}
	}
	return dp[len(s)-1]
}`,
      python: `def min_insertions_to_form_palin(s: str) -> int:
    data = s.encode()
    if len(data) < 2:
        return 0
    dp = [0] * len(data)
    for left in range(len(data) - 2, -1, -1):
        previous = 0
        for right in range(left + 1, len(data)):
            saved = dp[right]
            if data[left] == data[right]:
                dp[right] = previous
            else:
                dp[right] = min(dp[right], dp[right - 1]) + 1
            previous = saved
    return dp[-1]`,
      java: `public int minInsertionsToFormPalin(String s) {
    byte[] data = s.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    if (data.length < 2) {
        return 0;
    }
    int[] dp = new int[data.length];
    for (int left = data.length - 2; left >= 0; left--) {
        int previous = 0;
        for (int right = left + 1; right < data.length; right++) {
            int saved = dp[right];
            if (data[left] == data[right]) {
                dp[right] = previous;
            } else {
                dp[right] = Math.min(dp[right], dp[right - 1]) + 1;
            }
            previous = saved;
        }
    }
    return dp[data.length - 1];
}`,
    },
  ],
  'prep-strings-minimum-add-to-make-parentheses-valid': [
    {
      id: 'opening-stack',
      label: 'Opening stack',
      goFile: 'opening-stack.go',
      go: `package main

func minAddToMakeValid(s string) int {
	openings := make([]byte, 0, len(s))
	additions := 0
	for index := 0; index < len(s); index++ {
		if s[index] == '(' {
			openings = append(openings, s[index])
		} else if len(openings) > 0 {
			openings = openings[:len(openings)-1]
		} else {
			additions++
		}
	}
	return additions + len(openings)
}`,
      python: `def min_add_to_make_valid(s: str) -> int:
    openings = []
    additions = 0
    for character in s.encode():
        if character == ord("("):
            openings.append(character)
        elif openings:
            openings.pop()
        else:
            additions += 1
    return additions + len(openings)`,
      java: `public int minAddToMakeValid(String s) {
    byte[] data = s.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    java.util.ArrayDeque<Byte> openings = new java.util.ArrayDeque<>();
    int additions = 0;
    for (byte character : data) {
        if (character == '(') {
            openings.push(character);
        } else if (!openings.isEmpty()) {
            openings.pop();
        } else {
            additions++;
        }
    }
    return additions + openings.size();
}`,
    },
  ],
  'prep-strings-number-of-matching-subsequences': [
    {
      id: 'position-index-binary-search',
      label: 'Position index binary search',
      goFile: 'position-index-binary-search.go',
      go: `package main

import "sort"

func numMatchingSubseq(s string, words []string) int {
	positions := make([][]int, 256)
	for index := 0; index < len(s); index++ {
		character := s[index]
		positions[character] = append(positions[character], index)
	}
	matched := 0
	for _, word := range words {
		nextIndex := 0
		isSubsequence := true
		for index := 0; index < len(word); index++ {
			indices := positions[word[index]]
			position := sort.SearchInts(indices, nextIndex)
			if position == len(indices) {
				isSubsequence = false
				break
			}
			nextIndex = indices[position] + 1
		}
		if isSubsequence {
			matched++
		}
	}
	return matched
}`,
      python: `from bisect import bisect_left

def num_matching_subseq(s: str, words: list[str]) -> int:
    positions = [[] for _ in range(256)]
    for index, character in enumerate(s.encode()):
        positions[character].append(index)
    matched = 0
    for word in words:
        next_index = 0
        for character in word.encode():
            indices = positions[character]
            position = bisect_left(indices, next_index)
            if position == len(indices):
                break
            next_index = indices[position] + 1
        else:
            matched += 1
    return matched`,
      java: `public long numMatchingSubseq(String s, String[] words) {
    byte[] source = s.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    java.util.ArrayList<Integer>[] positions = new java.util.ArrayList[256];
    for (int character = 0; character < positions.length; character++) {
        positions[character] = new java.util.ArrayList<>();
    }
    for (int index = 0; index < source.length; index++) {
        positions[source[index] & 255].add(index);
    }
    long matched = 0;
    for (String word : words) {
        byte[] data = word.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        int nextIndex = 0;
        boolean isSubsequence = true;
        for (byte character : data) {
            java.util.ArrayList<Integer> indices = positions[character & 255];
            int position = lowerBound(indices, nextIndex);
            if (position == indices.size()) {
                isSubsequence = false;
                break;
            }
            nextIndex = indices.get(position) + 1;
        }
        if (isSubsequence) {
            matched++;
        }
    }
    return matched;
}

private int lowerBound(java.util.ArrayList<Integer> values, int target) {
    int left = 0;
    int right = values.size();
    while (left < right) {
        int middle = left + (right - left) / 2;
        if (values.get(middle) < target) {
            left = middle + 1;
        } else {
            right = middle;
        }
    }
    return left;
}`,
    },
  ],
  'prep-strings-reverse-words': [
    {
      id: 'reverse-token-chunks',
      label: 'Reverse token chunks',
      goFile: 'reverse-token-chunks.go',
      go: `package main

func reverseWords(s string) string {
	data := []byte(s)
	start := 0
	for start < len(data) && data[start] == ' ' {
		start++
	}
	end := len(data) - 1
	for end >= start && data[end] == ' ' {
		end--
	}
	if start > end {
		return ""
	}
	parts := make([][]byte, 0)
	for index := start; index <= end; {
		partStart := index
		isSpace := data[index] == ' '
		for index <= end && (data[index] == ' ') == isSpace {
			index++
		}
		parts = append(parts, data[partStart:index])
	}
	result := make([]byte, 0, end-start+1)
	for index := len(parts) - 1; index >= 0; index-- {
		result = append(result, parts[index]...)
	}
	return string(result)
}`,
      python: `def reverse_words(s: str) -> str:
    data = s.encode()
    start = 0
    while start < len(data) and data[start] == ord(" "):
        start += 1
    end = len(data) - 1
    while end >= start and data[end] == ord(" "):
        end -= 1
    if start > end:
        return ""
    parts = []
    index = start
    while index <= end:
        part_start = index
        is_space = data[index] == ord(" ")
        while index <= end and (data[index] == ord(" ")) == is_space:
            index += 1
        parts.append(data[part_start:index])
    return b"".join(reversed(parts)).decode()`,
      java: `public String reverseWords(String s) {
    byte[] data = s.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    int start = 0;
    while (start < data.length && data[start] == ' ') {
        start++;
    }
    int end = data.length - 1;
    while (end >= start && data[end] == ' ') {
        end--;
    }
    if (start > end) {
        return "";
    }
    java.util.ArrayList<byte[]> parts = new java.util.ArrayList<>();
    for (int index = start; index <= end;) {
        int partStart = index;
        boolean isSpace = data[index] == ' ';
        while (index <= end && (data[index] == ' ') == isSpace) {
            index++;
        }
        parts.add(java.util.Arrays.copyOfRange(data, partStart, index));
    }
    java.io.ByteArrayOutputStream result = new java.io.ByteArrayOutputStream(end - start + 1);
    for (int index = parts.size() - 1; index >= 0; index--) {
        byte[] part = parts.get(index);
        result.write(part, 0, part.length);
    }
    return result.toString(java.nio.charset.StandardCharsets.UTF_8);
}`,
    },
  ],
  'prep-strings-shortest-way-to-form-string': [
    {
      id: 'next-occurrence-table',
      label: 'Next-occurrence table',
      goFile: 'next-occurrence-table.go',
      go: `package main

func shortestWay(source string, target string) int {
	if len(target) == 0 {
		return 0
	}
	next := make([][256]int, len(source)+1)
	for character := 0; character < 256; character++ {
		next[len(source)][character] = -1
	}
	for index := len(source) - 1; index >= 0; index-- {
		next[index] = next[index+1]
		next[index][source[index]] = index
	}
	passes := 1
	position := 0
	for index := 0; index < len(target); index++ {
		character := target[index]
		if next[0][character] == -1 {
			return -1
		}
		if position == len(source) || next[position][character] == -1 {
			passes++
			position = 0
		}
		position = next[position][character] + 1
	}
	return passes
}`,
      python: `def shortestWay(source: str, target: str) -> int:
    source_bytes = source.encode()
    target_bytes = target.encode()
    if not target_bytes:
        return 0
    next_positions = [[-1] * 256 for _ in range(len(source_bytes) + 1)]
    for index in range(len(source_bytes) - 1, -1, -1):
        next_positions[index] = next_positions[index + 1].copy()
        next_positions[index][source_bytes[index]] = index
    passes = 1
    position = 0
    for character in target_bytes:
        if next_positions[0][character] == -1:
            return -1
        if position == len(source_bytes) or next_positions[position][character] == -1:
            passes += 1
            position = 0
        position = next_positions[position][character] + 1
    return passes`,
      java: `public int shortestWay(String source, String target) {
    byte[] sourceBytes = source.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    byte[] targetBytes = target.getBytes(java.nio.charset.StandardCharsets.UTF_8);
    if (targetBytes.length == 0) {
        return 0;
    }
    int[][] next = new int[sourceBytes.length + 1][256];
    java.util.Arrays.fill(next[sourceBytes.length], -1);
    for (int index = sourceBytes.length - 1; index >= 0; index--) {
        System.arraycopy(next[index + 1], 0, next[index], 0, 256);
        next[index][sourceBytes[index] & 255] = index;
    }
    int passes = 1;
    int position = 0;
    for (byte character : targetBytes) {
        int value = character & 255;
        if (next[0][value] == -1) {
            return -1;
        }
        if (position == sourceBytes.length || next[position][value] == -1) {
            passes++;
            position = 0;
        }
        position = next[position][value] + 1;
    }
    return passes;
}`,
    },
  ],
};
