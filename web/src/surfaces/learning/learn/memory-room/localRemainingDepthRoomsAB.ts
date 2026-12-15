import type { DepthRoom } from './localAuthorBeastDepthRooms';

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

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> &
  Readonly<{ stages: readonly [Stage, Stage, Stage] }>;

function build(seed: Seed): DepthRoom {
  const { stages, ...room } = seed;
  return {
    ...room,
    facts: stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: stages.map(({ id, label, value, code, x, y }) => ({
      id,
      label,
      x,
      y,
      detail: value,
      characterId: room.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
  };
}

export const remainingDepthRoomsAB: Readonly<Record<string, DepthRoom>> = {
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': build({
    roomId: 'sorting-equal-sum-dice-depth-v3-2026-10-27',
    canonicalName: 'Equal Sum Arrays With Minimum Operations',
    domain: 'Sorting · largest available die gain first',
    imagePath: '/assets/memory-scene-previews/sorting-equal-sum-dice-depth-v7-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness delights in the five-point die gain before taking a one-point final gain; three changes balance both trays at 21.',
    performer: 'ness',
    mode: 'check feasibility then spend the largest available gains',
    action:
      'Ness visibly chooses a large gain-5 brass token over a small gain-1 token, then balances the scale in three changes.',
    stages: [
      {
        id: 'dice',
        slot: 'data',
        label: 'Read both original trays and the gap',
        value: 'Left dice [1,2,3,4,5,6] sum to 21; right dice [1,1,2,2,2,2] sum to 10.',
        detail:
          'Full verified input: nums1=[1,2,3,4,5,6], nums2=[1,1,2,2,2,2]. Target minimum: 3 operations. Feasibility fails when one length exceeds six times the other.',
        code: 'if len(nums1) > len(nums2)*6 || len(nums2) > len(nums1)*6 { return -1 }; sum1, sum2 := 0, 0; for _, x := range nums1 { sum1 += x }; for _, x := range nums2 { sum2 += x }',
        x: 49,
        y: 49,
      },
      {
        id: 'gains',
        slot: 'anchor',
        label: 'Rank each die by possible improvement',
        value: 'The lighter tray offers two 1→6 gains of 5 and four 2→6 gains of 4; the gap is 11.',
        detail:
          'A die on the low-sum side can gain 6-value; a die on the high-sum side can lose value-1. Consume maximum available gains first.',
        code: 'if sum1 > sum2 { nums1, nums2 = nums2, nums1; sum1, sum2 = sum2, sum1 }; diff := sum2 - sum1; if diff == 0 { return 0 }; var contrib [6]int; for _, x := range nums1 { contrib[6-x]++ }; for _, x := range nums2 { contrib[x-1]++ }; ops := 0',
        x: 73,
        y: 39,
      },
      {
        id: 'balance',
        slot: 'turn',
        label: 'Close the gap in three changes',
        value:
          'Two 1→6 changes add 10; a 2→3 change adds the last 1. The right tray becomes [6,6,3,2,2,2], sum 21.',
        detail:
          'Return 3. The last chosen die need not use its full possible gain because any value from 1 to 6 is allowed.',
        code: 'for c := 5; c >= 1 && diff > 0; c-- { take := contrib[c]; need := (diff + c - 1) / c; if take > need { take = need }; ops += take; diff -= take*c }; if diff > 0 { return -1 }; return ops',
        x: 74,
        y: 83,
      },
    ],
    probe: {
      room: 'the High-Stakes Trading Floor brass balance with two six-die trays and a velvet result drawer',
      who: 'canonical Ness raising three low-side die tiles',
      impossible:
        'A large eleven-point weight gap disappears with only three touched dice while Ness grins at the much larger first gain.',
      means:
        'Check achievable sum ranges, then choose the dice with largest possible gains until the gap closes.',
    },
  }),
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': build({
    roomId: 'sorting-unique-frequencies-depth-v4-2026-10-28',
    canonicalName: 'Minimum Deletions to Make Character Frequencies Unique',
    domain: 'Sorting · descending counts and collision decrement',
    imagePath:
      '/assets/memory-scene-previews/sorting-unique-frequencies-buffer-v7-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness discards one B and one C bead, leaving three distinct letter-bin heights.',
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'input string letter counting',
        action: 'Small Buffer holds an a tile beside the intact Before and After letter-bead rows.',
      },
    ],
    mode: 'reduce repeated frequencies to unused smaller counts',
    action: 'Ness places one B bead and one C bead in the discard cup.',
    stages: [
      {
        id: 'beads',
        slot: 'data',
        label: 'Count each letter bin',
        value: 'The input string aaabbbcc fills A=3, B=3, C=2 bead bins.',
        detail: 'Full verified input: s="aaabbbcc". Target minimum deletions: 2.',
        code: "var freq [26]int; for i := 0; i < len(s); i++ { freq[s[i]-'a']++ }; sort.Ints(freq[:])",
        x: 33,
        y: 54,
      },
      {
        id: 'collision',
        slot: 'anchor',
        label: 'Step down occupied heights',
        value: 'Keep A at 3, lower B from 3 to 2, then lower C from 2 to 1.',
        detail:
          'A remaining positive count may be used only once; each downward step deletes one character. Zero is allowed for a fully removed letter.',
        code: 'dels := 0; used := make(map[int]bool); for i := 25; i >= 0; i-- { for freq[i] > 0 && used[freq[i]] { freq[i]--; dels++ }; if freq[i] > 0 { used[freq[i]] = true } }',
        x: 62,
        y: 48,
      },
      {
        id: 'unique',
        slot: 'turn',
        label: 'Check final distinct bin heights',
        value: 'The after row contains A=3, B=2, C=1; the discard counter reads 2.',
        detail:
          'Return 2. Deleting only one bead would still leave two bins with the same frequency.',
        code: 'return dels',
        x: 51,
        y: 83,
      },
    ],
    probe: {
      room: 'the High-Stakes Trading Floor letter-bead jars and a small brass discard counter',
      who: 'canonical Ness plucking colliding counts from the B and C jars',
      impossible:
        'Two bins begin tied at three and another begins at two, yet only two bead removals make every remaining height unique.',
      means:
        'Sort frequencies high to low, keep each at the highest unused count, and count the decrements.',
    },
  }),
  'prep-sorting-sort-integers-by-the-power-value': build({
    roomId: 'sorting-collatz-power-depth-v3-2026-10-27',
    canonicalName: 'Sort Integers by the Power Value',
    domain: 'Sorting · memoized Collatz steps and value tie break',
    imagePath: '/assets/memory-scene-previews/sorting-collatz-power-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness places 13 into the second sorted ticket slot after two equal nine-step Collatz journeys.',
    performer: 'ness',
    mode: 'memoize power, sort by power then number',
    action: 'Ness lowers the 13 ticket into the k=2 slot.',
    stages: [
      {
        id: 'range',
        slot: 'data',
        label: 'Read the full range and rank',
        value: 'The ticket range is 12,13,14,15, and the requested 1-based position is k=2.',
        detail: 'Full verified input: lo=12, hi=15, k=2. Target: 13.',
        code: 'memo := map[int]int{}; var power func(n int) int; power = func(n int) int { if n == 1 { return 0 }; if v, ok := memo[n]; ok { return v }',
        x: 49,
        y: 60,
      },
      {
        id: 'power',
        slot: 'anchor',
        label: 'Sort by Collatz steps, then value',
        value: '12 and 13 each take 9 steps to reach 1; 14 and 15 each take 17.',
        detail:
          'For an even x use x/2; for an odd x use 3x+1. Cache repeated paths, then break equal-power ties by smaller integer.',
        code: 'var res int; if n%2 == 0 { res = 1 + power(n/2) } else { res = 1 + power(3*n+1) }; memo[n] = res; return res }',
        x: 64,
        y: 51,
      },
      {
        id: 'second',
        slot: 'turn',
        label: 'Take the second sorted ticket',
        value: 'The sorted rack is 12,13,14,15; its second ticket is 13.',
        detail:
          'Because k is 1-based, return values[k-1]=13; the tie between 12 and 13 is broken numerically.',
        code: 'nums := make([]int, hi-lo+1); for i := lo; i <= hi; i++ { nums[i-lo] = i }; sort.Slice(nums, func(i, j int) bool { pi, pj := power(nums[i]), power(nums[j]); if pi == pj { return nums[i] < nums[j] }; return pi < pj }); return nums[k-1]',
        x: 56,
        y: 80,
      },
    ],
    probe: {
      room: 'the High-Stakes Trading Floor Collatz gear sorter with four velvet ticket slots',
      who: 'canonical child detective Ness with brown wavy hair, black coat and gold badge, placing a nine-step ticket into second place with a memoization-sized head',
      impossible:
        '12 and 13 need the same number of transformations, yet the rack still has a definite order.',
      means:
        'Compute powers with memoization, sort by (power, number), then choose the 1-based kth item.',
    },
  }),
  'prep-sorting-the-number-of-weak-characters-in-the-game': build({
    roomId: 'sorting-weak-characters-depth-v4-2026-10-28',
    canonicalName: 'The Number of Weak Characters in the Game',
    domain: 'Sorting · attack descending, defense ascending on ties, maximum sweep',
    imagePath:
      '/assets/memory-scene-previews/sorting-weak-characters-depth-v6-height-lineup-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness stamps the one candidate whose attack and defense are both strictly beaten.',
    performer: 'ness',
    mode: 'sort attack descending and compare defense against stronger attacks',
    action: 'Ness presses a WEAK seal onto candidate C after comparing B and C.',
    stages: [
      {
        id: 'cards',
        slot: 'data',
        label: 'Read both stats on every card',
        value: 'A=(attack 1, defense 5), B=(10,4), and C=(4,3).',
        detail:
          'Full verified input: properties=[[1,5],[10,4],[4,3]]. Target weak-character count: 1.',
        code: 'sort.Slice(properties, func(i, j int) bool { if properties[i][0] == properties[j][0] { return properties[i][1] < properties[j][1] }; return properties[i][0] > properties[j][0] })',
        x: 48,
        y: 64,
      },
      {
        id: 'compare',
        slot: 'anchor',
        label: 'Sweep stronger attacks first',
        value:
          'After sorting, B=(10,4) precedes C=(4,3) and A=(1,5). B beats C in both stats, but not A in defense.',
        detail:
          'Track the largest defense seen among already processed higher attacks. For tied attacks, ascending defense prevents a false weak classification.',
        code: 'maxDef, cnt := 0, 0; for _, p := range properties { if p[1] < maxDef { cnt++ } else { maxDef = p[1] } }',
        x: 51,
        y: 60,
      },
      {
        id: 'seal',
        slot: 'turn',
        label: 'Count only strict two-stat domination',
        value: 'Only C carries the WEAK seal; the brass counter reads 1.',
        detail: 'Return 1 for [(1,5),(10,4),(4,3)]; A is protected by its defense of 5.',
        code: 'return cnt',
        x: 88,
        y: 51,
      },
    ],
    probe: {
      room: 'the High-Stakes Trading Floor attack and defense evaluation counter with three candidate cards',
      who: 'canonical Ness stamping only the strictly dominated profile',
      impossible:
        'Low-attack A remains safe while higher-attack C is weak, because defense matters independently.',
      means:
        'Sort attack descending with safe defense tie order, then compare each defense to the maximum from stronger attacks.',
    },
  }),
};
