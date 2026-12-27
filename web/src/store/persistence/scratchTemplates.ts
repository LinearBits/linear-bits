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
    description: 'System design whiteboard for data pipelines, microservices, and storage layers',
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
    content: `# ⚡ Complexity & Math Reference

### Common Big-O Runtimes
| Notation | Name | Typical Pattern |
| :--- | :--- | :--- |
| **O(1)** | Constant | Hash map lookup, array indexing, math formulas |
| **O(log N)** | Logarithmic | Binary search, binary heap operations, divide-and-conquer |
| **O(N)** | Linear | Array scans, sliding window, two-pointer traversals |
| **O(N log N)** | Linearithmic | Merge sort, heap sort, quick sort (average) |
| **O(N²)** | Quadratic | Nested loop comparisons, pairwise combinations |
| **O(2ᴺ)** | Exponential | Generating power sets, brute-force recursion |
| **O(N!)** | Factorial | Generating all permutations |

### Master Theorem for Recurrences
For recurrences of the form:
\`\`\`
T(N) = a * T(N/b) + O(N^d)
\`\`\`
- If **d < log_b(a)**: \`T(N) = O(N^(log_b a))\` (leaves work dominates)
- If **d = log_b(a)**: \`T(N) = O(N^d * log N)\` (work split evenly across levels)
- If **d > log_b(a)**: \`T(N) = O(N^d)\` (root work dominates)

### Space & Array Formulas
- Midpoint overflow prevention: \`mid = left + Math.floor((right - left) / 2)\`
- 1D index from 2D coordinates: \`index = row * cols + col\`
- 2D coordinates from 1D index: \`row = Math.floor(index / cols)\`, \`col = index % cols\`
- Bitwise odd check: \`(x & 1) === 1\`
- Bitwise power-of-two check: \`x > 0 && (x & (x - 1)) === 0\`
`,
  },
  {
    id: 'edge-cases',
    title: 'Edge-Case Checklist',
    description: 'Pre-flight checklist before submitting coding interview solutions',
    type: 'markdown',
    codeLang: 'typescript',
    tags: ['checklist', 'interview-prep'],
    content: `# 🛡️ Coding Interview Edge-Case Checklist

Run your thoughts against these scenarios before hitting submit:

### Numbers & Arithmetic
- [ ] Zero (\`0\`), negative integers, non-integer or decimal edge cases
- [ ] Integer bounds & overflow (\`2^31 - 1\`, \`-2^31\`)
- [ ] Even vs odd array sizes
- [ ] Single-element or two-element inputs

### Strings & Arrays
- [ ] Empty input (\`[]\` or \`""\`)
- [ ] All elements identical (\`[5, 5, 5, 5]\` or \`"aaaa"\`)
- [ ] Already sorted ascending / descending
- [ ] Duplicate elements and tie-breaking
- [ ] Characters with case sensitivity, punctuation, spaces, unicode

### Trees & Graphs
- [ ] Null / empty tree root (\`root === null\`)
- [ ] Single node tree
- [ ] Left-skewed or right-skewed degenerate linked-list tree
- [ ] Disconnected components in graph
- [ ] Cyclic structures or self-loops

### Two Pointers & Sliding Window
- [ ] Left and right pointers crossing or landing on the same element
- [ ] Shrinking window conditions on off-by-one indices
- [ ] Subarray/substring entire length vs 1-length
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
