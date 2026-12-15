import { requireDesignSystemProblem } from '../problems/sceneDesignSystemProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * Design answers are never one structure. A stack mirrors a nesting so a clock
 * can be read at both ends of it; a trie indexes a map that already holds the
 * truth; a counter feeds two mirrored ledgers. Every scene below keeps both
 * halves in one picture, because the bug is always in the seam between them.
 */

const EXCLUSIVE_TIME_MOTIFS = [
  'call-stack-frames',
  'charged-elapsed-time',
  'top-only-reach',
] as const satisfies readonly SceneMotifId[];

const EXPRESSION_TREE_MOTIFS = [
  'operator-node',
  'pop-order',
  'post-order-visit',
] as const satisfies readonly SceneMotifId[];

const FILE_SYSTEM_MOTIFS = [
  'path-nodes',
  'directory-listing',
  'prefix-node',
] as const satisfies readonly SceneMotifId[];

const DICTIONARY_MOTIFS = [
  'autocomplete-fan',
  'terminal-ring',
  'prefix-node',
] as const satisfies readonly SceneMotifId[];

const PHONE_DIRECTORY_MOTIFS = [
  'autocomplete-fan',
  'shadow-structure',
  'prefix-node',
] as const satisfies readonly SceneMotifId[];

const TINY_URL_MOTIFS = [
  'id-to-key',
  'hash-brown-map',
  'paired-index',
] as const satisfies readonly SceneMotifId[];

const LOAD_BALANCER_MOTIFS = [
  'round-robin-ring',
  'cycle-loop',
  'wrap-seam',
] as const satisfies readonly SceneMotifId[];

const LOG_ANALYZER_MOTIFS = [
  'aggregate-rollup',
  'token-split',
  'frequency-ledger',
] as const satisfies readonly SceneMotifId[];

const GUESS_WORD_MOTIFS = [
  'feedback-filter',
  'prune-gate',
  'survivor-count',
] as const satisfies readonly SceneMotifId[];

