import type { SceneBookMemoryRoomVariant } from './sceneBookMemoryRoomVariants';

export const publishedFamilyMemoryRoomVariants: readonly SceneBookMemoryRoomVariant[] = [
  {
    id: 'scene-book-memory-two-sum-shared-cabinet-refined-v1',
    title: 'Hash lookup',
    imageName: 'two-sum-shared-cabinet-refined-v1',
    itemIds: ['prep-arrays-two-sum'],
    imageWidth: 1678,
    imageHeight: 937,
    overlay: false,
    cue: 'hash lookup',
    source: 'nums=[11,2,15,7], target=9; zero-based indices [1,3]',
    visible_motion: 'Only the stored 2 tag lifts on its cord toward arriving 7.',
    anchor: [43, 40],
    sourceAnchor: [40, 81],
    ruleAnchor: [23, 33],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The taut cord visibly vibrates at the lifting hook.',
      'Fine dust shakes from the cabinet latch.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'Stored tag 2 lifts without a scan to meet arriving 7 while 11 and 15 stay still.',
      constraint_question: 'Why does only the 2 hook move, and why is 7 not yet stored?',
      invariant_rule:
        'Before each index i, seen contains only earlier values; check target-v first, return distinct indices on a match, otherwise store v at i.',
      code_mapping: 'if j, ok := seen[target-v]; ok { return []int{j, i} }; seen[v] = i',
      counterfactual: {
        scenario: 'What if Quest hung the current tag before looking for its complement?',
        consequence:
          'When target equals twice the current value, the tag could match itself and return the same index twice.',
      },
    },
    performer: 'prof-quest',
    room: 'A walkable timber hall with brass key cabinet, warm lamps, garden arch, and one-stripe jute rug.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'Quest follows one continuous input aisle; each lookup reaches one earlier hook without walking the cabinet.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'one-pass hash-map complement lookup',
    time: 'O(n) expected',
    space: 'O(n)',
    isMain: true,
  },
  {
    id: 'scene-book-memory-two-sum-brute-force-second-solution-v1',
    title: 'Brute-force pairs',
    imageName: 'two-sum-brute-force-second-solution-v1',
    itemIds: ['prep-arrays-two-sum'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'pair scan',
    source: 'nums=[11,2,15,7], target=9; indices [1,3]',
    visible_motion: 'Only the inner clamp slides right while the outer clamp holds value 2 fixed.',
    anchor: [33, 35],
    sourceAnchor: [51, 84],
    ruleAnchor: [61, 51],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The inner clamp leaves a short polished sweep groove along the rail.',
      'The sum gauge clicks at nine when the pair cord tightens.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'The partner 7 is separated from 2 by 15, yet the two clamps can test them together without moving any parcel.',
      constraint_question:
        'Why may the inner clamp skip all positions at or before the fixed left index?',
      invariant_rule:
        'For each left index, the right index scans only strictly later positions; every unordered pair of distinct indices is tested exactly once.',
      code_mapping:
        'for left: for right := left+1: if nums[left]+nums[right]==target return [left,right]',
      counterfactual: {
        scenario: 'Let the right clamp start at the left clamp.',
        consequence:
          'The algorithm could pair a parcel with itself and violate the distinct-index requirement.',
      },
    },
    performer: 'prof-quest',
    room: 'The selected Two Sum timber hall and amber light remain, but its key cabinet is shut while two brass clamps work on the unsorted rail.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'Each fixed left clamp makes the right clamp examine only later array slots until a matching pair is found.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'nested pair scan',
    time: 'O(n²)',
    space: 'O(1) auxiliary',
    approachId: 'brute-force-pairs',
  },
  {
    id: 'scene-book-memory-frequency-table-shared-cabinet-v1',
    title: 'Count by key',
    imageName: 'frequency-table-shared-cabinet-v1',
    itemIds: ['frequency-counts-core', 'prep-hash-maps-get-all-element-counts'],
    imageWidth: 1671,
    imageHeight: 941,
    overlay: false,
    cue: 'hash counting',
    source: 'nums=[1,1,1,2,2,3]; frequency map {1:3,2:2,3:1}',
    visible_motion: "Only Quest's hand closes the first pouch; its three beads remain visible.",
    anchor: [41, 41],
    sourceAnchor: [44, 83],
    ruleAnchor: [22, 31],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'A small brass hook vibrates after the third bead lands.',
      "The first pouch's drawstring creases around exactly three beads.",
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox: 'Six tiles become three cabinet keys without losing any occurrence.',
      constraint_question:
        'Why does a returning 1 add a bead to an existing pouch instead of taking a new hook?',
      invariant_rule:
        'The hash map holds exactly one key per distinct value, and its stored count equals the number of visited occurrences of that value.',
      code_mapping: 'for each value: counts.merge(value, 1, Integer::sum); return counts',
      counterfactual: {
        scenario: 'What if Quest replaced each count with 1 on every visit?',
        consequence:
          'The 1 and 2 pouches would each hold one bead and their repeated occurrences would disappear.',
      },
    },
    performer: 'prof-quest',
    room: 'The same sunlit timber hall, brass hook cabinet, garden arch, amber lamps, and woven rug as unsorted Two Sum.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One left-to-right sweep of six input tiles; each tile reaches its value-key pouch directly.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'java',
    method: 'single-pass hash-map counting',
    time: 'O(n) expected',
    space: 'O(n)',
    isMain: true,
  },
  {
    id: 'scene-book-memory-frequency-table-sorted-run-second-solution-v1',
    title: 'Sorted runs',
    imageName: 'frequency-table-sorted-run-second-solution-v1',
    itemIds: ['frequency-counts-core', 'prep-hash-maps-get-all-element-counts'],
    imageWidth: 1670,
    imageHeight: 942,
    overlay: false,
    cue: 'sorted runs',
    source: 'a=[2,1,3,1,2,1]; frequency map {1:3,2:2,3:1}',
    visible_motion:
      "Only Quest's caliper closes around the first run; the original rail remains untouched.",
    anchor: [35, 32],
    sourceAnchor: [48, 85],
    ruleAnchor: [48, 45],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The caliper screw makes a small brass tick at width three.',
      'Stitched run brackets crease beneath their exact groups.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'The six original tiles stay scattered, while the copied rail exposes exactly three contiguous groups.',
      constraint_question:
        'Why does one measured run length equal the total frequency of its value?',
      invariant_rule:
        "Sorting places all equal values contiguously. The scanner's half-open interval [start,end) contains every occurrence of its value, so end-start is its exact count.",
      code_mapping:
        'copy input; sort copy; advance end through equal values; counts[value]=end-start; start=end',
      counterfactual: {
        scenario: 'Measure the original unsorted rail as if matching values were already adjacent.',
        consequence:
          'The repeated ones and twos would be split into separate runs and undercounted.',
      },
    },
    performer: 'prof-quest',
    room: 'Quest stays in the warm timber hall, but a sorting bench and run caliper replace per-occurrence cabinet bead updates.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'Copy and sort n values; a single run scanner measures each equal group and writes one output map entry per group.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'sort a copy and count runs',
    time: 'O(n log n)',
    space: 'O(n)',
    approachId: 'sorted-run-length-counts',
  },
  {
    id: 'scene-book-memory-top-k-frequent-shared-cabinet-v1',
    title: 'Frequency buckets',
    imageName: 'top-k-frequent-shared-cabinet-v1',
    itemIds: ['prep-hash-maps-find-top-k-frequent-elements'],
    imageWidth: 1671,
    imageHeight: 941,
    overlay: false,
    cue: 'frequency buckets',
    source: 'nums=[1,1,1,2,2,3], k=2; values [1,2] in the returned array',
    visible_motion: 'Dex places only the 2 tile into output slot 1.',
    anchor: [63, 54],
    sourceAnchor: [31, 83],
    ruleAnchor: [42, 33],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'A small brass click marks the second output tile.',
      'Three, two, and one beads sit visibly in the respective felt pouches.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'All three value tiles were valid input, but the count-1 tile 3 stays behind while 1 and 2 fill the output.',
      constraint_question:
        'Why does Dex leave 3 behind instead of selecting the largest numeric value?',
      invariant_rule:
        'Each value appears once in the bucket indexed by its frequency; scanning buckets from highest count yields the most frequent values until exactly k are selected.',
      code_mapping:
        'freq.merge(num, 1L, Long::sum); buckets.get(count).add(value); scan descending while res.size() < k; return toArray(res)',
      counterfactual: {
        scenario: 'What if Dex ordered drawers by tile value rather than bead count?',
        consequence:
          'Value 3 could displace value 1 even though 3 appears once and 1 appears three times.',
      },
    },
    performer: 'dex',
    room: 'The same timber hall, open brass key cabinet, warm lamps, garden arch, and jute rug as Two Sum.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One pass adds a bead per input value; a pass files distinct values by count; a descending bucket scan fills the two-slot tray.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'java',
    method: 'frequency map and descending frequency buckets',
    time: 'O(n) expected',
    space: 'O(n)',
    isMain: true,
  },
  {
    id: 'scene-book-memory-top-k-frequent-min-heap-second-solution-v1',
    title: 'Bounded min-heap',
    imageName: 'top-k-frequent-min-heap-second-solution-v1',
    itemIds: ['prep-hash-maps-find-top-k-frequent-elements'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'min-heap',
    source: 'nums=[1,1,1,2,2,3], k=2; values [1,2]',
    visible_motion: 'The reject chute receives only 3×1 while the heap root latch stays exposed.',
    anchor: [41, 29],
    sourceAnchor: [31, 83],
    ruleAnchor: [58, 48],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The heap root latch gives one small brass click.',
      'The rejected tile lands softly outside the capacity-two cradle.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'A min-heap puts the smaller surviving count on top, yet it returns the most frequent values.',
      constraint_question:
        'Why is the weakest survivor exposed at the root instead of the strongest?',
      invariant_rule:
        'After processing each distinct value, the heap holds at most k best candidates. Its root is the least-preferred survivor and is the one to remove if capacity is exceeded.',
      code_mapping:
        'count values; push(value,count); if size>k pop minimum; sort survivors descending; return values',
      counterfactual: {
        scenario: 'Pop the largest count whenever the heap exceeds capacity.',
        consequence:
          'Value 1 with three occurrences could be discarded in favor of value 3 with one.',
      },
    },
    performer: 'dex',
    room: "The timber counting hall keeps its value-key pouches, while a small brass min-heap cradle replaces the first solution's count drawers.",
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'Count n input tiles, offer m distinct value-count pairs to a heap of capacity k, then sort its k survivors for the returned order.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'frequency map and bounded min-heap',
    time: 'O(n + m log k + k log k) for m distinct values',
    space: 'O(m + k)',
    approachId: 'bounded-min-heap-by-frequency',
  },
  {
    id: 'scene-book-memory-subarray-sum-k-shared-cabinet-v1',
    title: 'Earlier prefix count',
    imageName: 'subarray-sum-k-shared-cabinet-v1',
    itemIds: ['subarray-sum-k-core', 'prep-prefix-sum-subarray-sum-equals-k'],
    imageWidth: 1678,
    imageHeight: 937,
    overlay: false,
    cue: 'prefix map',
    source: 'nums=[1,1,1], k=2; 2 contiguous subarrays: indices 0..1 and 1..2',
    visible_motion: 'Only the earlier prefix-1 pouch lifts on one taut cord.',
    anchor: [45, 43],
    sourceAnchor: [40, 79],
    ruleAnchor: [22, 32],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'A brass vibration glint marks the lifted hook.',
      'Chalk dust hangs near the moving pouch.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'One earlier hook lifts toward the current tag while two overlapping carrier handles share a middle bag and both count.',
      constraint_question:
        'Why does current total 3 reach back to earlier total 1, and why can both handles be valid?',
      invariant_rule:
        'Every earlier prefix equal to currentSum-k starts a distinct contiguous span ending here; add its stored frequency before recording currentSum.',
      code_mapping:
        'sum += num; count += prefixMap.get(sum-k) when present; prefixMap.merge(sum,1,Integer::sum)',
      counterfactual: {
        scenario: 'What if the current prefix were filed before its lookup when k is zero?',
        consequence: 'The current boundary could match itself and create a false empty subarray.',
      },
    },
    performer: 'tya',
    room: 'The same timber hall, open brass hook cabinet, warm lamps, garden arch, and jute rug as Two Sum.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      "One continuous three-bag traversal; each needed earlier-prefix hook is within arm's reach.",
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'java',
    method: 'prefix-sum frequency map',
    time: 'O(n) expected',
    space: 'O(n)',
    isMain: true,
  },
  {
    id: 'scene-book-memory-subarray-sum-prefix-pair-second-solution-v1',
    title: 'Prefix boundary pairs',
    imageName: 'subarray-sum-prefix-pair-second-solution-v1',
    itemIds: ['subarray-sum-k-core', 'prep-prefix-sum-subarray-sum-equals-k'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'prefix pairs',
    source: 'nums=[1,1,1], k=2; 2 spans: input indices 0..1 and 1..2',
    visible_motion: 'Only the right caliper endpoint slides toward later prefix boundaries.',
    anchor: [64, 39],
    sourceAnchor: [36, 77],
    ruleAnchor: [45, 48],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The green cloth handle draws taut across exactly the last two bags.',
      'The second tally bead gives a small brass click.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'Two handles share the middle bag, yet both boundary pairs subtract to the same target and both count.',
      constraint_question:
        'Why does subtracting the earlier prefix leave exactly the bags between its boundary and the later one?',
      invariant_rule:
        'Prefix[right]-prefix[left] equals the sum of contiguous input positions left through right-1. Scanning right>left considers every nonempty span once.',
      code_mapping:
        'build prefix array; for left: for right>left: if prefix[right]-prefix[left]==k count++',
      counterfactual: {
        scenario: 'Allow right to equal left.',
        consequence:
          "An empty span could be counted when k=0, contrary to the problem's nonempty requirement.",
      },
    },
    performer: 'tya',
    room: 'The familiar amber timber hall holds an indexed bag rail and a second rail of cumulative totals; its key cabinet is closed.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'Build one prefix array, then test every ordered pair of distinct prefix boundaries with nested left and right scans.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'prefix array and nested boundary scan',
    time: 'O(n²)',
    space: 'O(n)',
    approachId: 'prefix-pair-scan',
  },
  {
    id: 'scene-book-memory-path-sum-k-shared-cabinet-v1',
    title: 'Ancestor prefix',
    imageName: 'path-sum-k-shared-cabinet-v1',
    itemIds: ['prep-trees-path-sum-to-k'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'ancestor prefix',
    source: 'root=[10,5,-3,3,2,null,11], k=8; 2 paths: 5→3 and -3→11',
    visible_motion:
      "One taut cord runs from the active prefix-10 pouch to Badger's held prefix-18 pouch.",
    anchor: [84, 53],
    sourceAnchor: [62, 32],
    ruleAnchor: [20, 46],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      "The removed 15 pouch swings lightly from Badger's belt, away from the active hooks.",
      'The second brass tally bead has just settled below the target 8.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'Both answer ribbons start below the root, and the current prefix 18 matches hook 10 even though a prior left-branch prefix 15 has been removed.',
      constraint_question:
        'Why can the same ancestor-prefix 10 reveal two downward paths, but a left-branch prefix must not remain for the right branch?',
      invariant_rule:
        'The cabinet contains prefix frequencies only for ancestors on the current root-to-node path. A match at currentSum-k identifies a downward subpath ending here; decrement the current branch prefix when DFS returns.',
      code_mapping:
        'put(0,1); visit(node); getOrDefault(current-k,0); merge(current,1); visit(children); get/merge(current,-1) when backtracking',
      counterfactual: {
        scenario:
          'What if Badger left the prefix-15 pouch on a hook while exploring the right branch?',
        consequence:
          'A later node could pair with an ancestor from the wrong branch and count a path that is not downward and connected.',
      },
    },
    performer: 'badger',
    room: "A mahogany spiral stairwell holds the tree; an arched side alcove borrows Two Sum's brass cabinet, warm light, and magnifying lens.",
    palace_wing: 'The Grand Spiral Stairwells',
    friction_model:
      'One depth-first visit per node; each branch adds a prefix pouch and takes it down when returning to its parent.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'java',
    method: 'tree DFS with a path-local prefix-frequency map',
    time: 'O(n) expected',
    space: 'O(n)',
    isMain: true,
  },
  {
    id: 'scene-book-memory-path-sum-all-downward-recursion-second-solution-v1',
    title: 'Recursive starts',
    imageName: 'path-sum-all-downward-recursion-second-solution-v1',
    itemIds: ['prep-trees-path-sum-to-k'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'recursive starts',
    source: 'root=[10,5,-3,3,2,null,11], k=8; 2 paths: 5→3 and -3→11',
    visible_motion:
      "Only Badger's rope tightens along a parent-to-child edge; no cabinet pouch moves.",
    anchor: [19, 61],
    sourceAnchor: [54, 40],
    ruleAnchor: [67, 45],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The two valid start lanterns glow while the root lantern stays dark.',
      'Zero endpoint tokens click below nodes 3 and 11.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'Neither successful path begins at the tree root, yet a recursive walk from the root finds both by restarting at descendants.',
      constraint_question:
        'Why is one root-to-leaf countdown insufficient to count every downward path?',
      invariant_rule:
        'pathSumToK(node,k) counts paths beginning at node plus all paths beginning in its left and right subtrees. countStartingAt follows only child edges and records an endpoint whenever its remaining target equals the current node value.',
      code_mapping: 'countStartingAt(root,k) + pathSumToK(left,k) + pathSumToK(right,k)',
      counterfactual: {
        scenario: 'Run countStartingAt only from root 10.',
        consequence: 'The valid paths 5→3 and -3→11 would both be missed.',
      },
    },
    performer: 'badger',
    room: 'The mahogany tree stairwell remains, but independent start lanterns and countdown ropes replace ancestor-prefix cabinet hooks.',
    palace_wing: 'The Grand Spiral Stairwells',
    friction_model:
      'For each of n possible starting nodes, descend its subtree while carrying one remaining-target value; a path can be revisited from several starts.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'recursive countdown from every node',
    time: 'O(nh) worst O(n²)',
    space: 'O(h) recursion stack',
    approachId: 'all-downward-path-recursion',
  },
  {
    id: 'scene-book-memory-continuous-subarray-sum-shared-cabinet-v1',
    title: 'Earliest remainder',
    imageName: 'continuous-subarray-sum-shared-cabinet-v1',
    itemIds: ['prep-prefix-sum-continuous-subarray-sum'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'remainder map',
    source: 'nums=[23,2,4,6,7], k=6; true; indices 1..2 are [2,4] with sum 6',
    visible_motion:
      'Dex holds the new 5:2 tag outside the cabinet while the wheel rests at 5 and the old 5:0 hook stays fixed.',
    anchor: [42, 40],
    sourceAnchor: [53, 82],
    ruleAnchor: [20, 35],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      "The wheel's brass pawl retains a short vibration at position 5.",
      'The fabric ribbon creases around exactly two adjacent sack sides.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'The 23 sack is outside the answer ribbon, yet its remainder-5 hook is essential to proving the enclosed 2 and 4 sacks sum to a multiple of 6.',
      constraint_question:
        'Why does matching remainder 5 at indices 0 and 2 certify the continuous two-sack span between them?',
      invariant_rule:
        'Equal prefix remainders differ by a multiple of k. The cabinet keeps the earliest index for each remainder, and only a gap of at least two indices proves a valid length-two-or-longer subarray.',
      code_mapping:
        'put(0,-1); accumulate remainder; containsKey(remainder); get(earliestIndex); if gap>=2 return true; else put unseen remainder',
      counterfactual: {
        scenario: 'What if Dex replaced 5:0 with the later 5:2 before checking distance?',
        consequence:
          'The witnessed distance would shrink to zero and the valid [2,4] span would be lost.',
      },
    },
    performer: 'dex',
    room: 'The same sunlit timber hall, brass hook cabinet, garden arch, and jute rug as Two Sum, now with a physical modulo wheel.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'One left-to-right sweep; each prefix remainder reaches its first-seen cabinet hook directly, and a repeat checks a two-sack distance.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'java',
    method: 'remainder map with earliest prefix index',
    time: 'O(n) expected',
    space: 'O(n) upper bound',
    isMain: true,
  },
  {
    id: 'scene-book-memory-continuous-subarray-sum-eligible-set-second-solution-v1',
    title: 'Eligible remainder set',
    imageName: 'continuous-subarray-sum-eligible-set-second-solution-v1',
    itemIds: ['prep-prefix-sum-continuous-subarray-sum'],
    imageWidth: 1672,
    imageHeight: 941,
    overlay: false,
    cue: 'eligible set',
    source: 'nums=[23,2,4,6,7], k=6; true; [2,4] at indices 1..2 has sum 6',
    visible_motion:
      "Only Dex's current 5 token moves toward the stationary set tray; the prefix strip is already complete.",
    anchor: [38, 30],
    sourceAnchor: [51, 62],
    ruleAnchor: [18, 38],
    temporal_mode: 'three-zone-depth',
    style_mode: 'grounded-physical',
    sensory_tells: [
      'The brass distance gate clicks at exactly two prefix positions.',
      'The green true seal closes over the stitched two-sack ribbon.',
    ],
    event_effects: [],
    causal_inference: {
      visual_paradox:
        'The set stores no index, yet it can enforce a minimum subarray length of two.',
      constraint_question:
        'How does the delayed admission gate replace the earliest-index distance check?',
      invariant_rule:
        'Before testing end, the eligible set contains prefix remainders from boundaries at most end-2. If prefix[end] is present, an equal earlier remainder exists at least two positions away, so their difference is divisible by k.',
      code_mapping:
        'build prefix array; for end>=2: add(prefix[end-2]); if set contains prefix[end] return true',
      counterfactual: {
        scenario: 'Admit prefix[end-1] into the set before testing end.',
        consequence:
          'A one-element divisible span could be accepted even though the problem requires at least two elements.',
      },
    },
    performer: 'dex',
    room: 'The amber timber hall and modulo wheel remain, but a shallow set tray of value-only tokens replaces indexed cabinet pouches.',
    palace_wing: 'The Sunlit Linear Pantry & Workshop Runways',
    friction_model:
      'First build n+1 prefix remainders, then sweep endpoints while admitting only prefix values at least two boundary positions old into a set.',
    asset_version: 'v1',
    publication_state: 'published',
    codeLanguage: 'go',
    method: 'prefix remainder array and delayed eligible set',
    time: 'O(n) expected',
    space: 'O(n)',
    approachId: 'eligible-remainder-set',
  },
];
