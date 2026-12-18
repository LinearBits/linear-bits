import type { ArrayPointer } from '@linear-anim/runtime/board';

export type TriptychPatternId = 'two-sum' | 'bfs' | 'two-pointers' | 'backtracking';
export type TriptychCodeLang = 'python' | 'go' | 'java' | 'typescript';

interface TriptychLangCode {
  readonly lines: readonly string[];
  readonly invariantLineIdx: number;
  readonly blankBefore: readonly string[];
  readonly blankAfter: readonly string[];
  readonly options: readonly {
    readonly code: string;
    readonly correct: boolean;
    readonly feedback: string;
  }[];
}

interface TriptychArrayStep {
  readonly kind: 'array';
  readonly values: readonly string[];
  readonly pointers: readonly ArrayPointer[];
  readonly tones: readonly string[];
  readonly windowRange?: readonly [number, number];
}

interface TriptychTreeStep {
  readonly kind: 'tree';
  readonly tree: readonly (number | string | null)[];
  readonly teams: readonly string[];
  readonly activeNode: number | null;
  readonly highlightChild: number | null;
  readonly queueItems?: readonly number[];
  readonly queueLabel?: string;
}

interface TriptychFrame {
  readonly stepLabel: string;
  readonly dioramaCue: string;
  readonly watch: string;
  readonly note: string;
  readonly activeLineByLang: Readonly<Record<TriptychCodeLang, number>>;
  readonly board: TriptychArrayStep | TriptychTreeStep;
}

interface TriptychPattern {
  readonly id: TriptychPatternId;
  readonly tabLabel: string;
  readonly title: string;
  readonly complexity: string;
  readonly roomName: string;
  readonly districtLabel: string;
  readonly mediaKind: 'image' | 'video';
  readonly image: string;
  readonly videoSrc?: string;
  readonly videoClassName?: string;
  readonly imageAlt: string;
  readonly handNote: string;
  readonly paradox: string;
  readonly invariant: string;
  readonly studioHref: string;
  readonly frames: readonly TriptychFrame[];
  readonly codeByLang: Readonly<Record<TriptychCodeLang, TriptychLangCode>>;
}

export const TRIPTYCH_LANG_LABELS: readonly { id: TriptychCodeLang; label: string }[] = [
  { id: 'python', label: 'Python' },
  { id: 'go', label: 'Go' },
  { id: 'java', label: 'Java' },
  { id: 'typescript', label: 'TS' },
];

