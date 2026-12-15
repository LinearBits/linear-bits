export const DATA_STRUCTURE_MEMORY_HUB_ACCENTS = [
  'blue',
  'amber',
  'mint',
  'violet',
  'pink',
  'lime',
  'rose',
] as const;

type DataStructureMemoryHubAccent = (typeof DATA_STRUCTURE_MEMORY_HUB_ACCENTS)[number];

export const DATA_STRUCTURE_MEMORY_HUB_IDS = [
  'memory-hub-strings',
  'memory-hub-hash-maps',
  'memory-hub-linked-lists',
  'memory-hub-stacks-queues',
  'memory-hub-trees',
  'memory-hub-tries',
  'memory-hub-heaps',
  'memory-hub-matrices',
  'memory-hub-database',
  'memory-hub-graphs',
  'memory-hub-design',
] as const;

export type DataStructureMemoryHubId = (typeof DATA_STRUCTURE_MEMORY_HUB_IDS)[number];

export type DataStructureMemoryHubCourseId =
  | 'strings'
  | 'hash-maps'
  | 'linked-lists'
  | 'stacks-queues'
  | 'trees'
  | 'tries'
  | 'heaps'
  | 'matrices'
  | 'database'
  | 'graphs'
  | 'design';

export type DataStructureMemoryFamilySpec = {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  accent: DataStructureMemoryHubAccent;
  keywords: readonly string[];
  invariant: string;
  anchor: string;
  story: string;
  pitfall: string;
  complexity: string;
  edgeChecks: readonly string[];
};

export type DataStructureMemoryHubSpec = {
  id: DataStructureMemoryHubId;
  route: `/experiments/${DataStructureMemoryHubId}`;
  courseId: DataStructureMemoryHubCourseId;
  title: string;
  shortTitle: string;
  description: string;
  cardCount: number;
  defaultFamilyId: string;
  families: readonly DataStructureMemoryFamilySpec[];
};

