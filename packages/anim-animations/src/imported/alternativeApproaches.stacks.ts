import type { AlternativeApproach } from './alternativeApproaches';

export const STACK_ALTERNATIVE_APPROACHES: Readonly<
  Record<string, readonly AlternativeApproach[]>
> = {
  'prep-stacks-queues-basic-calculator': [
    {
      id: 'recursive-descent-parser',
      label: 'Recursive descent parser',
      goFile: 'recursive-descent.go',
      go: `func calculate(s string) int {
	index := 0
	var parseExpression func() int
	parseExpression = func() int {
		result, sign := 0, 1
		for index < len(s) {
			character := s[index]
			switch {
			case character == ' ':
				index++
			case character >= '0' && character <= '9':
				number := 0
				for index < len(s) && s[index] >= '0' && s[index] <= '9' {
					number = number*10 + int(s[index]-'0')
					index++
				}
				result += sign * number
			case character == '+':
				sign = 1
				index++
			case character == '-':
				sign = -1
				index++
			case character == '(':
				index++
				result += sign * parseExpression()
			case character == ')':
				index++
				return result
			default:
				index++
			}
		}
		return result
	}
	return parseExpression()
}
`,
      python: `def calculate(s: str) -> int:
    index = 0

    def parse_expression() -> int:
        nonlocal index
        result, sign = 0, 1
        while index < len(s):
            character = s[index]
            if character == " ":
                index += 1
            elif character.isdigit():
                number = 0
                while index < len(s) and s[index].isdigit():
                    number = number * 10 + int(s[index])
                    index += 1
                result += sign * number
            elif character == "+":
                sign = 1
                index += 1
            elif character == "-":
                sign = -1
                index += 1
            elif character == "(":
                index += 1
                result += sign * parse_expression()
            elif character == ")":
                index += 1
                return result
            else:
                index += 1
        return result
    return parse_expression()
`,
      java: `class Solution {
    public long calculate(String s) {
        return parseExpression(s, new int[]{0});
    }

    private long parseExpression(String s, int[] index) {
        long result = 0;
        long sign = 1;
        while (index[0] < s.length()) {
            char character = s.charAt(index[0]);
            if (character == ' ') {
                index[0]++;
            } else if (Character.isDigit(character)) {
                long number = 0;
                while (index[0] < s.length() && Character.isDigit(s.charAt(index[0]))) {
                    number = number * 10 + s.charAt(index[0]) - '0';
                    index[0]++;
                }
                result += sign * number;
            } else if (character == '+') {
                sign = 1;
                index[0]++;
            } else if (character == '-') {
                sign = -1;
                index[0]++;
            } else if (character == '(') {
                index[0]++;
                result += sign * parseExpression(s, index);
            } else if (character == ')') {
                index[0]++;
                return result;
            } else {
                index[0]++;
            }
        }
        return result;
    }
}
`,
    },
  ],
  'prep-stacks-queues-buildings-with-an-ocean-view': [
    {
      id: 'monotonic-survivor-stack',
      label: 'Monotonic survivor stack',
      goFile: 'monotonic-stack.go',
      go: `func findBuildings(heights []int) []int {
	stack := make([]int, 0, len(heights))
	for index, height := range heights {
		for len(stack) > 0 && heights[stack[len(stack)-1]] <= height {
			stack = stack[:len(stack)-1]
		}
		stack = append(stack, index)
	}
	return stack
}
`,
      python: `from typing import List

def findBuildings(heights: List[int]) -> List[int]:
    stack: List[int] = []
    for index, height in enumerate(heights):
        while stack and heights[stack[-1]] <= height:
            stack.pop()
        stack.append(index)
    return stack
`,
      java: `import java.util.ArrayList;
import java.util.List;

class Solution {
    public int[] findBuildings(int[] heights) {
        List<Integer> stack = new ArrayList<>();
        for (int index = 0; index < heights.length; index++) {
            while (!stack.isEmpty() && heights[stack.get(stack.size() - 1)] <= heights[index]) {
                stack.remove(stack.size() - 1);
            }
            stack.add(index);
        }
        int[] result = new int[stack.size()];
        for (int index = 0; index < stack.size(); index++) {
            result[index] = stack.get(index);
        }
        return result;
    }
}
`,
    },
  ],
  'prep-stacks-queues-calculate-postfix': [
    {
      id: 'recursive-expression-tree',
      label: 'Recursive expression tree',
      goFile: 'recursive-expression.go',
      go: `import "strconv"

func calculatePostfix(tokens []string) int {
	index := len(tokens) - 1
	var evaluate func() int
	evaluate = func() int {
		token := tokens[index]
		index--
		if len(token) == 1 {
			switch token {
			case "+", "-", "*", "/":
				right := evaluate()
				left := evaluate()
				switch token {
				case "+":
					return left + right
				case "-":
					return left - right
				case "*":
					return left * right
				default:
					return left / right
				}
			}
		}
		value, _ := strconv.Atoi(token)
		return value
	}
	return evaluate()
}
`,
      python: `from typing import List

def calculate_postfix(tokens: List[str]) -> int:
    index = len(tokens) - 1

    def evaluate() -> int:
        nonlocal index
        token = tokens[index]
        index -= 1
        if token in {"+", "-", "*", "/"}:
            right = evaluate()
            left = evaluate()
            if token == "+":
                return left + right
            if token == "-":
                return left - right
            if token == "*":
                return left * right
            quotient = abs(left) // abs(right)
            return -quotient if (left < 0) != (right < 0) else quotient
        return int(token)
    return evaluate()
`,
      java: `class Solution {
    public long calculatePostfix(String[] tokens) {
        return evaluate(tokens, new int[]{tokens.length - 1});
    }

    private long evaluate(String[] tokens, int[] index) {
        String token = tokens[index[0]--];
        if (token.length() == 1) {
            switch (token.charAt(0)) {
                case '+':
                    return evaluate(tokens, index) + evaluate(tokens, index);
                case '-': {
                    long right = evaluate(tokens, index);
                    long left = evaluate(tokens, index);
                    return left - right;
                }
                case '*':
                    return evaluate(tokens, index) * evaluate(tokens, index);
                case '/': {
                    long right = evaluate(tokens, index);
                    long left = evaluate(tokens, index);
                    return left / right;
                }
                default:
                    break;
            }
        }
        return Long.parseLong(token);
    }
}
`,
    },
  ],
  'prep-stacks-queues-decode-string': [
    {
      id: 'recursive-bracket-parser',
      label: 'Recursive bracket parser',
      goFile: 'recursive-parser.go',
      go: `import "strings"

func decodeString(s string) string {
	index := 0
	var decode func() string
	decode = func() string {
		var result strings.Builder
		repeat := 0
		for index < len(s) && s[index] != ']' {
			character := s[index]
			if character >= '0' && character <= '9' {
				repeat = repeat*10 + int(character-'0')
				index++
				continue
			}
			if character == '[' {
				index++
				inner := decode()
				if index < len(s) && s[index] == ']' {
					index++
				}
				result.WriteString(strings.Repeat(inner, repeat))
				repeat = 0
				continue
			}
			result.WriteByte(character)
			index++
		}
		return result.String()
	}
	return decode()
}
`,
      python: `def decode_string(text: str) -> str:
    index = 0

    def decode() -> str:
        nonlocal index
        pieces = []
        repeat = 0
        while index < len(text) and text[index] != "]":
            character = text[index]
            if character.isdigit():
                repeat = repeat * 10 + int(character)
                index += 1
            elif character == "[":
                index += 1
                inner = decode()
                if index < len(text) and text[index] == "]":
                    index += 1
                pieces.append(inner * repeat)
                repeat = 0
            else:
                pieces.append(character)
                index += 1
        return "".join(pieces)
    return decode()
`,
      java: `class Solution {
    String decodeString(String text) {
        return decode(text, new int[]{0});
    }

    private String decode(String text, int[] index) {
        StringBuilder result = new StringBuilder();
        int repeat = 0;
        while (index[0] < text.length() && text.charAt(index[0]) != ']') {
            char character = text.charAt(index[0]);
            if (Character.isDigit(character)) {
                repeat = repeat * 10 + character - '0';
                index[0]++;
            } else if (character == '[') {
                index[0]++;
                String inner = decode(text, index);
                if (index[0] < text.length() && text.charAt(index[0]) == ']') {
                    index[0]++;
                }
                result.append(inner.repeat(repeat));
                repeat = 0;
            } else {
                result.append(character);
                index[0]++;
            }
        }
        return result.toString();
    }
}
`,
    },
  ],
  'prep-stacks-queues-find-max-in-sliding-window': [
    {
      id: 'lazy-max-heap',
      label: 'Lazy max-heap',
      goFile: 'max-heap.go',
      go: `import "container/heap"

type slidingWindowItem struct {
	value int
	index int
}

type slidingWindowMaxHeap []slidingWindowItem

func (items slidingWindowMaxHeap) Len() int {
	return len(items)
}

func (items slidingWindowMaxHeap) Less(left, right int) bool {
	if items[left].value == items[right].value {
		return items[left].index > items[right].index
	}
	return items[left].value > items[right].value
}

func (items slidingWindowMaxHeap) Swap(left, right int) {
	items[left], items[right] = items[right], items[left]
}

func (items *slidingWindowMaxHeap) Push(value any) {
	*items = append(*items, value.(slidingWindowItem))
}

func (items *slidingWindowMaxHeap) Pop() any {
	old := *items
	last := len(old) - 1
	value := old[last]
	*items = old[:last]
	return value
}

func findMaxInSlidingWindow(nums []int, k int) []int {
	if k == 0 || len(nums) == 0 {
		return nil
	}
	items := &slidingWindowMaxHeap{}
	heap.Init(items)
	var result []int
	for index, value := range nums {
		heap.Push(items, slidingWindowItem{value: value, index: index})
		for items.Len() > 0 && (*items)[0].index <= index-k {
			heap.Pop(items)
		}
		if index >= k-1 {
			result = append(result, (*items)[0].value)
		}
	}
	return result
}
`,
      python: `import heapq
from typing import List, Optional

def find_max_in_sliding_window(nums: List[int], k: int) -> Optional[List[int]]:
    if k == 0 or not nums:
        return None
    heap: List[tuple[int, int]] = []
    result: List[int] = []
    for index, value in enumerate(nums):
        heapq.heappush(heap, (-value, -index))
        while heap and -heap[0][1] <= index - k:
            heapq.heappop(heap)
        if index >= k - 1:
            result.append(-heap[0][0])
    return result
`,
      java: `import java.util.ArrayList;
import java.util.List;
import java.util.PriorityQueue;

class Solution {
    long[] findMaxInSlidingWindow(long[] nums, int k) {
        if (k == 0 || nums.length == 0) {
            return null;
        }
        PriorityQueue<long[]> heap = new PriorityQueue<>((left, right) -> {
            int byValue = Long.compare(right[0], left[0]);
            return byValue != 0 ? byValue : Long.compare(right[1], left[1]);
        });
        List<Long> result = new ArrayList<>();
        for (int index = 0; index < nums.length; index++) {
            heap.offer(new long[]{nums[index], index});
            while (!heap.isEmpty() && heap.peek()[1] <= index - k) {
                heap.poll();
            }
            if (index >= k - 1) {
                result.add(heap.peek()[0]);
            }
        }
        long[] output = new long[result.size()];
        for (int index = 0; index < result.size(); index++) {
            output[index] = result.get(index);
        }
        return output;
    }
}
`,
    },
  ],
  'prep-stacks-queues-trapping-rain-water': [
    {
      id: 'monotonic-basin-stack',
      label: 'Monotonic basin stack',
      goFile: 'monotonic-stack.go',
      go: `func trap(height []int) int {
	stack := make([]int, 0, len(height))
	water := 0
	for right, currentHeight := range height {
		for len(stack) > 0 && currentHeight > height[stack[len(stack)-1]] {
			bottom := stack[len(stack)-1]
			stack = stack[:len(stack)-1]
			if len(stack) == 0 {
				break
			}
			left := stack[len(stack)-1]
			boundaryHeight := height[left]
			if currentHeight < boundaryHeight {
				boundaryHeight = currentHeight
			}
			water += (boundaryHeight - height[bottom]) * (right - left - 1)
		}
		stack = append(stack, right)
	}
	return water
}
`,
      python: `from typing import List

def trap(height: List[int]) -> int:
    stack: List[int] = []
    water = 0
    for right, current_height in enumerate(height):
        while stack and current_height > height[stack[-1]]:
            bottom = stack.pop()
            if not stack:
                break
            left = stack[-1]
            boundary_height = min(height[left], current_height)
            water += (boundary_height - height[bottom]) * (right - left - 1)
        stack.append(right)
    return water
`,
      java: `import java.util.ArrayDeque;
import java.util.Deque;

class Solution {
    public long trap(int[] height) {
        Deque<Integer> stack = new ArrayDeque<>();
        long water = 0;
        for (int right = 0; right < height.length; right++) {
            while (!stack.isEmpty() && height[right] > height[stack.peek()]) {
                int bottom = stack.pop();
                if (stack.isEmpty()) {
                    break;
                }
                int left = stack.peek();
                int boundaryHeight = Math.min(height[left], height[right]);
                water += (long) (boundaryHeight - height[bottom]) * (right - left - 1);
            }
            stack.push(right);
        }
        return water;
    }
}
`,
    },
  ],
};
