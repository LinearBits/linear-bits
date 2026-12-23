import { requireDesignSystemProblem } from '../problems/sceneDesignSystemProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const DESIGN_SYSTEM_SCENE_ENTRIES_PART_2 = [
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
