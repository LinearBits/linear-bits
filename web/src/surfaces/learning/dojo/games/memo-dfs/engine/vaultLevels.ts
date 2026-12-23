import { gridEdges, gridNodes, regexLattice, ringNodes, undirectedEdges } from './vaultLayouts';
import type { VaultLevel } from './vaultTypes';

const LONGEST_GRID = [
  [3, 4, 5],
  [2, 9, 6],
];

const REGEX = regexLattice('ab', 'a*.*a*');

export const LEVELS: VaultLevel[] = [
  {
    id: 'mv-01',
    title: 'Stamp on return',
    objective: 'Walk the whole DAG depth-first and stamp every node as its frame returns.',
    lesson:
      'A recursive DFS is a stack of open frames. The top frame looks at one out-edge at a time: a white target is entered and pushed, a black one was finished earlier and is only read, and a frame with nothing left to ask returns — which is the moment its node is stamped black.',
    mode: 'topo',
    shape: 'ring',
    nodes: ringNodes(['A', 'B', 'C', 'D', 'E']),
    edges: [[1, 2], [3], [3], [], [0]],
    roots: [0, 1, 2, 3, 4],
    par: 12,
  },
  {
    id: 'mv-02',
    title: 'Vault the answer',
    objective: 'Memoize the longest increasing path from every cell: 1 + the best child.',
    lesson:
      'Every cell asks its strictly-larger neighbours for their answer. A neighbour still white is entered; one already stamped is read from the vault for one key instead of being walked again. That single read is the whole difference between exponential and O(m·n).',
    mode: 'longest',
    shape: 'grid',
    nodes: gridNodes(LONGEST_GRID),
    edges: gridEdges(LONGEST_GRID),
    roots: [0, 1, 2, 3, 4, 5],
    par: 15,
  },
  {
    id: 'mv-03',
    title: 'Copy before you recurse',
    objective:
      'Clone the graph: allocate the copy on entry, then link every neighbour to its copy.',
    lesson:
      'Clone graph memoizes on ENTRY, not on return: the copy goes into the map before any neighbour is touched, so a neighbour that points back finds it there and links to it. Recursing first would chase the cycle forever.',
    mode: 'clone',
    shape: 'ring',
    nodes: ringNodes(['1', '2', '3', '4']),
    edges: undirectedEdges(4, [
      [0, 1],
      [0, 3],
      [1, 2],
      [2, 3],
    ]),
    roots: [0],
    par: 17,
  },
  {
    id: 'mv-04',
    title: 'Gray means loop',
    objective:
      'Find the cycle: an edge into a node whose frame is still open, or prove there is none.',
    lesson:
      'Three colours settle directed cycle detection. Black is safe — every path out of it was exhausted without a loop. Gray is a frame still on the stack, so an edge into gray closes a loop through the current path. Only that edge is a cycle.',
    mode: 'cycle',
    shape: 'ring',
    nodes: ringNodes(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']),
    edges: [[1, 2], [3], [3], [4], [], [6], [3, 7], [5]],
    roots: [0, 1, 2, 3, 4, 5, 6, 7],
    par: 16,
  },
  {
    id: 'mv-05',
    title: 'Short circuit',
    objective: 'Match "ab" against "a*.*a*": OR the branches, stop as soon as one says yes.',
    lesson:
      'btIsMatch(i, j) asks whether s[i:] matches p[j:]. A star opens two branches — skip the pair, or consume one character and stay — and the frame ORs them, returning the moment a branch says yes. States reached twice are read from the vault, never re-searched.',
    mode: 'match',
    shape: 'lattice',
    nodes: REGEX.nodes,
    edges: REGEX.edges,
    roots: REGEX.roots,
    par: 21,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
