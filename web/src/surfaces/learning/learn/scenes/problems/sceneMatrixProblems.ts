import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical matrices memory records.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs and stacks & queues
 * are authored directly in Scene Book shape (`sceneGraphProblems.ts`,
 * `sceneStackQueueProblems.ts`). Matrices had neither: the only text in the app
 * was whatever `buildDataStructureMemoryHub.ts` synthesized from
 * `problemBriefs.ts`, and a generated invariant ("During <Pattern>, preserve
 * this rule: …") is a label, not something a learner can reconstruct code from.
 * These records are hand-authored and are the canonical source — the memory
 * hub, the Scene Book, and any future `memorize-matrix` palace should read from
 * here rather than restate an invariant, because two copies of an invariant is
 * one copy too many. Where the card manifest already carried a hand-written
 * override (battleships, crossword, longest line, meeting point, nearest
 * bikes), that wording is preserved in substance and sharpened here.
 *
 * Ids are catalog item ids; `studioItemId` carries the plugin id that the
 * "Open problem" link resolves when it differs (only the foundation-course
 * `sorted-matrix-search-core` does).
 *
 * Families group by mechanism, not by topic label, so facing pages compare.
 * Two of the manifest's five groups were split because they were not worth
 * contrasting as written: `matrix-search-staircase` also held the two Manhattan
 * distance problems, which share no mechanism with a staircase walk (they are
 * now `matrix-manhattan-field`), and `matrix-boundary-walk` also held
 * battleships and crossword, which never walk a boundary at all (they are now
 * `matrix-single-pass-scan`). The remaining families keep the manifest's ids.
 */
const MATRIX_SCENE_PROBLEMS = [
  {
    id: 'sorted-matrix-search-core',
    family: 'matrix-search-staircase',
    title: 'Search a sorted matrix',
    invariant:
      'The pointer always sits at the top-right corner of the rectangle that has not been ruled out, so everything above it and to its right is already eliminated and the key, if present, is still inside that rectangle.',
    steps: [
      'Start at row 0 of the last column, a corner where one neighbor is smaller and the other is larger (the bottom-left is the only other such corner).',
      'Return the coordinates on a match; move left when the cell is bigger than the key, move down when it is smaller.',
      'Stop when the column index falls below 0 or the row index passes the last row, and report [-1, -1].',
    ],
    mnemonic: 'From the top-right: too big, step left; too small, step down.',
    pitfall:
      'Starting at the top-left (or bottom-right) corner — there both neighbors move the same way, so a comparison cannot say whether to go right or down; a greedy "right while smaller, else down" walk misses key 2 in [[1, 4], [2, 5]].',
    edgeCases: [
      'A key below mat[0][0] walks off the left edge; a key above the last value walks off the bottom — both need the loop guard, not a special case.',
      'A single row or a single column still works: the staircase collapses into a linear scan.',
      'With duplicates the walk returns some occurrence, not necessarily the first one.',
      'An empty matrix must return [-1, -1] before mat[0] is read; an empty first row gives j = -1, so the loop guard stops the walk at once.',
    ],
    timeComplexity: 'O(rows + columns)',
    spaceComplexity: 'O(1)',
    studioItemId: 'prep-matrices-search-in-sorted-matrix',
  },
  {
    id: 'prep-matrices-search-a-2d-matrix-ii',
    family: 'matrix-search-staircase',
    title: 'Search a 2D Matrix II',
    invariant:
      'Every step deletes one entire row or one entire column from consideration, and the deleted band provably cannot contain the target — which is why at most rows + columns steps are ever taken.',
    steps: [
      'Set row = 0, col = last column.',
      'Return true on a match; if the cell exceeds the target, the whole column below it does too, so col--; otherwise the whole row to its left is smaller, so row++.',
      'Return false once the walk leaves the grid.',
    ],
    mnemonic: 'One comparison, one band gone.',
    pitfall:
      "Reusing the Search a 2D Matrix I trick of flattening and binary-searching — here rows and columns are each sorted but the flattened order is not, since a row can start below the previous row's last value (row [2,5,8,12] follows row [1,4,7,11]).",
    edgeCases: [
      'A target that falls between values, like 15 in a matrix holding 14 and 16, must exit through a boundary rather than settle on a near miss.',
      'A target below matrix[0][0] steps left on every comparison and leaves through column −1, so the answer is false.',
      'Bottom-left is the mirror-image start (move up when too big, right when too small); top-left and bottom-right are the two that do not work.',
      'A single row or column degenerates safely — no separate binary-search branch is needed.',
    ],
    timeComplexity: 'O(rows + columns)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-matrices-min-distance-of-meeting-point',
    family: 'matrix-manhattan-field',
    title: 'Min distance of meeting point',
    invariant:
      'Manhattan cost splits cleanly into a row cost plus a column cost, so each axis is minimized on its own and the median coordinate on that axis is the minimizer.',
    steps: [
      'Sweep the grid and collect the row and the column of every occupied cell; scanning row-major yields the rows already sorted, so only the columns need a sort.',
      'On each sorted list, close two pointers inward and add (high − low) at every step — that sum is the total distance to any median point on that axis.',
      'Add the row total and the column total.',
    ],
    mnemonic: 'Two 1-D problems wearing one grid: median row + median column.',
    pitfall:
      'Using the mean instead of the median — the mean minimizes squared distance, not absolute distance, and drifts toward outliers, so a lone far-away point drags the meeting line off the optimum.',
    edgeCases: [
      'With an even number of points, every coordinate between the two middles is optimal; the two-pointer sum gives the same total without choosing one.',
      'The meeting point need not be an occupied cell, and need not even be reachable — it is a coordinate pair, not a home.',
      'One occupied cell answers 0; all points sharing a row makes the row cost 0 and the answer purely columnar.',
      'The columns come out of a row-major scan unsorted; forgetting that sort silently corrupts the two-pointer walk.',
    ],
    timeComplexity: 'O(rows × columns + P log P) for P occupied cells',
    spaceComplexity: 'O(P)',
  },
  {
    id: 'prep-matrices-nearest-bikes',
    family: 'matrix-manhattan-field',
    title: 'Nearest bikes',
    invariant:
      'best holds the smallest |Δrow| + |Δcolumn| over every worker-bike pair examined so far, so it only ever decreases and is the answer once the last pair is tried.',
    steps: [
      'Sweep the grid once, collecting worker cells and bike cells into two coordinate lists.',
      'For each worker-bike pair compute |Δrow| + |Δcolumn| and keep the minimum.',
      'Return that minimum, or a stated sentinel when either list is empty.',
    ],
    mnemonic: 'City blocks, not crow flight: |Δrow| + |Δcolumn|.',
    pitfall:
      'Scoring with Euclidean (or squared) distance — the two orderings disagree, so a bike two rows and two columns away (cost 4) is wrongly preferred over one three rows straight down (cost 3).',
    edgeCases: [
      'No workers or no bikes: there is no pair, so return the agreed sentinel rather than Infinity.',
      'Ties are fine — any nearest bike is an answer, so no tie-break rule is needed.',
      'Nothing blocks movement here, so this is a pure pair minimum; the moment obstacles appear it becomes a multi-source BFS instead.',
      'Rows arrive as strings, so index characters rather than assuming a nested number array.',
    ],
    timeComplexity: 'O(rows × columns + W × B)',
    spaceComplexity: 'O(W + B)',
  },
  {
    id: 'prep-matrices-print-matrix-in-spiral-order',
    family: 'matrix-boundary-walk',
    title: 'Print matrix in spiral order',
    invariant:
      "At the top of every lap, top, bottom, left and right bound exactly the rectangle of cells not yet printed, and the next cell to print is that rectangle's top-left corner, heading right.",
    steps: [
      'Print the top row left → right, then top++; print the right column top → bottom, then right--.',
      'If top ≤ bottom still holds, print the bottom row right → left and bottom--; if left ≤ right still holds, print the left column bottom → top and left++.',
      'Repeat the lap while top ≤ bottom and left ≤ right.',
    ],
    mnemonic: 'Right, down, left, up — retire each wall the moment you walk it.',
    pitfall:
      'Shrinking all four bounds at the end of the lap instead of immediately after each leg — the corner cells then belong to two legs of the same lap and are printed twice.',
    edgeCases: [
      'A single row: only the first leg should run, so the bottom-row leg needs its guard — without it [[1, 2, 3]] prints [1, 2, 3, 2, 1].',
      'A single column: the mirror case, guarded by the left-column re-check — without it [[1], [2], [3], [4]] prints [1, 2, 3, 4, 3, 2].',
      'A 1×1 matrix prints its one value on the top leg; the right leg is empty, both re-checks fail, and the loop ends.',
      'An odd square finishes on a lone center cell, which arrives as a one-cell top row.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(1) beyond the output',
  },
  {
    id: 'prep-matrices-spiral-matrix',
    family: 'matrix-boundary-walk',
    title: 'Spiral Matrix',
    invariant:
      'After every leg, top..bottom × left..right is exactly the block of cells not yet emitted, so the output holds rows × columns minus that block; the walk is complete the moment the block is empty, even mid-lap — completeness is counted in cells, not laps.',
    steps: [
      'Emit row top left → right, then top++; emit column right top → bottom, then right--.',
      'Re-check before each return leg: if top ≤ bottom, emit row bottom right → left and bottom--; if left ≤ right, emit column left bottom → top and left++.',
      'Repeat while top ≤ bottom and left ≤ right; at exit all rows × columns cells are out, even when the last lap stopped early.',
    ],
    mnemonic: 'Count the cells out, not the laps around.',
    pitfall:
      'Skipping the mid-lap re-checks lets the return legs re-walk a last block that is a single row or column: 3 × 4 then ends [… 5, 6, 7, 6] and 5 × 3 ends [… 5, 8, 11, 8].',
    edgeCases: [
      'The input is guaranteed non-empty: the primary reads matrix[0] before anything else, so an empty matrix would need its own guard.',
      'A 1×n matrix emits one leg; an n×1 matrix emits two (down the only column counts once).',
      'The last lap can stop early: 3 × 4 emits only its inner top leg (6, 7) and 2 × 4 finishes after three legs, while 4 × 2 ends on a complete lap.',
      'An odd square ends on its center cell, which the last lap emits alone as a one-cell top row (3 × 3 ends with 5).',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(1) beyond the output',
  },
  {
    id: 'prep-matrices-diagonal-traverse',
    family: 'matrix-boundary-walk',
    title: 'Diagonal Traverse',
    invariant:
      'Cells are emitted in non-decreasing order of the anti-diagonal sum i + j, and within one diagonal the direction is fixed by the parity of that sum — even sums run bottom-left → top-right, odd sums run the other way.',
    steps: [
      'For each diagonal d from 0 to rows + columns − 2, let i run from max(0, d − columns + 1) to min(d, rows − 1) and take the cells (i, d − i).',
      'That run comes out top-right → bottom-left, so reverse it when d is even.',
      'Concatenate the runs in increasing d.',
    ],
    mnemonic: 'Group by i + j; even diagonals climb, odd diagonals fall.',
    pitfall:
      'In the pointer-bouncing version, testing the top edge before the right edge — at the top-right corner the walk must step down, but a "row 0, so move right" check fires first and steps off the grid (mirror: at the bottom-left, test the last row before column 0).',
    edgeCases: [
      'A single row is rows + columns − 1 diagonals of one cell each, which comes out as a plain left-to-right scan.',
      'A single column comes out top-to-bottom for the same reason.',
      'Late diagonals (d ≥ columns) need the max(0, d − columns + 1) clamp, square grids included; without it the run starts at (0, d), past the right edge.',
      'A 1×1 grid has exactly one diagonal, and reversing a one-cell run is a no-op.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(1) beyond the output',
  },
  {
    id: 'prep-matrices-battleships-in-a-board',
    family: 'matrix-single-pass-scan',
    title: 'Battleships in a Board',
    invariant:
      'Every ship contributes exactly one counted cell — its unique top-left cell, the one X with no X directly above it and no X directly to its left.',
    steps: [
      'Scan the board row-major and ignore everything that is not an X.',
      'Skip an X whose cell above or cell to the left is also an X: it continues a ship already counted.',
      'Otherwise add one to the count, leaving the board untouched.',
    ],
    mnemonic: 'Count the bow, never the boat.',
    pitfall:
      'Testing only one neighbor — check just the cell above and every cell of a horizontal ship is counted (a row X X X scores 3); check just the cell to the left and a vertical ship is counted once per cell.',
    edgeCases: [
      'A one-cell ship has neither neighbor and is counted, which is why the rule is "no X above and no X left" rather than "part of a run".',
      'Row 0 and column 0 have a missing neighbor that must read as water, not as an out-of-bounds throw.',
      'The local test is only valid because ships are straight and separated by at least one dot — adjacent ships would break it.',
      'A board with no X at all answers 0 without any special-casing.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-matrices-check-if-word-can-be-placed-in-crossword',
    family: 'matrix-single-pass-scan',
    title: 'Check if Word Can Be Placed in Crossword',
    invariant:
      'A candidate slot is a maximal run of non-blocked cells inside one row or one column, so its length is fixed by its walls and it can host the word only if that length equals the word length exactly.',
    steps: [
      'Split every row and every column at the blocking cells into maximal segments.',
      'Discard every segment whose length is not exactly the word length.',
      'Accept when a surviving segment matches the word forward or reversed, where a cell matches if it is blank or already holds that letter.',
    ],
    mnemonic: 'Exact-length slot first, then read it both ways.',
    pitfall:
      'Accepting a prefix fit inside a longer run — a run of five cells cannot hold a three-letter word even when the first three cells match, because the fourth cell would extend the placed word.',
    edgeCases: [
      'A reversed match counts: both directions along a slot are legal placements.',
      'Pre-filled letters must match exactly; only blanks are wildcards.',
      'A board with no blocking cells has exactly one slot per row and one per column — the whole line.',
      'A one-letter word fits only a one-cell slot, so the exact-length rule is what rejects an open row.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(max(rows, columns))',
  },
  {
    id: 'prep-matrices-fill-rows-and-columns-with-1s',
    family: 'matrix-transform-workshop',
    title: 'Fill rows and columns with 1s',
    invariant:
      'Row 0 and column 0 serve as the marker lanes: once the marking pass is done, for i, j ≥ 1, mat[i][0] is 1 exactly when row i must be filled and mat[0][j] is 1 exactly when column j must be filled.',
    steps: [
      'Record separately whether row 0 and whether column 0 already contain a 1 — their cells are about to be overwritten as markers.',
      'For every inner cell holding a 1, set its row marker mat[i][0] and its column marker mat[0][j].',
      'Fill every inner cell whose row or column marker is set, then fill row 0 and column 0 from the two saved flags — in that order.',
    ],
    mnemonic: 'Borrow the borders, but save their own verdict first.',
    pitfall:
      'Filling a row and column the moment a 1 is found — later cells then read those new 1s as original data and the fill cascades: the single 1 in [[0,0,0],[0,1,0],[0,0,0]] turns 8 of the 9 cells into 1s instead of 5.',
    edgeCases: [
      'A 1 sitting in row 0 or column 0 is exactly why the two flags exist; without them its own line is missed.',
      'A matrix with no 1s must come back byte-identical.',
      'A single row or single column is entirely marker lane, so the saved flags carry the whole answer.',
      'The border pass must come last; running it first destroys the markers the inner pass still needs.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-matrices-remove-all-ones-with-row-and-column-flips',
    family: 'matrix-transform-workshop',
    title: 'Remove All Ones With Row and Column Flips',
    invariant:
      'A column flip hits every row in the same place and a row flip complements one row entirely, so a row that is identical or complementary to row 0 stays one of the two and a row that is neither stays neither — clearing needs every row to be one of the two.',
    steps: [
      'Take row 0 as the reference pattern.',
      'For every other row, start with same = true and inverse = true; a column where it differs from row 0 clears same, a column where it matches clears inverse, and a row that clears both means false.',
      'Answer true only when all rows pass: clear row 0 with column flips, then clear each complemented row with one row flip.',
    ],
    mnemonic: 'Flips preserve row relationships: same or opposite, never partly both.',
    pitfall:
      'Comparing counts of 1s instead of whole rows — [[0, 1, 1], [1, 0, 0], [1, 1, 0]] has row counts 2, 1, 2, each equal to row 0’s count or its complement, yet the last row agrees with row 0 in one column only, so the answer is false.',
    edgeCases: [
      'A single row is always clearable: flip every column that holds a 1.',
      'An all-zero grid is already clear and must answer true without any flip.',
      'A single column trivially passes: any column of 0s and 1s is same-or-opposite of its first entry.',
      'Comparing every row against row 0 is enough — checking all pairs adds cost and no information.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-matrices-rotate-matrix-by-90-degrees',
    family: 'matrix-transform-workshop',
    title: 'Rotate matrix by 90 degrees',
    invariant:
      'Rings never exchange cells, and inside a ring one four-cell cycle carries all four of its members straight to their final positions, so every cell except an odd center is written exactly once.',
    steps: [
      'For each layer from the outside in, set first = layer and last = n − 1 − layer.',
      'Run the offset i from first to last − 1 and rotate the quadruple with one temp: top ← left, left ← bottom, bottom ← right, right ← saved top.',
      'Move inward while layer < n / 2, which stops once the untouched middle is a single cell or empty.',
    ],
    mnemonic: 'Four corners, one temp, one lap per ring.',
    pitfall:
      "Running the offset loop to last instead of last − 1 — the ring's corner is then rotated a second time in the same lap and lands one quarter-turn past where it belongs.",
    edgeCases: [
      'Odd n leaves a center cell that must not be touched; the ring loop ends before reaching it.',
      'n = 1 does nothing: n / 2 = 0, so no ring is visited.',
      'The transpose-then-reverse alternative gives the same result only if the reverse matches the direction: reverse each row for clockwise, reverse the row order for counter-clockwise.',
      'The rotation is in place, so allocating a second matrix answers the question but not the problem.',
    ],
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-matrices-find-path-between-cells',
    family: 'matrix-flood-field',
    title: 'Find path between cells',
    invariant:
      'The path list always holds a genuine chain of open, four-adjacent, distinct cells running from the source to the cell currently being expanded — pushing before the recursion and popping on failure is what keeps that true.',
    steps: [
      'Push the current cell onto the path and mark it visited; return true immediately if it is the destination.',
      'Recurse into each of the four neighbors that is in bounds, open and unvisited, returning true the moment one succeeds.',
      'When every branch fails, pop the cell back off the path and return false.',
    ],
    mnemonic: 'Push, branch, pop — the list is the path, not the log of everywhere you went.',
    pitfall:
      'Recursing without a visited mark — two open neighbors keep calling each other until the stack overflows: on [[0,0,1,0]] with the destination at (0,3), cells (0,0) and (0,1) bounce forever.',
    edgeCases: [
      'A blocked source fails in the very first call; a blocked destination is never entered, so the search exhausts its reachable cells and reports no path.',
      'Source equal to destination is a valid one-cell path.',
      'A start boxed in by walls pops itself and the function returns null (no path), never an empty or partial list.',
      'The result is some valid path, not necessarily the shortest; a shortest-path question needs BFS instead.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(rows × columns)',
  },
  {
    id: 'prep-matrices-max-region',
    family: 'matrix-flood-field',
    title: 'Max region',
    invariant:
      "Every cell already flooded has been added to exactly one region's area and can never be entered again, so the running maximum is the largest region among all cells scanned so far.",
    steps: [
      'Scan for an unvisited 1 — each one opens a brand-new region.',
      "Flood from it over all eight neighbors, marking each cell as it is entered and returning area = 1 + the sum of the neighbors' returned areas.",
      'Keep the largest area seen across the whole scan.',
    ],
    mnemonic: 'Eight neighbors, and area is one plus the sum of the children.',
    pitfall:
      'Using only the four orthogonal neighbors — the diagonals are exactly what joins cells like (0,1) and (1,2) here, so a single region silently reports as two smaller ones.',
    edgeCases: [
      'A grid of all zeros answers 0; a lone 1 answers 1.',
      'Mark a cell as it is entered (or queued), not on exit: marking on exit lets two neighboring 1s recurse into each other forever, and a BFS that marks only on pop counts a cell once per queue entry.',
      'An all-ones grid is one region of rows × columns, and its recursion depth is the whole grid.',
      'Border cells have fewer than eight neighbors, so bounds-check before reading, not after.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(rows × columns)',
  },
  {
    id: 'prep-matrices-word-search-on-board',
    family: 'matrix-flood-field',
    title: 'Word search on board',
    invariant:
      'On entry to dfs(r, c, i), the marked cells are exactly the path spelling word[0..i − 1], one cell per letter, so an unmarked neighbor holding word[i] is a legal next step.',
    steps: [
      'At (r, c) with index i: succeed at once if i equals the word length; otherwise fail if the cell is off the board, already marked, or not word[i].',
      'Mark the cell in the visited grid and try the four neighbors at i + 1, returning true the moment one succeeds; if all four fail, unmark the cell and return false.',
      'Launch the search from every cell with i = 0; the first success answers true, and exhausting every start answers false.',
    ],
    mnemonic: 'Mark, branch four, unmark — a failed branch leaves no marks behind.',
    pitfall:
      'Not unmarking a cell when its branch fails — the stale mark blocks later paths: on the sample board CCB exists (C(1,2) → C(0,2) → B(0,1)), but the failed start at C(0,2) leaves both Cs marked and the search answers false.',
    edgeCases: [
      'Repeated letters mean a cell may be reachable by many paths but usable only once per path, which is what the mark enforces.',
      'A 1 × 1 board [[A]] with word A must answer true: the success test (index equals word length) runs before the bounds test, because every neighbor of the last cell is off the board.',
      'A word longer than rows × columns can never fit and is worth rejecting up front.',
      'EEDA on the sample board needs the third E in scan order: the starts at (0,3) and (2,2) fail and must leave no marks behind.',
    ],
    timeComplexity: 'O(rows × columns × 4^L) for word length L',
    spaceComplexity: 'O(rows × columns) for the visited grid, plus O(L) recursion',
  },
  {
    id: 'prep-matrices-longest-increasing-path',
    family: 'matrix-path-greenhouse',
    title: 'Longest increasing path',
    invariant:
      'memo[i][j] is the length of the longest strictly increasing path that starts at (i, j), and it depends on the cell alone — never on how the walk arrived there — so it is computed once and reused forever.',
    steps: [
      'Define dfs(i, j) = 1 + the maximum of dfs over the four neighbors whose value is strictly greater, or 1 when there are none.',
      'Write the result into memo before returning, and return the cached value on any later call.',
      'Answer with the maximum over every cell.',
    ],
    mnemonic: 'Each cell answers one question: how far can I climb from here?',
    pitfall:
      'Bolting on a flood-fill visited flag that skips cells already seen — strict increase already rules out revisits, and skipping a finished neighbor instead of reading its memo seals lengths that are too short: [[9,9,4],[6,6,8],[2,1,1]] answers 2, not 4.',
    edgeCases: [
      'A matrix where every value is equal answers 1, because the increase must be strict.',
      'Plateaus are not edges: equal neighbors are simply not followed.',
      'A single cell answers 1, and a 1×n row reduces to its longest strictly increasing run read in either direction, so [[5,4,3,2,1]] answers 5.',
      'Every cell must be able to seed the DFS; starting only from the global minimum misses paths that never pass through it.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(rows × columns)',
  },
  {
    id: 'prep-matrices-longest-increasing-path-in-a-matrix',
    family: 'matrix-path-greenhouse',
    title: 'Longest Increasing Path in a Matrix',
    invariant:
      "Edges run only from a smaller value to a strictly larger one, so the grid is a DAG — no cycle can exist and each cell's answer is final the first time its recursion returns.",
    steps: [
      'Recurse from every cell, following only neighbors with a strictly greater value.',
      'Cache each return value in memo[r][c] and hand back the cache on the next call, so each cell expands once and each of its four edges is examined once.',
      'Return the maximum cached value over the whole grid.',
    ],
    mnemonic: 'Strictly uphill means acyclic, and acyclic means one cache is enough.',
    pitfall:
      'Loosening the neighbor test to ≥ — two equal neighbors then call each other before either memo entry is written, so the recursion never bottoms out and overflows the stack; the two 9s in [[9,9,4],[6,6,8],[2,1,1]] trigger it.',
    edgeCases: [
      'A 1×1 matrix answers 1: the lone cell is already a path, so the answer is never 0.',
      'A strictly decreasing row still answers its full length, because the path may start anywhere; "increasing" constrains direction of travel, not position.',
      'Recursion depth can reach rows × columns, so a long snaking grid may need the iterative peel-by-outdegree version.',
      'Ties across the whole matrix (all values equal) give the same answer as a single cell: 1.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(rows × columns)',
  },
  {
    id: 'prep-matrices-longest-line-of-consecutive-one-in-matrix',
    family: 'matrix-path-greenhouse',
    title: 'Longest Line of Consecutive One in Matrix',
    invariant:
      'At every cell four separate counters hold the length of the run of 1s ending exactly at that cell — horizontal, vertical, diagonal and anti-diagonal — and all four are 0 whenever the cell is 0.',
    steps: [
      'Sweep row-major; at a 0 cell set all four counters to 0 and move on.',
      'At a 1 cell set each counter to 1 + the same counter of its predecessor in that direction: left, up, up-left, and up-right.',
      'Track the global maximum across all four counters.',
    ],
    mnemonic: 'Four arrows land on every 1: left, up, up-left, up-right.',
    pitfall:
      'Letting the directions share state — one counter reused across directions, or a counter left un-zeroed at a 0 cell, makes a run continue straight through a gap or lets a diagonal inherit the horizontal length.',
    edgeCases: [
      'The anti-diagonal predecessor is (r − 1, c + 1), in the previous row’s next column. A single in-place row still holds it when column c is processed, but has already overwritten the up-left value (r − 1, c − 1), so save that one first.',
      'An all-zero matrix answers 0; a single 1 anywhere answers 1.',
      'Border cells have no predecessor in some directions, and those directions start at 1, not 0.',
      'Runs are counted in four directions only — each reverse direction traces the same line, so checking all eight would only repeat work.',
    ],
    timeComplexity: 'O(rows × columns)',
    spaceComplexity: 'O(columns) with two rolling rows',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  MATRIX_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireMatrixProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book matrices problem is missing: ${id}`);
  return problem;
}
