import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { depthRoomAsset } from './depthRoomAsset';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  x: number;
  y: number;
}>;

type Seed = Readonly<{
  itemIds: readonly string[];
  method: string;
  approachId: string;
  room: Omit<DepthRoom, 'facts' | 'hotspots'>;
  stages: readonly [Stage, Stage, Stage];
}>;

const seeds: readonly Seed[] = [
  {
    itemIds: ['prep-arrays-two-sum'],
    method: 'Brute-force pairs',
    approachId: 'brute-force-pairs',
    room: {
      roomId: 'two-sum-brute-force-second-solution-v1-2026-11-08',
      canonicalName: 'Two Sum',
      imagePath: '/assets/memory-scene-previews/two-sum-brute-force-second-solution-v1.png',
      imageWidth: 1672,
      imageHeight: 941,
      plateApproved: true,
      turn: 'Quest checks one later partner at a time until the clamps join 2 and 7 for target 9.',
      performer: 'prof-quest',
      mode: 'nested pair scan',
      action: 'Quest fixes the left clamp on index 1 and slides the right clamp to index 3.',
      probe: {
        room: 'the timber Two Sum hall with a closed cabinet and two clamps on an unsorted rail',
        who: 'Quest testing the separated 2 and 7 parcels',
        impossible:
          'Two nonadjacent parcels meet at one sum gauge without moving their rail positions.',
        means: 'Fix each left index and scan only later right indices, returning [1,3] when 2+7=9.',
      },
    },
    stages: [
      {
        id: 'outer',
        slot: 'data',
        label: 'Fix a left index',
        value: 'The original rail is [11,2,15,7]; the outer clamp fixes index 1 on 2.',
        detail: 'Each left position gets its own later-partner scan.',
        code: 'for left := 0; left < len(nums); left++ {',
        x: 23,
        y: 70,
      },
      {
        id: 'inner',
        slot: 'anchor',
        label: 'Scan later indices',
        value: 'The right clamp reaches index 3 on 7 after testing only positions after index 1.',
        detail: 'Starting at left+1 avoids pairing a value with itself or repeating a pair.',
        code: 'for right := left + 1; right < len(nums); right++ {',
        x: 54,
        y: 54,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Return the matching pair',
        value: 'The gauge reads 2+7=9 and the result slip reads [1,3].',
        detail: 'This direct search uses constant auxiliary space and quadratic worst-case time.',
        code: 'if nums[left]+nums[right] == target { return []int{left, right} }',
        x: 74,
        y: 50,
      },
    ],
  },
  {
    itemIds: ['frequency-counts-core', 'prep-hash-maps-get-all-element-counts'],
    method: 'Sorted run lengths',
    approachId: 'sorted-run-length-counts',
    room: {
      roomId: 'frequency-table-sorted-run-second-solution-v1-2026-11-08',
      canonicalName: 'Build a Frequency Table',
      imagePath: '/assets/memory-scene-previews/frequency-table-sorted-run-second-solution-v1.png',
      imageWidth: 1670,
      imageHeight: 942,
      plateApproved: true,
      turn: 'Quest measures the 1, 2, and 3 runs on a sorted copy, then writes their lengths into the return map.',
      performer: 'prof-quest',
      mode: 'sorted-copy run-length counting',
      action: 'Quest closes a brass caliper around the three adjacent 1 tiles on the copied rail.',
      probe: {
        room: 'the timber counting hall with an untouched input rail and a sorted copy',
        who: 'Quest measuring equal runs with a caliper',
        impossible:
          'Scattered inputs become three exact groups on a second rail while the original stays in place.',
        means: 'Sort a copy, measure each equal run, and return a map of value to run length.',
      },
    },
    stages: [
      {
        id: 'copy',
        slot: 'data',
        label: 'Sort a copy',
        value: 'Original [2,1,3,1,2,1] stays intact; copied rail becomes [1,1,1,2,2,3].',
        detail: 'Copying preserves the caller’s input order.',
        code: 'ordered := append([]int(nil), a...); sort.Ints(ordered)',
        x: 22,
        y: 72,
      },
      {
        id: 'runs',
        slot: 'anchor',
        label: 'Measure each equal run',
        value: 'The caliper finds run lengths 3, 2, and 1.',
        detail: 'For each run, end-start is the count of its value.',
        code: 'for start := 0; start < len(ordered); { end := start+1; for end < len(ordered) && ordered[end] == ordered[start] { end++ }',
        x: 51,
        y: 49,
      },
      {
        id: 'map',
        slot: 'turn',
        label: 'Write the return map',
        value: 'The output cabinet reads {1:3,2:2,3:1}.',
        detail: 'The required result is still a map; the counting work uses the sorted array.',
        code: 'counts[ordered[start]] = end-start; start=end; return counts',
        x: 78,
        y: 52,
      },
    ],
  },
  {
    itemIds: ['prep-hash-maps-find-top-k-frequent-elements'],
    method: 'Bounded min-heap by frequency',
    approachId: 'bounded-min-heap-by-frequency',
    room: {
      roomId: 'top-k-frequent-min-heap-second-solution-v1-2026-11-08',
      canonicalName: 'Find Top K Frequent Elements',
      imagePath: '/assets/memory-scene-previews/top-k-frequent-min-heap-second-solution-v1.png',
      imageWidth: 1672,
      imageHeight: 941,
      plateApproved: true,
      turn: 'Dex keeps the two strongest count pouches in a min-heap and lets the weaker 3×1 fall away.',
      performer: 'dex',
      supportingCharacters: [
        {
          id: 'prof-quest',
          role: 'witness',
          mode: 'shared frequency cabinet',
          action: 'Quest checks the three frequency pouches through his lens.',
        },
      ],
      mode: 'frequency map and bounded min-heap',
      action:
        'Dex exposes the weakest surviving heap root while the 3×1 candidate drops into the reject chute.',
      probe: {
        room: 'the timber counting hall with the shared cabinet and a capacity-two heap cradle',
        who: 'Dex selecting the top two values while Quest witnesses the counts',
        impossible:
          'The smaller retained count sits at the heap root to protect the largest counts.',
        means:
          'Count first, keep at most k strongest candidates in a min-heap, then order the survivors.',
      },
    },
    stages: [
      {
        id: 'count',
        slot: 'data',
        label: 'Reuse the frequency table',
        value: 'Six input tiles give 1→3, 2→2, and 3→1.',
        detail: 'Offer one value-count item per distinct value.',
        code: 'for _, value := range nums { frequencies[value]++ }',
        x: 26,
        y: 73,
      },
      {
        id: 'heap',
        slot: 'anchor',
        label: 'Keep only two candidates',
        value: 'The capacity-two heap retains 1×3 and 2×2; 3×1 falls into the chute.',
        detail:
          'The root is the least preferred survivor and can be removed when capacity is exceeded.',
        code: 'heap.Push(&pq, item); if pq.Len() > k { heap.Pop(&pq) }',
        x: 56,
        y: 45,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Order the survivors',
        value: 'The output tray reads [1,2] in descending frequency.',
        detail: 'The heap selects; the final sort fixes return order.',
        code: 'sort.Slice(selected, func(i, j int) bool { return selected[i].count > selected[j].count }); return result',
        x: 79,
        y: 69,
      },
    ],
  },
  {
    itemIds: ['subarray-sum-k-core', 'prep-prefix-sum-subarray-sum-equals-k'],
    method: 'Prefix-pair scan',
    approachId: 'prefix-pair-scan',
    room: {
      roomId: 'subarray-sum-prefix-pair-second-solution-v1-2026-11-08',
      canonicalName: 'Subarray Sum Equals K',
      imagePath: '/assets/memory-scene-previews/subarray-sum-prefix-pair-second-solution-v1.png',
      imageWidth: 1672,
      imageHeight: 941,
      plateApproved: true,
      turn: 'Tya compares every later prefix boundary with a fixed earlier boundary and counts two overlapping spans.',
      performer: 'tya',
      supportingCharacters: [
        {
          id: 'prof-quest',
          role: 'witness',
          mode: 'closed shared cabinet',
          action: 'Quest watches the two boundary calipers beside the unused cabinet.',
        },
      ],
      mode: 'prefix array and nested boundary-pair scan',
      action: 'Tya slides a caliper to prefix boundary 3 while its other end stays at boundary 1.',
      probe: {
        room: 'the amber hall with three grocery bags, four prefix plaques, and two boundary calipers',
        who: 'Tya measuring overlapping spans while Quest watches',
        impossible: 'Two valid handles share the middle bag yet each adds one tally bead.',
        means:
          'For every left boundary, test later right boundaries and count prefix[right]-prefix[left]=k.',
      },
    },
    stages: [
      {
        id: 'prefix',
        slot: 'data',
        label: 'Build prefix totals',
        value: 'Bags [1,1,1] create boundary totals [0,1,2,3].',
        detail: 'A contiguous span is the difference between two prefix boundaries.',
        code: 'prefix := make([]int, len(nums)+1); for i, value := range nums { prefix[i+1] = prefix[i]+value }',
        x: 22,
        y: 71,
      },
      {
        id: 'pairs',
        slot: 'anchor',
        label: 'Scan later boundaries',
        value: 'Calipers join (0,2) and (1,3), each leaving a difference of 2.',
        detail: 'The inner boundary begins at left+1 to exclude empty spans.',
        code: 'for left := 0; left < len(nums); left++ { for right := left+1; right <= len(nums); right++ {',
        x: 55,
        y: 47,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Count both spans',
        value: 'The two-bead tally covers input spans 0..1 and 1..2.',
        detail: 'Overlapping subarrays count separately; return 2.',
        code: 'if prefix[right]-prefix[left] == k { count++ }; return count',
        x: 78,
        y: 58,
      },
    ],
  },
  {
    itemIds: ['prep-trees-path-sum-to-k'],
    method: 'All downward path recursion',
    approachId: 'all-downward-path-recursion',
    room: {
      roomId: 'path-sum-all-downward-recursion-second-solution-v1-2026-11-08',
      canonicalName: 'Path Sum to K',
      imagePath:
        '/assets/memory-scene-previews/path-sum-all-downward-recursion-second-solution-v1.png',
      imageWidth: 1672,
      imageHeight: 941,
      plateApproved: true,
      turn: 'Badger starts a fresh target-eight countdown at each tree node and finds two lower-branch paths.',
      performer: 'badger',
      supportingCharacters: [
        {
          id: 'prof-quest',
          role: 'witness',
          mode: 'downward path recursion',
          action: 'Quest watches the two start lanterns from the landing.',
        },
      ],
      mode: 'recursive start-at-every-node path count',
      action: 'Badger launches a target-eight rope from node 5 toward its child 3.',
      probe: {
        room: 'the mahogany six-node tree stairwell with start lanterns and downward ropes',
        who: 'Badger restarting countdowns at nodes while Quest watches',
        impossible:
          'Neither successful path begins at the root, yet a traversal from the root finds both.',
        means:
          'Count paths starting here, then recursively restart at each child; stay on downward edges.',
      },
    },
    stages: [
      {
        id: 'starts',
        slot: 'data',
        label: 'Try every start node',
        value: 'The tree [10,5,-3,3,2,null,11] has target 8; the root start fails.',
        detail: 'A path may begin below the root.',
        code: 'return countStartingAt(root, k) + pathSumToK(root.Left, k) + pathSumToK(root.Right, k)',
        x: 36,
        y: 28,
      },
      {
        id: 'countdown',
        slot: 'anchor',
        label: 'Descend with a countdown',
        value: 'Start 5 leaves 3; child 3 reaches zero. Start -3 leaves 11; child 11 reaches zero.',
        detail: 'Only parent-to-child edges extend a candidate path.',
        code: 'next := remaining-node.Val; count += countStartingAt(node.Left, next)+countStartingAt(node.Right, next)',
        x: 53,
        y: 52,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Return two downward paths',
        value: 'The tally counts 5→3 and -3→11, exactly two paths.',
        detail: 'A new recursive start at each node replaces the ancestor-prefix map.',
        code: 'if node.Val == remaining { count++ }; return count',
        x: 77,
        y: 62,
      },
    ],
  },
  {
    itemIds: ['prep-prefix-sum-continuous-subarray-sum'],
    method: 'Eligible remainder set',
    approachId: 'eligible-remainder-set',
    room: {
      roomId: 'continuous-subarray-sum-eligible-set-second-solution-v1-2026-11-08',
      canonicalName: 'Continuous Subarray Sum',
      imagePath:
        '/assets/memory-scene-previews/continuous-subarray-sum-eligible-set-second-solution-v1.png',
      imageWidth: 1672,
      imageHeight: 941,
      plateApproved: true,
      turn: 'Dex admits only old enough prefix remainders to a set, then matches the two-sack span [2,4].',
      performer: 'dex',
      supportingCharacters: [
        {
          id: 'prof-quest',
          role: 'witness',
          mode: 'eligible remainder set',
          action: 'Quest looks through the lens at the two-sack true ribbon.',
        },
      ],
      mode: 'prefix-remainder array and delayed eligible set',
      action:
        'Dex holds current remainder 5 beside a value-only set tray as the two-position gate closes.',
      probe: {
        room: 'the amber hall with five grocery sacks, a modulo wheel, a prefix strip, and an eligible set tray',
        who: 'Dex testing the delayed remainder while Quest watches',
        impossible:
          'A set with no indices still proves the matching remainder is at least two positions old.',
        means:
          'Build prefix remainders, admit only prefix[end-2] and older, then test prefix[end] for membership.',
      },
    },
    stages: [
      {
        id: 'prefix',
        slot: 'data',
        label: 'Build the remainder strip',
        value: 'Sacks [23,2,4,6,7] with k=6 produce prefix remainders [0,5,1,5,5,0].',
        detail: 'The complete strip records a remainder at every input boundary.',
        code: 'prefix := make([]int, len(nums)+1); for i, value := range nums { sum += value; prefix[i+1] = sum % k }',
        x: 24,
        y: 76,
      },
      {
        id: 'eligible',
        slot: 'anchor',
        label: 'Admit only old boundaries',
        value: 'At end boundary 3, boundary 1’s remainder 5 enters the set beside 0.',
        detail: 'The two-position delay enforces the minimum subarray length.',
        code: 'for end := 2; end <= len(nums); end++ { eligible[prefix[end-2]] = true',
        x: 53,
        y: 48,
      },
      {
        id: 'answer',
        slot: 'turn',
        label: 'Match the current remainder',
        value: 'Prefix[3]=5 matches the eligible 5; the ribbon encloses [2,4] and returns true.',
        detail: 'Equal remainders enclose a sum divisible by six.',
        code: 'if eligible[prefix[end]] { return true }; return false',
        x: 78,
        y: 69,
      },
    ],
  },
];

