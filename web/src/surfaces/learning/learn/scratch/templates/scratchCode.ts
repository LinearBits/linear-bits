import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import type { ScratchPadTemplate } from './scratchTemplateModel';

const code = (
  definition: Omit<ScratchPadTemplate, 'payload' | 'category'> & {
    readonly codeLang: ScratchLang;
    readonly content: string;
  },
): ScratchPadTemplate => {
  const { codeLang, content, ...template } = definition;
  return {
    ...template,
    category: 'code',
    payload: {
      type: 'code',
      codeLang,
      title: template.title,
      tags: (template.tags ?? []).slice(0, 2),
      content,
    },
  };
};

export const CODE_TEMPLATES: readonly ScratchPadTemplate[] = [
  code({
    id: 'compare-with-slow',
    title: 'Check a fast answer against a slow one',
    description: 'Runs both on hundreds of small random inputs and prints the first difference.',
    when: 'Your fast version passes the examples and still feels wrong.',
    tags: ['testing', 'python', 'random'],
    codeLang: 'python',
    content: `# Check a fast answer against a slow one that is easy to trust.
import random


def slow(nums: list[int]) -> int:
    """Try every range. Easy to believe."""
    best = nums[0]
    for start in range(len(nums)):
        for end in range(start, len(nums)):
            best = max(best, sum(nums[start : end + 1]))
    return best


def fast(nums: list[int]) -> int:
    """Largest sum that ends here, then the best of those."""
    ending_here = best = nums[0]
    for num in nums[1:]:
        ending_here = max(num, ending_here + num)
        best = max(best, ending_here)
    return best


random.seed(7)  # The same inputs every run, so a failure comes back.
for attempt in range(500):
    size = random.randint(1, 7)
    nums = [random.randint(-9, 9) for _ in range(size)]
    expected, got = slow(nums), fast(nums)
    if expected != got:
        print("Different on attempt", attempt)
        print("Input:   ", nums)
        print("Expected:", expected)
        print("Got:     ", got)
        break
else:
    print("500 inputs, no difference")
`,
  }),
  code({
    id: 'table-of-tests',
    title: 'Table of tests',
    description: 'One list of cases, one loop, and a clear line for each result.',
    when: 'You want to add a case without writing another test.',
    tags: ['testing', 'typescript'],
    codeLang: 'typescript',
    content: `// Add a row to the table to add a test.

function isBalanced(text: string): boolean {
  const closes: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
  const open: string[] = [];
  for (const char of text) {
    if ('([{'.includes(char)) open.push(char);
    else if (char in closes && open.pop() !== closes[char]) return false;
  }
  return open.length === 0;
}

const cases: { name: string; input: string; expected: boolean }[] = [
  { name: 'nothing to match', input: '', expected: true },
  { name: 'one pair', input: '()', expected: true },
  { name: 'nested', input: '{[()]}', expected: true },
  { name: 'wrong order', input: '([)]', expected: false },
  { name: 'never closed', input: '((', expected: false },
  { name: 'closed too early', input: ')(', expected: false },
];

let failed = 0;
for (const { name, input, expected } of cases) {
  const got = isBalanced(input);
  if (got !== expected) failed += 1;
  console.log(got === expected ? 'pass' : 'FAIL', '|', name, '|', JSON.stringify(input), '->', got);
}
console.log(failed === 0 ? 'All ' + cases.length + ' passed' : failed + ' failed');
`,
  }),
  code({
    id: 'time-as-it-grows',
    title: 'See how time grows',
    description: 'Doubles the input a few times and prints how much slower each step is.',
    when: 'You want to check a big O claim instead of trusting it.',
    tags: ['performance', 'java', 'big-o'],
    codeLang: 'java',
    content: `import java.util.*;

/** Double the input. If the time doubles too, it is linear. If it is four times, quadratic. */
public class Main {
    static boolean hasRepeatSlow(int[] nums) {
        for (int i = 0; i < nums.length; i++) {
            for (int j = i + 1; j < nums.length; j++) {
                if (nums[i] == nums[j]) return true;
            }
        }
        return false;
    }

    static boolean hasRepeatFast(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int num : nums) {
            if (!seen.add(num)) return true;
        }
        return false;
    }

    public static void main(String[] args) {
        System.out.println("size     slow ms   fast ms");
        for (int size = 2000; size <= 16000; size *= 2) {
            int[] nums = new int[size];
            for (int i = 0; i < size; i++) nums[i] = i; // No repeat: the worst case.
            long start = System.nanoTime();
            hasRepeatSlow(nums);
            long middle = System.nanoTime();
            hasRepeatFast(nums);
            long end = System.nanoTime();
            System.out.printf("%-8d %-9.2f %.2f%n", size, (middle - start) / 1e6, (end - middle) / 1e6);
        }
    }
}
`,
  }),
  code({
    id: 'worker-pool',
    title: 'Worker pool',
    description: 'Three workers share ten jobs, and the results come back in order.',
    when: 'You need to do many slow things at once, but not all at once.',
    tags: ['concurrency', 'go'],
    codeLang: 'go',
    content: `package main

import (
	"fmt"
	"sync"
	"time"
)

// work stands in for a slow call, such as fetching a page.
func work(job int) int {
	time.Sleep(20 * time.Millisecond)
	return job * job
}

func main() {
	const workers, total = 3, 10
	jobs := make(chan int)
	results := make([]int, total) // One slot for each job, so no lock is needed.

	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for job := range jobs {
				results[job] = work(job)
			}
		}()
	}

	start := time.Now()
	for job := 0; job < total; job++ {
		jobs <- job
	}
	close(jobs) // Tells each worker there is nothing left.
	wg.Wait()

	fmt.Println("results:", results)
	fmt.Println("one at a time would take 200 ms; this took about", time.Since(start).Round(10*time.Millisecond))
}
`,
  }),
];
