import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { MemoryRoomCharacterId } from '@/lib/memory/memoryRoomCharacters';
import { catalogEntry, requireCatalogAssetUrl } from '@linearbits/shared/assets/catalog';
import { publishedFamilyMemoryRoomVariants } from './publishedFamilyMemoryRoomVariants';
import { graphWorkshopMemoryRoomVariants } from './graphWorkshopMemoryRoomVariants';
import { twoPointerMemoryRoomVariants } from './twoPointerMemoryRoomVariants';

type CausalInference = Readonly<{
  visual_paradox: string;
  constraint_question: string;
  invariant_rule: string;
  code_mapping: string;
  counterfactual: { scenario: string; consequence: string };
}>;

export type SceneBookMemoryRoomVariant = Readonly<{
  id: string;
  title: string;
  imageName: string;
  catalogLogicalPath?: string;
  imageUrl?: string;
  itemIds: readonly string[];
  imageWidth?: number;
  imageHeight?: number;
  overlay?: false;
  cue: string;
  input?: readonly number[];
  apparatusLabel?: { text: string; x: number; y: number };
  cornerLabel?: string;
  isMain?: true;
  source: string;
  visible_motion: string;
  anchor: readonly [number, number];
  sourceAnchor?: readonly [number, number];
  ruleAnchor?: readonly [number, number];
  temporal_mode: 'three-zone-depth' | 'kinetic-vector';
  style_mode: 'hybrid-lore' | 'grounded-physical';
  sensory_tells: readonly [string, string];
  event_effects: readonly [];
  causal_inference: CausalInference;
  performer: MemoryRoomCharacterId;
  room: string;
  palace_wing: string;
  friction_model: string;
  asset_version: 'v1' | 'v2' | 'v3';
  publication_state: 'test' | 'published';
  codeLanguage?: 'go' | 'java';
  approachId?: string;
  method: string;
  time: string;
  space: string;
}>;

type VariantSeed = Omit<
  SceneBookMemoryRoomVariant,
  | 'id'
  | 'itemIds'
  | 'performer'
  | 'room'
  | 'palace_wing'
  | 'friction_model'
  | 'asset_version'
  | 'publication_state'
  | 'method'
  | 'time'
  | 'space'
  | 'style_mode'
  | 'sensory_tells'
  | 'event_effects'
  | 'codeLanguage'
  | 'apparatusLabel'
  | 'cornerLabel'
>;

