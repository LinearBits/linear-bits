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

export const remainingDepthRoomsZ: Readonly<Record<string, DepthRoom>> = {
  'prep-hash-maps-find-kth-largest': build({
    roomId: 'hash-maps-kth-largest-last-pivot-depth-v1-2026-10-29',
    canonicalName: 'Find Kth Largest',
    domain: 'Hash maps · iterative last-pivot quickselect',
    imagePath:
      '/assets/memory-scene-previews/hash-maps-kth-largest-last-pivot-depth-v1-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Tya moves the rightmost pivot 4 into rank three, then searches only the right side for the second-largest weight.',
    performer: 'tya',
    mode: 'partition in place around the last weight and narrow to rank n-k',
    action: 'Tya carries the last weight 4 to its settled socket at index three.',
    stages: [
      {
        id: 'rank',
        slot: 'data',
        label: 'Mark the target rank',
        value: 'Input weights are [3,2,1,5,6,4]; k=2 means ascending target index 6-2=4.',
        detail: 'Full verified input: a=[3,2,1,5,6,4], k=2. Target value: 5 at zero-based rank 4.',
        code: 'target := len(a) - k; lo, hi := 0, len(a)-1',
        x: 16,
        y: 56,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Settle the last pivot',
        value:
          'The rightmost input weight 4 settles at index 3; the first partition reads [3,2,1,4 | 6,5].',
        detail: 'The target index 4 lies to the right of pivot index 3, so the left side closes.',
        code: 'pivot := a[hi]; store := lo; for i := lo; i < hi; i++ { if a[i] <= pivot { a[i], a[store] = a[store], a[i]; store++ } }; a[store], a[hi] = a[hi], a[store]; return store',
        x: 59,
        y: 46,
      },
      {
        id: 'select',
        slot: 'turn',
        label: 'Keep only the target side',
        value: 'The next right-side pivot 5 settles at index 4, so the result cup holds 5.',
        detail:
          'After p=3, move lo to 4. The next partition returns p=4=target and the answer is 5.',
        code: 'for lo < hi { p := partitionKth(a, lo, hi); if p == target { return a[p] }; if p < target { lo = p + 1 } else { hi = p - 1 } }; return a[lo]',
        x: 88,
        y: 57,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry three-rack weight bench with input, first partition, and selected result',
      who: 'canonical Tya in her pink T hoodie, moving the last weight as a pivot',
      impossible:
        'Pivot 4 closes the left side at index 3 while the second-largest answer 5 is still on the right.',
      means:
        'Convert kth largest to ascending rank n-k, partition around the last element, and keep only the side containing that rank.',
    },
  }),
  'prep-hash-maps-find-k-closest-to-center': build({
    roomId: 'hash-maps-k-closest-center-depth-v4-2026-10-28',
    canonicalName: 'Find K Closest to Center',
    domain: 'Hash maps · sort by squared distance and take k',
    imagePath:
      '/assets/memory-scene-previews/hash-maps-k-closest-center-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness selects the two nearest coordinate flags on the pantry map without measuring square roots.',
    performer: 'ness',
    mode: 'sort all points by squared distance and take the first k',
    action: 'Ness moves the two nearest pin flags into the output tray.',
    stages: [
      {
        id: 'points',
        slot: 'data',
        label: 'Read the whole map',
        value: 'Four coordinate flags stand at (1,3), (-2,2), (5,8), and (0,1).',
        detail:
          'Full verified input: points=[(1,3),(-2,2),(5,8),(0,1)], k=2. Target: (0,1) and (-2,2), in either order.',
        code: 'func distSq(p [2]int) int { return p[0]*p[0] + p[1]*p[1] }',
        x: 69,
        y: 36,
      },
      {
        id: 'distance',
        slot: 'anchor',
        label: 'Compare squared lengths',
        value:
          'The squared distances are 10, 8, 89, and 1; the farthest pin cannot fit among two nearest.',
        detail:
          'Squared distance preserves distance order without a square root. Sort all four flags by their squared distances.',
        code: 'cp := append([][2]int(nil), pairs...); sort.Slice(cp, func(i, j int) bool { return distSq(cp[i]) < distSq(cp[j]) })',
        x: 56,
        y: 67,
      },
      {
        id: 'nearest',
        slot: 'turn',
        label: 'Keep the two nearest flags',
        value: 'The output tray holds (0,1) at distance² 1 and (-2,2) at distance² 8.',
        detail:
          'For the complete four-point sample and k=2, return exactly the two nearest points; their order is immaterial.',
        code: 'if k > len(cp) { k = len(cp) }; return cp[:k]',
        x: 75,
        y: 80,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry map table with four coordinate flags and a two-slot tray',
      who: 'canonical Ness comparing the flags with a brass distance rule',
      impossible:
        'A flag visually far to the right is offered beside the near flags, but the two-slot tray rejects it.',
      means:
        'Compare squared distances, sort the flags, then move the first k into the output tray.',
    },
  }),
  'prep-hash-maps-find-most-popular-cost-books': build({
    roomId: 'hash-maps-popular-cost-books-depth-v3-2026-10-27',
    canonicalName: 'Find Most Popular Cost Books',
    domain: 'Hash maps · frequency by cost then stable filtering',
    imagePath:
      '/assets/memory-scene-previews/hash-maps-popular-cost-books-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness chooses books A, C, and F because their shared price has the largest tally.',
    performer: 'ness',
    mode: 'count equal costs and keep all books at the modal cost',
    action: 'Ness lifts three ten-cost books into a felt-lined basket.',
    stages: [
      {
        id: 'shelf',
        slot: 'data',
        label: 'Read every book and price',
        value: 'The shelf holds A:10, B:20, C:10, D:30, E:20, F:10 in that order.',
        detail:
          'Full verified input: books=[(A,10),(B,20),(C,10),(D,30),(E,20),(F,10)]. Target IDs: [A,C,F].',
        code: 'costCount := make(map[int]int); for _, b := range bookList { costCount[b.Cost]++ }',
        x: 63,
        y: 35,
      },
      {
        id: 'tally',
        slot: 'anchor',
        label: 'Find the busiest price pigeonhole',
        value: 'Cost 10 has three marks, cost 20 has two, and cost 30 has one.',
        detail:
          'The most popular cost is the price with the largest frequency, not the most expensive book.',
        code: 'bestCost, bestCnt := 0, 0; for cost, cnt := range costCount { if cnt > bestCnt { bestCnt = cnt; bestCost = cost } }',
        x: 60,
        y: 64,
      },
      {
        id: 'basket',
        slot: 'turn',
        label: 'Collect all books at that cost',
        value: 'A, C, and F enter the basket in their original shelf order.',
        detail: 'Return all IDs whose cost has the maximum count: [A,C,F].',
        code: 'var ids []string; for _, b := range bookList { if b.Cost == bestCost { ids = append(ids, b.ID) } }; return ids',
        x: 78,
        y: 80,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry bookshelf with cost pigeonholes and a felt basket',
      who: 'canonical Ness sorting priced miniature books',
      impossible: 'The most expensive D book stays on the shelf while cheaper A, C, and F win.',
      means:
        'Popularity measures how often a cost appears; first tally prices, then retain every original book with the most common price.',
    },
  }),
  'prep-hash-maps-find-top-k-frequent-elements': build({
    roomId: 'hash-maps-top-k-frequent-depth-v4-2026-10-28',
    canonicalName: 'Find Top K Frequent Elements',
    domain: 'Hash maps · count then visit frequency buckets descending',
    imagePath: '/assets/memory-scene-previews/top-k-frequent-shared-cabinet-v1.png',
    imageWidth: 1671,
    imageHeight: 941,
    plateApproved: true,
    turn: 'Dex fills two output slots from the tallest frequency drawers while Quest watches the shared count pouches.',
    performer: 'dex',
    mode: 'frequency buckets from highest count downward',
    action: 'Dex moves value 1 from count-three and value 2 from count-two into the output tray.',
    supportingCharacters: [
      {
        id: 'prof-quest',
        role: 'witness',
        mode: 'shared frequency cabinet',
        action: 'Quest holds the lens over counts 1→3, 2→2, 3→1.',
      },
    ],
    stages: [
      {
        id: 'numbers',
        slot: 'data',
        label: 'Count every number block',
        value: 'The input blocks read 1,1,1,2,2,3; the requested capacity is k=2.',
        detail: 'Full verified input: nums=[1,1,1,2,2,3], k=2. Target elements: [1,2].',
        code: 'freq := make(map[int]int); for _, x := range a { freq[x]++ }',
        x: 51,
        y: 49,
      },
      {
        id: 'buckets',
        slot: 'anchor',
        label: 'Arrange by frequency',
        value: 'The grouped bins show 1×3, 2×2, and 3×1.',
        detail:
          'Make one bucket per possible frequency, then walk from the largest occupied count down.',
        code: 'buckets := make([][]int, len(a)+1); for num, cnt := range freq { buckets[cnt] = append(buckets[cnt], num) }',
        x: 65,
        y: 64,
      },
      {
        id: 'top',
        slot: 'turn',
        label: 'Fill exactly two slots',
        value: 'The output slots hold 1 and 2; the lone 3 stays outside.',
        detail: 'The sample has distinct frequencies, so [1,2] is the unambiguous top-two set.',
        code: 'var res []int; for i := len(buckets)-1; i >= 0 && len(res) < k; i-- { for _, num := range buckets[i] { res = append(res, num); if len(res) == k { break } } }; return res',
        x: 76,
        y: 81,
      },
    ],
    probe: {
      room: 'the timber counting hall with the shared cabinet, frequency drawers, and two-slot output tray',
      who: 'canonical Dex sorting frequency drawers while Quest witnesses the count cabinet',
      impossible:
        'The single 3 is a valid input block but has no room in the two-slot answer tray.',
      means: 'Count appearances first, then fill k slots by descending frequency.',
    },
  }),
  'prep-hash-maps-find-top-k-tweet-words-in-last': build({
    roomId: 'hash-maps-top-k-tweet-window-depth-v4-2026-10-28',
    canonicalName: 'Find Top K Tweet Words in Last Window',
    domain: 'Hash maps · inclusive time window and ranked counts',
    imagePath:
      '/assets/memory-scene-previews/hash-maps-top-k-tweet-window-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness slides a five-minute brass window over the tweet slips and selects CAT before DOG.',
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'word iteration',
        action: 'Buffer holds a DOG word tile beside the ranked tray.',
      },
    ],
    mode: 'filter by inclusive time then rank word frequencies',
    action: 'Ness drops the CAT and DOG slips into first and second place.',
    stages: [
      {
        id: 'timeline',
        slot: 'data',
        label: 'Locate the full tweet timeline',
        value: 'CAT@3, DOG@6, CAT@7, FOX@9, CAT@10, DOG@12 hang on the rail.',
        detail:
          'Full verified input: tweets=[(cat,3),(dog,6),(cat,7),(fox,9),(cat,10),(dog,12)], now=10, window=5, k=2. Target: [cat,dog].',
        code: 'counts := make(map[string]int); for _, tw := range tweets { if tw.Time > now || now-tw.Time > window { continue }; counts[tw.Word]++ }',
        x: 67,
        y: 40,
      },
      {
        id: 'window',
        slot: 'anchor',
        label: 'Count only slips from 5 through 10',
        value: 'CAT@3 is too old and DOG@12 is future; inside the window CAT=2, DOG=1, FOX=1.',
        detail:
          'The lower boundary now-window and upper boundary now are both included. DOG wins the one-count tie alphabetically over FOX.',
        code: 'items := make([]wordFreq, 0, len(counts)); for word, cnt := range counts { items = append(items, wordFreq{word, cnt}) }; sort.Slice(items, func(i, j int) bool { if items[i].cnt != items[j].cnt { return items[i].cnt > items[j].cnt }; return items[i].word < items[j].word })',
        x: 71,
        y: 68,
      },
      {
        id: 'rank',
        slot: 'turn',
        label: 'Take the first two ranked words',
        value: 'The brass output tray places CAT first and DOG second.',
        detail:
          'With now=10 and the last 5 time units, return [cat,dog]; FOX loses the alphabetical tie with DOG.',
        code: 'if k > len(items) { k = len(items) }; res := make([]string, k); for i := 0; i < k; i++ { res[i] = items[i].word }; return res',
        x: 62,
        y: 83,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry clock rail with a sliding five-unit bracket and ranking tray',
      who: 'canonical Ness filtering dated paper slips',
      impossible:
        'An older CAT slip and a future DOG slip remain visible but cannot affect the current rank.',
      means:
        'Count only timestamps inside the inclusive recent window, then rank by count and alphabetic tie order.',
    },
  }),
  'prep-hash-maps-find-x-to-make-array-sum-to-k': build({
    roomId: 'hash-maps-cap-sum-x-depth-v3-2026-10-27',
    canonicalName: 'Find X to Make Array Sum to K',
    domain: 'Hash maps · monotone capped sum and binary search',
    imagePath: '/assets/memory-scene-previews/hash-maps-cap-sum-x-depth-v6-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness lowers the pantry bar at x=3 so the four measured portions total exactly nine.',
    performer: 'ness',
    mode: 'binary search a monotone cap',
    action: 'Ness slides the brass cap ruler down to height three.',
    stages: [
      {
        id: 'bars',
        slot: 'data',
        label: 'Read all original heights',
        value: 'Four wooden bars have heights 1, 2, 5, and 8; the required total is 9.',
        detail: 'Full verified input: nums=[1,2,5,8], k=9. Target cap: x=3.',
        code: 'sort.Ints(a); lo, hi := a[0], a[len(a)-1]',
        x: 64,
        y: 36,
      },
      {
        id: 'cap',
        slot: 'anchor',
        label: 'Test a cap without changing small bars',
        value: 'The x=3 rail leaves 1 and 2 intact and clips 5 and 8 to 3, giving 1+2+3+3=9.',
        detail: 'A lower rail x=2 gives only 1+2+2+2=7; capped sum never decreases as x rises.',
        code: 'for lo < hi { mid := lo + (hi-lo)/2; if cappedSum(a, mid) >= target { hi = mid } else { lo = mid + 1 } }',
        x: 74,
        y: 56,
      },
      {
        id: 'sum',
        slot: 'turn',
        label: 'Return the first cap reaching the target',
        value: 'The four output trays hold 1, 2, 3, and 3 beads; the total plaque reads 9.',
        detail:
          'Return the smallest cap whose capped sum reaches k; the sample happens to reach exactly 9 at x=3.',
        code: 'return lo',
        x: 76,
        y: 77,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry height bars, sliding cap ruler, and four bead trays',
      who: 'canonical Ness lowering a brass limit rail',
      impossible:
        'Tall bars lose height while the shorter 1 and 2 bars are untouched, yet the total lands exactly on nine.',
      means:
        'Apply min(value,x) to every bar; the monotone total allows binary search for the smallest cap reaching k.',
    },
  }),
  'prep-hash-maps-find-year-with-most-population': build({
    roomId: 'hash-maps-peak-population-year-depth-v3-2026-10-27',
    canonicalName: 'Find Year With Most Population',
    domain: 'Hash maps · difference events and earliest peak',
    imagePath:
      '/assets/memory-scene-previews/hash-maps-peak-population-year-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness points to 1960 where all three lifetime ribbons overlap for the first time.',
    performer: 'ness',
    mode: 'birth adds one, year after inclusive death subtracts one',
    action: 'Ness moves the year marker to 1960 beneath three overlapping ribbons.',
    stages: [
      {
        id: 'lifetimes',
        slot: 'data',
        label: 'Read all inclusive lifetimes',
        value: 'One cloth ribbon spans 1950–1961; two more each span 1960–1971.',
        detail:
          'Full verified input: lives=[[1950,1961],[1960,1971],[1960,1971]]. Target earliest peak year: 1960.',
        code: 'delta := make(map[int]int); for _, y := range years { birth, death := y[0], y[1]; delta[birth]++; delta[death+1]-- }',
        x: 72,
        y: 35,
      },
      {
        id: 'events',
        slot: 'anchor',
        label: 'Apply births and delayed departures',
        value: 'Population is 1 from 1950; both 1960 births raise the count to 3.',
        detail:
          'A death year still counts as alive. Its negative event belongs to death+1, not the labeled death year.',
        code: 'yearKeys := make([]int, 0, len(delta)); for yr := range delta { yearKeys = append(yearKeys, yr) }; sort.Ints(yearKeys); pop, bestPop, bestYear := 0, 0, 0; for _, yr := range yearKeys { pop += delta[yr]; if pop > bestPop { bestPop = pop; bestYear = yr } }',
        x: 55,
        y: 69,
      },
      {
        id: 'peak',
        slot: 'turn',
        label: 'Keep the first maximum',
        value: 'At the 1960 marker, three ribbons cross the same year; the peak begins there.',
        detail:
          'A strict greater-than update preserves the earliest year on a tied peak. Return 1960.',
        code: 'return bestYear',
        x: 72,
        y: 74,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry life-ribbon rack and brass year marker',
      who: 'canonical Ness stacking three population counters at 1960',
      impossible:
        'A ribbon ending in 1961 stays present through its death year, while two new ribbons join in 1960.',
      means:
        'Apply +1 at birth and -1 after the inclusive death; sweep years and update only on a strictly larger population.',
    },
  }),
  'prep-hash-maps-object-as-key': build({
    roomId: 'hash-maps-object-as-key-depth-v3-2026-10-27',
    canonicalName: 'Object as Key',
    domain: 'Hash maps · composite value key',
    imagePath: '/assets/memory-scene-previews/hash-maps-object-as-key-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness tests student keys with both ID and name cutouts before opening grade drawers.',
    performer: 'ness',
    mode: 'look up a comparable two-field key',
    action:
      'Ness aligns the 1/Ana key with its matching grade drawer while holding the unmatched 1/Ben key aside.',
    stages: [
      {
        id: 'student',
        slot: 'data',
        label: 'Read both fields on every student key',
        value:
          'Student keys are 1/Ana, 2/Ben, 3/Cleo, and 1/Ben; grade drawers are 1/Ana:95, 2/Ben:80, 4/Dan:70.',
        detail:
          'Full verified input: students=[(1,Ana),(2,Ben),(3,Cleo),(1,Ben)], grades={(1,Ana):95,(2,Ben):80,(4,Dan):70}. Target matches: (1,Ana):95 and (2,Ben):80.',
        code: 'gradeOf := make(map[Student]int, len(grades)); for _, row := range grades { gradeOf[row.Student] = row.Grade }',
        x: 34,
        y: 69,
      },
      {
        id: 'match',
        slot: 'anchor',
        label: 'Match ID and name together',
        value:
          'The 1/Ana and 2/Ben cutouts fit; 1/Ben does not fit 1/Ana despite sharing its number.',
        detail:
          'Composite equality prevents an ID-only collision and a name-only collision; unmatched students are skipped.',
        code: 'result := make([]Graded, 0, len(students)); for _, s := range students { if grade, ok := gradeOf[s]; ok { result = append(result, Graded{Student: s, Grade: grade}) } }',
        x: 70,
        y: 43,
      },
      {
        id: 'records',
        slot: 'turn',
        label: 'Keep matched records in input order',
        value: 'The output mat shows 1/Ana→95 followed by 2/Ben→80.',
        detail:
          'For the full student list, return exactly the two matched grade records in student order.',
        code: 'return result',
        x: 51,
        y: 85,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry records counter with two-cutout student keys and grade drawers',
      who: 'canonical Ness trying a composite paper key in a brass drawer',
      impossible:
        'The key labeled 1/Ben cannot open the 1/Ana drawer even though both begin with 1.',
      means: 'Use both ID and name as a comparable map key, then emit only exact matches.',
    },
  }),
  'prep-hash-maps-sort-pairs': build({
    roomId: 'hash-maps-sort-pairs-depth-v3-2026-10-27',
    canonicalName: 'Sort Pairs',
    domain: 'Hash maps · successor lookup and chain start',
    imagePath: '/assets/memory-scene-previews/hash-maps-sort-pairs-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: 'Ness snaps shuffled A→B, B→C, and C→D link cards into one continuous rail.',
    performer: 'ness',
    mode: 'find the source absent from destinations and follow successors',
    action: 'Ness links the B→C card between A→B and C→D.',
    stages: [
      {
        id: 'pairs',
        slot: 'data',
        label: 'Read the shuffled pair cards',
        value: 'Three loose cards read C→D, A→B, and B→C in that shuffled input order.',
        detail:
          'Full verified input: inputMap={A:B, B:C, C:D}. Target route: ["A-B","B-C","C-D"]. The loose cards are shown shuffled.',
        code: 'dest := make(map[string]bool, len(inputMap)); for _, v := range inputMap { dest[v] = true }',
        x: 48,
        y: 85,
      },
      {
        id: 'start',
        slot: 'anchor',
        label: 'Find the unmatched start',
        value: 'A appears as a source but never a destination, so the chain must begin at A.',
        detail:
          'The source not present among destination values is the unique head of this unbranched chain.',
        code: 'var start string; for k := range inputMap { if !dest[k] { start = k; break } }',
        x: 19,
        y: 61,
      },
      {
        id: 'chain',
        slot: 'turn',
        label: 'Follow successor links',
        value: 'The finished rail orders A→B, B→C, C→D and ends at D.',
        detail:
          'Walk from A through the successor map until no next pair remains; return three origin-destination strings in route order.',
        code: 'var route []string; cur := start; for { next, ok := inputMap[cur]; if !ok { break }; route = append(route, cur+"-"+next); cur = next }; return route',
        x: 60,
        y: 62,
      },
    ],
    probe: {
      room: 'the Sunlit Linear Pantry brass link rail with three loose successor cards',
      who: 'canonical Ness joining the middle card to its neighbors',
      impossible: 'The cards arrive C→D, A→B, B→C but form one uninterrupted A-to-D route.',
      means:
        'Map each source to its destination, identify the source never used as a destination, and follow the chain.',
    },
  }),
};
