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

export const remainingDepthRoomsU: Readonly<Record<string, DepthRoom>> = {
  'prep-matrices-battleships-in-a-board': build({
    roomId: 'matrices-battleships-depth-v3-2026-10-27',
    canonicalName: 'Battleships in a Board',
    domain: 'Count only ship noses',
    imagePath: '/assets/memory-scene-previews/matrices-battleships-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'count only ship noses',
    turn: 'Ness pins the fourth ship nose without counting its other segments.',
    action: 'Ness pins the fourth ship nose without counting its other segments.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Inspect every harbour square',
        value:
          'board [XX..X / ....X / X.X.X / X....] → 4 ships. Four rows and five columns hold a horizontal pair, a length-three vertical ship, a length-two vertical ship, and one singleton.',
        detail: 'Count noses at (0,0),(0,4),(2,0),(2,2); all other X cells continue a hull.',
        code: 'cnt := 0',
        x: 49,
        y: 21,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Check above and left before counting',
        value:
          'The X at (1,4) has X above; the X at (0,1) has X left, so neither starts a new ship.',
        detail:
          'Count an X only when neither its upper nor left neighbor is X; that cell is the top-left nose of a straight ship.',
        code: "if board[i][j] == 'X' && (i == 0 || board[i-1][j] != 'X') && (j == 0 || board[i][j-1] != 'X') { cnt++ }",
        x: 56,
        y: 54,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Place one pin per nose',
        value: 'Four red pins mark exactly four ships, no matter their lengths.',
        detail: 'Count noses at (0,0),(0,4),(2,0),(2,2); all other X cells continue a hull.',
        code: 'return cnt',
        x: 72,
        y: 76,
      },
    ],
    probe: {
      room: 'miniature harbour board with four wooden ships',
      who: 'canonical LinearBits Ness',
      impossible:
        'Eight occupied squares represent only four ships because each straight hull has one first segment.',
      means:
        'Count an X only when neither its upper nor left neighbor is X; that cell is the top-left nose of a straight ship.',
    },
  }),
  'prep-matrices-check-if-word-can-be-placed-in-crossword': build({
    roomId: 'matrices-crossword-fit-depth-v3-2026-10-27',
    canonicalName: 'Check if Word Can Be Placed in Crossword',
    domain: 'Exact bounded slot and reverse match',
    imagePath: '/assets/memory-scene-previews/matrices-crossword-fit-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'exact bounded slot and reverse match',
    turn: 'Dex writes t into the open square above a and c on the right edge.',
    action: 'Dex writes t into the open square above a and c on the right edge.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep the whole crossword visible',
        value:
          'word cat, board [blank,o,blank,# / #,blank,#,blank / blank,blank,blank,a / #,#,blank,c] → true. The four-by-four board has o at (0,1), a at (2,3), c at (3,3), and five # walls.',
        detail:
          'Rightmost column slot is blank,a,c from top to bottom; reverse placement c,a,t from bottom to top fills its blank with t.',
        code: 'm, n, wLen := len(board), len(board[0]), len(word)',
        x: 55,
        y: 25,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Inspect bounded horizontal and vertical slots',
        value: 'The right-edge slot has length3 and fixed a,c compatible with reverse cat.',
        detail:
          'Split rows and columns at # boundaries; a slot must have exactly word length and match every nonblank letter in forward or reverse order.',
        code: 'if len(seg) != wLen { return false }; fwd, bwd := true, true',
        x: 70,
        y: 61,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Fill only matching blanks',
        value: 'Bottom-to-top c,a,t fits, and the top # bounds the slot exactly.',
        detail:
          'Rightmost column slot is blank,a,c from top to bottom; reverse placement c,a,t from bottom to top fills its blank with t.',
        code: "if seg[i] != ' ' && seg[i] != word[i] { fwd = false }; if seg[i] != ' ' && seg[i] != word[wLen-1-i] { bwd = false }; return fwd || bwd",
        x: 76,
        y: 75,
      },
    ],
    probe: {
      room: 'bookshop crossword desk with a four-by-four board',
      who: 'canonical LinearBits Dex',
      impossible:
        'The word cat fits bottom-to-top even though the visible slot reads blank,a,c from top to bottom.',
      means:
        'Split rows and columns at # boundaries; a slot must have exactly word length and match every nonblank letter in forward or reverse order.',
    },
  }),
  'prep-matrices-diagonal-traverse': build({
    roomId: 'matrices-diagonal-traverse-depth-v3-2026-10-27',
    canonicalName: 'Diagonal Traverse',
    domain: 'Alternating diagonal bounce',
    imagePath: '/assets/memory-scene-previews/matrices-diagonal-traverse-leo-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'alternating diagonal bounce',
    turn: 'Leo nudges the brass puck at tile3 to turn downward.',
    action: 'Leo nudges the brass puck at tile3 to turn downward.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show the entire tiled square',
        value:
          'matrix [[1,2,3],[4,5,6],[7,8,9]] → [1,2,4,7,5,3,6,8,9]. Rows are1,2,3 / 4,5,6 / 7,8,9.',
        detail: 'Read1,2,4; bounce down to7; climb5,3; bounce down to6, then8,9.',
        code: 'res := make([]int, m*n); r, c, d := 0, 0, 1',
        x: 49,
        y: 22,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Bounce at the top-right wall',
        value:
          'After7 the puck climbs5→3; at3 it cannot move farther right, so it drops to6 and flips.',
        detail:
          'Read each cell once; move up-right or down-left, and at a boundary step right or down as appropriate before reversing direction.',
        code: 'if c == n-1 { r++; d = -1 } else if r == 0 { c++; d = -1 } else { r--; c++ }',
        x: 69,
        y: 49,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Complete the alternating sweep',
        value: 'The physical output strip reads1,2,4,7,5,3,6,8,9.',
        detail: 'Read1,2,4; bounce down to7; climb5,3; bounce down to6, then8,9.',
        code: 'if r == m-1 { c++; d = 1 } else if c == 0 { r++; d = 1 } else { r++; c-- }; return res',
        x: 52,
        y: 80,
      },
    ],
    probe: {
      room: 'tile-floor workshop with a nine-tile reading route',
      who: 'canonical LinearBits Leo',
      impossible:
        'The output is not row order; wall collisions redirect the puck so diagonal strips alternate up-right and down-left.',
      means:
        'Read each cell once; move up-right or down-left, and at a boundary step right or down as appropriate before reversing direction.',
    },
  }),
  'prep-matrices-fill-rows-and-columns-with-1s': build({
    roomId: 'matrices-fill-rows-columns-depth-v3-2026-10-27',
    canonicalName: 'Fill Rows and Columns With 1s',
    domain: 'Original-one marker rows and columns',
    imagePath: '/assets/memory-scene-previews/matrices-fill-rows-columns-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'original-one marker rows and columns',
    turn: 'Bruno lifts the stencil from the two original red drops to expose their row and column coverage.',
    action:
      'Bruno lifts the stencil from the two original red drops to expose their row and column coverage.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Identify only the original droplets',
        value:
          'matrix [[0,0,0,0],[0,0,1,0],[1,0,0,0],[0,0,0,0]] → [[1,0,1,0],[1,1,1,1],[1,1,1,1],[1,0,1,0]]. The input has exactly two ones at row1 col2 and row2 col0.',
        detail:
          'Original ones at (1,2),(2,0) mark rows1,2 and columns0,2; fill only those crosses.',
        code: 'row0, col0 := false, false; for j := 0; j < n; j++ { if mat[0][j] == 1 { row0 = true } }; for i := 0; i < m; i++ { if mat[i][0] == 1 { col0 = true } }',
        x: 54,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Store row and column markers',
        value:
          'Mark row1 and column2 from the interior one; remember the original first-column one separately.',
        detail:
          'Record which rows and columns had a 1 before filling; use first row/column as markers and handle their original states separately.',
        code: 'if mat[i][j] == 1 { mat[i][0] = 1; mat[0][j] = 1 }',
        x: 57,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Paint from markers, not fresh paint',
        value: 'Output rows are1010 / 1111 / 1111 / 1010.',
        detail:
          'Original ones at (1,2),(2,0) mark rows1,2 and columns0,2; fill only those crosses.',
        code: 'if mat[i][0] == 1 || mat[0][j] == 1 { mat[i][j] = 1 }; if row0 { for j := 0; j < n; j++ { mat[0][j] = 1 } }; if col0 { for i := 0; i < m; i++ { mat[i][0] = 1 } }',
        x: 66,
        y: 76,
      },
    ],
    probe: {
      room: 'tile-painting studio with a four-by-four cross stencil',
      who: 'canonical LinearBits Bruno',
      impossible:
        'Only two original drops cause twelve painted tiles, but spreading paint must not trigger new crosses.',
      means:
        'Record which rows and columns had a 1 before filling; use first row/column as markers and handle their original states separately.',
    },
  }),
  'prep-matrices-find-path-between-cells': build({
    roomId: 'matrices-find-path-cells-depth-v3-2026-10-27',
    canonicalName: 'Find Path Between Cells',
    domain: 'DFS path with backtracking',
    imagePath: '/assets/memory-scene-previews/matrices-find-path-cells-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first backtracking',
        action: 'Badger digs a shallow trench beside the red maze route.',
      },
    ],
    mode: 'dfs path with backtracking',
    turn: 'Dex guides the mouse from the dead-end top corridor to the open lower route.',
    action: 'Dex guides the mouse from the dead-end top corridor to the open lower route.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show all sixteen maze cells',
        value:
          'maze [[0,0,0,0],[0,1,1,0],[0,0,0,1],[1,1,0,0]], start(0,0), dest(3,3) → [(0,0),(1,0),(2,0),(2,1),(2,2),(3,2),(3,3)]. Walls are (1,1),(1,2),(2,3),(3,0),(3,1); all other cells are open.',
        detail:
          'Right-first DFS explores top row and (1,3), backtracks, then follows left edge through row2 to cheese.',
        code: 'visited := make([][]bool, m); var path [][2]int',
        x: 46,
        y: 21,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Cross out the failed right branch',
        value:
          'The upper corridor reaches (1,3), where every continuation is blocked, visited, or off-grid.',
        detail:
          'Mark visited open cells; append on entry, try four directions, and pop from the path when no route to destination remains.',
        code: 'if i < 0 || j < 0 || i >= m || j >= n || mat[i][j] == 1 || visited[i][j] { return false }; path = append(path, [2]int{i, j}); visited[i][j] = true',
        x: 62,
        y: 47,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Keep the route that reaches cheese',
        value: 'The red thread descends left, crosses row2, then turns down and right to (3,3).',
        detail:
          'Right-first DFS explores top row and (1,3), backtracks, then follows left edge through row2 to cheese.',
        code: 'for _, d := range dirs { if dfs(i+d[0], j+d[1]) { return true } }; path = path[:len(path)-1]; return false',
        x: 58,
        y: 78,
      },
    ],
    probe: {
      room: 'tabletop mouse maze with a red route thread',
      who: 'canonical LinearBits Dex',
      impossible:
        'The straight top corridor looks promising but ends at a wall; a route exists after backing out and descending the left edge.',
      means:
        'Mark visited open cells; append on entry, try four directions, and pop from the path when no route to destination remains.',
    },
  }),
  'prep-matrices-longest-increasing-path': build({
    roomId: 'matrices-longest-increasing-path-depth-v3-2026-10-27',
    canonicalName: 'Longest Increasing Path',
    domain: 'Memoized strictly uphill DFS',
    imagePath:
      '/assets/memory-scene-previews/matrices-longest-increasing-path-depth-v7-2026-10-29.png',
    imageWidth: 1670,
    imageHeight: 942,
    plateApproved: true,
    performer: 'leo',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'memoized depth-first search',
        action: 'Badger digs one uphill branch from the bottom row before returning.',
      },
    ],
    mode: 'memoized strictly uphill dfs',
    turn: 'Leo tensions a gold rope on the four-stone climb1→2→6→9.',
    action: 'Leo tensions a gold rope on the four-stone climb1→2→6→9.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read all nine elevations',
        value: 'matrix [[9,9,4],[6,6,8],[2,1,1]] → 4. Terrace rows are9,9,4 / 6,6,8 / 2,1,1.',
        detail:
          'The longest climb starts at bottom-middle1, moves left to2, up to6, up to9; memo grid [[1,1,2],[2,2,1],[3,4,2]].',
        code: 'memo := make([][]int, m); dirs := [4][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}',
        x: 50,
        y: 19,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Reject equal and lower neighbors',
        value: 'From bottom-middle1, left2 is allowed; equal1 on its right is closed.',
        detail:
          "From each cell, visit only strictly greater orthogonal neighbors; memoize that cell's longest remaining climb and take the global maximum.",
        code: 'if ni >= 0 && nj >= 0 && ni < m && nj < n && mat[ni][nj] > mat[i][j] { if v := dfs(ni, nj) + 1; v > best { best = v } }',
        x: 47,
        y: 55,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Cache the four-step result',
        value: 'Suffix lengths from9,6,2,1 are1,2,3,4; global answer4.',
        detail:
          'The longest climb starts at bottom-middle1, moves left to2, up to6, up to9; memo grid [[1,1,2],[2,2,1],[3,4,2]].',
        code: 'if memo[i][j] != 0 { return memo[i][j] }; memo[i][j] = best; return best',
        x: 64,
        y: 76,
      },
    ],
    probe: {
      room: 'mountain terrace with nine numbered stone steps',
      who: 'canonical LinearBits Leo',
      impossible:
        'Equal-height neighboring stones block movement, yet a four-cell ascent winds left and upward from the bottom row.',
      means:
        "From each cell, visit only strictly greater orthogonal neighbors; memoize that cell's longest remaining climb and take the global maximum.",
    },
  }),
  'prep-matrices-longest-line-of-consecutive-one-in-matrix': build({
    roomId: 'matrices-longest-line-ones-depth-v3-2026-10-27',
    canonicalName: 'Longest Line of Consecutive One in Matrix',
    domain: 'Four-direction one-run DP',
    imagePath: '/assets/memory-scene-previews/matrices-longest-line-ones-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'four-direction one-run dp',
    turn: 'Ness stretches a gold thread over the winning three-cell diagonal.',
    action: 'Ness stretches a gold thread over the winning three-cell diagonal.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Show every glass square',
        value:
          'matrix [[0,1,1,0],[0,1,1,0],[0,0,0,1]] → 3. Lit ones occupy (0,1),(0,2),(1,1),(1,2),(2,3).',
        detail:
          'Diagonal cells (0,1),(1,2),(2,3) yield streak lengths1,2,3; no other direction exceeds2.',
        code: 'dp := make([][4]int, n); res := 0',
        x: 56,
        y: 20,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Extend four directional memories',
        value:
          'At (1,2), the diagonal count from (0,1) reaches2 while horizontal and vertical also reach2.',
        detail:
          'At each1, extend horizontal, vertical, diagonal, and anti-diagonal counts from their predecessor cells; reset all counts at0 and keep the maximum.',
        code: 'nd[j][0] = 1; if j > 0 { nd[j][0] = nd[j-1][0] + 1 }; nd[j][1] = dp[j][1] + 1',
        x: 58,
        y: 51,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Keep the longest current run',
        value: 'At (2,3), the diagonal count becomes3; gold thread marks the three one-cells.',
        detail:
          'Diagonal cells (0,1),(1,2),(2,3) yield streak lengths1,2,3; no other direction exceeds2.',
        code: 'nd[j][2] = 1; if j > 0 { nd[j][2] = dp[j-1][2] + 1 }; nd[j][3] = 1; if j < n-1 { nd[j][3] = dp[j+1][3] + 1 }; for d := 0; d < 4; d++ { if nd[j][d] > res { res = nd[j][d] } }',
        x: 76,
        y: 72,
      },
    ],
    probe: {
      room: 'stained-glass repair studio with a three-by-four light panel',
      who: 'canonical child detective Ness with brown wavy hair, black coat, gold badge, and bottom-up long legs',
      impossible:
        'Horizontal and vertical glowing runs stop at two, but a diagonal through separated rows reaches three.',
      means:
        'At each1, extend horizontal, vertical, diagonal, and anti-diagonal counts from their predecessor cells; reset all counts at0 and keep the maximum.',
    },
  }),
};
