import type { AlternativeApproach } from './alternativeApproaches';

export const SEARCH_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-arrays-merge-two-sorted-arrays': [
    {
      id: 'front-buffer-merge',
      label: 'Front-buffer merge',
      goFile: 'front-buffer-merge.go',
      go: `func mergeTwoSortedArrays(a []int, m int, b []int, n int) {
	merged := make([]int, 0, m+n)
	left, right := 0, 0
	for left < m && right < n {
		if a[left] <= b[right] {
			merged = append(merged, a[left])
			left++
		} else {
			merged = append(merged, b[right])
			right++
		}
	}
	merged = append(merged, a[left:m]...)
	merged = append(merged, b[right:n]...)
	copy(a, merged)
}
`,
      python: `from typing import List

def merge_two_sorted_arrays(a: List[int], m: int, b: List[int], n: int) -> None:
    merged: List[int] = []
    left = 0
    right = 0
    while left < m and right < n:
        if a[left] <= b[right]:
            merged.append(a[left])
            left += 1
        else:
            merged.append(b[right])
            right += 1
    merged.extend(a[left:m])
    merged.extend(b[right:n])
    a[:] = merged
`,
      java: `class Solution {
    void mergeTwoSortedArrays(long[] a, int m, long[] b, int n) {
        long[] merged = new long[m + n];
        int left = 0;
        int right = 0;
        int write = 0;
        while (left < m && right < n) {
            if (a[left] <= b[right]) {
                merged[write++] = a[left++];
            } else {
                merged[write++] = b[right++];
            }
        }
        while (left < m) {
            merged[write++] = a[left++];
        }
        while (right < n) {
            merged[write++] = b[right++];
        }
        System.arraycopy(merged, 0, a, 0, merged.length);
    }
}
`,
    },
  ],
  'prep-arrays-trap-rain-water': [
    {
      id: 'monotonic-stack-basins',
      label: 'Monotonic stack basins',
      goFile: 'monotonic-stack-basins.go',
      go: `func trapRainWater(height []int) int {
	water := 0
	stack := []int{}
	for index, currentHeight := range height {
		for len(stack) > 0 && currentHeight > height[stack[len(stack)-1]] {
			basin := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			if len(stack) == 0 {
				break
			}
			leftWall := stack[len(stack)-1]
			width := index - leftWall - 1
			boundedHeight := height[leftWall]
			if currentHeight < boundedHeight {
				boundedHeight = currentHeight
			}
			water += (boundedHeight - height[basin]) * width
		}
		stack = append(stack, index)
	}
	return water
}
`,
      python: `from typing import List

def trapRainWater(height: List[int]) -> int:
    water = 0
    stack: List[int] = []
    for index, current_height in enumerate(height):
        while stack and current_height > height[stack[-1]]:
            basin = stack.pop()
            if not stack:
                break
            left_wall = stack[-1]
            width = index - left_wall - 1
            bounded_height = min(height[left_wall], current_height)
            water += (bounded_height - height[basin]) * width
        stack.append(index)
    return water
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    long trapRainWater(int[] height) {
        long water = 0;
        Deque<Integer> stack = new ArrayDeque<>();
        for (int index = 0; index < height.length; index++) {
            while (!stack.isEmpty() && height[index] > height[stack.peekLast()]) {
                int basin = stack.removeLast();
                if (stack.isEmpty()) {
                    break;
                }
                int leftWall = stack.peekLast();
                int width = index - leftWall - 1;
                int boundedHeight = Math.min(height[leftWall], height[index]);
                water += (long) (boundedHeight - height[basin]) * width;
            }
            stack.addLast(index);
        }
        return water;
    }
}
`,
    },
  ],
  'prep-arrays-max-rectangle-in-histogram': [
    {
      id: 'expand-around-each-bar',
      label: 'Expand around each bar',
      goFile: 'expand-around-each-bar.go',
      go: `func maxRectangleInHistogram(heights []int) int {
	best := 0
	for center := range heights {
		left, right := center, center
		for left > 0 && heights[left-1] >= heights[center] {
			left--
		}
		for right+1 < len(heights) && heights[right+1] >= heights[center] {
			right++
		}
		area := heights[center] * (right - left + 1)
		if area > best {
			best = area
		}
	}
	return best
}
`,
      python: `from typing import List

def maxRectangleInHistogram(heights: List[int]) -> int:
    best = 0
    for center, height in enumerate(heights):
        left = right = center
        while left > 0 and heights[left - 1] >= height:
            left -= 1
        while right + 1 < len(heights) and heights[right + 1] >= height:
            right += 1
        best = max(best, height * (right - left + 1))
    return best
`,
      java: `class Solution {
    long maxRectangleInHistogram(long[] heights) {
        long best = 0;
        for (int center = 0; center < heights.length; center++) {
            int left = center;
            int right = center;
            while (left > 0 && heights[left - 1] >= heights[center]) {
                left--;
            }
            while (right + 1 < heights.length && heights[right + 1] >= heights[center]) {
                right++;
            }
            best = Math.max(best, heights[center] * (right - left + 1));
        }
        return best;
    }
}
`,
    },
  ],
  'prep-sorting-max-chunks-to-make-sorted-ii': [
    {
      id: 'prefix-suffix-boundaries',
      label: 'Prefix/suffix boundaries',
      goFile: 'prefix-suffix-boundaries.go',
      go: `func maxChunksToSorted(arr []int) int {
	if len(arr) == 0 {
		return 0
	}
	suffixMinimum := make([]int, len(arr))
	suffixMinimum[len(arr)-1] = arr[len(arr)-1]
	for index := len(arr) - 2; index >= 0; index-- {
		suffixMinimum[index] = suffixMinimum[index+1]
		if arr[index] < suffixMinimum[index] {
			suffixMinimum[index] = arr[index]
		}
	}
	chunks := 1
	prefixMaximum := arr[0]
	for index := 0; index < len(arr)-1; index++ {
		if arr[index] > prefixMaximum {
			prefixMaximum = arr[index]
		}
		if prefixMaximum <= suffixMinimum[index+1] {
			chunks++
		}
	}
	return chunks
}
`,
      python: `from typing import List

def maxChunksToSorted(arr: List[int]) -> int:
    if not arr:
        return 0
    suffix_minimum = [0] * len(arr)
    suffix_minimum[-1] = arr[-1]
    for index in range(len(arr) - 2, -1, -1):
        suffix_minimum[index] = min(arr[index], suffix_minimum[index + 1])
    chunks = 1
    prefix_maximum = arr[0]
    for index in range(len(arr) - 1):
        prefix_maximum = max(prefix_maximum, arr[index])
        if prefix_maximum <= suffix_minimum[index + 1]:
            chunks += 1
    return chunks
`,
      java: `class Solution {
    public int maxChunksToSorted(long[] arr) {
        if (arr.length == 0) {
            return 0;
        }
        long[] suffixMinimum = new long[arr.length];
        suffixMinimum[arr.length - 1] = arr[arr.length - 1];
        for (int index = arr.length - 2; index >= 0; index--) {
            suffixMinimum[index] = Math.min(arr[index], suffixMinimum[index + 1]);
        }
        int chunks = 1;
        long prefixMaximum = arr[0];
        for (int index = 0; index < arr.length - 1; index++) {
            prefixMaximum = Math.max(prefixMaximum, arr[index]);
            if (prefixMaximum <= suffixMinimum[index + 1]) {
                chunks++;
            }
        }
        return chunks;
    }
}
`,
    },
  ],
  'prep-sorting-top-k-frequent-elements': [
    {
      id: 'bounded-min-heap',
      label: 'Bounded min-heap',
      goFile: 'bounded-min-heap.go',
      go: `import "container/heap"

type frequencyEntry struct {
	value int
	count int
}

type frequencyHeap []frequencyEntry

func (entries frequencyHeap) Len() int {
	return len(entries)
}

func (entries frequencyHeap) Less(left, right int) bool {
	return entries[left].count < entries[right].count
}

func (entries frequencyHeap) Swap(left, right int) {
	entries[left], entries[right] = entries[right], entries[left]
}

func (entries *frequencyHeap) Push(value interface{}) {
	*entries = append(*entries, value.(frequencyEntry))
}

func (entries *frequencyHeap) Pop() interface{} {
	old := *entries
	last := len(old) - 1
	value := old[last]
	*entries = old[:last]
	return value
}

func topKFrequent(nums []int, k int) []int {
	if k <= 0 {
		return []int{}
	}
	frequencies := map[int]int{}
	for _, value := range nums {
		frequencies[value]++
	}
	top := frequencyHeap{}
	heap.Init(&top)
	for value, count := range frequencies {
		heap.Push(&top, frequencyEntry{value: value, count: count})
		if top.Len() > k {
			heap.Pop(&top)
		}
	}
	result := make([]int, top.Len())
	for index := len(result) - 1; index >= 0; index-- {
		result[index] = heap.Pop(&top).(frequencyEntry).value
	}
	return result
}
`,
      python: `from collections import Counter
import heapq
from typing import List

def topKFrequent(nums: List[int], k: int) -> List[int]:
    if k <= 0:
        return []
    top: List[tuple[int, int]] = []
    for value, count in Counter(nums).items():
        heapq.heappush(top, (count, value))
        if len(top) > k:
            heapq.heappop(top)
    return [value for _, value in sorted(top, reverse=True)]
`,
      java: `import java.util.HashMap;
import java.util.Map;
import java.util.PriorityQueue;

class Solution {
    public long[] topKFrequent(long[] nums, int k) {
        if (k <= 0) {
            return new long[0];
        }
        Map<Long, Long> frequencies = new HashMap<>();
        for (long value : nums) {
            frequencies.put(value, frequencies.getOrDefault(value, 0L) + 1);
        }
        PriorityQueue<long[]> top =
            new PriorityQueue<>((left, right) -> Long.compare(left[1], right[1]));
        for (Map.Entry<Long, Long> entry : frequencies.entrySet()) {
            top.add(new long[] {entry.getKey(), entry.getValue()});
            if (top.size() > k) {
                top.remove();
            }
        }
        long[] result = new long[top.size()];
        for (int index = result.length - 1; index >= 0; index--) {
            result[index] = top.remove()[0];
        }
        return result;
    }
}
`,
    },
  ],
  'prep-sorting-the-number-of-weak-characters-in-the-game': [
    {
      id: 'pairwise-dominance-search',
      label: 'Pairwise dominance search',
      goFile: 'pairwise-dominance-search.go',
      go: `func numberOfWeakCharacters(properties [][]int) int {
	weak := 0
	for candidate, property := range properties {
		for opponent, other := range properties {
			if candidate == opponent {
				continue
			}
			if property[0] < other[0] && property[1] < other[1] {
				weak++
				break
			}
		}
	}
	return weak
}
`,
      python: `def numberOfWeakCharacters(properties):
    weak = 0
    for candidate, property in enumerate(properties):
        for opponent, other in enumerate(properties):
            if candidate == opponent:
                continue
            if property[0] < other[0] and property[1] < other[1]:
                weak += 1
                break
    return weak
`,
      java: `class Solution {
    int numberOfWeakCharacters(int[][] properties) {
        int weak = 0;
        for (int candidate = 0; candidate < properties.length; candidate++) {
            for (int opponent = 0; opponent < properties.length; opponent++) {
                if (candidate == opponent) {
                    continue;
                }
                if (
                    properties[candidate][0] < properties[opponent][0]
                        && properties[candidate][1] < properties[opponent][1]
                ) {
                    weak++;
                    break;
                }
            }
        }
        return weak;
    }
}
`,
    },
  ],
};
