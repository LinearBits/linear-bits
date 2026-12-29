import { HOME_HREFS } from './homeContent';

interface DemoStepFrame {
  label: string;
  cells: readonly string[];
  activeIdx: number;
  stateSummary: string;
}

interface HeroPatternDemo {
  id: 'two-sum' | 'bfs' | 'two-ptr';
  tabLabel: string;
  patternTag: string;
  roomTitle: string;
  image: string;
  imageAlt: string;
  constraintQuestion: string;
  invariantRule: string;
  recallQuestion: string;
  traceFrames: readonly DemoStepFrame[];
  codeLines: readonly string[];
  invariantLineIndex: number;
  recallOptions: readonly { label: string; correct: boolean; feedback: string }[];
  roomHref: string;
}

export const DEMO_PATTERNS: readonly HeroPatternDemo[] = [
  {
    id: 'two-sum',
    tabLabel: 'Two Sum',
    patternTag: 'Hash map',
    roomTitle: 'The Shared Cabinet',
    recallQuestion: 'Which comes first at each index?',
    image: '/assets/landing/two-sum-cabinet-720.webp',
    imageAlt: 'A cabinet with labeled drawers for numbers you have already seen',
    constraintQuestion: 'How can you find a pair in one pass without reusing an index?',
    invariantRule:
      'Think of the cabinet as a hash map. For each x, look up target − x before storing x and its index.',
    traceFrames: [
      {
        label: 'Index 0 · Store 2',
        cells: ['[2]', '7', '11', '15'],
        activeIdx: 0,
        stateSummary: '9 − 2 = 7. Not in the cabinet yet, so file 2 at index 0.',
      },
      {
        label: 'Index 1 · Check 7',
        cells: ['2', '[7]', '11', '15'],
        activeIdx: 1,
        stateSummary: '9 − 7 = 2. Found index 0 in the cabinet! Return [0, 1].',
      },
    ],
    codeLines: [
      'def two_sum(nums: list[int], target: int) -> list[int]:',
      '    seen: dict[int, int] = {}',
      '    for i, x in enumerate(nums):',
      '        need = target - x',
      '        if need in seen:',
      '            return [seen[need], i]',
      '        seen[x] = i',
    ],
    invariantLineIndex: 4,
    recallOptions: [
      {
        label: 'Check (target - x) in seen first',
        correct: true,
        feedback: 'Correct — looking up before filing guarantees distinct indices.',
      },
      {
        label: 'Store seen[x] = i first',
        correct: false,
        feedback: 'Try again — storing first could match x with itself when 2x = target.',
      },
    ],
    roomHref: HOME_HREFS.roomForFreeProblem,
  },
  {
    id: 'bfs',
    tabLabel: 'Level order',
    patternTag: 'BFS',
    roomTitle: 'Gigabyte’s Ripples',
    recallQuestion: 'How do you keep the next level out of this one?',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    imageAlt: 'Ripples spread outward, one ring for each level of the tree',
    constraintQuestion: 'How do you visit exactly one level of a tree at a time?',
    invariantRule:
      'Snapshot len(q) at the start of each level and pop only that many nodes so children wait for the next ring.',
    traceFrames: [
      {
        label: 'Level 0 · Root 3',
        cells: ['[3]', '9', '20', '15'],
        activeIdx: 0,
        stateSummary: 'Queue size 1 → visit 3 and enqueue children 9 and 20.',
      },
      {
        label: 'Level 1 · Ring [9, 20]',
        cells: ['3', '[9]', '[20]', '15'],
        activeIdx: 2,
        stateSummary: 'Queue size 2 → process both, leaving 15 for level 2.',
      },
    ],
    codeLines: [
      'def level_order(root):',
      '    q, levels = deque([root]), []',
      '    while q:',
      '        size = len(q)',
      '        level = [pop_and_enqueue(q) for _ in range(size)]',
      '        levels.append(level)',
      '    return levels',
    ],
    invariantLineIndex: 3,
    recallOptions: [
      {
        label: 'Snapshot size = len(q) before looping',
        correct: true,
        feedback: 'Correct — fixing size keeps newly enqueued children in the next level.',
      },
      {
        label: 'Loop while q without capturing size',
        correct: false,
        feedback: 'Try again — without a level boundary, children mix into the current level.',
      },
    ],
    roomHref: HOME_HREFS.rooms,
  },
  {
    id: 'two-ptr',
    tabLabel: 'Two Sum II',
    patternTag: 'Two pointers',
    roomTitle: 'The Caliper Bench',
    recallQuestion: 'The sum is too high. Which pointer moves?',
    image: '/assets/landing/two-sum-sorted-room-800.webp',
    imageAlt: 'Two calipers move inward from opposite ends of a sorted row',
    constraintQuestion: 'Which pointer should move when the current sum is too high?',
    invariantRule:
      'Because the array is sorted, move right inward to lower the sum or left inward to raise it.',
    traceFrames: [
      {
        label: 'L=0, R=3 · 2 + 15 = 17',
        cells: ['L:2', '7', '11', 'R:15'],
        activeIdx: 3,
        stateSummary: '17 > 9 → slide the right caliper left.',
      },
      {
        label: 'L=0, R=1 · 2 + 7 = 9',
        cells: ['L:2', 'R:7', '11', '15'],
        activeIdx: 1,
        stateSummary: 'Exact match! Return 1-indexed [1, 2].',
      },
    ],
    codeLines: [
      'def two_sum_sorted(nums: list[int], target: int) -> list[int]:',
      '    left, right = 0, len(nums) - 1',
      '    while left < right:',
      '        total = nums[left] + nums[right]',
      '        if total == target: return [left + 1, right + 1]',
      '        if total < target: left += 1',
      '        else: right -= 1',
    ],
    invariantLineIndex: 4,
    recallOptions: [
      {
        label: 'Decrement right when total > target',
        correct: true,
        feedback: 'Correct — moving right inward decreases the sum deterministically.',
      },
      {
        label: 'Increment left when total > target',
        correct: false,
        feedback: 'Try again — moving left right on a sorted array makes the sum even larger.',
      },
    ],
    roomHref: HOME_HREFS.rooms,
  },
];
