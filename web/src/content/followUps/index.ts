import type { FollowUpCatalog, ProblemFollowUp } from './types';

export type { ProblemFollowUp } from './types';

const NONE: readonly ProblemFollowUp[] = Object.freeze([]);
let catalog: Promise<FollowUpCatalog> | null = null;

/**
 * Extended interviewer follow-up twists for additional flagship problems beyond
 * the 20 launch runner-checked problems.
 */
const EXTENDED_FOLLOW_UPS: FollowUpCatalog = {
  'longest-substring': [
    {
      id: 'at-most-k-distinct',
      question:
        'What if the substring may contain at most k distinct characters instead of all unique characters?',
      nudge:
        'Instead of shrinking whenever a count exceeds 1, track how many distinct keys currently have a positive count in the window.',
      answer: {
        idea: 'Maintain a frequency map of characters in the window; expand right, and while map.size > k, decrement s[left] (deleting keys that hit 0) and advance left.',
        steps: [
          'Increment freq[s[right]] as right advances.',
          'While freq.size > k, decrement freq[s[left]], delete s[left] if its count reaches 0, and increment left.',
          'Update best = max(best, right - left + 1).',
        ],
        time: 'O(n)',
        space: 'O(k)',
      },
    },
    {
      id: 'stream-last-seen-jump',
      question:
        'Can you jump the left pointer directly past a duplicate instead of incrementing it one step at a time?',
      nudge:
        'If you store the last index where each character appeared, what prevents left from jumping backward on an old index outside the current window?',
      answer: {
        idea: 'Map each character to its most recent index + 1 and update left = max(left, lastSeen[ch]) before recording best and overwriting lastSeen[ch] = right + 1.',
        steps: [
          'Keep lastSeen map from character to 1-based next valid start index.',
          'At each right, set left = max(left, lastSeen.get(s[right]) ?? 0).',
          'Update best = max(best, right - left + 1) and set lastSeen.set(s[right], right + 1).',
        ],
        time: 'O(n)',
        space: 'O(min(n, |Σ|))',
      },
    },
  ],
  'max-subarray-sum-k': [
    {
      id: 'at-least-k-length',
      question: 'What if the window must have length at least k rather than exactly k?',
      nudge:
        'A window of length ≥ k ending at i is a fixed k-tail plus the best optional non-negative prefix ending at i - k.',
      answer: {
        idea: 'Combine a rolling k-element sum with Kadane’s best suffix ending at i - k: at each position i ≥ k - 1, take max(exactWindowK, exactWindowK + bestEndingBeforeWindow).',
        steps: [
          'Compute the rolling sum of the last k elements.',
          'Track maxEndingHere = max(0, maxEndingHere + nums[i - k]) for the prefix before the k-window.',
          'Update best = max(best, windowSum + maxEndingHere).',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'circular-k-window',
      question:
        'What if the array is circular so a length-k window may wrap from the tail back to index 0?',
      nudge:
        'How many wrap-around windows of length k exist, and how does the sliding update index change when right crosses n - 1?',
      answer: {
        idea: 'Run the fixed window for n steps instead of n - k + 1, indexing the entering element at (i % n) so all k-length wrap-around windows are tested in O(1) extra space.',
        steps: [
          'Seed the sum of the first k elements.',
          'For step = 0 to n - 1, slide by subtracting nums[step] and adding nums[(step + k) % n].',
          'Return the maximum window sum seen.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
  ],
  'course-schedule': [
    {
      id: 'minimum-semesters-parallel',
      question:
        'If you can take any number of unlocked courses in parallel each semester, what is the minimum number of semesters to finish all n courses?',
      nudge:
        'In Kahn’s topological BFS, what does one full queue level of 0-indegree nodes correspond to?',
      answer: {
        idea: 'Process Kahn’s queue level by level (one BFS layer per semester); the number of BFS layers needed to pop all n nodes is the minimum semester count, or -1 if fewer than n nodes are popped.',
        steps: [
          'Enqueue all courses with initial in-degree 0.',
          'While the queue is non-empty, increment semesters and process the current queue size as one batch.',
          'Return semesters if taken === n, else -1.',
        ],
        time: 'O(V + E)',
        space: 'O(V + E)',
      },
    },
    {
      id: 'report-blocking-cycle',
      question:
        'If a schedule is impossible, how would you return one specific cycle of courses that blocks completion?',
      nudge:
        'Kahn’s algorithm leaves every cycle node with in-degree > 0, while 3-color DFS sees the exact back-edge to an active ancestor.',
      answer: {
        idea: 'Run 3-color DFS (0 = unvisited, 1 = visiting on current stack, 2 = done) with a parent pointer map; when an edge u → v hits a node v with color 1, walk parent pointers from u back to v to extract the cycle.',
        steps: [
          'Mark u as visiting (1) and record parent[v] = u before recursing.',
          'If neighbor v has color 1, unwind parent pointers from u back to v and reverse.',
          'Mark u as done (2) on post-order exit.',
        ],
        time: 'O(V + E)',
        space: 'O(V + E)',
      },
    },
  ],
};

/** Follow-ups load on demand so the twists never ride the boot bundle. */
export function loadProblemFollowUps(problemId: string): Promise<readonly ProblemFollowUp[]> {
  catalog ??= import('./data').then((module) => module.FOLLOW_UPS);
  return catalog.then(
    (entries) =>
      (Object.hasOwn(entries, problemId)
        ? entries[problemId]
        : Object.hasOwn(EXTENDED_FOLLOW_UPS, problemId)
          ? EXTENDED_FOLLOW_UPS[problemId]
          : undefined) ?? NONE,
    () => {
      catalog = null;
      return NONE;
    },
  );
}
