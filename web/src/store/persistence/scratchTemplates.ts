import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';

export type ScratchType = 'code' | 'whiteboard' | 'markdown';
export type ScratchLang = 'typescript' | 'javascript' | 'python' | 'go' | 'java';

const SCRATCH_LANGS: ReadonlySet<string> = new Set<ScratchLang>([
  'java',
  'python',
  'go',
  'typescript',
  'javascript',
]);

export function isScratchLang(value: unknown): value is ScratchLang {
  return typeof value === 'string' && SCRATCH_LANGS.has(value);
}

export interface ScratchTemplate {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly type: ScratchType;
  readonly codeLang: ScratchLang;
  readonly tags: readonly string[];
  readonly content: string;
}

export const SCRATCH_TEMPLATES: readonly ScratchTemplate[] = [
  {
    id: 'algorithm-sandbox',
    title: 'Algorithm Sandbox',
    description: 'Java environment with starter solution and test cases',
    type: 'code',
    codeLang: 'java',
    tags: ['algorithm', 'playground'],
    content: `/**
 * Algorithm Sandbox
 * Test logic, trace iterations, and verify edge cases.
 */
import java.util.*;

public class Main {
    static int[] solve(int[] nums, int target) {
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            int complement = target - nums[i];
            if (seen.containsKey(complement)) {
                return new int[] { seen.get(complement), i };
            }
            seen.put(nums[i], i);
        }
        return new int[0];
    }

    public static void main(String[] args) {
        // Interactive tests
        System.out.println("Test 1 (Standard): " + Arrays.toString(solve(new int[] { 2, 7, 11, 15 }, 9))); // Expected: [0, 1]
        System.out.println("Test 2 (Duplicates): " + Arrays.toString(solve(new int[] { 3, 2, 4 }, 6)));   // Expected: [1, 2]
        System.out.println("Test 3 (Pair ties): " + Arrays.toString(solve(new int[] { 3, 3 }, 6)));       // Expected: [0, 1]
    }
}
`,
  },
  {
    id: 'python-playground',
    title: 'Python Playground',
    description: 'Python scratchpad for quick algorithm prototypes',
    type: 'code',
    codeLang: 'python',
    tags: ['python', 'algorithms'],
    content: `# Python Algorithm Playground

def solve(nums: list[int], target: int) -> list[int]:
    seen = {}
    for i, num in enumerate(nums):
        complement = target - num
        if complement in seen:
            return [seen[complement], i]
        seen[num] = i
    return []

# Interactive tests
print("Test 1:", solve([2, 7, 11, 15], 9)) # Expected: [0, 1]
print("Test 2:", solve([3, 2, 4], 6))       # Expected: [1, 2]
print("Test 3:", solve([3, 3], 6))          # Expected: [0, 1]
`,
  },
  {
    id: 'go-playground',
    title: 'Go Playground',
    description: 'Go scratchpad for quick algorithm prototypes',
    type: 'code',
    codeLang: 'go',
    tags: ['go', 'algorithms'],
    content: `// Go Algorithm Playground
package main

import "fmt"

func solve(nums []int, target int) []int {
	seen := map[int]int{}
	for i, num := range nums {
		if j, ok := seen[target-num]; ok {
			return []int{j, i}
		}
		seen[num] = i
	}
	return nil
}

func main() {
	// Interactive tests
	fmt.Println("Test 1:", solve([]int{2, 7, 11, 15}, 9)) // Expected: [0 1]
	fmt.Println("Test 2:", solve([]int{3, 2, 4}, 6))      // Expected: [1 2]
	fmt.Println("Test 3:", solve([]int{3, 3}, 6))         // Expected: [0 1]
}
`,
  },
  {
    id: 'system-design',
    title: 'System Design Canvas',
    description: 'An empty board with shapes for services, storage and queues',
    type: 'whiteboard',
    codeLang: 'typescript',
    tags: ['system-design', 'architecture'],
    content: '',
  },
  {
    id: 'complexity-math',
    title: 'Complexity & Math Notes',
    description: 'Cheat sheet for Big-O runtimes, Master Theorem, and space bounds',
    type: 'markdown',
    codeLang: 'typescript',
    tags: ['cheatsheet', 'big-o', 'math'],
    content: `# Complexity & Math Reference

## Common Big-O Runtimes
- O(1), constant: a hash map lookup, an array index, a formula
- O(log N), logarithmic: binary search, adding to or removing from a heap
- O(N), linear: one pass over an array, a sliding window, two pointers
- O(N log N): merge sort, heap sort, quick sort on average
- O(N²), quadratic: a loop inside a loop, every pair
- O(2ᴺ), exponential: every subset, recursion without saved answers
- O(N!), factorial: every order of N items

## Largest input that usually fits in one second
- O(N!): about 10
- O(2ᴺ): about 20
- O(N²): a few thousand
- O(N log N): about a million

## Master Theorem
For work that splits like this:
\`\`\`
T(N) = a * T(N/b) + O(N^d)
\`\`\`
- d is less than log_b(a): T(N) = O(N^(log_b a)). The last level does most of the work.
- d equals log_b(a): T(N) = O(N^d * log N). Every level does the same work.
- d is more than log_b(a): T(N) = O(N^d). The first call does most of the work.

## Formulas to copy
\`\`\`
mid   = left + (right - left) / 2     // no overflow
index = row * cols + col              // grid to list
row   = index / cols                  // list to grid, whole number
col   = index % cols
odd   = (x & 1) == 1
power = x > 0 && (x & (x - 1)) == 0   // power of two
\`\`\`
`,
  },
  {
    id: 'edge-cases',
    title: 'Edge-Case Checklist',
    description: 'Pre-flight checklist before submitting coding interview solutions',
    type: 'markdown',
    codeLang: 'typescript',
    tags: ['checklist', 'interview-prep'],
    content: `# Coding Interview Edge-Case Checklist

Go through these before you submit.

## Numbers
- [ ] Zero, negative numbers, and decimals if they are allowed
- [ ] The largest and smallest whole number: 2^31 - 1 and -2^31
- [ ] Dividing by zero, and rounding a negative number

## Strings and arrays
- [ ] Empty input: [] or ""
- [ ] One item, then two items
- [ ] Every item the same: [5, 5, 5, 5] or "aaaa"
- [ ] Already sorted, in both directions
- [ ] Repeated values, and which one wins a tie
- [ ] Upper and lower case, spaces, punctuation, accents

## Trees and graphs
- [ ] No root at all
- [ ] A single node
- [ ] A tree that is one long line
- [ ] Parts that are not connected
- [ ] A cycle, or a node that points to itself

## Pointers and windows
- [ ] Both pointers on the same item
- [ ] The window covers everything
- [ ] The window is empty after it shrinks
`,
  },
] as const;