const groups: readonly Readonly<{
  itemIds: readonly string[];
  performer: MemoryRoomCharacterId;
  room: string;
  palace_wing: string;
  friction_model: string;
  sensory_tells: readonly [string, string];
  method: string;
  time: string;
  space: string;
  asset_version?: 'v1' | 'v2' | 'v3';
  codeLanguage?: 'go' | 'java';
  style_mode?: 'hybrid-lore' | 'grounded-physical';
  apparatusLabel?: { text: string; x: number; y: number };
  cornerLabel?: string;
  publication_state?: 'test' | 'published';
  variants: readonly VariantSeed[];
}>[] = [
  {
    itemIds: ['frequency-counts-core', 'prep-hash-maps-get-all-element-counts'],
    performer: 'prof-quest',
    room: 'the warm timber hall with one brass key cabinet',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One tile passes the lens once; each distinct value occupies one brass key hook.',
    sensory_tells: ['soft lantern light on carved cedar', 'worn brass tally beads on the hooks'],
    method: 'single-pass hash-map counting',
    time: 'O(n)',
    space: 'O(n)',
    apparatusLabel: { text: 'hash map', x: 30, y: 11 },
    cornerLabel: 'hash counting',
    variants: [
      {
        title: 'Single Pass',
        imageName: 'frequency-counts-single-pass',
        cue: 'one pass · one increment',
        input: [1, 1, 1, 2, 2, 3],
        source: 'The original input row is [1,1,1,2,2,3].',
        visible_motion:
          'Quest lifts one tile forward from the six-tile row toward the key cabinet.',
        anchor: [31, 43],
        sourceAnchor: [50, 92],
        ruleAnchor: [21, 33],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox: 'One walk of six tiles finishes three separate key tallies.',
          constraint_question:
            'How can each occurrence reach its matching key without a second pass?',
          invariant_rule:
            'After each tile, the map count for every key equals occurrences seen so far.',
          code_mapping: 'for (long x : a) { counts.merge(x, 1L, Long::sum); }',
          counterfactual: {
            scenario: 'Skip an incoming tile.',
            consequence: 'Its key count is one too small.',
          },
        },
      },
      {
        title: 'Fresh Slot',
        imageName: 'frequency-counts-fresh-slot',
        cue: 'missing 3 → 0 + 1',
        input: [1, 1, 1, 2, 2, 3],
        source: 'Before the final tile, keys 1 and 2 have counts 3 and 2; key 3 is absent.',
        visible_motion: 'Quest drops one bead into a newly opened pouch for key 3.',
        anchor: [42, 49],
        sourceAnchor: [50, 92],
        ruleAnchor: [42, 45],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'An absent hook receives a first bead without a separate initialization pass.',
          constraint_question:
            'What count does a missing key contribute before its first occurrence?',
          invariant_rule:
            'A missing map key has count zero; the first occurrence changes it to one.',
          code_mapping: 'counts.merge(x, 1L, Long::sum);',
          counterfactual: {
            scenario: 'Treat a missing key as one.',
            consequence: 'Its first occurrence is counted twice.',
          },
        },
      },
      {
        title: 'Closed Census',
        imageName: 'frequency-counts-closed-census',
        cue: '1→3 · 2→2 · 3→1',
        input: [1, 1, 1, 2, 2, 3],
        source: 'Six input tiles produce the three key counts 1→3, 2→2, and 3→1.',
        visible_motion: 'Quest presents the finished three-row ledger beside the full pouches.',
        anchor: [79, 41],
        sourceAnchor: [50, 92],
        ruleAnchor: [79, 41],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'Six individual tiles become only three returned entries.',
          constraint_question: 'What survives when identical values share a cabinet key?',
          invariant_rule:
            'The map has one entry per distinct value and all counts sum to input length.',
          code_mapping: 'return counts;',
          counterfactual: {
            scenario: 'Return one entry per tile.',
            consequence: 'Duplicates are not aggregated into a frequency table.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-hash-maps-find-top-k-frequent-elements'],
    performer: 'dex',
    room: 'the timber counting hall with the shared brass frequency cabinet',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One count pass fills the cabinet; one bucket pass finds the k strongest values.',
    sensory_tells: [
      'amber light across the wooden drawer faces',
      'polished brass count pouches hanging in rows',
    ],
    method: 'frequency map and descending frequency buckets',
    time: 'O(n)',
    space: 'O(n)',
    apparatusLabel: { text: 'frequency map', x: 27, y: 12 },
    cornerLabel: 'frequency buckets',
    variants: [
      {
        title: 'Six Votes',
        imageName: 'top-k-frequent-six-votes',
        cue: '1→3 · 2→2 · 3→1',
        input: [1, 1, 1, 2, 2, 3],
        source: 'The original array is [1,1,1,2,2,3] and k=2.',
        visible_motion: 'Dex completes the three-, two-, and one-bead key pouches.',
        anchor: [49, 54],
        sourceAnchor: [50, 92],
        ruleAnchor: [48, 57],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'Six votes occupy only three pouches of unequal weight.',
          constraint_question: 'Which data must be built before any top-k selection?',
          invariant_rule: 'Each pouch holds the exact frequency of its value.',
          code_mapping: 'for (long num : nums) freq.merge(num, 1L, Long::sum);',
          counterfactual: {
            scenario: 'Rank the raw tiles directly.',
            consequence: 'Repeated values compete as separate candidates.',
          },
        },
      },
      {
        title: 'Door Numbers',
        imageName: 'top-k-frequent-door-numbers',
        cue: 'bucket[3]=1 · [2]=2 · [1]=3',
        input: [1, 1, 1, 2, 2, 3],
        source: 'The counts are 1→3, 2→2, 3→1; n=6, so buckets need indices 0 through 6.',
        visible_motion:
          'Dex moves a value token from its count pouch into the drawer numbered by that count.',
        anchor: [68, 44],
        sourceAnchor: [50, 92],
        ruleAnchor: [69, 44],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox: 'A value enters a drawer whose address is its frequency, not its value.',
          constraint_question: 'Why are there n+1 possible drawer addresses?',
          invariant_rule: 'buckets[c] contains exactly the values seen c times; c cannot exceed n.',
          code_mapping:
            'for (Map.Entry<Long, Long> e : freq.entrySet()) { buckets.get((int) (long) e.getValue()).add(e.getKey()); }',
          counterfactual: {
            scenario: 'Allocate only n drawers.',
            consequence: 'A value occurring n times indexes past the end.',
          },
        },
      },
      {
        title: 'Stop At Two',
        imageName: 'top-k-frequent-stop-at-two',
        cue: 'k=2 → [1, 2]',
        input: [1, 1, 1, 2, 2, 3],
        source: 'The occupied frequency drawers are 3→1, 2→2, and 1→3; k=2.',
        visible_motion: 'Dex places value 2 in the second answer slot and stops.',
        anchor: [60, 66],
        sourceAnchor: [50, 92],
        ruleAnchor: [60, 64],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox: 'Value 3 remains valid input but never reaches the two-slot answer tray.',
          constraint_question: 'When may the descending drawer walk stop?',
          invariant_rule:
            'After k values are collected from highest counts downward, no lower drawer can improve the answer.',
          code_mapping: 'res.add(num); if (res.size() == k) break;',
          counterfactual: {
            scenario: 'Keep collecting after two values.',
            consequence: 'The output contains more than k elements.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['subarray-sum-k-core', 'prep-prefix-sum-subarray-sum-equals-k'],
    performer: 'tya',
    room: 'the amber hall with grocery bags and the shared brass prefix cabinet',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One walk advances the odometer; one pouch per earlier prefix supports constant-time lookups.',
    sensory_tells: [
      'woven grocery sacks in amber light',
      'brass prefix hooks glinting beside the odometer',
    ],
    method: 'prefix-sum frequency map',
    time: 'O(n)',
    space: 'O(n)',
    apparatusLabel: { text: 'prefix map', x: 28, y: 13 },
    cornerLabel: 'prefix lookup',
    variants: [
      {
        title: 'Odometer Subtraction',
        imageName: 'subarray-k-odometer-subtraction',
        cue: '14 − 7 = 7',
        input: [3, 4, 7, 2, -3, 1, 4, 2],
        source: 'The array is [3,4,7,2,-3,1,4,2]; adjacent prefix readings are 7 and 14.',
        visible_motion: 'Tya stretches one ribbon between the two odometer readings.',
        anchor: [50, 62],
        sourceAnchor: [50, 92],
        ruleAnchor: [51, 63],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox: 'The single 7 bag is recovered by subtracting two larger readings.',
          constraint_question: 'Why does the earlier reading remove everything before that bag?',
          invariant_rule:
            'The sum of a contiguous span is current prefix minus its earlier prefix.',
          code_mapping: 'long need = prefix - k;',
          counterfactual: {
            scenario: 'Add the two readings.',
            consequence: 'The earlier portion is counted twice.',
          },
        },
      },
      {
        title: 'Ledger Of Readings',
        imageName: 'subarray-k-ledger-of-readings',
        cue: 'p−k lookup · answer 4',
        input: [3, 4, 7, 2, -3, 1, 4, 2],
        source: 'For k=7, the full pass has four matching spans and prefix 14 occurs twice.',
        visible_motion: 'Tya hooks an earlier-prefix pouch and adds its count to the answer tray.',
        anchor: [31, 40],
        sourceAnchor: [50, 92],
        ruleAnchor: [29, 37],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'A single current prefix can ask a cabinet of earlier readings for its starts.',
          constraint_question: 'Why must the lookup happen before filing the current prefix?',
          invariant_rule:
            'The map counts only earlier prefixes, so each lookup adds valid earlier starts.',
          code_mapping:
            'Integer matches = seen.get(prefix - k); if (matches != null) count += matches; seen.merge(prefix, 1, Integer::sum);',
          counterfactual: {
            scenario: 'File the current prefix first.',
            consequence: 'A zero-length span may count itself when k=0.',
          },
        },
      },
      {
        title: 'The Empty Prefix',
        imageName: 'subarray-k-empty-odometer',
        cue: 'seed 0→1 · answer 2',
        input: [1, 1, 1],
        source: 'The array is [1,1,1] and k=2; its two valid spans overlap.',
        visible_motion: 'Tya hangs the zero-prefix pouch before tracing the first two-bag ribbon.',
        anchor: [18, 29],
        sourceAnchor: [50, 92],
        ruleAnchor: [17, 27],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'The first two-bag span starts before any input index has been visited.',
          constraint_question: 'What earlier prefix exists before the first bag?',
          invariant_rule: 'The empty prefix sum zero occurs once before the array begins.',
          code_mapping: 'seen.put(0L, 1);',
          counterfactual: {
            scenario: 'Omit the seed.',
            consequence: 'The span beginning at index zero is missed.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-trees-path-sum-to-k'],
    performer: 'badger',
    room: 'the branching timber stair hall with an ancestor-prefix cabinet',
    palace_wing: 'The Grand Spiral Stairwells',
    friction_model:
      'Each node is visited once; branch-local prefixes and the recursion stack grow with path depth.',
    sensory_tells: [
      'mahogany branch railings climbing into warm light',
      'brass prefix pouches hanging beside the stair',
    ],
    method: 'tree DFS with a path-local prefix-frequency map',
    time: 'O(n)',
    space: 'O(n)',
    apparatusLabel: { text: 'prefix map', x: 20, y: 28 },
    cornerLabel: 'ancestor prefix',
    variants: [
      {
        title: 'Standing Prefixes',
        imageName: 'path-sum-to-k-standing-prefixes',
        cue: '10→5→3 · 18−10=8',
        source: 'On the downward chain 10→5→3, k=8 and the running sums are 10,15,18.',
        visible_motion: 'Badger traces the parent-to-child rope from node 5 down to node 3.',
        anchor: [44, 26],
        sourceAnchor: [55, 28],
        ruleAnchor: [44, 24],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'A path can begin below the root yet be found from root-running sums.',
          constraint_question: 'Which earlier ancestor prefix leaves exactly eight on the path?',
          invariant_rule:
            'At the current node, sum−k identifies an ancestor prefix that starts a valid downward path.',
          code_mapping: 'count += prefixes.getOrDefault(sum - k, 0);',
          counterfactual: {
            scenario: 'Allow a sibling prefix.',
            consequence: 'A sideways non-path is counted.',
          },
        },
      },
      {
        title: 'Undo On Exit',
        imageName: 'path-sum-to-k-undo-on-exit',
        cue: 'leave 5 → remove prefix 15',
        source:
          'In the tree rooted at 10, the left branch through 5 is finished before visiting the right branch through −3 and 11.',
        visible_motion: 'Badger unhooks the left branch prefix pouch while backing to the fork.',
        anchor: [31, 53],
        sourceAnchor: [58, 27],
        ruleAnchor: [28, 40],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'An earlier prefix is physically removed even though its node still exists in the tree.',
          constraint_question: 'Why cannot the right branch use a prefix from the left sibling?',
          invariant_rule:
            'The prefix map contains only ancestors on the current root-to-node path.',
          code_mapping: 'prefixes.merge(sum, -1, Integer::sum);',
          counterfactual: {
            scenario: 'Leave prefix 15 in the cabinet.',
            consequence: 'Node 11 can form a false cross-branch path for k=3.',
          },
        },
      },
      {
        title: 'Three Zeros',
        imageName: 'path-sum-to-k-three-zeros',
        cue: 'sum 0 → 3 tickets · k=0',
        source:
          'Down one chain [1,−1,1,−1], zero occurs as a prefix three times including the seed.',
        visible_motion: 'Badger places a third tally ticket on the zero-prefix hook.',
        anchor: [22, 43],
        sourceAnchor: [60, 27],
        ruleAnchor: [22, 43],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'One prefix key carries three tickets at the same instant.',
          constraint_question: 'Why is remembering only membership insufficient?',
          invariant_rule: 'Each occurrence of a prefix is a distinct possible path start.',
          code_mapping: 'prefixes.merge(sum, 1, Integer::sum);',
          counterfactual: {
            scenario: 'Use a set of prefixes.',
            consequence: 'Repeated-sum paths are undercounted.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-prefix-sum-continuous-subarray-sum'],
    performer: 'dex',
    room: 'the timber hall with a six-sector brass modulo wheel',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One pass turns the wheel; the map keeps the earliest index for each remainder.',
    sensory_tells: [
      'bronze wheel sectors catching the lantern glow',
      'taut cloth ribbon across the parcel rail',
    ],
    method: 'remainder map with earliest prefix index',
    time: 'O(n)',
    space: 'O(n)',
    apparatusLabel: { text: 'modulo wheel', x: 62, y: 64 },
    cornerLabel: 'remainder map',
    variants: [
      {
        title: 'Rungs Mod Six',
        imageName: 'continuous-k-rungs-mod-six',
        cue: '23 % 6 = 5 · 29 % 6 = 5',
        input: [23, 2, 4, 6, 7],
        source: 'The array is [23,2,4,6,7], k=6, and prefixes 23 and 29 have the same remainder.',
        visible_motion: 'Dex turns two prefix tokens toward the same wheel sector.',
        anchor: [62, 43],
        sourceAnchor: [50, 92],
        ruleAnchor: [62, 43],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox: 'Different totals land on one remainder sector.',
          constraint_question: 'What does equal remainder say about the total between them?',
          invariant_rule: 'Equal prefix remainders mean the intervening sum is divisible by k.',
          code_mapping: 'int remainder = prefix % k;',
          counterfactual: {
            scenario: 'Compare raw prefix totals.',
            consequence: 'Valid nonzero multiples of k are missed.',
          },
        },
      },
      {
        title: 'Clock Of Six',
        imageName: 'continuous-k-clock-of-six',
        cue: 'r5 @0 = r5 @2 → [2,4]',
        input: [23, 2, 4, 6, 7],
        source:
          'Remainder 5 first appears at index 0 and returns at index 2; the intervening values are [2,4].',
        visible_motion:
          'Dex ties a ribbon around the two adjacent bags between matching wheel landings.',
        anchor: [41, 68],
        sourceAnchor: [50, 92],
        ruleAnchor: [61, 25],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'A two-bag ribbon closes a whole modulo lap without a zero total.',
          constraint_question: 'Why are exactly those two bags a valid answer?',
          invariant_rule:
            'The equal-remainder prefixes are two indices apart and their difference is a multiple of six.',
          code_mapping: 'if (i - first.get(remainder) >= 2) return true;',
          counterfactual: {
            scenario: 'Accept a one-index gap.',
            consequence: 'A length-one subarray violates the problem contract.',
          },
        },
      },
      {
        title: 'First Index Wins',
        imageName: 'continuous-k-first-index-wins',
        cue: 'keep r2 @0 · gap 2 → true',
        input: [5, 0, 0],
        source: 'For [5,0,0], k=3, remainder 2 appears at indices 0, 1, and 2.',
        visible_motion:
          'Dex guards the earliest key tag while two later matching tags approach the cabinet.',
        anchor: [19, 34],
        sourceAnchor: [50, 92],
        ruleAnchor: [20, 35],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox: 'An older index stays on the hook as matching later tags are refused.',
          constraint_question: 'Why must the first index remain instead of the latest one?',
          invariant_rule:
            'The earliest matching remainder gives the widest gap and preserves length-two witnesses.',
          code_mapping: 'if (!first.containsKey(remainder)) first.put(remainder, i);',
          counterfactual: {
            scenario: 'Overwrite index 0 with index 1.',
            consequence: 'At index 2 the gap shrinks to one and the valid [0,0] span is lost.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-trees-lowest-common-ancestor-of-a-binary-tree'],
    performer: 'bruno',
    room: 'the shared mahogany branching stair hall with a nine-disk tree rack',
    palace_wing: 'The Grand Spiral Stairwells',
    friction_model:
      'Each node reports upward once; the active call chain follows one branch at a time.',
    sensory_tells: [
      'blue and rose yarn bending tightly around the oak forks',
      'warm dust drifting past the brass stair lanterns',
    ],
    method: 'two-sided recursive return',
    time: 'O(n)',
    space: 'O(h)',
    asset_version: 'v2',
    codeLanguage: 'go',
    style_mode: 'grounded-physical',
    apparatusLabel: { text: 'return cords', x: 61, y: 80.5 },
    cornerLabel: 'recursive return',
    publication_state: 'published',
    variants: [
      {
        title: 'A Target Reports Itself',
        imageName: 'binary-lca-target-reports',
        cue: 'p=6 · q=4 · target returns itself',
        source: 'Tree [3,5,1,6,2,0,8,null,null,7,4] has targets p=6 and q=4.',
        visible_motion:
          'Bruno lifts only the blue report cord from target disk 6 toward its parent 5.',
        anchor: [48, 35],
        sourceAnchor: [63, 11],
        ruleAnchor: [42, 52],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'Disk 6 sends its own identity upward without asking any children.',
          constraint_question: 'Why can the search stop immediately at a target?',
          invariant_rule:
            'An empty node returns nil, while either target returns itself to its parent.',
          code_mapping: 'if root == nil || root == p || root == q { return root }',
          counterfactual: {
            scenario: 'Keep descending after finding p.',
            consequence: 'The target identity can be lost below its own node.',
          },
        },
      },
      {
        title: 'Two Reports Meet',
        imageName: 'binary-lca-two-reports-meet',
        isMain: true,
        cue: '6 ↑ 5 ↓ 4 · answer 5',
        source: 'The report from 6 reaches 5 directly; the report from 4 reaches 5 through 2.',
        visible_motion: 'Bruno pinches the blue and rose report cords together at disk 5.',
        anchor: [47, 34],
        sourceAnchor: [63, 10],
        ruleAnchor: [52, 31],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'Root 3 is above both targets, but the first two-sided meeting occurs lower at 5.',
          constraint_question: 'Which node first receives one target from each child branch?',
          invariant_rule:
            'When both recursive child results are non-nil, this node is the lowest common ancestor.',
          code_mapping: 'if left != nil && right != nil { return root }',
          counterfactual: {
            scenario: 'Return root 3 simply because it covers both targets.',
            consequence: 'The lower valid fork 5 is missed.',
          },
        },
      },
      {
        title: 'Ancestor Is A Target',
        imageName: 'binary-lca-ancestor-target',
        cue: 'p=5 · q=4 → answer 5',
        source: 'On the same tree, p=5 is an ancestor of q=4 through node 2.',
        visible_motion: 'Bruno stops the report latch at disk 5 as its target badge catches.',
        anchor: [45, 34],
        sourceAnchor: [63, 10],
        ruleAnchor: [53, 31],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'Disk 5 is the answer even though the other target lies deeper below it.',
          constraint_question: 'Why does finding p make its descendants unnecessary to search?',
          invariant_rule:
            'A target counts as its own ancestor; returning p at disk 5 preserves the LCA.',
          code_mapping: 'if root == p || root == q { return root }',
          counterfactual: {
            scenario: 'Require two non-nil child reports at every answer.',
            consequence: 'An ancestor that is itself p or q would be skipped.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-strings-find-first-unique-character'],
    performer: 'buffer',
    room: 'the tile rail alcove inside the shared warm timber counting hall and brass key cabinet',
    palace_wing: 'The Tile Weaver’s Gallery',
    friction_model:
      'One full rail pass fills letter counts; a second left-to-right pass stops at the first singleton.',
    sensory_tells: [
      'brass beads pressing the woven pouch mouths outward',
      'dust motes glowing above the cedar tile rail',
    ],
    method: 'frequency map followed by original-order scan',
    time: 'O(n)',
    space: 'O(Σ)',
    asset_version: 'v2',
    codeLanguage: 'go',
    style_mode: 'grounded-physical',
    apparatusLabel: { text: 'frequency map', x: 62.5, y: 12 },
    cornerLabel: 'count then scan',
    publication_state: 'published',
    variants: [
      {
        title: 'Count The Whole Rail',
        imageName: 'first-unique-count-whole-rail',
        cue: 'A A B C → A×2 · B×1 · C×1',
        source: 'The original-order rail is AABC; its complete counts are A→2, B→1, C→1.',
        visible_motion:
          'Buffer points back to the first A tile after its twin raises the A pouch to two beads.',
        anchor: [44, 37],
        sourceAnchor: [41, 62],
        ruleAnchor: [50, 47],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'The first A looked unique for one step, then its later twin cancels that hope.',
          constraint_question:
            'Why must the entire rail be counted before any position is returned?',
          invariant_rule:
            'Only a complete frequency table proves that a character occurs exactly once.',
          code_mapping: 'cnt := map[byte]int{}; for i := 0; i < len(s); i++ { cnt[s[i]]++ }',
          counterfactual: {
            scenario: 'Return the first A after seeing it once.',
            consequence: 'The second A makes that answer false.',
          },
        },
      },
      {
        title: 'First Singleton Wins',
        imageName: 'first-unique-earliest-singleton',
        isMain: true,
        cue: 'A A B C → B at index 2',
        source: 'After counting AABC, both B and C occur once, but B is at the earlier index 2.',
        visible_motion: 'Buffer turns the brass pointer onto B at the third rail position.',
        anchor: [53, 53],
        sourceAnchor: [43, 62],
        ruleAnchor: [57, 73],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'The cabinet has two one-bead keys, yet only B leaves on the answer slip.',
          constraint_question: 'What chooses B rather than the equally unique C?',
          invariant_rule:
            'Scan the original order and return the first index whose final count is one.',
          code_mapping: 'for i := 0; i < len(s); i++ { if cnt[s[i]] == 1 { return i } }',
          counterfactual: {
            scenario: 'Read singleton keys in cabinet order.',
            consequence: 'The earliest input position is not guaranteed.',
          },
        },
      },
      {
        title: 'No Singleton Latch',
        imageName: 'first-unique-no-singleton',
        cue: 'A A B B → −1',
        source: 'The original-order rail AABB has counts A→2 and B→2, so no singleton exists.',
        visible_motion: 'Buffer closes the end-of-rail latch without moving an answer tile.',
        anchor: [77, 58],
        sourceAnchor: [44, 62],
        ruleAnchor: [91, 48],
        temporal_mode: 'three-zone-depth',
        causal_inference: {
          visual_paradox: 'Every letter reached the cabinet, but the answer tray stays empty.',
          constraint_question:
            'What is returned after the entire second pass finds no count of one?',
          invariant_rule: 'If every original position has a count other than one, return −1.',
          code_mapping: 'return -1',
          counterfactual: {
            scenario: 'Return the last examined index.',
            consequence: 'A duplicate would be reported as unique.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-trees-lowest-common-ancestor-of-a-binary-tree'],
    performer: 'bruno',
    room: 'the shared mahogany stair hall with a parent ledger beside the nine-disk tree',
    palace_wing: 'The Grand Spiral Stairwells',
    friction_model:
      'An explicit stack visits nodes; a parent map and an ancestor set can each grow to n entries.',
    sensory_tells: [
      'brass parent tags tilted on their cedar hooks',
      'blue ancestor cord pulled taut beside the rose climbing cord',
    ],
    method: 'iterative parent map and ancestor set',
    time: 'O(n)',
    space: 'O(n)',
    asset_version: 'v2',
    codeLanguage: 'go',
    style_mode: 'grounded-physical',
    apparatusLabel: { text: 'parent map', x: 15, y: 16.5 },
    cornerLabel: 'parent map climb',
    publication_state: 'published',
    variants: [
      {
        title: 'Parent Ledger Climb',
        imageName: 'binary-lca-parent-ledger-second-solution',
        approachId: 'iterative-parent-map',
        cue: '6 → 5 → 3 · 4 → 2 → 5',
        source: 'For tree [3,5,1,6,2,0,8,null,null,7,4], the parent ledger records 6→5 and 4→2→5.',
        visible_motion:
          'Bruno lifts the rose climber from node 2 to the first blue-marked ancestor at node 5.',
        anchor: [59, 28],
        sourceAnchor: [15, 30],
        ruleAnchor: [62, 33],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'The two targets meet at disk 5 without a recursive report from either child branch.',
          constraint_question: 'How can a stored parent link replace the recursive return path?',
          invariant_rule:
            'Record each discovered parent, mark every ancestor of p, then climb q until it reaches a mark.',
          code_mapping:
            'parent := map[*TreeNode]*TreeNode{root: nil}; ancestors := map[*TreeNode]bool{}; for p != nil { ancestors[p] = true; p = parent[p] }; for !ancestors[q] { q = parent[q] }; return q',
          counterfactual: {
            scenario: 'Climb q before all needed parent links are recorded.',
            consequence: 'The climb can stop at an unknown parent instead of reaching 5.',
          },
        },
      },
    ],
  },
  {
    itemIds: ['prep-strings-find-first-unique-character'],
    performer: 'buffer',
    room: 'the same timber counting hall with a closed cabinet and two rail pointers',
    palace_wing: 'The Tile Weaver’s Gallery',
    friction_model:
      'Each candidate can require a full scan of the rail; no count cabinet is allocated.',
    sensory_tells: [
      'the brass pointer pressed against the cedar rail',
      'fine dust beside the shut cabinet latch',
    ],
    method: 'nested byte scan without a frequency map',
    time: 'O(n²)',
    space: 'O(1)',
    asset_version: 'v2',
    codeLanguage: 'go',
    style_mode: 'grounded-physical',
    apparatusLabel: { text: 'map closed', x: 62.5, y: 11 },
    cornerLabel: 'nested scan',
    publication_state: 'published',
    variants: [
      {
        title: 'Ask Every Other Tile',
        imageName: 'first-unique-nested-scan-second-solution',
        approachId: 'nested-byte-scan',
        cue: 'A A B C · B has no twin → 2',
        source:
          'On AABC, the first A finds its twin, the second A finds its twin, and B at index 2 finds none.',
        visible_motion:
          'Buffer slides the inner pointer past C while keeping the candidate pointer fixed on B.',
        anchor: [68, 45],
        sourceAnchor: [43, 63],
        ruleAnchor: [56, 60],
        temporal_mode: 'kinetic-vector',
        causal_inference: {
          visual_paradox:
            'The cabinet stays shut, yet B can still be proven the first unique tile.',
          constraint_question:
            'How can each candidate be checked without storing character counts?',
          invariant_rule:
            'For each original index, compare every other index; return the first candidate with no twin.',
          code_mapping:
            'for index := 0; index < len(s); index++ { unique := true; for other := 0; other < len(s); other++ { if index != other && s[index] == s[other] { unique = false; break } }; if unique { return index } }',
          counterfactual: {
            scenario: 'Only compare positions after the candidate.',
            consequence: 'The second A at index 1 would wrongly appear unique.',
          },
        },
      },
    ],
  },
];

const variants: readonly SceneBookMemoryRoomVariant[] = [
  ...groups.flatMap((group) =>
    group.variants.map((variant) => ({
      ...variant,
      id: `scene-book-memory-${variant.imageName}`,
      performer: group.performer,
      room: group.room,
      palace_wing: group.palace_wing,
      friction_model: group.friction_model,
      asset_version: group.asset_version ?? 'v1',
      publication_state: group.publication_state ?? 'published',
      codeLanguage: group.codeLanguage ?? 'java',
      ...(group.apparatusLabel ? { apparatusLabel: group.apparatusLabel } : {}),
      ...(group.cornerLabel ? { cornerLabel: group.cornerLabel } : {}),
      method: group.method,
      time: group.time,
      space: group.space,
      style_mode: group.style_mode ?? 'hybrid-lore',
      sensory_tells: group.sensory_tells,
      event_effects: [] as const,
      itemIds: group.itemIds,
    })),
  ),
  ...publishedFamilyMemoryRoomVariants,
  ...graphWorkshopMemoryRoomVariants,
  ...twoPointerMemoryRoomVariants,
];

export function hasPublishedSceneBookMemoryRooms(
  itemIds: readonly (string | undefined)[],
): boolean {
  return variants.some(
    (variant) =>
      variant.publication_state === 'published' &&
      itemIds.some((itemId) => itemId && variant.itemIds.includes(itemId)),
  );
}

export function sceneBookMemoryRoomVariantFor(
  itemIds: readonly (string | undefined)[],
  roomId: string,
): SceneBookMemoryRoomVariant | null {
  return (
    variants.find(
      (variant) =>
        variant.id === roomId &&
        itemIds.some((itemId) => itemId && variant.itemIds.includes(itemId)),
    ) ?? null
  );
}

export function sceneBookMemoryRoomsFor(
  itemIds: readonly (string | undefined)[],
  label: string,
  publicationState?: SceneBookMemoryRoomVariant['publication_state'],
): readonly ProblemMemoryRoom[] {
  return variants
    .filter(
      (variant) =>
        (!publicationState || variant.publication_state === publicationState) &&
        itemIds.some((itemId) => itemId && variant.itemIds.includes(itemId)),
    )
    .sort((left, right) => Number(Boolean(right.isMain)) - Number(Boolean(left.isMain)))
    .map((variant) => {
      const imageUrl = variant.catalogLogicalPath
        ? requireCatalogAssetUrl(variant.catalogLogicalPath)
        : (variant.imageUrl ?? `/assets/scene-book/${variant.imageName}.webp`);
      const imageLogicalPath = variant.catalogLogicalPath ?? imageUrl.slice(1);
      return {
        id: variant.id,
        kind: 'problem' as const,
        sceneId: 'problem',
        name: label,
        variant: variant.isMain
          ? null
          : variant.approachId
            ? `2nd Solution · ${variant.method}`
            : `Scene Study · ${variant.title}`,
        ...(variant.isMain ? { isDefault: true } : {}),
        ...(variant.approachId ? { approachId: variant.approachId } : {}),
        authoredScene: true,
        ...(variant.overlay === false
          ? {}
          : {
              illustrationOverlay: {
                cue: variant.cue,
                ...(variant.input ? { input: variant.input } : {}),
                ...(variant.apparatusLabel ? { apparatusLabel: variant.apparatusLabel } : {}),
                ...(variant.cornerLabel ? { cornerLabel: variant.cornerLabel } : {}),
              },
            }),
        blurb: variant.causal_inference.invariant_rule,
        imageLogicalPath,
        imageAssetKey: variant.catalogLogicalPath
          ? (catalogEntry(variant.catalogLogicalPath)?.key ?? imageLogicalPath)
          : imageLogicalPath,
        imageWidth: variant.imageWidth ?? 1280,
        imageHeight: variant.imageHeight ?? 853,
        imageUrl,
        gifUrl: null,
        videoUrl: null,
      };
    });
}
