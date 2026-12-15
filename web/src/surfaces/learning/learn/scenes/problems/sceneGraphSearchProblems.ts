import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the graph-search half of the graphs volume.
 *
 * These nine catalog items have no memory palace behind them — the data
 * structure hub generates their cards from `problemBriefs.ts`, which yields
 * templated prose ("During <Pattern>, preserve this rule…"). A scene built on
 * that would be a memorable picture wrapped around unmemorable text, so the
 * records are authored here in Scene Book shape and are the canonical source
 * for these problems. They sit beside `sceneGraphProblems.ts` rather than
 * inside it: that file owns the six cataloged `graphs`-course problems, this
 * one owns the implicit-graphs course.
 *
 * Ids are catalog item ids; every id here already matches the plugin id the
 * "Open problem" link resolves, so none of them carries a `studioItemId`.
 */
const GRAPH_SEARCH_SCENE_PROBLEMS = [
  {
    id: 'imp-0-04-graph-traversal',
    family: 'frontier',
    title: 'Graph Traversal',
    invariant:
      'A node carries its visited stamp from the moment it enters the frontier, never from the moment it leaves it, so the frontier holds each node at most once and every adjacency row is read exactly once.',
    steps: [
      'Stamp the start node and push it before the loop begins — an unstamped seed can be pushed again by its own neighbors.',
      'Pop one node and read its adjacency row once; DFS pops the newest entry (an explicit stack, or the call stack), BFS pops the oldest.',
      'Stamp each unstamped neighbor and push it in the same breath; the stamp, not the pop, is what keeps a node out of the frontier twice.',
    ],
    mnemonic: 'Stamp at the gate, never at the counter.',
    pitfall:
      'Stamping on pop instead of on push — in adj = [[1,2],[0,3,4],[0,4],[1,5],[1,2,5],[3,4]] node 4 is pushed by both 1 and 2, and node 5 by 3 and by each of node 4’s two pops, so nine entries drain for six nodes and a visit logged at every pop reports visited 9.',
    edgeCases: [
      'A start node with an empty adjacency row returns [start], not an empty list — the frontier drains after one pop, but the start itself is visited.',
      'Disconnected input: a traversal returns only the start’s component — in adj = [[1,2],[0,2],[0,1],[4],[3]] both orders stop at 0, 1, 2; covering every node would need an outer loop that re-seeds unstamped nodes.',
      'A self-loop 3 → 3 costs nothing once stamps are checked; without them the frontier never empties.',
      'Undirected storage puts every edge in two rows, so 0 → 1 → 0 is always available; the stamp is the only thing that stops the bounce.',
    ],
    timeComplexity: 'O(V + E) — one pop per node, one read per adjacency entry',
    spaceComplexity:
      'O(V) for the stamps plus O(V) for the frontier; DFS recursion can be V frames deep',
  },
  {
    id: 'imp-0-01-bfs-shortest-reach',
    family: 'frontier',
    title: 'BFS Shortest Reach',
    invariant:
      'A node’s distance is fixed by the first edge that ever reaches it, because in an unweighted graph the queue never holds more than two consecutive levels and the shallower one always drains first.',
    steps: [
      'Fill the whole distance array with −1 before anything else; that sentinel doubles as the visited test, so no separate seen-set is needed.',
      'Set dist[start] = 0, enqueue start, and on each pop hand every neighbor still reading −1 the value dist[node] + 6.',
      'Print every entry except the start’s own, leaving unreached nodes at −1 rather than folding them into 0 or infinity.',
    ],
    mnemonic: '−1 means both “unseen” and “unreachable”.',
    pitfall:
      'Seeding the distance array with 0 instead of −1 — in the 6-node example node 6 has no edges and is never touched, so it finishes reading 0 and is reported as free to reach, exactly like the start node; if −1 is also the visited test, nothing is ever expanded and every entry prints 0.',
    edgeCases: [
      'The start’s own entry is dropped from the output, so a six-node graph prints five numbers and the reached count here is 4.',
      'An isolated node stays −1 forever; −1 is an answer the caller expects, not a failure to report.',
      'Node 4 is a neighbor of both 2 and 3 and is offered 12 twice — the “only write when the slot still reads −1” guard keeps the first write and queues node 4 once.',
      'A start node with an empty row reaches nobody: every other entry is −1 and the reached count is 0.',
    ],
    timeComplexity: 'O(V + E) — one pop per node, one read per adjacency entry',
    spaceComplexity:
      'O(V + E): the adjacency lists built from the edges, plus O(V) for dist and the queue',
  },
  {
    id: 'imp-0-03-find-shortest-path-with-bfs',
    family: 'frontier',
    title: 'Find Shortest Path with BFS',
    invariant:
      'Every node other than src has its pred slot written at most once, by whichever pop first reached it, so following pred from dest back to src always walks a path of exactly dist[dest] edges.',
    steps: [
      'Run one BFS from src filling dist and pred together — pred[v] = u is written in the same instant as dist[v] = dist[u] + 1.',
      'Stop when dest comes off the queue; its dist was fixed the moment it was first stamped, and later levels cannot improve it.',
      'Check dist[dest] first — −1 there means no path, while pred reads −1 at src itself — then walk pred from dest back to src collecting nodes, and reverse.',
    ],
    mnemonic: 'One parent per node, written once, read backwards.',
    pitfall:
      'Stamping on pop instead of on push — in adj = [[1,2],[0,3],[0,3,6],[1,2,4],[3,5],[4,6],[2,5]] node 4 pops while 5 is still unstamped and overwrites pred[5] = 6 with 4, so the walk back returns 0, 2, 3, 4, 5, four edges where 0, 2, 6, 5 needs three.',
    edgeCases: [
      'src equal to dest answers 0 edges, and the path is the single node — not an empty list.',
      'dest unreachable leaves dist[dest] at −1, so return null (nil / None) — an empty list would read like a path with no nodes.',
      'Node 3 is reachable from both 1 and 2 at level 2, so pred keeps only the first writer and a different but equally short path is still a correct answer.',
      'The rows are undirected, so 0 appears inside adj[1]; the visited guard, not the edge list, is what stops the search stepping back into src mid-pass.',
    ],
    timeComplexity: 'O(V + E) for the search plus O(V) for the walk back',
    spaceComplexity: 'O(V) for dist and pred, O(V) for the queue',
  },
  {
    id: 'imp-0-05-has-path-from-source-to-destination',
    family: 'frontier',
    title: 'Has Path from Source to Destination',
    invariant:
      'The frontier only ever holds nodes already proven reachable from src, so a true answer is settled the first time dst turns up in a scanned row and a false answer is only provable once the frontier is empty.',
    steps: [
      'Answer true before any edge is walked when src equals dst — the empty path counts.',
      'Stamp src, push it, and on each pop test every neighbor against dst before pushing it; the test at push saves a whole level over the test at pop.',
      'Return false only when the queue drains — an empty frontier means the entire component of src is stamped and dst is not in it.',
    ],
    mnemonic: 'Yes at the gate; no only when the queue runs dry.',
    pitfall:
      'Returning false the first time a neighbor is not dst — with adj = [[1,2],[0,3],[0,4],[1],[2,5],[4]] node 0’s row opens with 1, so the search quits on that single mismatch and misses 0 → 2 → 4 → 5, reporting no path on a graph that has one.',
    edgeCases: [
      'src equal to dst answers true even when that node has no edges at all.',
      'Two disjoint triangles, adj = [[1,2],[0,2],[0,1],[4,5],[3,5],[3,4]], drain the queue after three pops with 5 never stamped, so the answer is no path.',
      'A directed graph is not symmetric: an edge 0 → 5 says nothing about 5 → 0, so rows must not be walked both ways.',
      'Cycles need the stamps: in the triangle 0-1-2 node 1 lists 0 again, so without the visited check a no-path search refills the queue forever.',
    ],
    timeComplexity: 'O(V + E) worst case, cut short the moment dst turns up in a row',
    spaceComplexity: 'O(V) for the stamps and the queue',
  },
  {
    id: 'imp-0-06-print-all-paths-from-source-to-destination',
    family: 'path-record',
    title: 'Print All Paths from Source to Destination',
    invariant:
      'The path list always holds exactly the nodes of the currently open recursive calls, so every push is matched by a pop and the list is back to [src] each time the search returns to the source.',
    steps: [
      'Push the node onto the path before reading its row — the path list is the state, not something a return value carries back.',
      'At dest, append a copy of the path; appending the list itself leaves every stored answer aliased to the one list that backtracking keeps rewriting.',
      'Recurse into each neighbor and then pop the node back off, marking only the nodes currently on the path — a global visited set would let each node be used by one path only.',
    ],
    mnemonic: 'Push, snapshot at dest, pop — always pop.',
    pitfall:
      'Reusing one global visited set as if this were reachability — in adj = [[1,2],[3],[3,4],[5],[5],[]] node 3 lies on both 0, 1, 3, 5 and 0, 2, 3, 5, so a stamp that is never lifted locks the second one out and the printout shows 2 paths instead of 3, or only 1 once dest itself is stamped.',
    edgeCases: [
      'src equal to dest emits one path holding a single node, before any edge is followed.',
      'A dest nothing points at yields an empty answer list — not a list containing one empty path.',
      'Appending the live path instead of a copy aliases all three answers to one list — in Python they all read [0] once backtracking ends, and a Go slice repeats [0, 2, 4, 5] three times.',
      'A directed cycle makes the path list grow forever unless on-path membership is tested; only the nodes currently on the path are forbidden, never the finished ones.',
    ],
    timeComplexity:
      'Exponential — the search walks every simple path out of src, up to O(V!) in a dense graph and O(V · 2^V) on a DAG, even when few of them reach dest',
    spaceComplexity: 'O(V) for the path list and the recursion, plus the size of the output',
  },
  {
    id: 'imp-0-02-clone-graph',
    family: 'path-record',
    title: 'Clone Graph',
    invariant:
      'Every original node has at most one copy, and that copy is already in the map before any of its neighbors are visited, so a cycle coming back around finds the existing shell instead of starting a second clone.',
    steps: [
      'Look the node up in the original → copy map first; a hit returns the existing copy and ends the call immediately.',
      'On a miss, build the bare copy — same value, empty neighbor list — and file it in the map before recursing, because memoizing after the recursion never terminates on a cycle.',
      'Recurse into each original neighbor and append what comes back onto the copy’s list, so the clone never holds a pointer into the original graph.',
    ],
    mnemonic: 'File the twin before you walk the spokes.',
    pitfall:
      'Filing the copy after the recursion returns — in adj = [[1,2],[0,2,3],[0,1,4],[1,4],[2,3]] node 1’s row opens with 0, so clone(0) calls clone(1) which calls clone(0) again with the map still empty, and the chain 0, 1, 0, 1 blows the stack instead of answering 5 cloned; one undirected edge is cycle enough.',
    edgeCases: [
      'A null or empty graph clones to null or empty — do not allocate a root copy for nothing.',
      'A lone node with no edges clones to a node with an empty list, never to a node pointing at itself.',
      'A self-loop 3 → 3 resolves through the map, so the copy’s list correctly contains the copy — the memo is what makes that legal.',
      'The map must be keyed by node identity, not by value, or two distinct nodes sharing a label collapse into one copy.',
    ],
    timeComplexity: 'O(V + E) — one map miss per node, one append per directed edge',
    spaceComplexity:
      'O(V) for the map and O(V) recursion depth, plus O(V + E) for the clone itself',
  },
  {
    id: 'imp-10-word-ladder',
    family: 'implicit-graph',
    title: 'Word Ladder',
    invariant:
      'Nothing stores an adjacency list: a word’s neighbors are whatever the 25 × L one-letter edits happen to hit in the word set, and the level a word first appears on is the length of the shortest ladder that can reach it.',
    steps: [
      'Treat each word as a node and generate its neighbors on demand — swap each of the L positions through a to z and keep only the strings the set contains.',
      'Drain the queue one whole level at a time and count levels, because the answer is a number of words rather than a number of changes.',
      'Delete a word from the set the instant it is generated; that deletion is the visited stamp, and it is what stops dog and log both queuing cog.',
    ],
    mnemonic: 'Turn one dial; the set is the visited stamp.',
    pitfall:
      'Counting the changes instead of the words — hit → hot → dot → dog → cog is four single-letter edits, so a level counter seeded at 0 hands back 4 where the answer is 5. Seed the start word at level 1.',
    edgeCases: [
      'endWord absent from wordList answers 0 — test membership up front rather than discovering it when the queue drains.',
      'beginWord need not be in wordList; if it is, a later level can spell it and queue it once more — harmless, because every neighbor it could offer was removed on its first visit.',
      'cog is generated from both dog and log at level 4; deleting on generation is what keeps it out of the queue twice.',
      'A listed endWord is not enough: hot → dog with [hot, dog] still answers 0, because no single-letter change bridges them and the queue simply drains.',
    ],
    timeComplexity:
      'O(n · 26 · L²) — every word spells 25 · L candidates once, and building and hashing each costs L',
    spaceComplexity: 'O(n · L) for the word set and the queue',
  },
  {
    id: 'imp-3-remove-invalid-parentheses',
    family: 'implicit-graph',
    title: 'Remove Invalid Parentheses',
    invariant:
      'Every string on a level is exactly one deletion shorter than the level above it, so the first level that contains any valid string contains all of the answers — no deeper level can remove fewer characters.',
    steps: [
      'Push the whole string as level 0 and test every string on a level before generating a single child of it.',
      'Generate a level’s children by deleting one character at each index, skipping the letters — the a in (a)())() is never worth removing.',
      'The moment any string on a level validates, collect every valid string on that same level, dedupe them, and stop; do not descend one level further.',
    ],
    mnemonic: 'Peel one character per level; stop on the level that validates.',
    pitfall:
      'Returning the first valid string instead of finishing its level — ()())() validates (())() at cut 1, and quitting there drops ()()(), so one string comes back where the answer needs two.',
    edgeCases: [
      'An already valid string like ()() is the level-0 answer and is returned unchanged, with zero removals.',
      'A string of only openers, (((, peels all the way down, and the empty string is a valid answer.',
      'Cuts 3 and 4 of ()())() both spell ()()(), so a seen-set over the generated strings — not over the deletion indices — is what stops the level doubling.',
      'Letters are invisible to the balance test and never worth deleting: (a)())() answers (a())() and (a)()(), both still carrying the a.',
    ],
    timeComplexity: 'O(n · 2ⁿ) worst case — one level alone can hold C(n, k) strings',
    spaceComplexity: 'O(2ⁿ) for the queue and the seen-set of generated strings',
  },
  {
    id: 'imp-2-alien-dictionary',
    family: 'implicit-graph',
    title: 'Alien Dictionary',
    invariant:
      'Only the first position where two adjacent words disagree carries any information — every later character of that pair is unconstrained, and every non-adjacent pair is already implied by the pairs between them.',
    steps: [
      'Compare each adjacent word pair character by character and stop at the first mismatch; that single a → b is the whole edge the pair proves.',
      'Reject before searching when the later word is a proper prefix of the earlier one, as in wrt then wr — no letter order can sort a longer word before its own prefix.',
      'Run Kahn: seed the queue with every letter whose in-degree board reads 0, emit it, drop one from each out-neighbor, and push the letters that reach 0.',
    ],
    mnemonic: 'One edge per adjacent pair, at the first disagreement.',
    pitfall:
      'Treating “the words ran out before they differed” as “no constraint” — for ["abc", "ab"] every compared position matches, so no edge is added and Kahn cheerfully emits abc instead of the empty string an impossible ordering demands.',
    edgeCases: [
      'Letters that never sit at a first mismatch still belong to the alphabet: ["ab", "ac"] proves only b → c, so a board seeded from the edges alone drops a and answers bc instead of abc.',
      'The emitted order is only an answer when it is as long as the letter set — a short run means letters are locked in a cycle, so return the empty string.',
      'Several letters can hold in-degree 0 at once, and any pop order among them is correct unless the statement pins the tie-break.',
      'A single word, ["z"], has no adjacent pair and therefore no edges, so the answer is z — no constraints is not the same as no answer.',
    ],
    timeComplexity:
      'O(C) in the total number of characters — each pair is compared once and each edge relaxed once',
    spaceComplexity: 'O(1) — at most 26 nodes and 26² edges, independent of the input size',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  GRAPH_SEARCH_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireGraphSearchProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book graph-search problem is missing: ${id}`);
  return problem;
}