/** The language a new code scratch starts in: the app-wide default. */
export const DEFAULT_SCRATCH_LANG: ScratchLang = DEFAULT_PROGRAMMING_LANGUAGE;

/** A runnable hello-world per language, so a blank pad runs as soon as it opens. */
export const BLANK_CODE_STARTERS: Readonly<Record<ScratchLang, string>> = {
  java: `// Scratchpad: write code and press Run (Cmd/Ctrl+Enter)

public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, LinearBits Scratchpad!");
    }
}
`,
  python: `# Scratchpad: write code and press Run (Cmd/Ctrl+Enter)

print("Hello, LinearBits Scratchpad!")
`,
  go: `// Scratchpad: write code and press Run (Cmd/Ctrl+Enter)
package main

import "fmt"

func main() {
	fmt.Println("Hello, LinearBits Scratchpad!")
}
`,
  typescript: `// Scratchpad: write code and press Run (Cmd/Ctrl+Enter)

console.log("Hello, LinearBits Scratchpad!");
`,
  javascript: `// Scratchpad: write code and press Run (Cmd/Ctrl+Enter)

console.log("Hello, LinearBits Scratchpad!");
`,
};

export const BLANK_WHITEBOARD_TEMPLATE: ScratchTemplate = {
  id: 'blank-whiteboard',
  title: 'New Whiteboard',
  description: 'Blank visual diagramming canvas',
  type: 'whiteboard',
  codeLang: 'typescript',
  tags: ['whiteboard'],
  content: '',
};

export const BLANK_MARKDOWN_TEMPLATE: ScratchTemplate = {
  id: 'blank-markdown',
  title: 'New Notes Scratch',
  description: 'Blank markdown document for ideas & notes',
  type: 'markdown',
  codeLang: 'typescript',
  tags: ['notes'],
  content: `# My Scratch Notes

Jot down thoughts, pseudo-code, formulas, or reminders.
`,
};
