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

export const remainingDepthRoomsY: Readonly<Record<string, DepthRoom>> = {
  'prep-matrices-max-region': build({
    roomId: 'matrices-max-region-depth-v3-2026-10-27',
    canonicalName: 'Max Region',
    domain: 'Eight-neighbor flood fill',
    imagePath: '/assets/memory-scene-previews/matrices-max-region-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first flood fill',
        action: 'Badger follows one stitched button component to its end.',
      },
    ],
    mode: 'eight-neighbor flood fill',
    turn: 'Ness stitches from the top row through two diagonal joins to the fifth button at the far lower-right.',
    action:
      'Ness stitches from the top row through two diagonal joins to the fifth button at the far lower-right.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Lay out all sixteen patches',
        value:
          'grid [[1,1,0,0],[0,0,1,0],[1,0,0,1],[1,1,0,1]]; largest eight-connected region → 5.',
        detail: 'Eight green buttons occupy the exact 1 cells.',
        code: 'dirs := [8][2]int{{0, 1}, {1, 0}, {0, -1}, {-1, 0}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}}',
        x: 48,
        y: 22,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Follow every edge and corner',
        value: 'From (0,1), a diagonal stitch reaches (1,2); then (2,3), then (3,3).',
        detail:
          'Eight possible neighbors share an edge or corner; mark each visited button once before exploring it.',
        code: 'if i < 0 || j < 0 || i >= m || j >= n || mat[i][j] != 1 { return 0 }; mat[i][j] = 0',
        x: 64,
        y: 54,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Count each stitched component',
        value:
          'Gold thread joins five upper-right buttons; the lower-left component has only three. Return 5.',
        detail:
          'Top buttons (0,0) and (0,1) connect diagonally to (1,2), then (2,3), then (3,3): size5. The lower-left three buttons form a separate region.',
        code: 'area := 1; for _, d := range dirs { area += dfs(i+d[0], j+d[1]) }; return area',
        x: 70,
        y: 77,
      },
    ],
    probe: {
      room: 'quilt workshop with a four-by-four button map',
      who: 'canonical LinearBits ness',
      impossible:
        'Five buttons connect through diagonal stitches while three nearby lower-left buttons form a smaller separate region.',
      means:
        'Eight possible neighbors share an edge or corner; mark each visited button once before exploring it.',
    },
  }),
  'prep-matrices-nearest-bikes': build({
    roomId: 'matrices-nearest-bikes-depth-v3-2026-10-27',
    canonicalName: 'Nearest Bikes',
    domain: 'Minimum Manhattan worker-bike route',
    imagePath: '/assets/memory-scene-previews/matrices-nearest-bikes-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'minimum manhattan worker-bike route',
    turn: 'Bruno bends the brass ruler into one up and one left from the lower worker to the bicycle.',
    action:
      'Bruno bends the brass ruler into one up and one left from the lower worker to the bicycle.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Map both workers and bikes',
        value:
          'grid ["Y...X",".....",".X...","..Y.."] → minimum worker-bike city-block distance 2; Y=(0,0),(3,2), X=(0,4),(2,1).',
        detail: 'All four markers sit on a complete four-by-five block grid.',
        code: "var bikes, workers []Position; switch grid[r][c] { case 'X': bikes = append(bikes, Position{r, c}); case 'Y': workers = append(workers, Position{r, c}) }",
        x: 45,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Bend the route along streets',
        value:
          'Lower Y(3,2) reaches X(2,1) by one step up and one left; a diagonal shortcut is forbidden.',
        detail:
          'Compare every worker-bike pair with |workerRow-bikeRow| + |workerCol-bikeCol| and keep the minimum.',
        code: 'return absInt(a.R-b.R) + absInt(a.C-b.C)',
        x: 65,
        y: 54,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Keep the shortest pair',
        value: 'The four pair distances are 4,3,5,2, so the brass route marks 2.',
        detail:
          'Workers at (0,0),(3,2), bicycles at (0,4),(2,1); (3,2) to (2,1) is one step up plus one left = 2.',
        code: 'if d := manhattan(w, b); d < best { best = d }; return best',
        x: 73,
        y: 76,
      },
    ],
    probe: {
      room: 'miniature town-square bicycle parking grid',
      who: 'canonical LinearBits bruno',
      impossible:
        'The nearest bicycle by walking route is two blocks away even though a straight diagonal ruler is shorter.',
      means:
        'Compare every worker-bike pair with |workerRow-bikeRow| + |workerCol-bikeCol| and keep the minimum.',
    },
  }),
  'prep-matrices-spiral-matrix': build({
    roomId: 'matrices-spiral-clockwise-depth-v3-2026-10-27',
    canonicalName: 'Spiral Matrix',
    domain: 'Shrink four spiral fences',
    imagePath: '/assets/memory-scene-previews/matrices-spiral-clockwise-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    mode: 'shrink four spiral fences',
    turn: 'Dex peels stamp 5 from the left edge, exposing the two-stamp center strip.',
    action: 'Dex peels stamp 5 from the left edge, exposing the two-stamp center strip.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep the whole stamp sheet',
        value: 'matrix [[1,2,3,4],[5,6,7,8],[9,10,11,12]] → [1,2,3,4,8,12,11,10,9,5,6,7].',
        detail: 'The physical output strip and all twelve source stamps stay in view.',
        code: 'var res []int; top, bot, left, right := 0, len(matrix)-1, 0, len(matrix[0])-1',
        x: 49,
        y: 23,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Peel each current border once',
        value:
          'Read top 1,2,3,4; right 8,12; bottom 11,10,9; left 5. Then fences close around 6,7.',
        detail:
          'After each edge, move its boundary inward; guard bottom and left edges when boundaries cross.',
        code: 'for c := left; c <= right; c++ { res = append(res, matrix[top][c]) }; top++; for r := top; r <= bot; r++ { res = append(res, matrix[r][right]) }; right--',
        x: 60,
        y: 55,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Collect the center strip once',
        value: 'Dex places 6,7 after the outer ten stamps; no stamp repeats.',
        detail: 'Outer loop reads 1,2,3,4,8,12,11,10,9,5; inner strip reads 6,7 exactly once.',
        code: 'if top <= bot { for c := right; c >= left; c-- { res = append(res, matrix[bot][c]) }; bot-- }; if left <= right { for r := bot; r >= top; r-- { res = append(res, matrix[r][left]) }; left++ }; return res',
        x: 65,
        y: 76,
      },
    ],
    probe: {
      room: 'stamp collector desk with a three-by-four sheet',
      who: 'canonical LinearBits dex',
      impossible:
        'The last two center stamps would be reread if the exhausted bottom or left fence were ignored.',
      means:
        'After each edge, move its boundary inward; guard bottom and left edges when boundaries cross.',
    },
  }),
  'prep-matrices-remove-all-ones-with-row-and-column-flips': build({
    roomId: 'matrices-flip-all-ones-depth-v3-2026-10-27',
    canonicalName: 'Remove All Ones With Row and Column Flips',
    domain: 'Rows equal or inverse of first row',
    imagePath: '/assets/memory-scene-previews/matrices-flip-all-ones-leo-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'leo',
    mode: 'rows equal or inverse of first row',
    turn: 'Leo presses the middle column lever and then reaches for the inverse middle row.',
    action: 'Leo presses the middle column lever and then reaches for the inverse middle row.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read the nine original bulbs',
        value:
          'matrix [[0,1,0],[1,0,1],[0,1,0]] → true; three-by-three checkerboard starts 010 / 101 / 010.',
        detail: 'The nine original bulbs define the immutable row relation.',
        code: 'n := len(grid[0]); for i := 1; i < len(grid); i++ { same, inv := true, true',
        x: 49,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Compare rows to row zero',
        value:
          'Rows 0 and 2 are 010; row 1 is its inverse 101. This is the only allowed pair of patterns.',
        detail:
          'Every row must match row 0 or its bitwise complement; then column flips clear row 0 and row flips clear remaining ones.',
        code: 'if grid[i][j] != grid[0][j] { same = false }; if grid[i][j] == grid[0][j] { inv = false }',
        x: 61,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Flip column then row',
        value:
          'Middle column flip changes 010/101/010 to 000/111/000; flipping middle row gives all zeros.',
        detail:
          'Column 1 flips to make first row 000; then row 1 flips to make all three rows 000.',
        code: 'if !same && !inv { return false }; return true',
        x: 68,
        y: 77,
      },
    ],
    probe: {
      room: 'wooden three-by-three light-switch cabinet',
      who: 'canonical LinearBits leo',
      impossible:
        'One column lever lights a different pattern in every row, but each row is either the first row or its inverse.',
      means:
        'Every row must match row 0 or its bitwise complement; then column flips clear row 0 and row flips clear remaining ones.',
    },
  }),
  'prep-matrices-rotate-matrix-by-90-degrees': build({
    roomId: 'matrices-rotate-90-depth-v3-2026-10-27',
    canonicalName: 'Rotate Matrix by 90 Degrees',
    domain: 'Four-way ring cycle in place',
    imagePath: '/assets/memory-scene-previews/matrices-rotate-90-depth-v4-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'bruno',
    mode: 'four-way ring cycle in place',
    turn: 'Bruno lifts tile 1 and turns the brass ring jig clockwise before placing it at the top-right.',
    action:
      'Bruno lifts tile 1 and turns the brass ring jig clockwise before placing it at the top-right.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Hold all sixteen tile values',
        value:
          'matrix [[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]] → [[13,9,5,1],[14,10,6,2],[15,11,7,3],[16,12,8,4]].',
        detail: 'The original four-by-four board and finished clockwise card are both visible.',
        code: 'n := len(mat); for i := 0; i < n/2; i++ { for j := i; j < n-i-1; j++ {',
        x: 50,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Move four ring positions together',
        value:
          'In the outer corner cycle, 13 replaces 1, 16 replaces 13, 4 replaces 16, and saved 1 replaces 4.',
        detail:
          'For every layer, hold one tile temporarily and swap four positions before overwriting the next value.',
        code: 'mat[i][j] = mat[n-j-1][i]; mat[n-j-1][i] = mat[n-i-1][n-j-1]',
        x: 61,
        y: 51,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Finish outer and inner rings',
        value: 'The completed rows read 13,9,5,1 / 14,10,6,2 / 15,11,7,3 / 16,12,8,4.',
        detail:
          'Corner ring moves 13→top-left, 16→bottom-left, 4→bottom-right, 1→top-right; inner ring follows the same clockwise cycle.',
        code: 'mat[n-i-1][n-j-1] = mat[j][n-i-1]; mat[j][n-i-1] = tmp',
        x: 72,
        y: 77,
      },
    ],
    probe: {
      room: 'ceramic-tile rotation table with brass ring jig',
      who: 'canonical LinearBits bruno',
      impossible:
        'The corner tile 1 must move to the top-right while 13 must fill its empty top-left place, with no second board.',
      means:
        'For every layer, hold one tile temporarily and swap four positions before overwriting the next value.',
    },
  }),
  'prep-matrices-search-a-2d-matrix-ii': build({
    roomId: 'matrices-search-2d-ii-depth-v4-2026-10-28',
    canonicalName: 'Search a 2D Matrix II',
    domain: 'Top-right staircase elimination',
    imagePath: '/assets/memory-scene-previews/matrices-search-2d-ii-depth-v5-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'ness',
    mode: 'top-right staircase elimination',
    turn: 'Ness reaches the gold-wrapped 14 after tracing a short left-down staircase.',
    action: 'Ness reaches the gold-wrapped 14 after tracing a short left-down staircase.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Read all twenty-five sorted pieces',
        value:
          'matrix [[1,4,7,11,15],[2,5,8,12,19],[3,6,9,16,22],[10,13,14,17,24],[18,21,23,26,30]], target 14 → true.',
        detail: 'Both rows and columns increase; target 14 sits at (3,2).',
        code: 'm, n := len(matrix), len(matrix[0]); r, c := 0, n-1',
        x: 49,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Discard one row or column',
        value: '15>14 move left to11; 11<14 move down12; 12<14 move down16; 16>14 move left9.',
        detail:
          'At top-right, a value above target excludes its column; a value below target excludes its row.',
        code: 'if matrix[r][c] == target { return true }; if matrix[r][c] > target { c-- } else { r++ }',
        x: 64,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Stop on fourteen',
        value: 'From9 move down to14; the gold-wrapped piece proves target is present.',
        detail:
          'From top-right 15, move left to 11, down to 12, down to 16, left to 9, then down to 14.',
        code: 'return false',
        x: 67,
        y: 77,
      },
    ],
    probe: {
      room: 'confectioner chocolate box with sorted rows and columns',
      who: 'canonical LinearBits ness',
      impossible:
        'A single comparison discards a whole row or column even though the chocolate box has twenty-five pieces.',
      means:
        'At top-right, a value above target excludes its column; a value below target excludes its row.',
    },
  }),
  'prep-matrices-word-search-on-board': build({
    roomId: 'matrices-word-search-depth-v3-2026-10-27',
    canonicalName: 'Word Search on Board',
    domain: 'Backtrack without reusing a cell',
    imagePath: '/assets/memory-scene-previews/matrices-word-search-depth-v6-2026-10-29.png',
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    performer: 'dex',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first backtracking',
        action: 'Badger reaches the failed left S branch before backing out.',
      },
      {
        id: 'buffer',
        role: 'witness',
        mode: 'string matching',
        action: 'Buffer carries an E tile beside the SEED rail.',
      },
    ],
    mode: 'backtrack without reusing a cell',
    turn: 'Dex threads the two bottom E tiles from the right-hand S and finishes at D.',
    action: 'Dex threads the two bottom E tiles from the right-hand S and finishes at D.',
    stages: [
      {
        id: 'input',
        slot: 'data',
        label: 'Keep the complete letter tray',
        value: 'board [[A,B,C,E],[S,F,C,S],[A,D,E,E]], word "SEED" → true.',
        detail: 'The right-hand S at (1,3) can reach two bottom E tiles and D.',
        code: 'm, n := len(board), len(board[0]); visited := make([][]bool, m)',
        x: 49,
        y: 24,
      },
      {
        id: 'pivot',
        slot: 'anchor',
        label: 'Try one path and undo failures',
        value:
          'The left S at (1,0) cannot finish; restart from S(1,3), then move down E(2,3), left E(2,2).',
        detail:
          'DFS tries orthogonal neighbors, marks one tile visited while in the path, and restores it on backtrack.',
        code: 'if idx == len(word) { return true }; if i < 0 || j < 0 || i >= m || j >= n || visited[i][j] || board[i][j] != word[idx] { return false }; visited[i][j] = true',
        x: 62,
        y: 53,
      },
      {
        id: 'result',
        slot: 'turn',
        label: 'Finish at the unused D',
        value:
          'From E(2,2), step left to D(2,1); the gold thread spells SEED with four distinct cells.',
        detail:
          'The successful adjacent path is S(1,3)→E(2,3)→E(2,2)→D(2,1); S(1,0) is a dead end.',
        code: 'for _, d := range dirs { if dfs(i+d[0], j+d[1], idx+1) { return true } }; visited[i][j] = false; return false',
        x: 69,
        y: 77,
      },
    ],
    probe: {
      room: 'letterpress tray with a three-by-four letter board',
      who: 'canonical LinearBits dex',
      impossible:
        'The first S is a dead end while the other S begins a valid SEED path on the same fixed tray.',
      means:
        'DFS tries orthogonal neighbors, marks one tile visited while in the path, and restores it on backtrack.',
    },
  }),
};