/** Two structures, one invariant: stacks that hold clocks, tries that index maps. */
export const DESIGN_SYSTEM_SCENE_ENTRIES = [
  {
    problem: requireDesignSystemProblem('prep-design-exclusive-time-of-functions'),
    eyebrow: 'Ticks belong to the top',
    method: 'Call stack · charge the gap, then move prev',
    accent: 'amber',
    requiredMotifIds: EXCLUSIVE_TIME_MOTIFS,
    samples: [
      {
        id: 'exclusive-time-charge-the-top',
        title: 'Charge The Top',
        trigger: 'A log at t? Pay the top t − prev',
        story:
          'At timestamp 2 function 1 starts, so the two ticks since prev are charged to function 0 sitting on top of the stack, frame 1 is pushed above it, and function 0 waits paused holding exactly 2.',
        art: drawn({
          archetype: 'stack',
          // Time charged so far to function 0 and function 1.
          values: [2, 0],
          // The live frames, bottom to top: 0 called 1.
          secondary: [0, 1],
          secondaryLabels: ['frames'],
          marks: [0],
          cursors: [{ at: 0, label: '+2 to fn 0', tone: 'write', step: 0 }],
          caption: 'the gap pays the top',
          note: 'prev = 2',
        }),
        motifIds: [...EXCLUSIVE_TIME_MOTIFS, 'paused-walk'],
      },
      {
        id: 'exclusive-time-read-the-ticks',
        title: 'Read The Ticks',
        trigger: 'Every tick has exactly one owner',
        story:
          'Seven ticks lie on the clock from 0 to 6, function 0 owns 0, 1 and 6 while function 1 owns 2 through 5, and counting owners along the line gives [3, 4] without reading any of the four log lines twice.',
        art: drawn({
          archetype: 'interval',
          // Which function owns each unit tick of the clock.
          values: [0, 0, 1, 1, 1, 1, 0],
          labels: ['0', '0', '1', '1', '1', '1', '0'],
          // Function 0's own three ticks: two before the call, one after it returns.
          marks: [0, 1, 6],
          cursors: [{ at: 6, label: 'fn 0 resumes', tone: 'read', step: 0 }],
          band: { from: 2, to: 5, label: 'fn 1 owns 2 to 5, end included' },
          caption: 'one owner per tick',
          note: 'answer [3, 4]',
        }),
        motifIds: [...EXCLUSIVE_TIME_MOTIFS, 'one-pass-only'],
      },
      {
        id: 'exclusive-time-the-lost-tick',
        title: 'The Lost Tick',
        trigger: 'end − prev forgets the end tick',
        story:
          'The log 1:end:5 closes a frame that opened at timestamp 2, so ticks 2, 3, 4 and 5 are all work, yet reading the end as a boundary pays end − prev = 3 and parks prev at 5, so function 1 collects 3 instead of 4 and the answer prints [3, 3].',
        art: drawn({
          archetype: 'rail',
          // The four ticks the closing frame actually spent.
          values: [2, 3, 4, 5],
          labels: ['t2', 't3', 't4', 't5'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 3, label: 'tick 5 dropped', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'end − prev + 1 = 4' },
          caption: 'the end tick is work',
          note: '1:end:5',
        }),
        motifIds: [...EXCLUSIVE_TIME_MOTIFS, 'pop-closes'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem(
      'prep-design-design-an-expression-tree-with-evaluate-function',
    ),
    eyebrow: 'Numbers push, signs pop',
    method: 'Postfix stack · the second pop is the left child',
    accent: 'ice',
    requiredMotifIds: EXPRESSION_TREE_MOTIFS,
    samples: [
      {
        id: 'expr-tree-two-pops-one-push',
        title: 'Two Pops, One Push',
        trigger: 'Operator? Pop two, push the fork',
        story:
          'Reading + in 3 4 + 2 *, the builder pops 4 as the right child and 3 as the left, pushes a single node holding the sign above them, and the stack that carried two leaves now carries one finished subtree.',
        art: drawn({
          archetype: 'stack',
          // The two operand nodes waiting when + is read.
          values: [3, 4],
          secondary: [3, 4],
          secondaryLabels: ['nodes'],
          marks: [1],
          cursors: [
            { at: 1, label: 'first pop', tone: 'read', step: 0 },
            { at: 0, label: 'second pop', tone: 'left', step: 0 },
          ],
          caption: 'two leaves, one fork',
          note: 'push +',
        }),
        motifIds: [...EXPRESSION_TREE_MOTIFS, 'top-only-reach'],
      },
      {
        id: 'expr-tree-answers-climb',
        title: 'Answers Climb',
        trigger: 'Leaves report; the fork does the math',
        story:
          'Evaluating the built tree for 3 4 + 2 *, the leaves 3 and 4 report themselves to the + node which hands 7 upward, the leaf 2 reports itself, and only then can the × at the root return 14.',
        art: drawn({
          archetype: 'binary-tree',
          // What each node returns once its children have reported.
          values: [14, 7, 2, 3, 4],
          labels: ['×', '+', '2', '3', '4'],
          // Parent of each node; the root is its own parent.
          secondary: [0, 0, 0, 1, 1],
          marks: [2, 3, 4],
          focus: 0,
          band: { label: '+ returns 7 before × may run' },
          caption: 'each node returns one number',
          note: '= 14',
        }),
        motifIds: [...EXPRESSION_TREE_MOTIFS, 'subtree-return', 'leaf-verdict'],
      },
      {
        id: 'expr-tree-crossed-pops',
        title: 'Crossed Pops',
        trigger: 'Left is the SECOND pop, always',
        story:
          'On 10 2 / 3 +, the first pop hands back 2 and the second hands back 10, so the wires have to cross to put 10 on the left; run them straight and the tree computes 2 ÷ 10, which truncates to 0, plus 3 and answers 3 rather than 8.',
        art: drawn({
          archetype: 'twin-lanes',
          // Top lane: the operands in the order they come off the stack.
          values: [2, 10],
          labels: ['pop 1: 2', 'pop 2: 10'],
          // Bottom lane: the child slots they must land in.
          secondary: [10, 2],
          secondaryLabels: ['left = 10', 'right = 2'],
          marks: [0, 1],
          secondaryMarks: [1, 0],
          band: { from: 0, to: 1 },
          caption: 'the wires must cross',
          note: 'straight wiring gives 3',
        }),
        motifIds: [...EXPRESSION_TREE_MOTIFS, 'subtree-return'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-design-in-memory-file-system'),
    eyebrow: 'Segments are the nodes',
    method: 'Path trie · ls sorts, add appends',
    accent: 'amber',
    requiredMotifIds: FILE_SYSTEM_MOTIFS,
    samples: [
      {
        id: 'memfs-cut-the-drawers',
        title: 'Cut The Drawers',
        trigger: 'Missing segment? Cut a drawer, descend',
        story:
          'mkdir /a/b splits into a and b, cutting drawer a under the root and drawer b inside a; the later add of /a/b/c walks those same two drawers and cuts c, so one path was built by two different operations.',
        art: drawn({
          archetype: 'trie',
          // Depth of each node: how many path segments were consumed to reach it.
          values: [0, 1, 2, 3],
          labels: ['', 'a', 'b', 'c'],
          secondary: [0, 0, 1, 2],
          secondaryLabels: ['/', 'a', 'b', 'c'],
          // c is the only node holding content, so it is the only file.
          marks: [3],
          focus: 3,
          band: { label: 'a and b are directories, c is a file' },
          caption: 'one segment, one drawer',
          note: 'mkdir, then add',
        }),
        motifIds: [...FILE_SYSTEM_MOTIFS, 'absent-door', 'recursive-descent'],
      },
      {
        id: 'memfs-append-never-replace',
        title: 'Append, Never Replace',
        trigger: 'Second add extends the same leaf',
        story:
          'Both adds to /a/b/c land on one leaf where hello is followed by " world" rather than replaced by it, so read answers the eleven characters hello world while ls of /a/b still lists a single child named c.',
        art: drawn({
          archetype: 'rail',
          // Characters contributed by each add, in arrival order.
          values: [5, 6],
          labels: ['hello', ' world'],
          marks: [0, 1],
          cursors: [{ at: 1, label: 'second add', tone: 'write', step: 0 }],
          band: { from: 0, to: 1, label: 'content = hello world' },
          caption: 'one leaf, two writes',
          note: '11 characters',
        }),
        motifIds: [...FILE_SYSTEM_MOTIFS, 'rebuilt-output'],
      },
      {
        id: 'memfs-ls-of-a-file',
        title: 'Ls Of A File',
        trigger: 'Path ends on a file? List the file',
        story:
          'With img and readme both inside /docs, ls of /docs/readme walks / → docs → readme and stops on a file, so it answers ["readme"] alone — not the folder’s ["img", "readme"], and not the file node’s own empty child list.',
        art: drawn({
          archetype: 'chain',
          // The three nodes the path walk touches, root first.
          values: [0, 1, 2],
          labels: ['/', 'docs', 'readme'],
          marks: [1],
          focus: 2,
          cursors: [{ at: 1, label: 'folder holds img, readme', tone: 'read', step: 0 }],
          band: { label: 'ls of a file lists the file, not its folder' },
          caption: 'the walk ends on a file',
          note: 'answer ["readme"]',
        }),
        motifIds: [...FILE_SYSTEM_MOTIFS, 'empty-child-list'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-dictionary-and-spell'),
    eyebrow: 'Rings under the prefix',
    method: 'Prefix trie · DFS the subtree for suggestions',
    accent: 'ice',
    requiredMotifIds: DICTIONARY_MOTIFS,
    samples: [
      {
        id: 'dict-spell-ring-not-landing',
        title: 'Ring, Not Landing',
        trigger: 'A landing is not a word · read the ring',
        story:
          'cat, cats, car and card share the stem ca, so search of cat finds a ring on its landing and answers true while search of ca stands on a perfectly real node carrying no ring and answers false.',
        art: drawn({
          archetype: 'trie',
          // Depth of each node: characters consumed to reach it.
          values: [0, 1, 2, 3, 3, 4, 4],
          labels: ['', 'c', 'a', 'r', 't', 'd', 's'],
          secondary: [0, 0, 1, 2, 2, 3, 4],
          secondaryLabels: ['', 'c', 'ca', 'car', 'cat', 'card', 'cats'],
          // End-of-word rings: all four stored words.
          marks: [3, 4, 5, 6],
          focus: 2,
          band: { label: 'ca is a landing with no ring' },
          caption: 'four words, one stem',
          note: 'search(ca): false',
        }),
        motifIds: [...DICTIONARY_MOTIFS, 'lettered-edge', 'shared-stem'],
      },
      {
        id: 'dict-spell-limit-cuts-first',
        title: 'Limit Cuts First',
        trigger: 'Take children in letter order before the limit cuts',
        story:
          'A DFS that follows insertion order reaches cat, cats and car under ca, hits the limit of three, and a sort afterwards can only reorder those — it answers car, cat, cats, while the three smallest words are car, card, cat, which a letter-order walk returns directly.',
        art: drawn({
          archetype: 'rail',
          // The four words under ca, in the order an insertion-order DFS reaches them.
          values: [1, 2, 3, 4],
          labels: ['cat', 'cats', 'car', 'card'],
          marks: [0, 1, 2],
          hollowMarks: [3],
          cursors: [{ at: 3, label: 'dropped by the limit', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'insertion order hits the limit' },
          caption: 'three kept, then sorted',
          note: 'gives car, cat, cats; needs car, card, cat',
        }),
        motifIds: [...DICTIONARY_MOTIFS, 'recursive-descent', 'bounded-keep'],
      },
      {
        id: 'dict-spell-typo-has-no-door',
        title: 'Typo Has No Door',
        trigger: 'A typo has no landing at all',
        story:
          'Typing cta walks the c door and then asks for t, which no child of c carries, so suggest hands back an empty list — reaching cat from cta needs a search over single edits of the typed word, here swapping its t and a, and a prefix corridor cannot offer them.',
        art: drawn({
          archetype: 'chain',
          // The corridor the query is actually allowed to walk before it dies.
          values: [0, 1],
          labels: ['root', 'c'],
          marks: [0],
          focus: 1,
          cursors: [{ at: 1, label: 'need t', tone: 'pivot' }],
          band: { label: 'children[t] is missing under c' },
          caption: 'the typo walks nowhere',
          note: 'suggest(cta) = []',
        }),
        motifIds: [...DICTIONARY_MOTIFS, 'absent-door', 'edit-neighbours'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-phone-directory'),
    eyebrow: 'Names ride the digits',
    method: 'Digit trie + map · every node keeps its names',
    accent: 'amber',
    requiredMotifIds: PHONE_DIRECTORY_MOTIFS,
    samples: [
      {
        id: 'phone-dir-names-ride-down',
        title: 'Names Ride Down',
        trigger: 'On add, drop the name at every digit',
        story:
          'Adding Alice at 123 writes her name onto the root, the 1 node, the 12 node and the 123 node, and adding Bob at 124 does the same down its own path, so the shared 12 node already holds both names before any query arrives.',
        art: drawn({
          archetype: 'trie',
          // Depth of each digit node.
          values: [0, 1, 2, 3, 3],
          labels: ['', '1', '2', '3', '4'],
          secondary: [0, 0, 1, 2, 2],
          // What each node is holding: A for Alice, B for Bob. The root is on
          // every number's path, so it carries both — that is why suggest("")
          // answers the whole directory.
          secondaryLabels: ['A B', 'A B', 'A B', 'A', 'B'],
          marks: [3, 4],
          focus: 2,
          band: { label: 'the 12 node already holds Alice and Bob' },
          caption: 'every node keeps its names',
          note: 'add 123, add 124',
        }),
        motifIds: [...PHONE_DIRECTORY_MOTIFS, 'group-answer', 'lettered-edge'],
      },
      {
        id: 'phone-dir-map-answers-one',
        title: 'Map Answers One',
        trigger: 'Exact number? The map, not the walk',
        story:
          'lookup of 123 reads Alice straight off the number-keyed shelf without touching a single digit node, while suggest of 12 never opens that shelf at all and returns the two names already sitting on the 12 node.',
        art: drawn({
          archetype: 'cubbies',
          // The number-keyed shelf; two slots are still free.
          values: [1, 2, 3, 4],
          labels: ['Alice', 'Bob', '', ''],
          marks: [0],
          focus: 0,
          secondary: [123],
          secondaryLabels: ['number asked'],
          band: { label: 'lookup is one read, suggest is one node' },
          caption: 'two structures, one contact',
          note: 'Alice',
        }),
        motifIds: [...PHONE_DIRECTORY_MOTIFS, 'hash-brown-map', 'paired-index'],
      },
      {
        id: 'phone-dir-leaf-only-names',
        title: 'Leaf-Only Names',
        trigger: 'Name only at the leaf? Prefix reads empty',
        story:
          'Writing Alice only onto the 123 node leaves the 12 node holding nobody, so suggest of 12 reads an empty list and reports zero contacts while both names sit one level below it, reachable only by the subtree walk this design exists to avoid.',
        art: drawn({
          archetype: 'twin-lanes',
          // Top lane: names held at each node when add writes the whole path.
          values: [2, 2, 2, 1],
          labels: ['A B', 'A B', 'A B', 'Alice'],
          // Bottom lane: the same four nodes when only the leaf is written.
          secondary: [0, 0, 0, 1],
          secondaryLabels: ['—', '—', '—', 'Alice'],
          marks: [2],
          secondaryMarks: [2],
          band: { from: 0, to: 3 },
          caption: 'the prefix node holds nobody',
          note: 'suggest(12) = []',
        }),
        motifIds: [...PHONE_DIRECTORY_MOTIFS, 'group-answer'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-tiny-url'),
    eyebrow: 'A stub for a sentence',
    method: 'Counter → base62 · two maps, exact inverses',
    accent: 'ice',
    requiredMotifIds: TINY_URL_MOTIFS,
    samples: [
      {
        id: 'tiny-url-counter-cuts-the-stub',
        title: 'Counter Cuts The Stub',
        trigger: 'New url? Bump the counter, render base62',
        story:
          'The long problem address arrives, the counter turns to 1 and renders the code 1, and both shelves are written together — the link …/1 points at the problem page and the problem page points at …/1 — so docs.example can only take id 2 and the code 2.',
        art: drawn({
          archetype: 'twin-lanes',
          // Top lane: the codes the counter issued, in order.
          values: [1, 2],
          labels: ['…/1', '…/2'],
          // Bottom lane: the long URLs those codes stand for.
          secondary: [1, 2],
          secondaryLabels: ['problem page', 'docs.example'],
          marks: [0, 1],
          secondaryMarks: [0, 1],
          band: { from: 0, to: 1 },
          caption: 'two shelves, one pairing',
          note: 'ids 1 and 2',
        }),
        motifIds: [...TINY_URL_MOTIFS, 'bijective-base', 'check-before-store'],
      },
      {
        id: 'tiny-url-stub-finds-the-shelf',
        title: 'Stub Finds The Shelf',
        trigger: 'Whole link in, long URL out',
        story:
          'Decoding https://tiny.example/1 looks the whole link up on the link shelf and reads the problem address in one hop — the counter is never touched and the long→link shelf is never scanned.',
        art: drawn({
          archetype: 'cubbies',
          // The link-keyed shelf: two links issued, two slots still free.
          values: [1, 2, 3, 4],
          labels: ['…/1', '…/2', '', ''],
          marks: [0],
          focus: 0,
          secondary: [1],
          secondaryLabels: ['whole link …/1'],
          band: { label: 'link …/1 holds the problem page' },
          caption: 'one hop back',
          note: 'decode',
        }),
        motifIds: [...TINY_URL_MOTIFS, 'bijective-base'],
      },
      {
        id: 'tiny-url-two-doors-one-stub',
        title: 'Two Doors, One Stub',
        trigger: 'Hashes collide · a counter cannot',
        story:
          'Hashing the address into its code lets the problem page and docs.example both land on x9, so the second write overwrites the first and decoding x9 returns docs.example forever, while a counter would have issued 1 and 2 and kept both links alive.',
        art: drawn({
          archetype: 'graph',
          // Two long URLs and the single code they both hashed to.
          values: [1, 2, 3],
          labels: ['url1', 'url2', 'x9'],
          // Flat edge pairs: url1—x9 and url2—x9.
          secondary: [0, 2, 1, 2],
          // The second write is the one that survives.
          secondaryMarks: [1],
          marks: [1],
          focus: 2,
          band: { label: 'decode(x9) answers url2, the later write' },
          caption: 'one stub, two owners',
          note: 'hash collision',
        }),
        motifIds: [...TINY_URL_MOTIFS, 'check-before-store'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-load-balancer'),
    eyebrow: 'One step around the dial',
    method: 'Round robin · read, then step modulo now',
    accent: 'amber',
    requiredMotifIds: LOAD_BALANCER_MOTIFS,
    samples: [
      {
        id: 'load-balancer-serve-then-step',
        title: 'Serve Then Step',
        trigger: 'Hand over servers[idx], then step',
        story:
          'The dial stands on A, hands A to the caller, and only then turns to B; after C answers the third call the fourth finds A again because (2 + 1) % 3 is 0, and that seam between the last server and the first is the only place the arithmetic does any work.',
        art: drawn({
          archetype: 'ring',
          // The backend list laid out as the dial sees it.
          values: [0, 1, 2],
          labels: ['A', 'B', 'C'],
          marks: [0],
          cursors: [{ at: 0, label: 'idx = 0', tone: 'pivot' }],
          // A ring band may wrap past the seam, so `from` sits after `to`.
          band: { from: 2, to: 0, label: 'the modulus lives at this seam' },
          caption: 'read first, then turn',
          note: 'next → A',
        }),
        motifIds: [...LOAD_BALANCER_MOTIFS, 'pointer-penguins'],
      },
      {
        id: 'load-balancer-lap-and-a-bit',
        title: 'Lap And A Bit',
        trigger: 'Where did the dial stop last time?',
        story:
          'Over servers A and B the first three calls answer A, B, A; C is appended before the fourth call, which answers B because the dial was already resting on index 1, and C, now at index 2, would answer the fifth.',
        art: drawn({
          archetype: 'rail',
          // The five operations in order; the fourth is the add.
          values: [1, 2, 3, 4, 5],
          labels: ['A', 'B', 'A', '+C', 'B'],
          marks: [0, 1, 2, 4],
          cursors: [{ at: 3, label: 'list grows', tone: 'write', step: 0 }],
          band: { from: 0, to: 4, label: 'idx: 0 → 1 → 0 → 1 → 2' },
          caption: 'C waits for its turn',
          note: 'answers A B A B',
        }),
        motifIds: [...LOAD_BALANCER_MOTIFS, 'resumable-cursor'],
      },
      {
        id: 'load-balancer-a-never-served',
        title: 'A Never Served',
        trigger: 'Stepping first starves the first server',
        story:
          'Turning the dial before reading it makes the first call answer B, the second A and the third B, so over three calls A is served once instead of twice and the very first request never reaches the server the list starts with.',
        art: drawn({
          archetype: 'twin-lanes',
          // Top lane: read-then-step, the correct sequence of answers.
          values: [1, 2, 3],
          labels: ['A', 'B', 'A'],
          // Bottom lane: step-then-read, shifted by exactly one call.
          secondary: [2, 1, 2],
          secondaryLabels: ['B', 'A', 'B'],
          marks: [0],
          secondaryMarks: [0],
          band: { from: 0, to: 2 },
          caption: 'step first and A is skipped',
          note: 'off by one call',
        }),
        motifIds: [...LOAD_BALANCER_MOTIFS, 'pointer-penguins'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-log-analyzer'),
    eyebrow: 'One line, one tick',
    method: 'Split once · upper the key · bump the bucket',
    accent: 'ice',
    requiredMotifIds: LOG_ANALYZER_MOTIFS,
    samples: [
      {
        id: 'log-analyzer-one-tick-per-line',
        title: 'One Tick Per Line',
        trigger: 'Level in hand? Bump its column',
        story:
          'The four lines walk past once and each drops a single tick, so INFO takes two of them while WARN and ERROR take one apiece, and the columns add back to four — the cheapest proof that no line was quietly dropped.',
        art: drawn({
          archetype: 'tally',
          // Lines counted per level across the four sample lines.
          values: [2, 1, 1],
          labels: ['INFO', 'WARN', 'ERROR'],
          marks: [0],
          band: { from: 0, to: 2 },
          caption: 'the census adds to four',
          note: '4 lines in',
        }),
        motifIds: [...LOG_ANALYZER_MOTIFS, 'one-pass-only', 'line-buffer'],
      },
      {
        id: 'log-analyzer-shelf-per-level',
        title: 'Shelf Per Level',
        trigger: 'Read the map, never the lines again',
        story:
          'The report is read off the shelves rather than the four lines: INFO holds 2, WARN holds 1 and ERROR holds 1, and the spare shelf stays unlabeled because a level that never appeared, like DEBUG, gets no key in the report at all.',
        art: drawn({
          archetype: 'cubbies',
          // One shelf per level; the fourth was never written.
          values: [1, 2, 3, 4],
          labels: ['INFO 2', 'WARN 1', 'ERROR 1', ''],
          marks: [0],
          focus: 0,
          secondary: [4],
          secondaryLabels: ['lines read'],
          band: { label: 'a level never seen gets no key' },
          caption: 'a shelf per level',
          note: 'no DEBUG key',
        }),
        motifIds: [...LOG_ANALYZER_MOTIFS, 'hash-brown-map', 'group-answer'],
      },
      {
        id: 'log-analyzer-second-colon',
        title: 'The Second Colon',
        trigger: 'Split once — messages keep their colons',
        story:
          '"ERROR: connect: timeout" splits at every colon into three pieces, and taking fields[1] as the message throws timeout away, so the level tally stays right while the stored text is wrong and a line with no colon leaves fields[1] undefined.',
        art: drawn({
          archetype: 'rail',
          // The three pieces a split-on-every-colon produces.
          values: [1, 2, 3],
          labels: ['ERROR', 'connect', 'timeout'],
          marks: [0],
          hollowMarks: [2],
          cursors: [{ at: 2, label: 'thrown away', tone: 'pivot' }],
          band: { from: 1, to: 2, label: 'the message is everything after the first colon' },
          caption: 'one delimiter, not three',
          note: 'fields[1] only',
        }),
        motifIds: [...LOG_ANALYZER_MOTIFS, 'blank-token-filter'],
      },
    ],
  },
  {
    problem: requireDesignSystemProblem('prep-design-guess-the-word'),
    eyebrow: 'The score names the survivors',
    method: 'Pick the best splitter · read the matches · keep the equal scorers',
    accent: 'amber',
    requiredMotifIds: GUESS_WORD_MOTIFS,
    samples: [
      {
        id: 'guess-word-score-every-word',
        title: 'Score Every Word',
        trigger: 'Guess from the list, then score the list',
        story:
          'Guessing acckzz scores 6 against the secret acckzz and ends the game on round one; against acckzz the other words score 3, 2 and 4, so a reply of 4 would have left abcczz as the only survivor.',
        art: drawn({
          archetype: 'rail',
          // Positional matches between each candidate and the guess acckzz.
          values: [6, 3, 2, 4],
          labels: ['acckzz', 'ccbazz', 'eiowzz', 'abcczz'],
          marks: [0],
          cursors: [{ at: 0, label: 'the guess', tone: 'pivot' }],
          band: { from: 0, to: 3, label: 'positional matches with acckzz' },
          caption: 'six means the secret',
          note: 'guesses: 1',
        }),
        motifIds: [...GUESS_WORD_MOTIFS, 'shared-match-gate'],
      },
      {
        id: 'guess-word-keep-the-equals',
        title: 'Smallest Worst Group',
        trigger: 'Guess the word whose worst reply leaves the fewest',
        story:
          'Before round one each word is scored against the other three: acckzz splits them into groups of one (3, 2 and 4), ccbazz and abcczz each leave two words tied at 2, and eiowzz leaves all three at 2, so acckzz, whose largest group is smallest, is guessed first.',
        art: drawn({
          archetype: 'tally',
          // Largest group each candidate leaves: the words sharing one match count with it.
          values: [1, 2, 3, 2],
          labels: ['acckzz', 'ccbazz', 'eiowzz', 'abcczz'],
          marks: [0],
          band: { from: 0, to: 3 },
          caption: 'the best splitter goes first',
          note: 'guess acckzz',
        }),
        motifIds: [...GUESS_WORD_MOTIFS, 'shared-match-gate'],
      },
      {
        id: 'guess-word-shared-letters-keep-all',
        title: 'Shared Letters Drop The Secret',
        trigger: 'Same position, not same letters',
        story:
          'With the secret abcczz, guessing acckzz scores 4, but the two words share five letters counted with repeats — a, c, c, z, z — so a letter-overlap filter throws out the very secret it is hunting, while counting aligned positions keeps abcczz.',
        art: drawn({
          archetype: 'tally',
          // acckzz against the secret abcczz: letters in common vs aligned positions.
          values: [5, 4],
          labels: ['shared letters', 'same positions'],
          marks: [1],
          band: { from: 0, to: 1 },
          caption: 'position is the whole filter',
          note: 'overlap drops abcczz',
        }),
        motifIds: [...GUESS_WORD_MOTIFS, 'letter-mask'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
