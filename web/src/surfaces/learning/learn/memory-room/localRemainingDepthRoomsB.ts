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

type Seed = Omit<DepthRoom, 'facts' | 'hotspots'> & Readonly<{ stages: readonly Stage[] }>;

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
    hotspots: stages.map(({ id, label, value, x, y, code }) => ({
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

export const remainingDepthRoomsB: Readonly<Record<string, DepthRoom>> = {
  'heap-operations': build({
    roomId: 'free-heap-operations-depth-v3-2026-10-27',
    canonicalName: 'Heap Operations',
    domain: 'Min heap',
    imagePath: '/assets/memory-scene-previews/free-heap-operations-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'min heap',
    turn: 'Bruno lifts the root bun marked 3 while every child beneath it is larger.',
    action: 'Bruno lifts the root bun marked 3 while every child beneath it is larger.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Build the level-filled heap',
        value: 'Five order tags, 5 3 8 1 4, feed the bakery heap one by one.',
        detail:
          'Insert appends at the next array slot and sifts the newcomer upward. After five inserts the heap is [1,3,8,5,4].',
        code: 'h.a = append(h.a, v); h.siftUp(len(h.a) - 1)',
        x: 21,
        y: 78,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Remove only the root',
        value: 'The basket already holds 1; Bruno now lifts 3 from the four-bun heap [3,4,8,5].',
        detail:
          'For each extract, move the last bun to the root and sift it down the smaller-child path.',
        code: 'min := h.a[0]; h.a[0] = h.a[last]; h.a = h.a[:last]; h.siftDown(0)',
        x: 54,
        y: 29,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Return the smallest twice',
        value: 'The first two calls return 1 and 3; the remaining heap is [4,5,8].',
        detail:
          'A complete tree keeps either sift to one root-to-leaf path, O(log n) per operation.',
        code: 'return min',
        x: 84,
        y: 73,
      },
    ],
    probe: {
      room: 'the flour-dusted brass-tray bakery with a level-filled bread heap',
      who: 'canonical LinearBits Bruno',
      impossible: 'Bruno can take the smallest bun from the top without inspecting every tray.',
      means:
        'Every parent is no larger than its children; replace the root with the last item and repair only one downward path.',
    },
  }),
  'sorted-matrix-search-core': build({
    roomId: 'free-sorted-matrix-search-depth-v3-2026-10-27',
    canonicalName: 'Search a Sorted Matrix',
    domain: 'Staircase search',
    imagePath: '/assets/memory-scene-previews/free-sorted-matrix-search-leo-v7-rug-2026-11-04.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'target-found exit',
        action:
          'Destiny peeks from the lower-left hatch beside a sealed 9 envelope as Leo returns [2,2] on finding the target.',
      },
    ],
    mode: 'staircase search',
    turn: 'Leo opens the 9 mailbox after a left-left-down-down walk from the top-right corner.',
    action: 'Leo opens the 9 mailbox after a left-left-down-down walk from the top-right corner.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Start at the top-right',
        value: 'The 5×5 mailbox wall starts the target-9 walk at 15 in row 0, column 4.',
        detail:
          'The top-right cell is the comparison corner: each remaining row grows rightward and each column grows downward.',
        code: 'i, j := 0, len(mat[0])-1',
        x: 61,
        y: 15,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Retire a row or column',
        value:
          '15 and 11 are too large, so Leo steps left; 7 and 8 are too small, so he steps down.',
        detail:
          'A too-large corner excludes its whole column; a too-small corner excludes its whole row.',
        code: 'if mat[i][j] > key { j-- } else if mat[i][j] < key { i++ }',
        x: 48,
        y: 28,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Open the matching mailbox',
        value: 'The fifth inspection reaches 9 at [2,2].',
        detail: 'At most m+n-1 inspections cross the wall; walking out of bounds returns [-1,-1].',
        code: 'if mat[i][j] == key { return [2]int{i, j} }',
        x: 43,
        y: 46,
      },
    ],
    probe: {
      room: 'the brass post-office wall with five rows and five columns of ordered mailboxes',
      who: 'canonical LinearBits Leo',
      impossible: 'A single comparison seals an entire column or row of unopened mailboxes.',
      means:
        'From the top-right corner, a value above the key eliminates its column and a value below the key eliminates its row.',
    },
  }),
  'department-salaries-core': build({
    roomId: 'free-department-salaries-depth-v3-2026-10-27',
    canonicalName: 'Department Top Three Salaries',
    domain: 'Grouped distinct ranking',
    imagePath: '/assets/memory-scene-previews/free-department-salaries-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'grouped distinct ranking',
    turn: 'Ness slides the prize bar below IT’s third distinct salary rung, leaving Jen outside.',
    action: 'Ness slides the prize bar below IT’s third distinct salary rung, leaving Jen outside.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Separate the departments',
        value: 'IT and Ops each get their own salary ladder.',
        detail:
          'Group only employees whose department exists, then rank salaries within each department.',
        code: 'if _, exists := deptNames[emp.DepartmentID]; exists { groupedEmployees[emp.DepartmentID] = append(groupedEmployees[emp.DepartmentID], emp) }',
        x: 26,
        y: 27,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'One rung per distinct salary',
        value:
          'Joe and Ray share IT’s 85k rung, so 70k is the third rung despite four envelopes above the bar.',
        detail:
          'Deduplicate and sort salaries descending; this matches SQL DENSE_RANK rather than row number.',
        code: 'uniqueSalariesMap := make(map[int]bool); for _, emp := range deptEmployees { uniqueSalariesMap[emp.Salary] = true }; uniqueSalaries := make([]int, 0, len(uniqueSalariesMap)); for sal := range uniqueSalariesMap { uniqueSalaries = append(uniqueSalaries, sal) }; sort.Slice(uniqueSalaries, func(i, j int) bool { return uniqueSalaries[i] > uniqueSalaries[j] })',
        x: 27,
        y: 37,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Keep every envelope on three rungs',
        value: 'IT keeps Max, Joe, Ray, Will; Ops keeps Hal and Sam. Jen is fourth-rung IT.',
        detail:
          'Six employee rows qualify; ties remain together and department rankings never mix.',
        code: 'for i := 0; i < limit; i++ { topSalariesSet[uniqueSalaries[i]] = true }; if topSalariesSet[emp.Salary] { deptHighEarners = append(deptHighEarners, Result{Department: deptName, Employee: emp.Name, Salary: emp.Salary}) }',
        x: 76,
        y: 37,
      },
    ],
    probe: {
      room: 'the records office with separate IT and Ops pay ladders',
      who: 'canonical LinearBits Ness',
      impossible: 'Four IT people stand above a bar that admits only the top three rungs.',
      means:
        'Rank distinct salary amounts separately per department; equal pay shares one dense rank and all tied people qualify.',
    },
  }),
  subsets: build({
    roomId: 'free-subsets-depth-v3-2026-10-27',
    canonicalName: 'Subsets',
    domain: 'Backtracking',
    imagePath: '/assets/memory-scene-previews/free-subsets-depth-v4-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'backtracking',
    turn: 'Dex slips the leaf into a copied apple-and-bicycle pouch after passing a one-way choice gate.',
    action:
      'Dex slips the leaf into a copied apple-and-bicycle pouch after passing a one-way choice gate.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Seed an empty path',
        value: 'Apple, bicycle, and leaf stand for the ordered input [1,2,3].',
        detail: 'Begin at index 0 with an empty path and an empty result list.',
        code: 'res := make([][]int, 0); btSubsets(a, 0, []int{}, &res)',
        x: 43,
        y: 80,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Save a separate pouch',
        value:
          'The display includes the empty pack and each partial path; Dex copies the current pouch before trying another choice.',
        detail:
          'Saving a copy at every recursive node includes the empty subset and avoids aliasing a mutable path.',
        code: 'row := make([]int, len(path)); copy(row, path); *res = append(*res, row)',
        x: 75,
        y: 26,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Choose only to the right',
        value: 'From apple and bicycle, the next allowed choice is leaf, producing [1,2,3].',
        detail:
          'The next call begins at i+1, so permutations such as [2,1] never duplicate a subset; eight subsets result.',
        code: 'for i := idx; i < len(a); i++ { btSubsets(a, i+1, append(path, a[i]), res) }',
        x: 50,
        y: 51,
      },
    ],
    probe: {
      room: 'the stitched pouch workshop with three ordered object choices and one-way brass gates',
      who: 'canonical LinearBits Dex',
      impossible:
        'A pouch can be saved before it receives an object, and the same three objects yield eight distinct packs.',
      means:
        'Copy the current path at every node, then recurse only on later indices so each subset has one construction order.',
    },
  }),
  'number-of-islands': build({
    roomId: 'free-number-of-islands-depth-v3-2026-10-27',
    canonicalName: 'Number of Islands',
    domain: 'Grid flood fill',
    imagePath: '/assets/memory-scene-previews/free-number-of-islands-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'water-or-bounds recursive guard',
        action:
          'Destiny peers from the lower-right trap door over a water tile where the flood fill stops without counting land.',
      },
    ],
    mode: 'grid flood fill',
    turn: 'Badger presses one land tile down while the connected four-way cluster drains into the tray.',
    action:
      'Badger presses one land tile down while the connected four-way cluster drains into the tray.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Scan every tile',
        value: 'The 4×5 tray has land rows 11000, 11001, 00101, 00011.',
        detail: 'A new unvisited land tile starts exactly one island and triggers a flood fill.',
        code: "for r := 0; r < m; r++ { for c := 0; c < n; c++ { if grid[r][c] == '1' { cnt++; btFloodFill(grid, m, n, r, c) } } }",
        x: 58,
        y: 65,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Sink a visited land tile',
        value: 'The pressed moss tile turns to water so the scan cannot count it again.',
        detail: 'Bounds and water stop recursion; changing land to water is the visited mark.',
        code: "if r < 0 || r >= m || c < 0 || c >= n || grid[r][c] != '1' { return }; grid[r][c] = '0'",
        x: 29,
        y: 35,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Follow only four shared edges',
        value: 'The left 2×2 patch, center singleton, and right bent patch make three islands.',
        detail: 'Diagonal touching never joins islands; each cell is visited at most once, O(mn).',
        code: 'btFloodFill(grid, m, n, r+1, c); btFloodFill(grid, m, n, r-1, c); btFloodFill(grid, m, n, r, c+1); btFloodFill(grid, m, n, r, c-1)',
        x: 77,
        y: 65,
      },
    ],
    probe: {
      room: 'the moss-and-water garden tile tray with a four-neighbor drainage mechanism',
      who: 'canonical LinearBits Badger',
      impossible:
        'One pressed land tile makes its whole edge-connected patch disappear from later counts.',
      means:
        'Flood fill marks every four-neighbor land tile visited, so each connected component raises the count once.',
    },
  }),
  'binary-search': build({
    roomId: 'free-binary-search-depth-v4-2026-10-28',
    canonicalName: 'Binary Search',
    domain: 'Binary search',
    imagePath: '/assets/memory-scene-previews/free-binary-search-depth-v5-rug-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'binary search',
    turn: 'Ness closes one shutter over the left three jars after the midpoint 3 falls below target 9.',
    action:
      'Ness closes one shutter over the left three jars after the midpoint 3 falls below target 9.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Bound the sorted shelf',
        value: 'Six jars read [-1,0,3,5,9,12], with target 9 hanging above.',
        detail: 'The inclusive search window begins at indices 0 through 5.',
        code: 'lo, hi := 0, len(nums)-1',
        x: 47,
        y: 52,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Discard the left half',
        value:
          'The first midpoint is index 2, value 3; the shutter removes indices 0,1,2 together.',
        detail: 'Since 3 < 9 and the shelf is sorted, no discarded jar can contain 9; next lo=3.',
        code: 'mid := lo + (hi-lo)/2; if nums[mid] < target { lo = mid + 1 }',
        x: 49,
        y: 35,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Return index four',
        value: 'The next midpoint is index 4, value 9, so the search returns 4.',
        detail:
          'If the bounds cross without equality, return -1; each stroke halves the interval, O(log n).',
        code: 'if nums[mid] == target { return mid }',
        x: 73,
        y: 53,
      },
    ],
    probe: {
      room: 'the orderly jam pantry with a brass middle caliper and a halving shutter',
      who: 'canonical LinearBits Ness',
      impossible:
        'Ness closes a shutter over three unopened jars after testing only the middle one.',
      means:
        'Sorted order proves that when nums[mid] is below target, every item through mid is too small; set lo to mid+1.',
    },
  }),
};