export function twoSumFamilySecondSolutionItemIds(): readonly string[] {
  return seeds.flatMap((seed) => seed.itemIds);
}

function seedFor(itemId: string): Seed | undefined {
  return seeds.find((seed) => seed.itemIds.includes(itemId));
}

export function localTwoSumFamilySecondSolutionDepthRoom(itemId: string): DepthRoom | null {
  const seed = seedFor(itemId);
  if (!seed) return null;
  return {
    ...seed.room,
    facts: seed.stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: seed.stages.map(({ id, label, value, code, x, y }) => ({
      id,
      label,
      x,
      y,
      detail: value,
      characterId: seed.room.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
  };
}

export function localTwoSumFamilySecondSolutionRoom(
  itemId: string,
  label: string,
): ProblemMemoryRoom | null {
  const seed = seedFor(itemId);
  if (!seed) return null;
  const asset = depthRoomAsset(seed.room.imagePath);
  return {
    id: seed.room.roomId,
    kind: 'problem',
    sceneId: 'problem',
    name: label || seed.room.canonicalName || itemId,
    variant: `2nd Solution · ${seed.method}`,
    approachId: seed.approachId,
    authoredScene: true,
    blurb: seed.room.turn,
    imageLogicalPath: asset.logicalPath,
    imageAssetKey: asset.assetKey,
    imageWidth: seed.room.imageWidth ?? null,
    imageHeight: seed.room.imageHeight ?? null,
    imageUrl: asset.imageUrl,
    gifUrl: null,
    videoUrl: null,
  };
}
