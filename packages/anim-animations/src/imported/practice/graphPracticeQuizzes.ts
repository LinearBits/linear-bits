import type { QuizQuestion } from '@linear-anim/runtime';
import { quizChoices } from '../quizChoices.ts';

type QuestionSpec = readonly [
  prompt: string,
  answer: string,
  distractors: readonly [string, string, string],
  explanation: string,
];

const questions = {
  'imp-6-find-shortest-path-with-dijkstra-s': [
    [
      'From source 0 in the first weighted graph, what distance array is returned?',
      'dist [0, 2, 4, 5, 7, 8]',
      ['dist [0, 2, 4, 5, 7, 10]', 'dist [0, 2, 4, 5, 8, 9]', 'dist [0, 2, 4, 5, 7, 6]'],
      'Relaxing through nodes 1, 2, and 3 reaches node 5 with cost 8 instead of the direct edge cost 10.',
    ],
    [
      'From source 4 in the second weighted graph, what distance array is returned?',
      'dist [2, 4, 1, 3, 0]',
      ['dist [2, 6, 1, 6, 0]', 'dist [2, 5, 1, 3, 0]', 'dist [2, 4, 1, 5, 0]'],
      'Repeated relaxation finds node 1 through nodes 2, 0, and 3 for cost 4.',
    ],
    [
      'When is a node’s shortest distance safe to finalize in Dijkstra’s algorithm?',
      'When its current minimum distance is removed from the min-heap',
      [
        'When it is first pushed into the heap',
        'When any neighboring edge is scanned',
        'Before the source distance is set to zero',
      ],
      'A later relaxation may improve a tentative distance before the node is extracted.',
    ],
    [
      'Why is marking node 1 visited on its first heap push wrong in the second graph?',
      'The direct cost 6 can later improve to 4 through nodes 2, 0, and 3',
      [
        'Node 1 has no incoming edges',
        'The source must always be node 0',
        'Dijkstra cannot process graphs with five nodes',
      ],
      'The heap must allow a better tentative route to replace the earlier cost 6.',
    ],
  ],
  'imp-7-is-graph-bipartite': [
    [
      'The first graph is a four-node cycle. Is it bipartite?',
      'Yes, its alternating colors satisfy every edge',
      [
        'No, every cycle has a coloring conflict',
        'No, four nodes require four colors',
        'Only if an edge is removed',
      ],
      'An even cycle can alternate two colors all the way around.',
    ],
    [
      'The second graph is a triangle. Is it bipartite?',
      'No, its odd cycle forces a same-color edge',
      [
        'Yes, every triangle needs only two colors',
        'Yes, coloring can ignore one edge',
        'Only when all nodes have degree two',
      ],
      'Two colors alternate on the first two edges, leaving the closing edge with equal colors.',
    ],
    [
      'What does BFS assign when it reaches an uncolored neighbor?',
      'The opposite color from the current node',
      [
        'The same color as the current node',
        'A new color for every discovered node',
        'A color based only on the node ID',
      ],
      'Every edge in a bipartite graph must connect opposite colors.',
    ],
    [
      'How should a disconnected graph be checked for bipartiteness?',
      'Start a two-color search from every still-uncolored component',
      [
        'Check only the component containing node 0',
        'Assume isolated nodes make the graph invalid',
        'Join components with artificial edges first',
      ],
      'A conflicting odd cycle may be in a component that the first BFS never visits.',
    ],
  ],
  'imp-0-03-find-shortest-path-with-bfs': [
    [
      'In the first example, what shortest path is returned from 0 to 5?',
      '[0, 2, 6, 5]',
      ['[0, 1, 3, 5]', '[0, 2, 3, 4, 5]', '[0, 5]'],
      'BFS reaches 5 in three edges through 2 and 6.',
    ],
    [
      'What does BFS record so it can reconstruct a shortest unweighted path?',
      'A predecessor for each newly reached node',
      [
        'Only the largest node ID seen',
        'The weight of every possible path',
        'A recursion stack with no visited set',
      ],
      'Following predecessors backward from the destination recovers the path.',
    ],
    [
      'Why is the first discovery of a node enough to set its shortest distance?',
      'BFS explores nodes in nondecreasing edge distance from the source',
      [
        'The adjacency list is always sorted by path length',
        'Every graph is a tree',
        'The destination is always adjacent to the source',
      ],
      'Queue order processes all shorter unweighted paths before longer ones.',
    ],
    [
      'How should reconstruction proceed once destination 5 is reached?',
      'Follow predecessors back to 0, then reverse the sequence',
      [
        'Follow successors from 5 without reversing',
        'Sort all visited IDs numerically',
        'Return every visited node as the path',
      ],
      'Predecessors point toward the source, opposite the desired output order.',
    ],
  ],
  'imp-0-04-graph-traversal': [
    [
      'For the first example, which two traversal orders are shown?',
      'BFS [0,1,2,3,4,5]; DFS [0,1,3,5,4,2]',
      [
        'BFS [0,1,3,5,4,2]; DFS [0,1,2,3,4,5]',
        'Both traversals [0,1,2,3,4,5]',
        'Both traversals [5,4,3,2,1,0]',
      ],
      'The queue visits the source layer first; DFS follows a branch before returning.',
    ],
    [
      'Which frontier data structure gives breadth-first order?',
      'A FIFO queue',
      ['A LIFO recursion stack only', 'A max heap of node IDs', 'A sorted edge list'],
      'A queue processes earlier discoveries before later layers.',
    ],
    [
      'Why must both traversals mark nodes visited?',
      'To avoid revisiting cycles and emitting a node more than once',
      [
        'To force every graph to be connected',
        'To sort neighbors automatically',
        'To delete every explored edge',
      ],
      'An undirected edge can lead straight back to the node just visited.',
    ],
    [
      'What changes if DFS replaces the queue with recursion?',
      'It explores along a branch before returning to siblings',
      [
        'It becomes a shortest-path algorithm for weighted edges',
        'It can no longer reach a neighbor',
        'It visits nodes in exactly the same order as BFS',
      ],
      'DFS uses a stack-shaped frontier; BFS uses a queue.',
    ],
  ],
  'imp-0-05-has-path-from-source-to-destination': [
    [
      'In the second example, source 0 and destination 5 lie in separate components. What returns?',
      'False',
      ['True', 'The number of all nodes', 'A path [0,5]'],
      'BFS empties its queue without reaching 5.',
    ],
    [
      'When can a reachability BFS return true?',
      'As soon as the destination is reached',
      [
        'When the queue is created',
        'Only after all graph nodes are visited',
        'Whenever any edge exists',
      ],
      'Discovering the destination proves a path from the source.',
    ],
    [
      'What does queue exhaustion without reaching the destination mean?',
      'No path exists from the source to that destination',
      ['The path has length zero', 'The destination is the source', 'Every node is connected'],
      'BFS has explored every node reachable from the source.',
    ],
    [
      'Why is a visited set needed in the first example?',
      'Its undirected edges can lead back to previously reached nodes',
      [
        'It changes the answer from true to false',
        'It makes BFS follow weighted edges',
        'It replaces the queue entirely',
      ],
      'Visited marking prevents cycling while exploring reachability.',
    ],
  ],
  'imp-0-06-print-all-paths-from-source-to-destination': [
    [
      'For the first graph, how many simple paths run from 0 to 5?',
      '3',
      ['1', '2', '6'],
      'The paths are 0→1→3→5, 0→2→3→5, and 0→2→4→5.',
    ],
    [
      'What does DFS do when it reaches the destination?',
      'Copy the current path into the answers',
      [
        'Stop the entire search after the first path',
        'Sort the path by node ID',
        'Delete the destination from the graph',
      ],
      'Continuing after a copied path finds the other routes.',
    ],
    [
      'Why must the path state be undone after returning from a branch?',
      'A later branch must start from its own correct prefix',
      [
        'The graph should forget all edges globally',
        'The destination must be removed permanently',
        'BFS requires a new queue',
      ],
      'Backtracking pops the node before exploring the next choice.',
    ],
    [
      'What prevents a path from repeating a node when the graph has a cycle?',
      'Track nodes on the current path and skip a node already on it',
      [
        'Sort neighbors before every recursive call',
        'Visit the destination first',
        'Use the node count as the answer',
      ],
      'A simple path cannot contain the same vertex twice.',
    ],
  ],
  'imp-0-07-shortest-distance-from-all-buildings': [
    [
      'In the grid with three buildings, what minimum total distance is reported?',
      '7',
      ['3', '4', '9'],
      'The best empty land cell is reachable from all three buildings with distance sum 7.',
    ],
    [
      'Why run BFS from each building?',
      'To sum each building’s shortest distance to every reachable empty cell',
      [
        'To walk only between buildings',
        'To count buildings by row',
        'To sort cells by their coordinates',
      ],
      'An answer cell must minimize the sum of distances from all buildings.',
    ],
    [
      'Which empty cells are eligible for the final minimum?',
      'Only cells reached by every building',
      [
        'Any cell reached by at least one building',
        'Cells occupied by buildings',
        'Obstacle cells if their distance is short',
      ],
      'A cell unreachable from even one building cannot serve everyone.',
    ],
    [
      'What does an obstacle cell contribute to a building’s BFS?',
      'It blocks traversal through that cell',
      [
        'It is a valid meeting point',
        'It counts as an extra building',
        'It has distance zero from every building',
      ],
      'The search moves through empty land and cannot cross obstacles.',
    ],
  ],
  'imp-1-subset-component': [
    [
      'For d=[2,5,9], what total component sum is shown?',
      '504',
      ['252', '501', '1002'],
      'The subsets of [5,9] sum to 252; including or excluding single-bit 2 doubles it.',
    ],
    [
      'What are the Union-Find elements for one chosen subset?',
      'The 64 bit positions, unioning bits set in the same number',
      [
        'The subset indices only',
        'The decimal digits of the numbers',
        'The graph edges from another problem',
      ],
      'Each selected number connects all bit positions where it has a 1.',
    ],
    [
      'Why does adding the single-bit number 2 double the sum for subsets of [5,9]?',
      'It doubles subset choices without changing any connected component count',
      [
        'It creates 252 new bit positions',
        'It merges every existing component into one',
        'It removes the empty subset',
      ],
      'A number with one set bit performs no union between distinct positions.',
    ],
    [
      'What does a zero value do to a chosen subset’s bit components?',
      'Nothing; it has no set bits to union',
      ['It joins all 64 positions', 'It deletes one component', 'It makes the subset invalid'],
      'Zero leaves the bit DSU unchanged, though it still creates another subset choice.',
    ],
  ],
  'imp-3-remove-invalid-parentheses': [
    [
      'For s="()())()", what valid results use the fewest removals?',
      '["(())()", "()()()"]',
      ['["()()"]', '["()())()"]', '["(())", "()()"]'],
      'Removing one parenthesis gives both valid strings at the first successful BFS level.',
    ],
    [
      'Why does BFS by number of deletions find minimum-removal answers?',
      'It checks every string with fewer deletions before a deeper level',
      [
        'It sorts strings lexicographically first',
        'It always deletes the middle character',
        'It never generates duplicate strings',
      ],
      'The first level containing valid strings has the minimum number of removals.',
    ],
    [
      'Once a BFS level contains valid strings, what should the search do?',
      'Collect all valid strings at that level and avoid deeper deletion levels',
      [
        'Return only the first valid string',
        'Continue deleting until the string is empty',
        'Add the original invalid string to the answers',
      ],
      'All answers at the first valid level use the same minimum number of removals.',
    ],
    [
      'Which characters may the deletion step remove?',
      'A left or right parenthesis, leaving letters such as a untouched',
      ['Any character including letters', 'Only the first character', 'Only paired parentheses'],
      'Removing a letter changes the input content rather than fixing parenthesis balance.',
    ],
  ],
  'imp-4-floyd-city-of-blinding-lights': [
    [
      'In the first directed graph, what shortest distance is queried from city 0 to 3?',
      '9',
      ['8', '12', '-1'],
      'The route 0→1→2→3 costs 3+2+4=9.',
    ],
    [
      'What update does Floyd-Warshall apply for each intermediate city k?',
      'dist[i][j] = min(dist[i][j], dist[i][k] + dist[k][j])',
      [
        'dist[i][j] = max(dist[i][j], dist[i][k])',
        'Delete every edge touching k',
        'Set every distance to the direct edge weight',
      ],
      'A shortest i→j path either avoids k or uses it as an intermediate.',
    ],
    [
      'Why does the second example return -1 for a query from 2 to 0?',
      'No directed road enters city 0, so 0 is unreachable from 2',
      [
        'The direct edge has weight -1',
        'The algorithm cannot handle four cities',
        'Every route must have at least two intermediate cities',
      ],
      'An infinite distance after all updates is reported as -1.',
    ],
    [
      'Can a road from 0 to 3 be used as a road from 3 to 0?',
      'No; the graph’s edges are directed',
      [
        'Yes; every road is automatically bidirectional',
        'Only if its weight is even',
        'Only after sorting all roads',
      ],
      'Floyd-Warshall respects edge direction when initializing distances.',
    ],
  ],
  'imp-5-swim-in-rising-water': [
    [
      'For grid [[0,2],[1,3]], what is the earliest time the swimmer can reach the goal?',
      '3',
      ['0', '1', '2'],
      'The destination has elevation 3, so no path can be completed before time 3.',
    ],
    [
      'What quantity is minimized along a path?',
      'The maximum elevation encountered on that path',
      [
        'The sum of all elevations',
        'The number of cells regardless of elevation',
        'The elevation at the start only',
      ],
      'Water must rise high enough to cover every cell used.',
    ],
    [
      'When extending a path to a neighboring cell, how does its path cost change?',
      'Take the maximum of the old path cost and the neighbor’s elevation',
      [
        'Add the neighbor’s elevation to the old cost',
        'Replace the cost with the neighbor’s elevation even if lower',
        'Subtract the neighbor’s elevation',
      ],
      'The highest cell seen so far determines the needed water level.',
    ],
    [
      'Why can the min-heap search stop when the goal is popped?',
      'It has the smallest achievable maximum elevation among remaining routes',
      [
        'Every cell has been visited by then',
        'The goal always has the lowest elevation',
        'The heap contains paths of equal length only',
      ],
      'Dijkstra-style ordering finalizes the minimax cost when a cell is popped.',
    ],
  ],
  'imp-8-merging-communities': [
    [
      'For the first sequence of merges and queries, what four community sizes are printed?',
      '2, 4, 2, 6',
      ['2, 2, 2, 2', '1, 2, 3, 4', '2, 4, 6, 6'],
      'Each Q prints the current size of the queried member’s connected component.',
    ],
    [
      'What does merging two people in different communities update?',
      'Their roots are unioned and the new root size is the sum of both sizes',
      [
        'Only the two individual people receive a new label',
        'All communities reset to size one',
        'The query count increases but no union occurs',
      ],
      'Union-Find stores component size at the root.',
    ],
    [
      'What if a merge names two people already in one component?',
      'Its size stays the same',
      [
        'Its size doubles',
        'The component splits in two',
        'The operation fails and ends all queries',
      ],
      'Unioning an already shared root must not count members twice.',
    ],
    [
      'How does Q 1 find its answer after several merges?',
      'Find person 1’s current root and read that root’s size',
      [
        'Count only person 1’s direct neighbors',
        'Use the number of merge operations globally',
        'Read the original size before any merges',
      ],
      'Path compression may change parent links, but the root size remains authoritative.',
    ],
  ],
  'imp-9-similar-string-groups': [
    [
      'For ["tars","rats","arts","star"], how many similarity groups remain?',
      '2',
      ['1', '3', '4'],
      'tars, rats, and arts connect by valid swaps; star forms the other group.',
    ],
    [
      'When are two equal-length words directly similar under the one-swap rule?',
      'They are identical or differ at exactly two indices that one swap fixes',
      [
        'They share any one letter',
        'They differ in exactly one position',
        'They have the same first letter only',
      ],
      'A single swap changes two positions, while identical words need no swap.',
    ],
    [
      'Why can words that are not directly similar still belong to one group?',
      'Similarity groups use transitive connectivity through other words',
      [
        'Every anagram is always directly similar',
        'Only the first and last words matter',
        'The algorithm ignores all intermediate words',
      ],
      'Union-Find joins components whenever a directly similar pair is found.',
    ],
    [
      'What should duplicate words such as the two cdab entries do?',
      'Belong to the same group because zero differing positions are similar',
      [
        'Create two permanently separate groups',
        'Make the input invalid',
        'Force every word into one group',
      ],
      'Identical strings satisfy the zero-difference similarity case.',
    ],
  ],
  'imp-10-word-ladder': [
    [
      'For hit→cog with [hot,dot,dog,lot,log,cog], how many words are in a shortest ladder?',
      '5',
      ['3', '4', '6'],
      'One shortest ladder is hit→hot→dot→dog→cog, containing five words.',
    ],
    [
      'Why does breadth-first search find the shortest ladder?',
      'It explores all one-change neighbors before paths with more changes',
      [
        'It sorts the dictionary by word length',
        'It tries the longest word first',
        'It compares only the first letter',
      ],
      'BFS layers correspond to the number of transformations from beginWord.',
    ],
    [
      'What happens if cog is absent from the word list in the second example?',
      'Return 0',
      ['Return 4', 'Return 5', 'Add cog automatically'],
      'Every word after the start, including the destination, must be in the list.',
    ],
    [
      'What makes two neighboring ladder words connected?',
      'They differ in exactly one character position',
      ['They share any one character', 'They are anagrams', 'They have different lengths'],
      'A single transformation changes one letter and keeps the word length.',
    ],
  ],
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': [
    [
      'The first grid example allows k=1 elimination. What shortest trip does it show?',
      '6 moves',
      ['5 moves', '7 moves', 'No path'],
      'BFS reaches the goal in six moves while spending at most one obstacle elimination.',
    ],
    [
      'What information makes one BFS state distinct from another at the same cell?',
      'The number of obstacle eliminations still available',
      ['Only the last move direction', 'The cell’s row only', 'The total number of grid cells'],
      'Arriving with more eliminations left can enable a later path that another visit cannot.',
    ],
    [
      'When stepping onto an obstacle, what happens to the state?',
      'Remaining eliminations drop by 1, or the move is blocked if 0 remain',
      [
        'The move costs two grid steps but no elimination',
        'All past eliminations are restored',
        'Every obstacle is always passable',
      ],
      'The obstacle budget is part of the path state.',
    ],
    [
      'Why may BFS stop at its first reached goal state?',
      'Queue layers are ordered by number of moves',
      [
        'The goal always has no obstacles nearby',
        'Every possible state has already been explored',
        'The budget is guaranteed to be zero',
      ],
      'The first goal state is at minimum path length.',
    ],
  ],
  'imp-12-shortest-path-in-binary-matrix': [
    [
      'For grid [[0,0,0],[1,1,0],[1,1,0]], how long is the shortest clear path?',
      '4 cells',
      ['3 cells', '5 cells', 'No clear path'],
      'An eight-directional route reaches the bottom-right cell using four cells.',
    ],
    [
      'Which neighbor moves does this BFS allow?',
      'Horizontal, vertical, and diagonal moves to clear cells',
      ['Horizontal moves only', 'Vertical moves only', 'Moves through blocked cells at extra cost'],
      'The problem uses eight directions, not just four.',
    ],
    [
      'What should happen if the start or goal cell is blocked?',
      'Return -1 because no clear path can include that endpoint',
      [
        'Treat the blocked endpoint as clear',
        'Return a path length of 1',
        'Search from the first other clear cell',
      ],
      'Both endpoints must be usable cells on the path.',
    ],
    [
      'Does the reported length count edges or cells?',
      'Cells, including both start and goal',
      ['Edges only', 'Only diagonal moves', 'Blocked cells crossed'],
      'A path containing start, two intermediate cells, and goal has length four.',
    ],
  ],
  'imp-13-robot-room-cleaner': [
    [
      'In the first room with a blocked center, how many reachable cells are cleaned?',
      '8',
      ['7', '9', '0'],
      'The 3×3 room has eight open cells around the blocked center.',
    ],
    [
      'How can the robot identify visited positions without a global map?',
      'Track coordinates relative to its start',
      [
        'Use only the count of turns made',
        'Assume every room is a rectangle with known bounds',
        'Record the time of each clean call',
      ],
      'Relative coordinates provide stable identities for visited cells.',
    ],
    [
      'After exploring a branch, what must backtracking restore?',
      'The previous cell and facing direction',
      [
        'Only the number of cleaned cells',
        'The entire room map from the start',
        'The battery level',
      ],
      'The next branch assumes the robot is back at the same pose.',
    ],
    [
      'Why should a wall or obstacle never be added to visited open cells?',
      'A failed move does not place the robot in that cell',
      [
        'It always hides a cleanable cell behind it',
        'The robot can clean walls remotely',
        'Walls count as half a cell',
      ],
      'Visited positions represent cells the robot actually entered.',
    ],
  ],
  'imp-14-the-earliest-moment-when-everyone-become-friends': [
    [
      'For the first six-person log set, when does everyone first become connected?',
      '20190301',
      ['20190107', '20190224', '20190322'],
      'The Union-Find component count first reaches one at timestamp 20190301.',
    ],
    [
      'Why sort friendship logs by timestamp before unioning?',
      'To return the first moment when the whole group becomes connected',
      [
        'To make every friendship bidirectional',
        'To remove duplicate people',
        'To give higher-numbered people priority',
      ],
      'Connectivity after a log is meaningful only in chronological order.',
    ],
    [
      'What does the second example return when two components remain after all logs?',
      '-1',
      ['0', '40', 'The size of the largest component'],
      'No timestamp connects all five people.',
    ],
    [
      'Should an edge whose endpoints are already connected reduce the component count?',
      'No; it adds no new connection between components',
      [
        'Yes; every log reduces the count',
        'Yes; it makes the count negative',
        'Only when its timestamp is even',
      ],
      'Union-Find decrements the count only for a successful merge of different roots.',
    ],
  ],
  'imp-17-maximal-network-rank': [
    [
      'In the first road network, what maximal network rank is reported?',
      '4',
      ['3', '5', '6'],
      'The largest pairwise count of incident roads is four.',
    ],
    [
      'How is the rank of distinct cities i and j computed?',
      'degree(i) + degree(j), minus one if a direct road joins them',
      [
        'degree(i) × degree(j)',
        'Only the number of roads between i and j',
        'The larger of the two degrees',
      ],
      'Their shared direct road appears in both degrees and must be counted once.',
    ],
    [
      'Why is a direct road between the chosen cities subtracted?',
      'It was included once in each city’s degree',
      [
        'It cannot be used by either city',
        'It is always the lowest-weight road',
        'It makes the cities identical',
      ],
      'Network rank counts distinct roads incident to either city.',
    ],
    [
      'Can a city be paired with itself to increase its rank?',
      'No; pairs use two distinct cities',
      [
        'Yes; its degree is doubled without correction',
        'Yes; self-pairs are always maximal',
        'Only if it has an even degree',
      ],
      'The rank is defined for a pair of different cities.',
    ],
  ],
  'imp-18-number-of-good-paths': [
    [
      'For vals=[1,3,2,1,3] in the first tree, how many good paths are counted?',
      '6',
      ['4', '5', '10'],
      'The five single-node paths plus one valid equal-value pair make six.',
    ],
    [
      'What values may appear inside a good path between equal-valued endpoints?',
      'Only values no greater than the endpoint value',
      [
        'Only values strictly greater than the endpoints',
        'Any values without restriction',
        'Only values equal to the endpoints',
      ],
      'The endpoint value must be the maximum along the path.',
    ],
    [
      'Why process node value groups in increasing order with Union-Find?',
      'All currently connected nodes then have values at most the group value',
      [
        'It makes every tree balanced',
        'It removes the need to count single nodes',
        'It sorts paths by length',
      ],
      'At value v, each active component can count endpoint pairs of value v.',
    ],
    [
      'For four equal-valued nodes in one chain, why is the total 10?',
      'Every endpoint pair, plus the four singletons, forms a valid good path',
      [
        'Only four singleton paths count',
        'Only the three edges count',
        'The answer is the sum of node values',
      ],
      'Four singletons plus six pairs give 4+6=10.',
    ],
  ],
  'imp-19-maximum-score-of-a-node-sequence': [
    [
      'In the first graph, what score does the sequence 2-0-1-3 achieve?',
      '24',
      ['19', '22', '26'],
      'The four distinct node scores are 9+5+2+8=24.',
    ],
    [
      'What must be true of a valid four-node sequence a-b-c-d?',
      'All four nodes are distinct and each consecutive pair is an edge',
      [
        'Only the endpoints need to differ',
        'Every pair among the four must be connected',
        'The four scores must be sorted',
      ],
      'The sequence is a simple path of three edges.',
    ],
    [
      'Why inspect only a few highest-scoring neighbors of each middle edge?',
      'At most two candidates can be disallowed by the distinct-node rule',
      [
        'Low-score neighbors are always invalid graph nodes',
        'The graph has at most three neighbors per node',
        'Every edge has the same score',
      ],
      'A top-three neighbor shortlist leaves an eligible high-score choice after exclusions.',
    ],
    [
      'What happens if an endpoint candidate repeats one of the middle nodes?',
      'Reject that candidate and try another neighbor',
      ['Count its score twice', 'Allow a shorter three-node path', 'Delete the middle edge'],
      'The problem requires four different nodes.',
    ],
  ],
} satisfies Record<string, readonly QuestionSpec[]>;

const difficulties = ['Easy', 'Easy', 'Medium', 'Hard'] as const;

export function graphPracticeQuiz(id: keyof typeof questions): QuizQuestion[] {
  return questions[id].map(([prompt, answer, distractors, explain], index) => ({
    id: `graph-${index + 1}`,
    difficulty: difficulties[index] ?? 'Hard',
    prompt,
    choices: quizChoices(id, index, answer, distractors),
    explain,
  }));
}
