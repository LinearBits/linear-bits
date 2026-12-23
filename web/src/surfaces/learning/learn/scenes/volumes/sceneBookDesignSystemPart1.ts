import { requireDesignSystemProblem } from '../problems/sceneDesignSystemProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const DESIGN_SYSTEM_SCENE_ENTRIES_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
