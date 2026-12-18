export interface SpeedRecallChallenge {
  readonly id: string;
  readonly label: string;
  readonly roomCue: string;
  readonly sceneImage: string;
  readonly sceneAlt: string;
  readonly prompt: string;
  readonly codeBefore: readonly string[];
  readonly codeAfter: readonly string[];
  readonly options: readonly {
    readonly code: string;
    readonly correct: boolean;
    readonly feedback: string;
  }[];
  readonly studioHref: string;
}

export const SPEED_CHALLENGES: readonly SpeedRecallChallenge[] = [
  {
    id: 'binary-gate',
    label: 'Binary Search Gate',
    roomCue: 'Overflow-safe midpoint splits the sorted corridor cleanly in half.',
    sceneImage: '/assets/memory-language/guide/search-on-answer-v1.webp',
    sceneAlt: 'Search on answer memory room showing feasible vs infeasible threshold gate',
    prompt: 'Recall the lower-bound loop step when mid satisfies feasible(mid) == True:',
    codeBefore: [
      'lo, hi = 1, max_val',
      'while lo < hi:',
      '    mid = lo + (hi - lo) // 2',
      '    if feasible(mid):',
    ],
    codeAfter: ['    else:', '        lo = mid + 1'],
    options: [
      {
        code: '        hi = mid  # keep feasible boundary',
        correct: true,
        feedback: 'Exact — mid might be the minimum feasible answer, so keep it in [lo, hi].',
      },
      {
        code: '        hi = mid - 1',
        correct: false,
        feedback: 'Watch out — discarding mid skips the true minimum valid capacity.',
      },
    ],
    studioHref: '/learn/studio?item=prep-binary-search-koko-eating-bananas',
  },
  {
    id: 'sliding-window',
    label: 'Sliding Window Shrink',
    roomCue: 'Two-car train: advance right to expand, slide left until duplicate clears.',
    sceneImage: '/assets/typealong/array-windows-train-panels.webp',
    sceneAlt: 'Sliding window train story panels showing expanding and shrinking car bounds',
    prompt: 'Recall the invariant guard that repairs the window BEFORE adding s[r]:',
    codeBefore: ['seen: set[str] = set()', 'l = best = 0', 'for r, ch in enumerate(s):'],
    codeAfter: [
      '        seen.remove(s[l]); l += 1',
      '    seen.add(ch)',
      '    best = max(best, r - l + 1)',
    ],
    options: [
      {
        code: '    while ch in seen:',
        correct: true,
        feedback: 'Locked — shrinking with while removes all prefix chars until ch is unique.',
      },
      {
        code: '    if ch in seen:',
        correct: false,
        feedback: 'Bug caught — a single if leaves earlier chars before the duplicate inside seen.',
      },
    ],
    studioHref: '/learn/studio?item=longest-substring-without-repeating-characters',
  },
  {
    id: 'rolling-hash',
    label: 'Prefix Ledger Seed',
    roomCue: 'An empty ledger starts with one phantom zero reading at the origin.',
    sceneImage: '/assets/scene-book/subarray-k-empty-odometer.webp',
    sceneAlt: 'Subarray Sum Equals K odometer showing the initial zero-prefix marker',
    prompt: 'Recall the initialization line that counts subarrays beginning at index 0:',
    codeBefore: ['def subarray_sum(nums: list[int], k: int) -> int:'],
    codeAfter: [
      '    prefix = ans = 0',
      '    for x in nums:',
      '        prefix += x; ans += counts.get(prefix - k, 0)',
    ],
    options: [
      {
        code: '    counts = {0: 1}',
        correct: true,
        feedback: 'Exact — prefix - k == 0 hits that initial empty prefix once.',
      },
      {
        code: '    counts = {}',
        correct: false,
        feedback: 'Missed edge case — subarrays starting at index 0 get dropped without {0: 1}.',
      },
    ],
    studioHref: '/learn/studio?item=subarray-sum-equals-k',
  },
];

export const CURVE_DAYS = [
  { day: 'Day 0', rote: 100, memory: 100 },
  { day: 'Day 1', rote: 56, memory: 96 },
  { day: 'Day 3', rote: 34, memory: 94 },
  { day: 'Day 7', rote: 21, memory: 95 },
  { day: 'Day 14', rote: 14, memory: 96 },
  { day: 'Day 30', rote: 9, memory: 97 },
] as const;