export const TRIPTYCH_PATTERNS: readonly TriptychPattern[] = [
  {
    id: 'two-sum',
    tabLabel: 'Hash Map',
    title: 'Two Sum',
    complexity: 'O(n) time · O(n) space',
    roomName: 'The Shared Cabinet',
    districtLabel: 'Hash Archive',
    mediaKind: 'image',
    image: '/assets/landing/two-sum-cabinet-1200.webp',
    imageAlt: 'Two Sum Shared Cabinet memory room with indexed drawers for previously seen numbers',
    handNote: 'Check the cabinet drawer for (target - x) BEFORE filing x!',
    paradox:
      'Why do brute-force pairs hit O(n²), and why does pre-filling a map risk pairing an element with itself?',
    invariant:
      'Check the cabinet for (target − x) before filing x at index i—single pass, distinct indices guaranteed.',
    studioHref: '/learn/studio?item=prep-arrays-two-sum',
    frames: [
      {
        stepLabel: 'Frame 1/3 · Inspect 2 (target 9)',
        dioramaCue: 'Open drawer 7: empty. File tag 2 → slot 0.',
        watch: 'need = 9 - 2 = 7 (miss) → seen[2] = 0',
        note: '7 is not in the cabinet yet. Record 2 → 0 and advance.',
        activeLineByLang: { python: 3, go: 3, java: 3, typescript: 3 },
        board: {
          kind: 'array',
          values: ['2', '7', '11', '15'],
          pointers: [{ i: 0, label: 'i (file 2)', tone: 'accent', place: 'below' }],
          tones: ['lo', '', '', ''],
        },
      },
      {
        stepLabel: 'Frame 2/3 · Inspect 7 (target 9)',
        dioramaCue: 'Open drawer 2: tag 0 is waiting inside!',
        watch: 'need = 9 - 7 = 2 (HIT @ 0!) → return [0, 1]',
        note: 'Complement 2 is already filed at index 0. Return [0, 1] immediately.',
        activeLineByLang: { python: 4, go: 4, java: 4, typescript: 4 },
        board: {
          kind: 'array',
          values: ['2', '7', '11', '15'],
          pointers: [
            { i: 0, label: 'seen[2]=0', tone: 'good', place: 'above' },
            { i: 1, label: 'i (hit!)', tone: 'good', place: 'below' },
          ],
          tones: ['found', 'found', '', ''],
          windowRange: [0, 1],
        },
      },
      {
        stepLabel: 'Frame 3/3 · Invariant Verified',
        dioramaCue: 'One single pass—zero duplicate self-pairing.',
        watch: 'Pair locked: nums[0] + nums[1] = 2 + 7 = 9 in O(n)',
        note: 'Because lookup precedes filing, i never pairs with itself.',
        activeLineByLang: { python: 5, go: 5, java: 5, typescript: 5 },
        board: {
          kind: 'array',
          values: ['2', '7', '11', '15'],
          pointers: [
            { i: 0, label: 'ans[0]', tone: 'good', place: 'below' },
            { i: 1, label: 'ans[1]', tone: 'good', place: 'below' },
          ],
          tones: ['found', 'found', 'dead', 'dead'],
        },
      },
    ],
    codeByLang: {
      python: {
        lines: [
          'def two_sum(nums: list[int], target: int) -> list[int]:',
          '    seen: dict[int, int] = {}',
          '    for i, x in enumerate(nums):',
          '        need = target - x',
          '        if need in seen:',
          '            return [seen[need], i]',
          '        seen[x] = i',
        ],
        invariantLineIdx: 4,
        blankBefore: [
          'def two_sum(nums: list[int], target: int) -> list[int]:',
          '    seen: dict[int, int] = {}',
          '    for i, x in enumerate(nums):',
        ],
        blankAfter: ['            return [seen[target - x], i]', '        seen[x] = i'],
        options: [
          {
            code: 'if (target - x) in seen:',
            correct: true,
            feedback:
              'Locked — checking the cabinet before storing guarantees O(n) time and distinct indices.',
          },
          {
            code: 'seen[x] = i; if (target - x) in seen:',
            correct: false,
            feedback: 'Bug caught — storing first matches x with itself when 2 * x == target.',
          },
        ],
      },
      go: {
        lines: [
          'func twoSum(nums []int, target int) []int {',
          '    seen := make(map[int]int, len(nums))',
          '    for i, x := range nums {',
          '        need := target - x',
          '        if j, ok := seen[need]; ok {',
          '            return []int{j, i}',
          '        }',
          '        seen[x] = i',
          '    }',
        ],
        invariantLineIdx: 4,
        blankBefore: [
          'func twoSum(nums []int, target int) []int {',
          '    seen := make(map[int]int, len(nums))',
          '    for i, x := range nums {',
        ],
        blankAfter: ['            return []int{j, i}', '        }', '        seen[x] = i'],
        options: [
          {
            code: 'if j, ok := seen[target-x]; ok {',
            correct: true,
            feedback: 'Locked — ok-idiom checks prior drawers before writing seen[x] = i.',
          },
          {
            code: 'seen[x] = i; if j, ok := seen[target-x]; ok {',
            correct: false,
            feedback: 'Bug caught — writing before checking lets an index pair with itself.',
          },
        ],
      },
      java: {
        lines: [
          'int[] twoSum(int[] nums, int target) {',
          '    Map<Integer, Integer> seen = new HashMap<>();',
          '    for (int i = 0; i < nums.length; i++) {',
          '        int need = target - nums[i];',
          '        if (seen.containsKey(need)) {',
          '            return new int[]{seen.get(need), i};',
          '        }',
          '        seen.put(nums[i], i);',
        ],
        invariantLineIdx: 4,
        blankBefore: [
          'int[] twoSum(int[] nums, int target) {',
          '    Map<Integer, Integer> seen = new HashMap<>();',
          '    for (int i = 0; i < nums.length; i++) {',
        ],
        blankAfter: [
          '            return new int[]{seen.get(need), i};',
          '        seen.put(nums[i], i);',
        ],
        options: [
          {
            code: 'if (seen.containsKey(target - nums[i]))',
            correct: true,
            feedback: 'Locked — HashMap lookup precedes put(), guaranteeing distinct indices.',
          },
          {
            code: 'seen.put(nums[i], i); if (seen.containsKey(target - nums[i]))',
            correct: false,
            feedback: 'Bug caught — putting before lookup breaks when nums[i] * 2 == target.',
          },
        ],
      },
      typescript: {
        lines: [
          'function twoSum(nums: number[], target: number): number[] {',
          '  const seen = new Map<number, number>();',
          '  for (let i = 0; i < nums.length; i++) {',
          '    const need = target - nums[i]!;',
          '    if (seen.has(need)) {',
          '      return [seen.get(need)!, i];',
          '    }',
          '    seen.set(nums[i]!, i);',
        ],
        invariantLineIdx: 4,
        blankBefore: [
          'function twoSum(nums: number[], target: number): number[] {',
          '  const seen = new Map<number, number>();',
          '  for (let i = 0; i < nums.length; i++) {',
        ],
        blankAfter: ['      return [seen.get(need)!, i];', '    seen.set(nums[i]!, i);'],
        options: [
          {
            code: 'if (seen.has(target - nums[i]!))',
            correct: true,
            feedback:
              'Locked — Map.has runs before Map.set so the current element cannot match itself.',
          },
          {
            code: 'seen.set(nums[i]!, i); if (seen.has(target - nums[i]!))',
            correct: false,
            feedback: 'Bug caught — setting first returns [i, i] for half-target values.',
          },
        ],
      },
    },
  },
  {
    id: 'bfs',
    tabLabel: 'BFS Queue',
    title: 'Level Order',
    complexity: 'O(V + E) time · O(W) space',
    roomName: "Gigabyte's Ripples",
    districtLabel: 'Graph Observatory',
    mediaKind: 'video',
    image: '/assets/landing/hero-bfs-gigabyte.jpg',
    videoSrc: '/assets/landing/hero-bfs-gigabyte.mp4',
    videoClassName: 'scale-[1.18] object-[78%_48%]',
    imageAlt: 'Gigabyte Ripples memory room showing concentric level-order water rings',
    handNote: 'Freeze ring_size = len(q) BEFORE children jump into the pond!',
    paradox: 'How do you stop newly enqueued children from leaking into the current depth ring?',
    invariant:
      'Snapshot ring_size = len(queue) at the start of each level and pop exactly ring_size nodes.',
    studioHref: '/learn/memory',
    frames: [
      {
        stepLabel: 'Frame 1/3 · Freeze Ring 0 (size = 1)',
        dioramaCue: 'First pebble drops at root 3; ring 0 holds only [3].',
        watch: 'ring_size = len(q) = 1 → pop 3 → enqueue [9, 20]',
        note: 'Root 3 emits into ring 0 while children 9 and 20 queue up for ring 1.',
        activeLineByLang: { python: 3, go: 3, java: 3, typescript: 3 },
        board: {
          kind: 'tree',
          tree: [3, 9, 20, null, null, 15, 7],
          teams: ['team-1', 'team-3', 'team-3', 'team-0', 'team-0', 'team-0', 'team-0'],
          activeNode: 0,
          highlightChild: 1,
          queueItems: [9, 20],
          queueLabel: 'next ring →',
        },
      },
      {
        stepLabel: 'Frame 2/3 · Freeze Ring 1 (size = 2)',
        dioramaCue: 'Second ripple locks onto [9, 20]—15 & 7 wait outside.',
        watch: 'ring_size = len(q) = 2 → pop [9, 20] → enqueue [15, 7]',
        note: 'Because ring_size was frozen at 2, child 15 and 7 stay isolated in ring 2.',
        activeLineByLang: { python: 4, go: 4, java: 4, typescript: 4 },
        board: {
          kind: 'tree',
          tree: [3, 9, 20, null, null, 15, 7],
          teams: ['team-2', 'team-1', 'team-1', 'team-0', 'team-0', 'team-3', 'team-3'],
          activeNode: 2,
          highlightChild: 5,
          queueItems: [15, 7],
          queueLabel: 'next ring →',
        },
      },
      {
        stepLabel: 'Frame 3/3 · Freeze Ring 2 (size = 2)',
        dioramaCue: 'Outer ripple completes [[3], [9, 20], [15, 7]].',
        watch: 'ring_size = len(q) = 2 → pop [15, 7] → queue empty',
        note: 'Three clean concentric depth rings returned in O(V + E).',
        activeLineByLang: { python: 6, go: 6, java: 6, typescript: 6 },
        board: {
          kind: 'tree',
          tree: [3, 9, 20, null, null, 15, 7],
          teams: ['team-2', 'team-2', 'team-2', 'team-0', 'team-0', 'team-2', 'team-2'],
          activeNode: 6,
          highlightChild: null,
          queueItems: [],
          queueLabel: 'queue →',
        },
      },
    ],
    codeByLang: {
      python: {
        lines: [
          'def level_order(root: TreeNode | None) -> list[list[int]]:',
          '    q, levels = deque([root] if root else []), []',
          '    while q:',
          '        ring_size = len(q)',
          '        ring = [pop_and_push(q) for _ in range(ring_size)]',
          '        levels.append(ring)',
          '    return levels',
        ],
        invariantLineIdx: 3,
        blankBefore: ['while q:'],
        blankAfter: [
          '    for _ in range(ring_size):',
          '        node = q.popleft()',
          '        ring.append(node.val)',
        ],
        options: [
          {
            code: 'ring_size = len(q)',
            correct: true,
            feedback:
              'Locked — capturing len(q) freezes the current frontier before children enter.',
          },
          {
            code: 'while len(q) > 0:',
            correct: false,
            feedback: 'Bug caught — draining without a snapshot mixes every level together.',
          },
        ],
      },
      go: {
        lines: [
          'func levelOrder(root *TreeNode) [][]int {',
          '    q := []*TreeNode{root}',
          '    for len(q) > 0 {',
          '        ringSize := len(q)',
          '        for i := 0; i < ringSize; i++ {',
          '            // pop q[0] and append children',
          '        }',
        ],
        invariantLineIdx: 3,
        blankBefore: ['for len(q) > 0 {'],
        blankAfter: ['    for i := 0; i < ringSize; i++ {', '        node := q[0]; q = q[1:]'],
        options: [
          {
            code: 'ringSize := len(q)',
            correct: true,
            feedback: 'Locked — snapshotting len(q) preserves exact ripple boundaries.',
          },
          {
            code: 'for i := 0; i < len(q); i++ {',
            correct: false,
            feedback: 'Bug caught — len(q) grows mid-loop as children get appended.',
          },
        ],
      },
      java: {
        lines: [
          'List<List<Integer>> levelOrder(TreeNode root) {',
          '    Queue<TreeNode> q = new ArrayDeque<>(List.of(root));',
          '    while (!q.isEmpty()) {',
          '        int ringSize = q.size();',
          '        for (int i = 0; i < ringSize; i++) {',
          '            // poll and offer non-null children',
          '        }',
        ],
        invariantLineIdx: 3,
        blankBefore: ['while (!q.isEmpty()) {'],
        blankAfter: [
          '    for (int i = 0; i < ringSize; i++) {',
          '        TreeNode node = q.poll();',
        ],
        options: [
          {
            code: 'int ringSize = q.size();',
            correct: true,
            feedback: 'Locked — freezing q.size() separates depth levels cleanly.',
          },
          {
            code: 'for (int i = 0; i < q.size(); i++)',
            correct: false,
            feedback: 'Bug caught — evaluating q.size() on each iteration leaks next-level nodes.',
          },
        ],
      },
      typescript: {
        lines: [
          'function levelOrder(root: TreeNode | null): number[][] {',
          '  const q: TreeNode[] = root ? [root] : [];',
          '  while (q.length > 0) {',
          '    const ringSize = q.length;',
          '    for (let i = 0; i < ringSize; i++) {',
          '      // shift node and push children',
          '    }',
        ],
        invariantLineIdx: 3,
        blankBefore: ['while (q.length > 0) {'],
        blankAfter: ['  for (let i = 0; i < ringSize; i++) {', '    const node = q.shift()!;'],
        options: [
          {
            code: 'const ringSize = q.length;',
            correct: true,
            feedback:
              'Locked — snapshotting q.length stops children from entering the current ring.',
          },
          {
            code: 'for (let i = 0; i < q.length; i++)',
            correct: false,
            feedback: 'Bug caught — q.length mutates during the loop and collapses levels.',
          },
        ],
      },
    },
  },
  {
    id: 'two-pointers',
    tabLabel: 'Two Pointers',
    title: 'Two Sum II',
    complexity: 'O(n) time · O(1) space',
    roomName: 'Sorted Caliper Hall',
    districtLabel: 'Array Avenue',
    mediaKind: 'image',
    image: '/assets/landing/hero-two-pointers-hall.webp',
    imageAlt: 'Sorted Caliper Hall memory room with brass calipers on an ordered rack',
    handNote: 'Sorted rod: too big? slide R left. too small? slide L right.',
    paradox: 'How do you eliminate an entire row or column of pairs with a single comparison?',
    invariant:
      'In a sorted rack, sum > target proves R cannot pair with ANY L ≤ i (decrement R); sum < target eliminates L forever (increment L).',
    studioHref: '/learn/studio?item=two-sum-sorted',
    frames: [
      {
        stepLabel: 'Frame 1/3 · L=0, R=3 (1 + 12 = 13 > 9)',
        dioramaCue: 'Brass jaw sum 13 overshoots 9 → slide R inward.',
        watch: 'nums[0] + nums[3] = 13 > 9 → R -= 1',
        note: 'Even paired with the smallest value (1), 12 is too big. Discard index 3.',
        activeLineByLang: { python: 5, go: 5, java: 5, typescript: 5 },
        board: {
          kind: 'array',
          values: ['1', '3', '6', '12'],
          pointers: [
            { i: 0, label: 'L', tone: 'accent', place: 'below' },
            { i: 3, label: 'R (too big)', tone: 'bad', place: 'below' },
          ],
          tones: ['lo', '', '', 'bad'],
          windowRange: [0, 3],
        },
      },
      {
        stepLabel: 'Frame 2/3 · L=0, R=2 (1 + 6 = 7 < 9)',
        dioramaCue: 'Sum 7 undershoots 9 → slide L inward.',
        watch: 'nums[0] + nums[2] = 7 < 9 → L += 1',
        note: 'Even paired with the remaining max (6), 1 is too small. Discard index 0.',
        activeLineByLang: { python: 4, go: 4, java: 4, typescript: 4 },
        board: {
          kind: 'array',
          values: ['1', '3', '6', '12'],
          pointers: [
            { i: 0, label: 'L (too small)', tone: 'warn', place: 'below' },
            { i: 2, label: 'R', tone: 'accent', place: 'below' },
          ],
          tones: ['mid', '', 'hi', 'dead'],
          windowRange: [0, 2],
        },
      },
      {
        stepLabel: 'Frame 3/3 · L=1, R=2 (3 + 6 = 9 == 9)',
        dioramaCue: 'Caliper jaws lock cleanly at 9!',
        watch: 'nums[1] + nums[2] = 9 == target → return [1, 2]',
        note: 'Exact pair found in O(n) time and O(1) extra space.',
        activeLineByLang: { python: 3, go: 3, java: 3, typescript: 3 },
        board: {
          kind: 'array',
          values: ['1', '3', '6', '12'],
          pointers: [
            { i: 1, label: 'L (hit)', tone: 'good', place: 'below' },
            { i: 2, label: 'R (hit)', tone: 'good', place: 'below' },
          ],
          tones: ['dead', 'found', 'found', 'dead'],
          windowRange: [1, 2],
        },
      },
    ],
    codeByLang: {
      python: {
        lines: [
          'def pair_sorted(nums: list[int], target: int) -> list[int]:',
          '    left, right = 0, len(nums) - 1',
          '    while left < right:',
          '        s = nums[left] + nums[right]',
          '        if s == target: return [left, right]',
          '        if s < target: left += 1',
          '        else: right -= 1',
        ],
        invariantLineIdx: 5,
        blankBefore: [
          'while left < right:',
          '    s = nums[left] + nums[right]',
          '    if s == target: return [left, right]',
        ],
        blankAfter: ['    else: right -= 1'],
        options: [
          {
            code: 'if s < target: left += 1',
            correct: true,
            feedback:
              'Locked — advancing left monotonically increases the sum without skipping pairs.',
          },
          {
            code: 'if s < target: right -= 1',
            correct: false,
            feedback: 'Bug caught — shrinking right makes a small sum even smaller.',
          },
        ],
      },
      go: {
        lines: [
          'func pairSorted(nums []int, target int) []int {',
          '    l, r := 0, len(nums)-1',
          '    for l < r {',
          '        s := nums[l] + nums[r]',
          '        if s == target { return []int{l, r} }',
          '        if s < target { l++ }',
          '        else { r-- }',
        ],
        invariantLineIdx: 5,
        blankBefore: ['for l < r {', '    s := nums[l] + nums[r]'],
        blankAfter: ['    else { r-- }'],
        options: [
          {
            code: 'if s < target { l++ }',
            correct: true,
            feedback: 'Locked — moving l right raises the sum deterministically.',
          },
          {
            code: 'if s < target { r-- }',
            correct: false,
            feedback: 'Bug caught — decrementing r lowers the sum further.',
          },
        ],
      },
      java: {
        lines: [
          'int[] pairSorted(int[] nums, int target) {',
          '    int l = 0, r = nums.length - 1;',
          '    while (l < r) {',
          '        int s = nums[l] + nums[r];',
          '        if (s == target) return new int[]{l, r};',
          '        if (s < target) l++;',
          '        else r--;',
        ],
        invariantLineIdx: 5,
        blankBefore: ['while (l < r) {', '    int s = nums[l] + nums[r];'],
        blankAfter: ['    else r--;'],
        options: [
          {
            code: 'if (s < target) l++;',
            correct: true,
            feedback: 'Locked — incrementing l moves toward larger values.',
          },
          {
            code: 'if (s < target) r--;',
            correct: false,
            feedback: 'Bug caught — moving r inward shrinks the sum.',
          },
        ],
      },
      typescript: {
        lines: [
          'function pairSorted(nums: number[], target: number): number[] {',
          '  let l = 0, r = nums.length - 1;',
          '  while (l < r) {',
          '    const s = nums[l]! + nums[r]!;',
          '    if (s === target) return [l, r];',
          '    if (s < target) l++;',
          '    else r--;',
        ],
        invariantLineIdx: 5,
        blankBefore: ['while (l < r) {', '  const s = nums[l]! + nums[r]!;'],
        blankAfter: ['  else r--;'],
        options: [
          {
            code: 'if (s < target) l++;',
            correct: true,
            feedback: 'Locked — increasing l raises the pair sum monotonically.',
          },
          {
            code: 'if (s < target) r--;',
            correct: false,
            feedback: 'Bug caught — decreasing r pushes away from target.',
          },
        ],
      },
    },
  },
  {
    id: 'backtracking',
    tabLabel: 'Backtracking',
    title: 'Subsets DFS',
    complexity: 'O(n · 2ⁿ) time · O(n) stack',
    roomName: 'Decision Quest',
    districtLabel: 'Stack Tower',
    mediaKind: 'video',
    image: '/assets/landing/hero-backtracking-quest.webp',
    videoSrc: '/assets/landing/hero-backtracking-quest.mp4',
    videoClassName: 'scale-[1.18] object-[32%_36%]',
    imageAlt:
      'Backtracking decision quest memory room with branching doorways and clean state undo',
    handNote: 'Pick up a stone on entry, return it to the pedestal on exit!',
    paradox: 'Why do sibling branches corrupt each other when sharing one mutable path list?',
    invariant:
      'Every append(choice) before recursion MUST pair symmetrically with pop() on return—leaving parent state untouched.',
    studioHref: '/learn/dojo',
    frames: [
      {
        stepLabel: 'Frame 1/3 · Choose 1 → Descend',
        dioramaCue: 'Step through left doorway carrying [1].',
        watch: 'path.append(1) → dfs(1) exploring [1, ?]',
        note: 'Mutable path grows to [1] as we descend the choose branch.',
        activeLineByLang: { python: 3, go: 3, java: 3, typescript: 3 },
        board: {
          kind: 'tree',
          tree: ['[ ]', '[1]', '[ ]', '[1,2]', '[1]', '[2]', '[ ]'],
          teams: ['team-2', 'team-1', 'team-0', 'team-0', 'team-0', 'team-0', 'team-0'],
          activeNode: 1,
          highlightChild: 1,
          queueItems: [1],
          queueLabel: 'path stack →',
        },
      },
      {
        stepLabel: 'Frame 2/3 · Choose 2 → Record Leaf',
        dioramaCue: 'Snapshot [1, 2] before turning back.',
        watch: 'path = [1, 2] → out.append(path[:])',
        note: 'Leaf copies a snapshot of path so later pop() calls never erase it.',
        activeLineByLang: { python: 2, go: 2, java: 2, typescript: 2 },
        board: {
          kind: 'tree',
          tree: ['[ ]', '[1]', '[ ]', '[1,2]', '[1]', '[2]', '[ ]'],
          teams: ['team-2', 'team-2', 'team-0', 'team-2', 'team-0', 'team-0', 'team-0'],
          activeNode: 3,
          highlightChild: 3,
          queueItems: [1, 2],
          queueLabel: 'path stack →',
        },
      },
      {
        stepLabel: 'Frame 3/3 · Undo (pop) → Explore [2]',
        dioramaCue: 'Return stones to pedestal so sibling branch sees [ ].',
        watch: 'path.pop() restores parent → skip 1, choose 2 → [2]',
        note: 'Symmetric pop() preserves O(n) space and zero cross-branch leakage.',
        activeLineByLang: { python: 5, go: 5, java: 5, typescript: 5 },
        board: {
          kind: 'tree',
          tree: ['[ ]', '[1]', '[ ]', '[1,2]', '[1]', '[2]', '[ ]'],
          teams: ['team-2', 'team-3', 'team-1', 'team-2', 'team-0', 'team-1', 'team-0'],
          activeNode: 5,
          highlightChild: 5,
          queueItems: [2],
          queueLabel: 'path stack →',
        },
      },
    ],
    codeByLang: {
      python: {
        lines: [
          'def dfs(i: int) -> None:',
          '    if i == len(nums):',
          '        out.append(path[:]); return',
          '    path.append(nums[i])',
          '    dfs(i + 1)',
          '    path.pop()',
          '    dfs(i + 1)',
        ],
        invariantLineIdx: 5,
        blankBefore: ['    path.append(nums[i])', '    dfs(i + 1)'],
        blankAfter: ['    dfs(i + 1)'],
        options: [
          {
            code: 'path.pop()',
            correct: true,
            feedback:
              'Locked — symmetric pop() restores exact parent invariant for sibling branches.',
          },
          {
            code: 'path.clear()',
            correct: false,
            feedback: 'Bug caught — clear() erases ancestor choices higher on the call stack.',
          },
        ],
      },
      go: {
        lines: [
          'func dfs(i int) {',
          '    if i == len(nums) { out = append(out, slices.Clone(path)); return }',
          '    path = append(path, nums[i])',
          '    dfs(i + 1)',
          '    path = path[:len(path)-1]',
          '    dfs(i + 1)',
          '}',
        ],
        invariantLineIdx: 4,
        blankBefore: ['path = append(path, nums[i])', 'dfs(i + 1)'],
        blankAfter: ['dfs(i + 1)'],
        options: [
          {
            code: 'path = path[:len(path)-1]',
            correct: true,
            feedback: 'Locked — popping only the last element keeps ancestor state intact.',
          },
          {
            code: 'path = nil',
            correct: false,
            feedback: 'Bug caught — resetting to nil wipes earlier recursion frames.',
          },
        ],
      },
      java: {
        lines: [
          'void dfs(int i) {',
          '    if (i == nums.length) { out.add(new ArrayList<>(path)); return; }',
          '    path.add(nums[i]);',
          '    dfs(i + 1);',
          '    path.remove(path.size() - 1);',
          '    dfs(i + 1);',
          '}',
        ],
        invariantLineIdx: 4,
        blankBefore: ['path.add(nums[i]);', 'dfs(i + 1);'],
        blankAfter: ['dfs(i + 1);'],
        options: [
          {
            code: 'path.remove(path.size() - 1);',
            correct: true,
            feedback: 'Locked — removing the tail choice uncorrupts the skip branch.',
          },
          {
            code: 'path.clear();',
            correct: false,
            feedback: 'Bug caught — clear() destroys parent frame choices.',
          },
        ],
      },
      typescript: {
        lines: [
          'function dfs(i: number): void {',
          '  if (i === nums.length) { out.push([...path]); return; }',
          '  path.push(nums[i]!);',
          '  dfs(i + 1);',
          '  path.pop();',
          '  dfs(i + 1);',
          '}',
        ],
        invariantLineIdx: 4,
        blankBefore: ['path.push(nums[i]!);', 'dfs(i + 1);'],
        blankAfter: ['dfs(i + 1);'],
        options: [
          {
            code: 'path.pop();',
            correct: true,
            feedback: 'Locked — symmetric pop() restores exact parent invariant in O(n) stack.',
          },
          {
            code: 'path.length = 0;',
            correct: false,
            feedback: 'Bug caught — zeroing length erases active ancestor choices.',
          },
        ],
      },
    },
  },
];
