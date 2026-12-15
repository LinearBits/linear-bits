import {
  solutionCodeVariants,
  type CodeVariant,
  type SolutionCodeVariant,
} from '@/domain/learn/codeVariants';
import type { AUTHOR_BEAST_STANDALONE_ITEM_IDS } from './localAuthorBeastDepthRooms';

type StandaloneAuthorBeastItemId = (typeof AUTHOR_BEAST_STANDALONE_ITEM_IDS)[number];

const STANDALONE_SOLUTIONS: Readonly<
  Record<StandaloneAuthorBeastItemId, readonly SolutionCodeVariant[]>
> = {
  'lc-4-median-of-two-sorted-arrays': [
    {
      language: 'go',
      file: 'solution.go',
      isPrimary: true,
      approachId: 'binary-search-partition',
      approachLabel: 'Binary search on shorter partition',
      code: `package main

import "math"

func findMedianSortedArrays(a, b []int) float64 {
\tif len(a) > len(b) {
\t\ta, b = b, a
\t}
\ttotal := len(a) + len(b)
\thalf := (total + 1) / 2
\tlo, hi := 0, len(a)

\tfor lo <= hi {
\t\ti := (lo + hi) / 2
\t\tj := half - i

\t\taLeft, aRight := math.MinInt, math.MaxInt
\t\tif i > 0 {
\t\t\taLeft = a[i-1]
\t\t}
\t\tif i < len(a) {
\t\t\taRight = a[i]
\t\t}

\t\tbLeft, bRight := math.MinInt, math.MaxInt
\t\tif j > 0 {
\t\t\tbLeft = b[j-1]
\t\t}
\t\tif j < len(b) {
\t\t\tbRight = b[j]
\t\t}

\t\tif aLeft > bRight {
\t\t\thi = i - 1
\t\t} else if bLeft > aRight {
\t\t\tlo = i + 1
\t\t} else {
\t\t\tif total%2 == 1 {
\t\t\t\treturn float64(max(aLeft, bLeft))
\t\t\t}
\t\t\treturn float64(max(aLeft, bLeft))/2 + float64(min(aRight, bRight))/2
\t\t}
\t}
\treturn 0
}`,
    },
    {
      language: 'python',
      file: 'solution.py',
      isPrimary: true,
      approachId: 'binary-search-partition',
      approachLabel: 'Binary search on shorter partition',
      code: `from math import inf


def find_median_sorted_arrays(a: list[int], b: list[int]) -> float:
    if len(a) > len(b):
        a, b = b, a
    total = len(a) + len(b)
    half = (total + 1) // 2
    lo, hi = 0, len(a)

    while lo <= hi:
        i = (lo + hi) // 2
        j = half - i

        a_left = a[i - 1] if i > 0 else -inf
        a_right = a[i] if i < len(a) else inf
        b_left = b[j - 1] if j > 0 else -inf
        b_right = b[j] if j < len(b) else inf

        if a_left > b_right:
            hi = i - 1
        elif b_left > a_right:
            lo = i + 1
        else:
            if total % 2 == 1:
                return float(max(a_left, b_left))
            return (max(a_left, b_left) + min(a_right, b_right)) / 2.0
    return 0.0`,
    },
    {
      language: 'java',
      file: 'Solution.java',
      isPrimary: true,
      approachId: 'binary-search-partition',
      approachLabel: 'Binary search on shorter partition',
      code: `public class Solution {
    public double findMedianSortedArrays(int[] a, int[] b) {
        if (a.length > b.length) {
            int[] temp = a;
            a = b;
            b = temp;
        }
        int total = a.length + b.length;
        int half = (total + 1) / 2;
        int lo = 0, hi = a.length;

        while (lo <= hi) {
            int i = (lo + hi) / 2;
            int j = half - i;

            int aLeft = (i > 0) ? a[i - 1] : Integer.MIN_VALUE;
            int aRight = (i < a.length) ? a[i] : Integer.MAX_VALUE;
            int bLeft = (j > 0) ? b[j - 1] : Integer.MIN_VALUE;
            int bRight = (j < b.length) ? b[j] : Integer.MAX_VALUE;

            if (aLeft > bRight) {
                hi = i - 1;
            } else if (bLeft > aRight) {
                lo = i + 1;
            } else {
                if (total % 2 == 1) {
                    return Math.max(aLeft, bLeft);
                }
                return (Math.max(aLeft, bLeft) + (double) Math.min(aRight, bRight)) / 2.0;
            }
        }
        return 0.0;
    }
}`,
    },
  ],
  'lc-410-split-array-largest-sum': [
    {
      language: 'go',
      file: 'solution.go',
      isPrimary: true,
      approachId: 'binary-search-capacity',
      approachLabel: 'Binary search on maximum load',
      code: `package main

func vansNeeded(nums []int, cap int) int {
\tused, load := 1, 0
\tfor _, box := range nums {
\t\tif load+box > cap {
\t\t\tused++
\t\t\tload = box
\t\t} else {
\t\t\tload += box
\t\t}
\t}
\treturn used
}

func splitArray(nums []int, k int) int {
\tlo, hi := 0, 0
\tfor _, box := range nums {
\t\tlo = max(lo, box)
\t\thi += box
\t}
\tfor lo < hi {
\t\tmid := (lo + hi) / 2
\t\tif vansNeeded(nums, mid) <= k {
\t\t\thi = mid
\t\t} else {
\t\t\tlo = mid + 1
\t\t}
\t}
\treturn lo
}`,
    },
    {
      language: 'python',
      file: 'solution.py',
      isPrimary: true,
      approachId: 'binary-search-capacity',
      approachLabel: 'Binary search on maximum load',
      code: `def vans_needed(nums: list[int], cap: int) -> int:
    used, load = 1, 0
    for box in nums:
        if load + box > cap:
            used += 1
            load = box
        else:
            load += box
    return used


def split_array(nums: list[int], k: int) -> int:
    lo, hi = max(nums), sum(nums)
    while lo < hi:
        mid = (lo + hi) // 2
        if vans_needed(nums, mid) <= k:
            hi = mid
        else:
            lo = mid + 1
    return lo`,
    },
    {
      language: 'java',
      file: 'Solution.java',
      isPrimary: true,
      approachId: 'binary-search-capacity',
      approachLabel: 'Binary search on maximum load',
      code: `public class Solution {
    private int vansNeeded(int[] nums, int cap) {
        int used = 1, load = 0;
        for (int box : nums) {
            if (load + box > cap) {
                used++;
                load = box;
            } else {
                load += box;
            }
        }
        return used;
    }

    public int splitArray(int[] nums, int k) {
        int lo = 0, hi = 0;
        for (int box : nums) {
            lo = Math.max(lo, box);
            hi += box;
        }
        while (lo < hi) {
            int mid = (lo + hi) / 2;
            if (vansNeeded(nums, mid) <= k) {
                hi = mid;
            } else {
                lo = mid + 1;
            }
        }
        return lo;
    }
}`,
    },
  ],
  'lc-862-shortest-subarray-with-sum-at-least-k': [
    {
      language: 'go',
      file: 'solution.go',
      isPrimary: true,
      approachId: 'prefix-monotonic-deque',
      approachLabel: 'Prefix sums with monotonic deque',
      code: `package main

func shortestSubarray(nums []int, k int) int {
\tn := len(nums)
\tprefix := make([]int64, n+1)
\tfor i, x := range nums {
\t\tprefix[i+1] = prefix[i] + int64(x)
\t}

\tconst INF = int(^uint(0) >> 1)
\tbest := INF
\tdq := make([]int, 0, n+1)

\tfor i := 0; i <= n; i++ {
\t\tfor len(dq) > 0 && prefix[i]-prefix[dq[0]] >= int64(k) {
\t\t\tbest = min(best, i-dq[0])
\t\t\tdq = dq[1:]
\t\t}
\t\tfor len(dq) > 0 && prefix[i] <= prefix[dq[len(dq)-1]] {
\t\t\tdq = dq[:len(dq)-1]
\t\t}
\t\tdq = append(dq, i)
\t}

\tif best == INF {
\t\treturn -1
\t}
\treturn best
}`,
    },
    {
      language: 'python',
      file: 'solution.py',
      isPrimary: true,
      approachId: 'prefix-monotonic-deque',
      approachLabel: 'Prefix sums with monotonic deque',
      code: `from collections import deque


def shortest_subarray(nums: list[int], k: int) -> int:
    n = len(nums)
    prefix = [0] * (n + 1)
    for i, x in enumerate(nums):
        prefix[i + 1] = prefix[i] + x

    INF = n + 1
    best = INF
    dq: deque[int] = deque()

    for i in range(n + 1):
        while dq and prefix[i] - prefix[dq[0]] >= k:
            best = min(best, i - dq.popleft())
        while dq and prefix[i] <= prefix[dq[-1]]:
            dq.pop()
        dq.append(i)

    return -1 if best == INF else best`,
    },
    {
      language: 'java',
      file: 'Solution.java',
      isPrimary: true,
      approachId: 'prefix-monotonic-deque',
      approachLabel: 'Prefix sums with monotonic deque',
      code: `import java.util.ArrayDeque;
import java.util.Deque;

public class Solution {
    public int shortestSubarray(int[] nums, int k) {
        int n = nums.length;
        long[] prefix = new long[n + 1];
        for (int i = 0; i < n; i++) {
            prefix[i + 1] = prefix[i] + nums[i];
        }

        int INF = n + 1;
        int best = INF;
        Deque<Integer> dq = new ArrayDeque<>();

        for (int i = 0; i <= n; i++) {
            while (!dq.isEmpty() && prefix[i] - prefix[dq.peekFirst()] >= k) {
                best = Math.min(best, i - dq.pollFirst());
            }
            while (!dq.isEmpty() && prefix[i] <= prefix[dq.peekLast()]) {
                dq.pollLast();
            }
            dq.offer(i);
        }

        return best == INF ? -1 : best;
    }
}`,
    },
  ],
  'lc-327-count-of-range-sum': [
    {
      language: 'go',
      file: 'solution.go',
      isPrimary: true,
      approachId: 'merge-sort-prefix-counts',
      approachLabel: 'Merge-sort cross-half prefix counting',
      code: `package main

func countRangeSum(nums []int, lower, upper int) int {
\tprefix := make([]int64, len(nums)+1)
\tfor i, x := range nums {
\t\tprefix[i+1] = prefix[i] + int64(x)
\t}
\ttemp := make([]int64, len(prefix))

\tmerge := func(lo, mid, hi int) {
\t\ti, j, out := lo, mid, lo
\t\tfor i < mid && j < hi {
\t\t\tif prefix[i] <= prefix[j] {
\t\t\t\ttemp[out] = prefix[i]
\t\t\t\ti++
\t\t\t} else {
\t\t\t\ttemp[out] = prefix[j]
\t\t\t\tj++
\t\t\t}
\t\t\tout++
\t\t}
\t\tfor i < mid {
\t\t\ttemp[out] = prefix[i]
\t\t\ti++
\t\t\tout++
\t\t}
\t\tfor j < hi {
\t\t\ttemp[out] = prefix[j]
\t\t\tj++
\t\t\tout++
\t\t}
\t\tcopy(prefix[lo:hi], temp[lo:hi])
\t}

\tvar count func(lo, hi int) int
\tcount = func(lo, hi int) int {
\t\tif hi-lo <= 1 {
\t\t\treturn 0
\t\t}
\t\tmid := (lo + hi) / 2
\t\tanswer := count(lo, mid) + count(mid, hi)
\t\tlowerPtr, upperPtr := mid, mid
\t\tfor left := lo; left < mid; left++ {
\t\t\tfor lowerPtr < hi && prefix[lowerPtr]-prefix[left] < int64(lower) {
\t\t\t\tlowerPtr++
\t\t\t}
\t\t\tfor upperPtr < hi && prefix[upperPtr]-prefix[left] <= int64(upper) {
\t\t\t\tupperPtr++
\t\t\t}
\t\t\tanswer += upperPtr - lowerPtr
\t\t}
\t\tmerge(lo, mid, hi)
\t\treturn answer
\t}

\treturn count(0, len(prefix))
}`,
    },
    {
      language: 'python',
      file: 'solution.py',
      isPrimary: true,
      approachId: 'merge-sort-prefix-counts',
      approachLabel: 'Merge-sort cross-half prefix counting',
      code: `def count_range_sum(nums: list[int], lower: int, upper: int) -> int:
    prefix = [0] * (len(nums) + 1)
    for i, x in enumerate(nums):
        prefix[i + 1] = prefix[i] + x

    def merge(lo: int, mid: int, hi: int) -> None:
        merged: list[int] = []
        i, j = lo, mid
        while i < mid and j < hi:
            if prefix[i] <= prefix[j]:
                merged.append(prefix[i])
                i += 1
            else:
                merged.append(prefix[j])
                j += 1
        merged.extend(prefix[i:mid])
        merged.extend(prefix[j:hi])
        prefix[lo:hi] = merged

    def count(lo: int, hi: int) -> int:
        if hi - lo <= 1:
            return 0
        mid = (lo + hi) // 2
        answer = count(lo, mid) + count(mid, hi)
        lower_ptr = mid
        upper_ptr = mid
        for left in range(lo, mid):
            while lower_ptr < hi and prefix[lower_ptr] - prefix[left] < lower:
                lower_ptr += 1
            while upper_ptr < hi and prefix[upper_ptr] - prefix[left] <= upper:
                upper_ptr += 1
            answer += upper_ptr - lower_ptr
        merge(lo, mid, hi)
        return answer

    return count(0, len(prefix))`,
    },
    {
      language: 'java',
      file: 'Solution.java',
      isPrimary: true,
      approachId: 'merge-sort-prefix-counts',
      approachLabel: 'Merge-sort cross-half prefix counting',
      code: `public class Solution {
    public int countRangeSum(int[] nums, int lower, int upper) {
        long[] prefix = new long[nums.length + 1];
        for (int i = 0; i < nums.length; i++) {
            prefix[i + 1] = prefix[i] + nums[i];
        }
        long[] temp = new long[prefix.length];
        return count(prefix, temp, 0, prefix.length, lower, upper);
    }

    private int count(long[] prefix, long[] temp, int lo, int hi, int lower, int upper) {
        if (hi - lo <= 1) {
            return 0;
        }
        int mid = (lo + hi) / 2;
        int answer = count(prefix, temp, lo, mid, lower, upper)
            + count(prefix, temp, mid, hi, lower, upper);
        int lowerPtr = mid, upperPtr = mid;
        for (int left = lo; left < mid; left++) {
            while (lowerPtr < hi && prefix[lowerPtr] - prefix[left] < lower) {
                lowerPtr++;
            }
            while (upperPtr < hi && prefix[upperPtr] - prefix[left] <= upper) {
                upperPtr++;
            }
            answer += upperPtr - lowerPtr;
        }
        merge(prefix, temp, lo, mid, hi);
        return answer;
    }

    private void merge(long[] prefix, long[] temp, int lo, int mid, int hi) {
        int i = lo, j = mid, out = lo;
        while (i < mid && j < hi) {
            if (prefix[i] <= prefix[j]) {
                temp[out++] = prefix[i++];
            } else {
                temp[out++] = prefix[j++];
            }
        }
        while (i < mid) {
            temp[out++] = prefix[i++];
        }
        while (j < hi) {
            temp[out++] = prefix[j++];
        }
        System.arraycopy(temp, lo, prefix, lo, hi - lo);
    }
}`,
    },
  ],
};

const VARIANT_CACHE = new Map<string, readonly CodeVariant[]>();

export function localAuthorBeastStandaloneSolutionSources(
  itemId: string,
): readonly SolutionCodeVariant[] {
  return STANDALONE_SOLUTIONS[itemId as StandaloneAuthorBeastItemId] ?? [];
}

export function localAuthorBeastStandaloneSolutions(itemId: string): readonly CodeVariant[] {
  const cached = VARIANT_CACHE.get(itemId);
  if (cached) return cached;
  const solutions =
    STANDALONE_SOLUTIONS[itemId as StandaloneAuthorBeastItemId] ?? ([] as SolutionCodeVariant[]);
  const variants = solutionCodeVariants(solutions);
  if (variants.length > 0) VARIANT_CACHE.set(itemId, variants);
  return variants;
}