export const DATA_STRUCTURE_MEMORY_HUB_SPECS = [
  {
    id: 'memory-hub-strings',
    route: '/experiments/memory-hub-strings',
    courseId: 'strings',
    title: 'String Memory Hub',
    shortTitle: 'Strings',
    description:
      'Recognize the shape of a string problem, preserve the right boundary, and recall the move that makes progress.',
    cardCount: 33,
    defaultFamilyId: 'string-transform-workshop',
    families: [
      {
        id: 'string-counter-vault',
        title: 'Counter Vault',
        shortTitle: 'Counts',
        description: 'Canonicalize characters, then compare or spend their frequencies.',
        accent: 'blue',
        keywords: [
          'anagram',
          'frequency',
          'unique character',
          'ransom',
          'group shifted',
          'subset words',
          'matching subsequences',
        ],
        invariant: 'The ledger exactly describes the characters admitted by the scanned prefix.',
        anchor: 'Count first; compare or spend second.',
        story:
          'Every character deposits a token in the alphabet vault before the guard compares keys.',
        pitfall: 'Comparing raw order when only character multiplicity matters.',
        complexity: 'Usually O(n) time · O(alphabet) space',
        edgeChecks: ['empty string', 'duplicate characters', 'case and punctuation policy'],
      },
      {
        id: 'string-window-train',
        title: 'Window Train',
        shortTitle: 'Windows',
        description: 'Carry a valid contiguous range instead of restarting every substring.',
        accent: 'amber',
        keywords: [
          'substring',
          'subarray contains',
          'window',
          'repeated substrings',
          'time difference',
        ],
        invariant:
          'The active interval and its ledger describe exactly the current candidate window.',
        anchor: 'Expand to discover; shrink to repair.',
        story:
          'A glass carriage grows until its passenger rule breaks, then the rear door advances.',
        pitfall: 'Updating the answer before the window satisfies the required validity rule.',
        complexity: 'Usually O(n) time · O(alphabet) space',
        edgeChecks: [
          'no valid window',
          'answer at either boundary',
          'repeated required characters',
        ],
      },
      {
        id: 'string-mirror-hall',
        title: 'Mirror Hall',
        shortTitle: 'Mirrors',
        description: 'Compare inward, expand outward, or reverse only the required units.',
        accent: 'mint',
        keywords: ['palindrome', 'reverse words', 'reverse string'],
        invariant: 'Everything outside the active pointers already satisfies the mirror contract.',
        anchor: 'Mirrors meet in the middle.',
        story:
          'Two lanterns walk inward through a mirrored hallway while centers expand into rooms.',
        pitfall: 'Ignoring even centers or normalizing characters differently at the two ends.',
        complexity: 'O(n) scan or O(n²) center expansion',
        edgeChecks: ['empty input', 'even-length center', 'normalization and whitespace'],
      },
      {
        id: 'string-parser-desk',
        title: 'Parser Desk',
        shortTitle: 'Parsing',
        description: 'Give each token a legal role and keep unfinished structure explicit.',
        accent: 'violet',
        keywords: [
          'parentheses',
          'valid number',
          'run length',
          'encoding',
          'justification',
          'word wrap',
          'binary representation',
        ],
        invariant:
          'The consumed prefix is valid and every unfinished construct is represented in state.',
        anchor: 'Consume one token only when its role is legal.',
        story:
          'A clerk stamps each symbol and keeps open forms stacked until their matching seal arrives.',
        pitfall: 'Accepting a token by local appearance without checking the parser state.',
        complexity: 'Usually O(n) time · O(n) worst-case state',
        edgeChecks: ['empty token stream', 'unfinished construct', 'overflow or malformed token'],
      },
      {
        id: 'string-prefix-archive',
        title: 'Prefix Archive',
        shortTitle: 'Prefixes',
        description: 'Reuse work shared by prefixes, dictionary entries, and subsequences.',
        accent: 'pink',
        keywords: ['prefix', 'word break', 'shortest way', 'trie', 'subsequence'],
        invariant: 'Every recorded prefix state answers the full contract for exactly that prefix.',
        anchor: 'A solved prefix grants permission to start the next piece.',
        story:
          'A librarian follows shared shelves until a word ends, then opens the next catalog card.',
        pitfall: 'Greedily choosing one prefix when later suffixes may require another split.',
        complexity: 'O(n²) baseline · often pruned by dictionary structure',
        edgeChecks: ['empty prefix', 'overlapping words', 'valid prefix with dead suffix'],
      },
      {
        id: 'string-transform-workshop',
        title: 'Transform Workshop',
        shortTitle: 'Transforms',
        description:
          'Apply ordering, replacement, rotation, or greedy edits under one stable contract.',
        accent: 'lime',
        keywords: [
          'replace',
          'rotate',
          'swap',
          'custom sort',
          'happy string',
          'rope colorful',
          'isomorphic',
        ],
        invariant:
          'The emitted prefix is final and the remaining source still contains all unused work.',
        anchor: 'Protect what is final; transform only the frontier.',
        story:
          'A conveyor seals finished letters behind glass while tools reshape the unread suffix.',
        pitfall: 'Mutating source positions that a later decision still needs.',
        complexity: 'Usually O(n) or O(n log n), depending on ordering',
        edgeChecks: ['no-op transformation', 'all symbols equal', 'result length changes'],
      },
    ],
  },
  {
    id: 'memory-hub-hash-maps',
    route: '/experiments/memory-hub-hash-maps',
    courseId: 'hash-maps',
    title: 'Hash Map Memory Hub',
    shortTitle: 'Hash Maps',
    description:
      'Turn repeated lookup into a ledger, then recall whether the key stores a count, identity, or best candidate.',
    cardCount: 11,
    defaultFamilyId: 'hash-ledger',
    families: [
      {
        id: 'hash-ledger',
        title: 'Frequency Ledger',
        shortTitle: 'Counts',
        description: 'Map each key to the amount or aggregate observed so far.',
        accent: 'blue',
        keywords: ['frequency', 'popular', 'population', 'tweet words', 'counts'],
        invariant:
          'Each map entry equals the aggregate for exactly the processed records with that key.',
        anchor: 'One key, one running truth.',
        story:
          'A bookkeeper adds one mark to the correct drawer whenever a matching record arrives.',
        pitfall: 'Overwriting an aggregate when the update should accumulate it.',
        complexity: 'O(n) expected time · O(unique keys) space',
        edgeChecks: ['empty input', 'all keys identical', 'ties in the winning aggregate'],
      },
      {
        id: 'hash-ranking-dock',
        title: 'Ranking Dock',
        shortTitle: 'Top K',
        description: 'Count or score first, then keep only the requested best candidates.',
        accent: 'amber',
        keywords: ['top k', 'kth largest', 'k closest', 'sort pairs'],
        invariant: 'The retained frontier contains the best candidates among everything processed.',
        anchor: 'Aggregate before you rank.',
        story: 'Cargo earns a ledger score before the dock admits only the top k crates.',
        pitfall: 'Sorting raw events instead of the aggregated candidates.',
        complexity: 'O(n log k) with a heap · O(n log n) by sorting',
        edgeChecks: ['k = 0', 'k exceeds unique keys', 'equal scores need a tie rule'],
      },
      {
        id: 'hash-complement-gate',
        title: 'Complement Gate',
        shortTitle: 'Pairs',
        description: 'Store prior evidence so a matching partner can be recognized immediately.',
        accent: 'mint',
        keywords: ['sum to k', 'find x', 'pair'],
        invariant:
          'Before the current value is stored, the map contains exactly the eligible earlier values.',
        anchor: 'Seek the complement before storing the current value.',
        story:
          'A gatekeeper checks the ledger for a matching ticket before filing the new arrival.',
        pitfall: 'Storing first can allow one element to pair with itself.',
        complexity: 'O(n) expected time · O(n) space',
        edgeChecks: ['duplicate values', 'negative target', 'no matching pair'],
      },
      {
        id: 'hash-identity-lab',
        title: 'Identity Lab',
        shortTitle: 'Identity',
        description: 'Design a stable key for objects, duplicates, and equivalence classes.',
        accent: 'violet',
        keywords: ['object as key', 'duplicate contacts', 'deduplicate'],
        invariant:
          'Equivalent records produce the same canonical key; distinct records do not collide.',
        anchor: 'Canonicalize identity before inserting.',
        story:
          'A lab presses every record into a fingerprint before filing it in a single cabinet.',
        pitfall: 'Using mutable or incomplete fields as the identity key.',
        complexity: 'O(n) expected time · O(n) space',
        edgeChecks: ['missing identity field', 'different field order', 'intentional duplicates'],
      },
    ],
  },
  {
    id: 'memory-hub-linked-lists',
    route: '/experiments/memory-hub-linked-lists',
    courseId: 'linked-lists',
    title: 'Linked List Memory Hub',
    shortTitle: 'Linked Lists',
    description:
      'Draw the arrows first, preserve the next node, and remember which pointer owns the frontier.',
    cardCount: 19,
    defaultFamilyId: 'list-pointer-workbench',
    families: [
      {
        id: 'list-pointer-workbench',
        title: 'Pointer Workbench',
        shortTitle: 'Pointers',
        description: 'Rewire nodes without losing the unread suffix.',
        accent: 'blue',
        keywords: ['reverse', 'delete node', 'find node', 'print from end'],
        invariant:
          'The processed prefix has final links and current still owns the untouched suffix.',
        anchor: 'Save next, change the arrow, advance.',
        story: 'A mechanic clips one chain link only after tying a safety cord to the next cart.',
        pitfall: 'Rewiring current.next before preserving the only route to the remainder.',
        complexity: 'O(n) time · O(1) iterative space',
        edgeChecks: ['empty list', 'single node', 'head or tail mutation'],
      },
      {
        id: 'list-cycle-track',
        title: 'Cycle Track',
        shortTitle: 'Cycles',
        description: 'Use relative pointer speed to expose repetition without extra storage.',
        accent: 'amber',
        keywords: ['cycle', 'loop', 'last men standing', 'circular'],
        invariant:
          'If a cycle exists, the faster pointer keeps gaining on the slower pointer modulo its length.',
        anchor: 'Fast laps slow inside a loop.',
        story: 'Two runners enter a circular track; the faster one must eventually tap the slower.',
        pitfall: 'Dereferencing fast.next before proving both fast and fast.next exist.',
        complexity: 'O(n) time · O(1) space',
        edgeChecks: ['no cycle', 'self-loop', 'cycle begins at the head'],
      },
      {
        id: 'list-merge-lane',
        title: 'Merge Lane',
        shortTitle: 'Merges',
        description: 'Attach the smallest available head and advance only its source.',
        accent: 'mint',
        keywords: ['merge', 'sort linked list'],
        invariant:
          'The output tail ends a completely sorted prefix; source heads are the smallest unused nodes.',
        anchor: 'Smallest head joins; its lane advances.',
        story:
          'A traffic marshal admits the smallest front car and moves only that lane’s barrier.',
        pitfall: 'Advancing both lists after choosing from just one.',
        complexity: 'O(total nodes log k) for k lists · O(n) for two',
        edgeChecks: ['empty lane', 'duplicate values', 'remaining suffix after one lane ends'],
      },
      {
        id: 'list-intersection-yard',
        title: 'Intersection Yard',
        shortTitle: 'Meetings',
        description: 'Align path lengths or track identity until two routes share a node.',
        accent: 'violet',
        keywords: ['intersection', 'distance', 'kth node'],
        invariant: 'After pointer switching, both pointers have equal remaining combined distance.',
        anchor: 'Equalize distance, then walk together.',
        story: 'Two trains switch yards at the end of their route so unequal prefixes cancel out.',
        pitfall: 'Comparing node values instead of node identity.',
        complexity: 'O(n + m) time · O(1) space',
        edgeChecks: ['no intersection', 'shared head', 'different lengths'],
      },
      {
        id: 'list-copy-maze',
        title: 'Copy & Shape Maze',
        shortTitle: 'Copies',
        description:
          'Preserve identity while copying random links, flattening levels, or reshaping nodes.',
        accent: 'pink',
        keywords: ['copy', 'random pointer', 'flatten', 'doubly', 'add two numbers', 'k-group'],
        invariant:
          'Every original node has one known destination and all emitted links point into the intended structure.',
        anchor: 'Map identity before rebuilding relationships.',
        story: 'A cartographer gives every old room a twin before redrawing secret passages.',
        pitfall: 'Creating duplicate copies for the same original node or losing a return link.',
        complexity: 'Usually O(n) time · O(n) map or O(1) interleaving space',
        edgeChecks: ['null random link', 'nested child list', 'partial final group'],
      },
    ],
  },
  {
    id: 'memory-hub-stacks-queues',
    route: '/experiments/memory-hub-stacks-queues',
    courseId: 'stacks-queues',
    title: 'Stack & Queue Memory Hub',
    shortTitle: 'Stacks & Queues',
    description:
      'Match ordering to the contract: latest unfinished work uses a stack; earliest pending work uses a queue.',
    cardCount: 13,
    defaultFamilyId: 'stack-unfinished-desk',
    families: [
      {
        id: 'stack-unfinished-desk',
        title: 'Unfinished Work Desk',
        shortTitle: 'Stacks',
        description: 'Keep the latest unfinished delimiter, path segment, or nested frame on top.',
        accent: 'blue',
        keywords: ['parentheses', 'simplify path', 'decode string'],
        invariant: 'The stack contains exactly the unfinished constructs from the consumed prefix.',
        anchor: 'The latest opener closes first.',
        story: 'A clerk stacks open folders and can only finish the folder currently on top.',
        pitfall: 'Popping without checking that the expected opener is present.',
        complexity: 'O(n) time · O(n) space',
        edgeChecks: ['empty input', 'unexpected closer', 'unfinished opener'],
      },
      {
        id: 'stack-expression-foundry',
        title: 'Expression Foundry',
        shortTitle: 'Expressions',
        description: 'Separate values from pending operators and respect precedence.',
        accent: 'amber',
        keywords: ['calculator', 'infix', 'postfix', 'prefix'],
        invariant: 'The stacks encode an equivalent expression for the consumed tokens.',
        anchor: 'Values wait; operators fire when precedence permits.',
        story: 'Numbers enter one furnace while operators wait on ranked hooks.',
        pitfall: 'Applying equal-precedence operators in the wrong associativity order.',
        complexity: 'O(n) time · O(n) space',
        edgeChecks: ['unary sign', 'nested parentheses', 'division semantics'],
      },
      {
        id: 'stack-monotonic-roof',
        title: 'Monotonic Roof',
        shortTitle: 'Monotonic',
        description: 'Discard dominated candidates while preserving the next useful boundary.',
        accent: 'mint',
        keywords: ['ocean view', 'rain water', 'max in sliding window'],
        invariant: 'Candidates remain monotonic and every removed candidate can never win later.',
        anchor: 'Pop what the newcomer permanently defeats.',
        story: 'A skyline inspector removes shorter roofs hidden forever by a taller arrival.',
        pitfall: 'Removing an index before accounting for the span or water it closes.',
        complexity: 'O(n) amortized time · O(n) space',
        edgeChecks: ['equal heights', 'strictly monotonic input', 'window boundary expiration'],
      },
      {
        id: 'queue-rolling-line',
        title: 'Rolling Service Line',
        shortTitle: 'Queues',
        description: 'Expire the oldest state while new observations join the rear.',
        accent: 'violet',
        keywords: ['moving average', 'queue with max', 'sliding'],
        invariant: 'The queue contains exactly the live values in arrival order.',
        anchor: 'Newest enters; expired oldest leaves.',
        story: 'A station admits passengers at the rear and checks tickets at the front.',
        pitfall: 'Letting expired values remain in the aggregate or maximum structure.',
        complexity: 'O(n) total · O(window) space',
        edgeChecks: ['window size 1', 'window larger than input', 'duplicate maxima'],
      },
      {
        id: 'stack-augmented-toolbox',
        title: 'Augmented Toolbox',
        shortTitle: 'Augment',
        description: 'Store a companion summary with each pushed value.',
        accent: 'pink',
        keywords: ['stack with min', 'queue with max'],
        invariant: 'The auxiliary summary at the top is correct for every value currently stored.',
        anchor: 'Push the value and its snapshot together.',
        story: 'Each toolbox drawer records both the new tool and the best tool beneath it.',
        pitfall: 'Updating one structure without the matching auxiliary summary.',
        complexity: 'O(1) operation time · O(n) space',
        edgeChecks: ['duplicate extrema', 'pop to empty', 'alternating push and pop'],
      },
    ],
  },
  {
    id: 'memory-hub-trees',
    route: '/experiments/memory-hub-trees',
    courseId: 'trees',
    title: 'Tree Memory Hub',
    shortTitle: 'Trees',
    description:
      'Name what a recursive call returns, then preserve the traversal order that makes the answer valid.',
    cardCount: 47,
    defaultFamilyId: 'tree-traversal-trails',
    families: [
      {
        id: 'tree-traversal-trails',
        title: 'Traversal Trails',
        shortTitle: 'Traverse',
        description:
          'Choose preorder, inorder, postorder, or level order from when work must happen.',
        accent: 'blue',
        keywords: ['traversal', 'print', 'sum of nodes', 'iterator'],
        invariant: 'Every removed frontier node is processed exactly once in the promised order.',
        anchor: 'Before, between, after—or level by level.',
        story:
          'Four colored trails visit each treehouse at a different moment around its children.',
        pitfall: 'Mixing the work position while copying a traversal template.',
        complexity: 'O(n) time · O(height) DFS or O(width) BFS space',
        edgeChecks: ['empty tree', 'single node', 'highly skewed tree'],
      },
      {
        id: 'tree-level-balcony',
        title: 'Level & View Balcony',
        shortTitle: 'Views',
        description: 'Carry depth or level boundaries to select visible nodes and grouped output.',
        accent: 'amber',
        keywords: ['level order', 'right side', 'side view', 'vertical', 'zigzag', 'next pointers'],
        invariant:
          'The queue contains exactly the next frontier, with level boundaries still distinguishable.',
        anchor: 'Freeze the level size before draining it.',
        story: 'An elevator opens one floor at a time while a balcony records the required view.',
        pitfall: 'Letting newly enqueued children change the current level’s loop bound.',
        complexity: 'O(n) time · O(width) space',
        edgeChecks: ['missing children', 'one node per level', 'column or level tie order'],
      },
      {
        id: 'tree-bst-orchard',
        title: 'BST Orchard',
        shortTitle: 'BST',
        description: 'Exploit ordered subtrees while carrying valid bounds.',
        accent: 'mint',
        keywords: ['bst', 'binary search tree', 'kth largest', 'inorder successor', 'recover'],
        invariant:
          'Every visited value lies within the bounds inherited from all of its ancestors.',
        anchor: 'Left is lower; right is higher; bounds travel downward.',
        story: 'An orchard gate narrows the allowed number range at every left or right turn.',
        pitfall: 'Checking only a node against its parent instead of all ancestor bounds.',
        complexity: 'O(n) validation · O(height) search space',
        edgeChecks: ['duplicate-value policy', 'extreme numeric bounds', 'skewed tree'],
      },
      {
        id: 'tree-ancestry-court',
        title: 'Ancestry Court',
        shortTitle: 'Paths',
        description: 'Return evidence from children, then combine it at the current node.',
        accent: 'violet',
        keywords: ['ancestor', 'distance', 'directions', 'path sum', 'root to leaf', 'good nodes'],
        invariant: 'A recursive return describes the complete answer for that node’s subtree.',
        anchor: 'Ask each child; combine their testimony here.',
        story:
          'Two family records travel upward until they meet at their lowest shared courthouse.',
        pitfall: 'Returning a local match before preserving evidence needed by the other subtree.',
        complexity: 'O(n) time · O(height) call stack',
        edgeChecks: ['target is root', 'one target is ancestor', 'target absent'],
      },
      {
        id: 'tree-shape-clinic',
        title: 'Shape Clinic',
        shortTitle: 'Shape',
        description: 'Measure or compare child summaries to diagnose the whole tree.',
        accent: 'pink',
        keywords: [
          'height',
          'diameter',
          'balanced',
          'complete',
          'symmetric',
          'subtree',
          'flip tree',
        ],
        invariant: 'Each node summary is correct before its parent uses it.',
        anchor: 'Children report; parent diagnoses.',
        story:
          'A clinic receives height and shape reports from both wings before stamping the parent chart.',
        pitfall:
          'Recomputing subtree measurements at every node and turning linear work quadratic.',
        complexity: 'O(n) time · O(height) space',
        edgeChecks: ['empty child', 'skewed tree', 'answer passes through the root or not'],
      },
      {
        id: 'tree-conversion-workshop',
        title: 'Conversion Workshop',
        shortTitle: 'Convert',
        description: 'Reuse traversal order while rewiring nodes into another ordered structure.',
        accent: 'lime',
        keywords: ['convert', 'sorted array', 'sorted linked list', 'doubly'],
        invariant:
          'The emitted structure contains exactly the already-consumed nodes in final order.',
        anchor: 'Traversal order is the assembly line.',
        story: 'An inorder conveyor carries sorted tree nodes into a new linked or balanced frame.',
        pitfall: 'Overwriting a child pointer before saving the subtree still to be converted.',
        complexity: 'O(n) time · O(height) stack',
        edgeChecks: ['empty source', 'even-sized input', 'head and tail links'],
      },
      {
        id: 'tree-codec-vault',
        title: 'Codec Vault',
        shortTitle: 'Codec',
        description: 'Emit enough null and boundary information to reconstruct the same shape.',
        accent: 'rose',
        keywords: ['serialize', 'deserialize', 'trie', 'monarchy'],
        invariant: 'The unread token stream corresponds exactly to the not-yet-rebuilt frontier.',
        anchor: 'Values preserve content; null markers preserve shape.',
        story:
          'A vault records every room and every missing doorway so the tree can be rebuilt elsewhere.',
        pitfall: 'Dropping null markers when traversal order alone cannot recover shape.',
        complexity: 'O(n) encode/decode time · O(n) output',
        edgeChecks: ['empty tree', 'delimiter-safe values', 'trailing or missing tokens'],
      },
    ],
  },
  {
    id: 'memory-hub-tries',
    route: '/experiments/memory-hub-tries',
    courseId: 'tries',
    title: 'Trie Memory Hub',
    shortTitle: 'Tries',
    description: 'Walk one character per edge and keep word endings separate from shared prefixes.',
    cardCount: 5,
    defaultFamilyId: 'trie-prefix-gate',
    families: [
      {
        id: 'trie-prefix-gate',
        title: 'Prefix Gate',
        shortTitle: 'Prefixes',
        description: 'Share a path for common prefixes while marking complete words explicitly.',
        accent: 'blue',
        keywords: ['trie methods', 'implement trie', 'prefix'],
        invariant: 'The current node represents exactly the characters consumed from the query.',
        anchor: 'One character, one edge; word-end is its own fact.',
        story:
          'A word museum shares hallways for common letters and hangs a bell where a word ends.',
        pitfall: 'Treating an existing prefix as proof that a complete word was inserted.',
        complexity: 'O(length) per operation · O(total inserted characters) space',
        edgeChecks: ['empty word policy', 'word that is another word’s prefix', 'missing edge'],
      },
      {
        id: 'trie-suffix-observatory',
        title: 'Suffix Observatory',
        shortTitle: 'Suffixes',
        description: 'Insert or compare suffix paths to expose repeated and palindromic structure.',
        accent: 'violet',
        keywords: ['repeated substring', 'palindromic', 'suffix'],
        invariant:
          'Shared trie paths represent exactly the common prefix of the inserted suffixes.',
        anchor: 'Repeated substrings are shared suffix paths.',
        story: 'Suffix telescopes overlap on the same letter corridors until their paths diverge.',
        pitfall: 'Materializing every substring when shared suffix structure can reuse paths.',
        complexity: 'O(n²) straightforward suffix insertion · structure-dependent space',
        edgeChecks: ['all characters equal', 'no repeated substring', 'overlapping occurrences'],
      },
    ],
  },
  {
    id: 'memory-hub-heaps',
    route: '/experiments/memory-hub-heaps',
    courseId: 'heaps',
    title: 'Heap Memory Hub',
    shortTitle: 'Heaps',
    description:
      'Keep the best candidate at the root while restoring order along one ancestor path.',
    cardCount: 5,
    defaultFamilyId: 'heap-priority-dock',
    families: [
      {
        id: 'heap-priority-dock',
        title: 'Priority Dock',
        shortTitle: 'Priority',
        description: 'Represent a complete tree in an array and repair only the violated path.',
        accent: 'amber',
        keywords: ['heap', 'priority queue'],
        invariant: 'Every parent has the required priority relation to its children.',
        anchor: 'Swap along one path until the root order returns.',
        story: 'A priority crane keeps the most urgent crate at the dock entrance.',
        pitfall: 'Confusing heap order with globally sorted array order.',
        complexity: 'O(log n) push/pop · O(1) peek · O(n) heapify',
        edgeChecks: ['empty heap', 'one element', 'duplicate priorities'],
      },
    ],
  },
  {
    id: 'memory-hub-matrices',
    route: '/experiments/memory-hub-matrices',
    courseId: 'matrices',
    title: 'Matrix Memory Hub',
    shortTitle: 'Matrices',
    description: 'Name the coordinate transform or frontier before touching rows and columns.',
    cardCount: 18,
    defaultFamilyId: 'matrix-boundary-walk',
    families: [
      {
        id: 'matrix-search-staircase',
        title: 'Search Staircase',
        shortTitle: 'Search',
        description: 'Start where one comparison can eliminate a full row or column.',
        accent: 'blue',
        keywords: ['search a sorted matrix', 'search a 2d matrix', 'sorted matrix'],
        invariant: 'The target, if present, remains inside the uneliminated rectangle.',
        anchor: 'Too large removes a column; too small removes a row.',
        story: 'A scout descends a staircase, sealing one impossible corridor per comparison.',
        pitfall: 'Starting at a corner where both moves change values in the same direction.',
        complexity: 'O(rows + cols) staircase time · O(1) space',
        edgeChecks: ['empty matrix', 'single row or column', 'target outside value range'],
      },
      {
        id: 'matrix-boundary-walk',
        title: 'Boundary Walk',
        shortTitle: 'Traverse',
        description: 'Move through layers or diagonals while shrinking explicit boundaries.',
        accent: 'amber',
        keywords: ['spiral', 'diagonal traverse', 'longest line', 'battleships'],
        invariant: 'Everything outside the active boundaries has been emitted exactly once.',
        anchor: 'Walk an edge, then move that edge inward.',
        story:
          'A surveyor circles each city wall and closes the boundary before entering the next ring.',
        pitfall: 'Traversing a final row or column twice after boundaries cross.',
        complexity: 'O(rows × cols) time · O(1) traversal state',
        edgeChecks: ['single row', 'single column', 'rectangular matrix'],
      },
      {
        id: 'matrix-transform-workshop',
        title: 'Transform Workshop',
        shortTitle: 'Transform',
        description: 'Express each destination coordinate from its original source.',
        accent: 'mint',
        keywords: ['rotate', 'fill rows', 'row and column flips', 'remove all ones'],
        invariant: 'Every completed layer or marker represents the final requested transformation.',
        anchor: 'Write the coordinate mapping before the swaps.',
        story:
          'A drafting table turns grid coordinates through hinges while marker lamps protect evidence.',
        pitfall:
          'Mutating cells before preserving which original rows or columns triggered the change.',
        complexity: 'O(rows × cols) time · O(1) to O(rows + cols) markers',
        edgeChecks: [
          '1 × 1 matrix',
          'non-square rotation contract',
          'trigger in first row or column',
        ],
      },
      {
        id: 'matrix-flood-field',
        title: 'Flood Field',
        shortTitle: 'Flood',
        description: 'Treat cells as graph nodes and mark them when they enter the frontier.',
        accent: 'violet',
        keywords: ['region', 'path between cells', 'word search', 'crossword', 'nearest bikes'],
        invariant:
          'Every marked cell has been scheduled once, and the frontier owns the next reachable cells.',
        anchor: 'Mark on entry, then explore legal neighbors.',
        story:
          'Colored water spreads through legal doors while chalk marks prevent a room from flooding twice.',
        pitfall: 'Marking after recursion or dequeue, allowing the same cell to enter repeatedly.',
        complexity: 'O(rows × cols) time · O(rows × cols) worst-case frontier',
        edgeChecks: ['blocked start', 'one-cell board', 'restore marks for backtracking searches'],
      },
      {
        id: 'matrix-path-greenhouse',
        title: 'Path Greenhouse',
        shortTitle: 'Paths',
        description: 'Grow a cell answer from already-settled neighbors.',
        accent: 'pink',
        keywords: ['longest increasing path', 'min distance', 'meeting point'],
        invariant: 'A memoized cell stores the complete best answer starting from that coordinate.',
        anchor: 'Ask legal neighbors, then cache the best continuation.',
        story:
          'Each garden tile grows only from settled neighboring roots and labels its final height.',
        pitfall: 'Recomputing overlapping paths or reading a neighbor before its state is valid.',
        complexity: 'Usually O(rows × cols) with memoization',
        edgeChecks: ['all cells equal', 'single cell', 'multiple equally optimal paths'],
      },
    ],
  },
  {
    id: 'memory-hub-database',
    route: '/experiments/memory-hub-database',
    courseId: 'database',
    title: 'Database Memory Hub',
    shortTitle: 'Database',
    description:
      'Decide which rows survive the join, fold groups before filtering them, and rank without losing ties.',
    cardCount: 11,
    defaultFamilyId: 'database-ranking-floor',
    families: [
      {
        id: 'database-ranking-floor',
        title: 'Partition & Rank Floor',
        shortTitle: 'Rank',
        description: 'Rank rows inside each group, then keep the requested rank band.',
        accent: 'violet',
        keywords: ['department', 'salary', 'rank', 'database'],
        invariant:
          'Each row is ranked only against rows in its own partition under the declared tie rule.',
        anchor: 'Partition, rank, then filter.',
        story:
          'An office tower sorts salaries on each department floor before opening the top-three doors.',
        pitfall: 'Using row number when equal values must share a rank.',
        complexity: 'Database sort/window cost · typically O(n log n)',
        edgeChecks: ['fewer than k rows', 'ties at the cutoff', 'null partition or value'],
      },
      {
        id: 'database-join-desk',
        title: 'Join & Anti-Join Desk',
        shortTitle: 'Join',
        description: 'Match rows across two tables, then apply the rule for rows with no match.',
        accent: 'blue',
        keywords: ['join', 'without', 'roster', 'order counts', 'customers'],
        invariant:
          'Each output row is a left row paired with its matches; the join type alone decides whether an unmatched left row is dropped, padded with NULLs, or the only kind kept.',
        anchor: 'Say what happens to an unmatched row before writing the JOIN.',
        story:
          'A desk clerk hangs each badge on the hook its number fits, then follows the order slip: drop the strays, keep them with an empty hook, or keep only them.',
        pitfall:
          'NOT IN against a column that holds NULL, or COUNT(*) counting the NULL-padded row of a LEFT JOIN as a match.',
        complexity: 'Hash join · O(l + r) time · O(l + r) space',
        edgeChecks: ['no match on either side', 'NULL join key', 'repeated names, distinct ids'],
      },
      {
        id: 'database-group-ledger',
        title: 'Group & Having Ledger',
        shortTitle: 'Group',
        description: 'Filter rows, fold each group to one row, then filter the groups.',
        accent: 'amber',
        keywords: ['group', 'having', 'duplicate', 'totals', 'average', 'monthly'],
        invariant:
          'WHERE removes rows before grouping, every group folds to exactly one output row, and HAVING judges only the folded aggregates.',
        anchor: 'WHERE filters rows; HAVING filters groups.',
        story:
          'A sorting office bins out the void slips, drops the rest into one tray per key, totals each tray, and only then pulls the trays that clear the bar.',
        pitfall:
          'A group condition in WHERE, or SUM over zero rows returning NULL where the answer needs 0.',
        complexity: 'Hash aggregation · O(n) time · O(g) space for g groups',
        edgeChecks: [
          'group with no qualifying rows',
          'NULL in the aggregated column',
          'threshold met exactly',
        ],
      },
      {
        id: 'database-self-join-ladder',
        title: 'Self-Join Ladder',
        shortTitle: 'Hierarchy',
        description: 'Alias one table twice so each child row meets the parent row it names.',
        accent: 'mint',
        keywords: ['manager', 'reports', 'hierarchy', 'depth', 'self'],
        invariant:
          'Each join pass pairs a child row with the parent row its pointer names, so one pass climbs exactly one level.',
        anchor: 'Same table, two aliases: child.managerId = parent.id.',
        story:
          'A foreman ties a string from every worker badge to the badge of the boss it names, then climbs the strings one rung per round.',
        pitfall: 'Joining in the wrong direction, or counting a grandchild as a direct report.',
        complexity: 'Self-join O(n) per level · recursive CTE O(n · h) for h levels',
        edgeChecks: ['root with no manager', 'manager with one report', 'deep single chain'],
      },
    ],
  },
  {
    id: 'memory-hub-graphs',
    route: '/experiments/memory-hub-graphs',
    courseId: 'graphs',
    title: 'Graph Memory Hub',
    shortTitle: 'Graphs',
    description:
      'Choose the frontier, mark ownership early, and carry exactly the state needed along each edge.',
    cardCount: 33,
    defaultFamilyId: 'graph-traversal-terminal',
    families: [
      {
        id: 'graph-traversal-terminal',
        title: 'Traversal Terminal',
        shortTitle: 'Traverse',
        description: 'Visit every reachable node once with a queue or stack.',
        accent: 'blue',
        keywords: ['traversal', 'has path', 'clone graph', 'degree of vertex', 'network rank'],
        invariant: 'Every discovered node is marked and scheduled at most once.',
        anchor: 'Mark when discovered, not when removed.',
        story: 'A transit terminal stamps each station the moment a route first reaches it.',
        pitfall: 'Marking too late lets multiple neighbors enqueue the same node.',
        complexity: 'O(V + E) time · O(V) space',
        edgeChecks: ['disconnected graph', 'self-loop', 'duplicate edges'],
      },
      {
        id: 'graph-shortest-route',
        title: 'Shortest Route Desk',
        shortTitle: 'Shortest',
        description: 'Match BFS, Dijkstra, or all-pairs DP to the edge-weight contract.',
        accent: 'amber',
        keywords: [
          'shortest',
          'dijkstra',
          'floyd',
          'word ladder',
          'swim in rising water',
          'distance from all buildings',
        ],
        invariant: 'A settled distance is the best possible under the chosen frontier rule.',
        anchor: 'Unweighted uses layers; nonnegative weight uses the cheapest frontier.',
        story: 'A route desk expands the cheapest stamped itinerary before any more expensive one.',
        pitfall: 'Using ordinary BFS when edge costs differ or Dijkstra with negative edges.',
        complexity: 'BFS O(V + E) · Dijkstra O((V + E) log V)',
        edgeChecks: ['unreachable target', 'source equals target', 'stale priority-queue entry'],
      },
      {
        id: 'graph-dependency-yard',
        title: 'Dependency Yard',
        shortTitle: 'Order',
        description: 'Emit a node only after its prerequisites have been resolved.',
        accent: 'mint',
        keywords: ['topological', 'course schedule', 'alien dictionary', 'recipes', 'supplies'],
        invariant:
          'Every emitted node has no remaining incoming dependency from the unresolved graph.',
        anchor: 'Zero prerequisites enter the queue.',
        story: 'A rail yard releases a cargo car only after every inbound coupling has detached.',
        pitfall: 'Returning a partial order without checking that every node was emitted.',
        complexity: 'O(V + E) time · O(V) space',
        edgeChecks: ['cycle', 'isolated node', 'multiple valid orders'],
      },
      {
        id: 'graph-component-forge',
        title: 'Component Forge',
        shortTitle: 'Components',
        description: 'Merge connectivity evidence and keep one representative per component.',
        accent: 'violet',
        keywords: [
          'union-find',
          'kruskal',
          'merging communities',
          'friends',
          'similar string groups',
          'good paths',
          'subset component',
        ],
        invariant: 'Two nodes share a representative exactly when processed edges connect them.',
        anchor: 'Find roots; merge smaller structure into larger.',
        story: 'Villages stamp a shared crest whenever a bridge joins their communities.',
        pitfall: 'Comparing immediate parents instead of canonical roots.',
        complexity: 'Near O((V + E) α(V)) with union-find',
        edgeChecks: ['already connected nodes', 'isolated nodes', 'duplicate union'],
      },
      {
        id: 'graph-cycle-color-lab',
        title: 'Cycle & Color Lab',
        shortTitle: 'Cycles',
        description: 'Carry parent, recursion state, or color to detect structural conflict.',
        accent: 'pink',
        keywords: ['bipartite', 'coloring', 'detect cycle', 'bombs'],
        invariant:
          'Every explored edge agrees with the current color or visitation-state contract.',
        anchor: 'A seen neighbor is evidence only after checking how it was seen.',
        story:
          'A laboratory paints neighboring stations opposite colors and alarms on a contradiction.',
        pitfall: 'Treating the undirected parent edge as a cycle or merging visited states.',
        complexity: 'O(V + E) time · O(V) state',
        edgeChecks: ['disconnected components', 'self-loop', 'parallel edge'],
      },
      {
        id: 'graph-bridge-foundry',
        title: 'Bridge & Network Foundry',
        shortTitle: 'Bridges',
        description: 'Use reachability timestamps or ordered edges to expose critical structure.',
        accent: 'lime',
        keywords: ['critical connections', 'tarjan', 'mst', 'maximum score', 'minimum spanning'],
        invariant: 'Each return reports the earliest discovery reachable from that subtree.',
        anchor: 'A bridge child cannot reach above its parent.',
        story: 'Surveyors date every island and test whether a side road can reach an older shore.',
        pitfall: 'Applying a low-link update rule for a tree edge to an already-visited back edge.',
        complexity: 'O(V + E) for bridges · O(E log E) for sorted-edge MST',
        edgeChecks: ['disconnected graph', 'parallel edges', 'root with multiple DFS children'],
      },
      {
        id: 'graph-state-expedition',
        title: 'State Expedition',
        shortTitle: 'State',
        description:
          'Expand graph nodes augmented with keys, eliminations, path history, or robot direction.',
        accent: 'rose',
        keywords: [
          'obstacles elimination',
          'binary matrix',
          'robot room cleaner',
          'all paths',
          'remove invalid parentheses',
          'number of islands',
          'grid',
        ],
        invariant: 'Visited identity includes every state field that changes future legal moves.',
        anchor: 'Position alone is not a state when permissions differ.',
        story:
          'An expedition passport records location plus every resource that changes the next doorway.',
        pitfall: 'Deduplicating only by node when remaining resources or path state differ.',
        complexity: 'O(number of reachable augmented states)',
        edgeChecks: [
          'start already satisfies goal',
          'same node with different resources',
          'no route',
        ],
      },
    ],
  },
  {
    id: 'memory-hub-design',
    route: '/experiments/memory-hub-design',
    courseId: 'design',
    title: 'Design Memory Hub',
    shortTitle: 'Design',
    description:
      'Name the persistent state, protect the invariant, and choose structures that keep every operation within its target cost.',
    cardCount: 24,
    defaultFamilyId: 'design-contract-studio',
    families: [
      {
        id: 'design-contract-studio',
        title: 'State & Invariant Studio',
        shortTitle: 'State',
        description:
          'Model mutable state so every public operation leaves the object valid and immediately queryable.',
        accent: 'blue',
        keywords: ['parking system', 'tic-tac-toe', 'phone directory', 'stateful API'],
        invariant:
          'After every mutation, stored state is sufficient to answer the next operation without replaying history.',
        anchor: 'List the operations, name the state, then write the invariant they must preserve.',
        story:
          'A control desk updates one authoritative board after each command, so the next operator sees a complete system.',
        pitfall:
          'Storing event history while leaving the current answer expensive or allowing two structures to disagree.',
        complexity: 'Usually O(1) per operation · O(number of live resources) space',
        edgeChecks: [
          'duplicate operation',
          'exhausted capacity',
          'invalid or already released resource',
        ],
      },
      {
        id: 'design-version-vault',
        title: 'Hierarchy & Version Archive',
        shortTitle: 'Hierarchy',
        description:
          'Represent parent-child structure and preserve historical versions without copying more state than necessary.',
        accent: 'violet',
        keywords: ['file system', 'expression tree', 'snapshot array', 'version control'],
        invariant:
          'Every path or version resolves to one unambiguous node and exposes only state valid for that revision.',
        anchor:
          'Separate identity from version, then resolve from the root or nearest prior revision.',
        story:
          'An archive keeps a stable family tree while dated folders record only the changes needed to reconstruct each view.',
        pitfall:
          'Copying the entire structure per snapshot or confusing a missing node with an empty stored value.',
        complexity: 'Path work O(depth) · version lookup commonly O(log updates)',
        edgeChecks: [
          'root path',
          'missing parent',
          'read before first write',
          'multiple updates in one version',
        ],
      },
      {
        id: 'design-index-engine',
        title: 'Composite Index Workbench',
        shortTitle: 'Indexes',
        description:
          'Combine complementary indexes so updates and queries each use the structure best suited to their contract.',
        accent: 'mint',
        keywords: [
          'detect squares',
          'trie',
          'sparse vector',
          'randomized set',
          'LRU cache',
          'range module',
          'rank tracker',
          'stock price',
        ],
        invariant:
          'Every logical item has matching entries in each index, and every index agrees on its current identity or value.',
        anchor: 'Map for identity, ordered structure for rank, linked order for recency.',
        story:
          'A workshop records each part in a fast lookup drawer and a second rack ordered for the query the foreman asks.',
        pitfall:
          'Updating the primary store but leaving a stale position, count, rank, price, or recency entry behind.',
        complexity: 'Target O(1) identity access or O(log n) ordered updates and queries',
        edgeChecks: [
          'duplicate insert',
          'delete missing item',
          'stale replacement',
          'ties in ordering',
        ],
      },
      {
        id: 'design-time-control',
        title: 'Time & Scheduling Control Room',
        shortTitle: 'Time',
        description:
          'Process intervals, clocks, and resource availability in the order that makes conflicts explicit.',
        accent: 'amber',
        keywords: [
          'sweep line',
          'exclusive time',
          'busiest servers',
          'rate limiter',
          'meeting rooms',
          'calendar',
        ],
        invariant:
          'Before handling the next timestamp, active intervals and available resources exactly match all earlier events.',
        anchor: 'Sort the events; expire finished work before assigning new work.',
        story:
          'A dispatch wall advances one clock, clears every completed reservation, then assigns the next arrival.',
        pitfall:
          'Processing simultaneous starts and finishes in the wrong order or losing the original request order.',
        complexity: 'Usually O(n log n) time · O(active intervals or resources) space',
        edgeChecks: [
          'touching intervals',
          'simultaneous events',
          'delayed assignment',
          'nested calls',
        ],
      },
      {
        id: 'design-stream-pipeline',
        title: 'Stream & Buffer Lab',
        shortTitle: 'Streams',
        description:
          'Consume an unbounded sequence while retaining only the state required by future reads or queries.',
        accent: 'pink',
        keywords: ['median stream', 'log analyzer', 'read4', 'RLE iterator'],
        invariant:
          'Consumed input is accounted for exactly once, and retained state is precisely the unread or query-relevant remainder.',
        anchor: 'Advance the source once; carry only what the next call still needs.',
        story:
          'A lab conveyor seals processed samples and keeps a labeled tray containing the exact carryover for the next request.',
        pitfall:
          'Dropping buffered input, consuming it twice, or storing the full stream when a compact summary suffices.',
        complexity: 'Amortized O(1) or O(log n) update · bounded carry state when possible',
        edgeChecks: ['empty stream', 'partial final chunk', 'repeated calls', 'query before data'],
      },
      {
        id: 'design-random-lab',
        title: 'Random Choice & Search Lab',
        shortTitle: 'Random',
        description:
          'Preserve the required probability while pruning candidates with evidence from each observation.',
        accent: 'rose',
        keywords: ['guess the word', 'reservoir sampling', 'weighted random', 'uniform random'],
        invariant:
          'Every surviving candidate matches all evidence, and each eligible outcome receives its specified probability.',
        anchor: 'Filter by evidence; sample by mass, not by position.',
        story:
          'A search table removes contradicted cards while a calibrated wheel gives each remaining outcome its exact share.',
        pitfall:
          'Using modulo or raw indices when weights differ, or making a guess that provides little information.',
        complexity: 'O(n) preprocessing or scan · O(log n) weighted pick',
        edgeChecks: ['single candidate', 'repeated values', 'zero weight', 'random boundary value'],
      },
      {
        id: 'design-service-gateway',
        title: 'Service & Routing Exchange',
        shortTitle: 'Services',
        description:
          'Separate stable identity from placement so requests can route, retry, and resolve as the service changes.',
        accent: 'lime',
        keywords: ['load balancer', 'tiny URL', 'routing', 'key encoding'],
        invariant:
          'Every accepted key resolves to its intended destination, and routing selects only an eligible target.',
        anchor: 'Give identity a stable key; let routing choose among healthy capacity.',
        story:
          'An exchange stamps each parcel with a durable short code, then sends it through an available service lane.',
        pitfall:
          'Coupling public identity to one server, ignoring collisions, or routing to stale health information.',
        complexity: 'Expected O(1) key lookup · routing cost depends on policy',
        edgeChecks: [
          'key collision',
          'duplicate encode',
          'no healthy target',
          'target removed mid-request',
        ],
      },
    ],
  },
] as const satisfies readonly DataStructureMemoryHubSpec[];

const DATA_STRUCTURE_MEMORY_HUB_ID_SET = new Set<string>(DATA_STRUCTURE_MEMORY_HUB_IDS);

const DATA_STRUCTURE_MEMORY_HUB_SPECS_BY_ID = Object.fromEntries(
  DATA_STRUCTURE_MEMORY_HUB_SPECS.map((spec) => [spec.id, spec]),
) as Record<DataStructureMemoryHubId, (typeof DATA_STRUCTURE_MEMORY_HUB_SPECS)[number]>;

export function isDataStructureMemoryHubId(value: string): value is DataStructureMemoryHubId {
  return DATA_STRUCTURE_MEMORY_HUB_ID_SET.has(value);
}

export function dataStructureMemoryHubSpec(
  id: DataStructureMemoryHubId,
): (typeof DATA_STRUCTURE_MEMORY_HUB_SPECS)[number] {
  return DATA_STRUCTURE_MEMORY_HUB_SPECS_BY_ID[id];
}
