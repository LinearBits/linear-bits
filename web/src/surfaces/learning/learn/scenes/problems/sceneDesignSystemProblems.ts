import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical design-system memory records.
 *
 * Design problems have no memory palace to adapt: the array and DP hubs own
 * hand-written cards, and the data-structure hub generates its design cards from
 * `problemBriefs.ts`, which yields templated prose ("During Design, preserve
 * this rule…"). These nine are authored directly instead, because what makes a
 * design answer correct is never the pattern name — it is the one sentence that
 * stays true while two structures are kept in step, a stack mirrors a nesting,
 * or a path is cut segment by segment.
 *
 * Ids are the catalog item ids; `studioItemId` is unset because "Open problem"
 * resolves each of these directly.
 */
const DESIGN_SYSTEM_SCENE_PROBLEMS = [
  {
    id: 'prep-design-exclusive-time-of-functions',
    family: 'call-stack',
    title: 'Exclusive Time of Functions',
    invariant:
      'Every tick from prev up to the current log (through its tick, for an end) belongs to whichever function is on top of the stack, or to nobody when the stack is empty, so no tick is ever charged to two functions and prev always marks the first tick not yet charged.',
    steps: [
      'On a start log, charge time − prev to the id on top of the stack if there is one, push the new id, and set prev = time.',
      'On an end log, charge time − prev + 1 to the id you pop, because an end timestamp names a unit that was fully spent inside that function.',
      'Set prev = time after a start and prev = time + 1 after an end — the whole off-by-one lives in that asymmetry.',
    ],
    mnemonic: 'The top frame owns the gap; ends are inclusive, starts are not.',
    pitfall:
      'Treating an end timestamp as a boundary — charging time − prev and then setting prev = time — on ["0:start:0", "1:start:2", "1:end:5", "0:end:6"] gives function 1 only 3 ticks and prints [3, 3] instead of [3, 4], because timestamp 5 is a unit of work.',
    edgeCases: [
      'A function is paid in several slices — before each call it makes, after each call returns, and once per recursive frame — so the charge must be ans[id] +=; with ans[id] = even ["0:start:0", "1:start:2", "1:end:5", "0:end:6"] drops to [1, 4].',
      'Back-to-back logs leave no gap: after "1:end:3" prev is already 4, so a "2:start:4" that follows credits 4 − 4 = 0 ticks to the paused caller, because tick 3 was already paid to function 1.',
      'A single pair ["0:start:0", "0:end:0"] answers [1] — starting and ending on the same timestamp is one unit of work, not zero.',
      'The stack is empty between top-level calls: a start then charges nobody, so idle ticks stay unassigned — ["0:start:0", "0:end:1", "1:start:4", "1:end:4"] gives [2, 1].',
    ],
    timeComplexity: 'O(m) over m log lines — one push or one pop each',
    spaceComplexity: 'O(n) for the answer plus O(depth) for the stack, worst case O(m / 2)',
  },
  {
    id: 'prep-design-design-an-expression-tree-with-evaluate-function',
    family: 'call-stack',
    title: 'Expression Tree / Design an Expression Tree',
    invariant:
      'Every node sitting on the builder’s stack is already a finished subtree whose evaluate() returns a single number, so the stack never holds an operator waiting for operands.',
    steps: [
      'Scan the postfix tokens left to right; a number becomes a leaf node and is pushed unchanged.',
      'An operator pops two nodes — the first pop is the RIGHT child, the second is the LEFT — and pushes one node holding the symbol above them.',
      'evaluate() recurses: a leaf returns its own value, an internal node applies its symbol to the two numbers its children hand back, with division truncating toward zero.',
    ],
    mnemonic: 'Numbers push, operators pop two; the second pop is the left one.',
    pitfall:
      'Wiring the pops in reading order so left = first pop — on ["10", "2", "/", "3", "+"] that builds 2 / 10 + 3, which evaluates to 3 (2 / 10 truncates to 0) instead of 8. Only the non-commutative symbols − and / ever expose it.',
    edgeCases: [
      'A single token ["7"] builds one leaf and evaluates to 7; the stack is never asked to pop.',
      'Well-formed postfix ends with exactly one node on the stack — a leftover second node means too many operands, and an empty pop means too many operators.',
      'Nesting needs no parentheses: ["3", "4", "+", "2", "*"] is (3 + 4) × 2 = 14, while ["3", "4", "2", "*", "+"] is 3 + (4 × 2) = 11 from the same three numbers.',
      'A zero divisor is a runtime fact, not a build error — the tree assembles fine and only evaluate() can raise on it.',
    ],
    timeComplexity: 'O(n) to build over n tokens, O(nodes) per evaluate',
    spaceComplexity: 'O(n) for the tree plus O(height) for the evaluate recursion',
  },
  {
    id: 'prep-design-design-in-memory-file-system',
    family: 'nested-tree',
    title: 'Design In-Memory File System',
    invariant:
      'One node is exactly one path segment, so any path is only ever a walk of its slash-split names; a node is a directory while its content is empty and a file the moment content is written into it.',
    steps: [
      'Split the path on "/" and drop the empty leading piece; the empty split of "/" is the root itself, which always exists.',
      'mkdir walks the segments cutting any missing child on the way, and addContentToFile walks the same way, then appends to the leaf’s content instead of assigning it.',
      'ls on a directory returns its child names sorted lexicographically; ls on a file returns a one-element list holding that file’s own name.',
    ],
    mnemonic: 'Segments are nodes; ls sorts, and add appends.',
    pitfall:
      'Listing the file node’s own children for ls("/a/b/c") — a file has none, so it answers [] where the answer is ["c"], the file’s own name. Its twin is assigning content rather than appending, which turns "hello" + " world" into just " world".',
    edgeCases: [
      'ls("/") on a fresh system returns an empty list rather than an error; the root is never created by mkdir because it is already there.',
      'mkdir of a path that already exists is a no-op — reusing the existing child is what keeps it from wiping the subtree beneath it.',
      'Sorting is plain lexicographic order, so "ab" lists before "b" and "b" before "ba", whatever order they were created in.',
      'addContentToFile creates every missing directory along the way as well as the file, so it never fails on a path mkdir was never called for.',
    ],
    timeComplexity:
      'O(p) to walk a path of length p, plus O(k log k) for ls to sort k entries and O(c) for add or read to copy c characters of content',
    spaceComplexity: 'O(total segments stored) for the tree plus O(total content) for the files',
  },
  {
    id: 'prep-design-dictionary-and-spell',
    family: 'nested-tree',
    title: 'Dictionary and spell',
    invariant:
      'Reaching the node for a prefix proves only that those letters were typed by somebody; the words under it are exactly the end-of-word rings in its subtree, and each ring’s word is the string its own path from the root spells.',
    steps: [
      'addWord walks one character per edge, cutting a missing child as it goes, and rings isEnd on the node the last character lands on.',
      'search reads the ring at the landing rather than the landing itself — "ca" is a real node with no ring, so it answers false.',
      'suggest walks to the prefix node, then runs a DFS over its subtree, taking children in letter order and collecting the path string at every ring, and stops the moment limit words are held.',
    ],
    mnemonic: 'Landing means typed, ring means stored, subtree means suggested.',
    pitfall:
      'Letting search return true because the walk survived — with cat, cats, car and card stored, the walk for "ca" reaches a real node, so without the ring test every prefix in the dictionary is reported as a stored word.',
    edgeCases: [
      'suggest("") starts at the root and returns the lexicographically first limit words of the whole dictionary.',
      'A prefix with no node ("dog") returns an empty list, so the walk has to fail before the DFS is ever entered.',
      'The prefix node’s own ring counts: suggest("car") answers ["car", "card"], the landing included.',
      'limit cuts the DFS short: with cat, cats, car and card added in that order, suggest("ca", 3) returns [car, card, cat] only because children are taken in letter order — sorting after an insertion-order walk cannot bring back a word the limit already dropped.',
    ],
    timeComplexity:
      'O(L) per addWord and search; O(P + K·L²) per suggest — the walk to the prefix, then only the paths to the K returned words, each path string copied',
    spaceComplexity: 'O(total characters inserted) for the trie, O(L) for the DFS stack',
  },
  {
    id: 'prep-design-phone-directory',
    family: 'nested-tree',
    title: 'Phone directory',
    invariant:
      'The number→name map is the truth about one contact and the digit trie is only an index: every node on a number’s path already carries the names of every contact stored below it, so a prefix query is one node read rather than a subtree walk.',
    steps: [
      'add stores number→name in the map, then walks the digits appending the name to every node it passes, not only the last.',
      'lookup is the map alone — one hash read that never touches a digit node.',
      'suggest walks the prefix digits and returns that node’s own name list, answering the empty list when a digit child is missing.',
    ],
    mnemonic: 'The map answers one; the digit node already holds the many.',
    pitfall:
      'Appending the name only to the final digit node — suggest("12") then reads an empty list and reports zero contacts, because Alice was written at 123 and Bob at 124, one level below the prefix being asked about.',
    edgeCases: [
      'Numbers are distinct: re-adding 123 as Carol would overwrite the map entry but append Carol along the path while Alice stays there, so suggest would list a stale name.',
      'suggest("") returns every contact, because the root lies on the path of every number.',
      'A prefix longer than any stored number ("1234") dies on a missing digit child and answers the empty list, not the names sitting at 123.',
      'Deleting a contact must strip the name from every node along its digit path as well as from the map, or suggest keeps proposing someone who is gone.',
    ],
    timeComplexity:
      'O(d) per add for a d-digit number, O(p + k) per suggest returning k names, O(1) average per lookup',
    spaceComplexity: 'O(contacts × digits) — each name is repeated on every node of its path',
  },
  {
    id: 'prep-design-tiny-url',
    family: 'keyed-registry',
    title: 'Tiny url',
    invariant:
      'The counter only ever climbs, so every long URL that arrives fresh takes a code no URL has ever held, and the two maps stay exact inverses of each other after every operation.',
    steps: [
      'encode: look up long→link first and return the existing link, so encoding the same URL twice never burns a second id.',
      'Otherwise bump the counter, render the new id in base62 after the host, and write both directions — link→long and long→link — before returning.',
      'decode: look the whole short link up in the link→long map, answering nothing (Go ok = false, None, null) when that link was never issued.',
    ],
    mnemonic: 'One counter, two maps, base62 in between.',
    pitfall:
      'Hashing the long URL into a code instead of counting — two different URLs can land on the same code, the second write overwrites the first, and decode then sends that link to the wrong page forever. A counter cannot collide.',
    edgeCases: [
      'encode("https://google.com") twice must hand back the same link; without the long→link check the counter burns id 2 and one page ends up with two links.',
      'Base62 of id 0 is the empty string unless the digit loop runs at least once, so the first link would end in a bare "/" — start the counter at 1, as the reference does, or special-case zero.',
      'decode of a link that was never issued has no answer: Go returns ok = false, Python None and Java null — never some other URL.',
      'decode keys on the whole link, so only the exact string encode returned decodes — https://tiny.example/1/ with a trailing slash is a miss.',
    ],
    timeComplexity: 'O(1) per encode and decode, amortized over the two hash maps',
    spaceComplexity: 'O(urls) stored twice, once per direction',
  },
  {
    id: 'prep-design-load-balancer',
    family: 'keyed-registry',
    title: 'Load balancer',
    invariant:
      'idx always names the server that will answer the next call, and it stays a legal index because every advance is taken modulo the list length as it is at that moment.',
    steps: [
      'Read servers[idx] first and hand it back, then advance: idx = (idx + 1) % len.',
      'add appends to the list and leaves the cursor exactly where it was, so a new server is only reached when the dial comes round to it.',
      'remove splices the name out: if it sat before idx, idx drops by one so the server that was due still answers next, and if idx now equals the length it wraps to 0 — next reads servers[idx] before taking any modulus.',
    ],
    mnemonic: 'Serve, then step — and step modulo now, not modulo then.',
    pitfall:
      'Advancing before reading — servers ["A", "B"] then answer B, A, B instead of A, B, A, and the first server never answers the first request. Its twin is caching len: after add("C") the cached 2 keeps C out of the rotation entirely.',
    edgeCases: [
      'A one-server list answers A every time, because (0 + 1) % 1 is 0 and the dial never actually moves.',
      'An empty list has no legal idx at all — next must refuse rather than evaluate % 0.',
      'Removing a server before idx shifts every later server down one, so idx must drop by one too, or the server that was due next is skipped for a whole lap.',
      'After add("C") on ["A", "B"] with idx already at 1, the next call answers B and the call after it answers C, which now sits at index 2.',
    ],
    timeComplexity: 'O(1) per next; O(n) per add or remove for the duplicate check and the shift',
    spaceComplexity: 'O(servers) for the list plus one integer cursor',
  },
  {
    id: 'prep-design-log-analyzer',
    family: 'keyed-registry',
    title: 'Log analyzer',
    invariant:
      'TOTAL counts every ingested line, and every line with at least one token adds exactly one to the bucket of its upper-cased first token, so the buckets add up to TOTAL minus the blank lines.',
    steps: [
      'Count the line in total, split it on whitespace and take the first token as the level, dropping one trailing colon ("ERROR:" → ERROR); the rest of the line is ignored.',
      'Normalize the level to upper case before it is used as a key, so info, Info and INFO all land in one bucket.',
      'Increment byLevel[level] with a zero default, then read the report off the map rather than sweeping the lines a second time.',
    ],
    mnemonic: 'Split once, upper the key, add one.',
    pitfall:
      'Keying by the raw first token keeps its colon, so the sample reports "INFO:" 2 instead of INFO 2, and a colon-free line such as "INFO retry ok" lands in a second, separate INFO bucket.',
    edgeCases: [
      'An empty line still adds one to TOTAL but has no token, so no bucket moves — never count it under an empty-string key that would read as a real level.',
      'Mixed case is the same level — "warn: retry" and "WARN: slow query" must total 2, not 1 apiece.',
      'A level never seen gets no key at all: the report lists only levels that appeared, so DEBUG is simply absent rather than 0.',
      'The four sample lines give INFO 2, WARN 1 and ERROR 1, which sums back to 4 — the cheapest check that no line was dropped.',
    ],
    timeComplexity: 'O(total characters across all lines), one pass',
    spaceComplexity:
      'O(distinct levels) for the counts, plus O(line length) of transient fields while one line is split',
  },
  {
    id: 'prep-design-guess-the-word',
    family: 'keyed-registry',
    title: 'Guess the Word',
    invariant:
      'Every surviving candidate matches each past guess in exactly as many positions as the secret did, so a word whose count differs cannot be the secret — and the secret itself always survives.',
    steps: [
      'For every candidate, group the candidates by how many positions they share with it, and guess the one whose largest group is smallest — the earliest on a tie.',
      'Read back how many positions the guess shares with the secret; a full 6 means the guess was the secret, so stop.',
      'Otherwise keep only the other words that share exactly that many positions with the guess, and repeat on the shrunken list for at most 10 guesses.',
    ],
    mnemonic: 'Guess the best splitter; keep only the equally scored.',
    pitfall:
      'Filtering by letters in common instead of letters in the same position: with secret abcczz, guessing acckzz scores 4, but the two words share five letters (a, c, c, z, z), so the overlap filter throws out the secret itself.',
    edgeCases: [
      'A guess scoring the full 6 is the secret: return on the spot instead of filtering to a one-word list and spending another round.',
      'The guess eliminates itself whenever it is wrong, because it scores 6 against itself and the reported number is smaller.',
      'A score of 0 still carries information: every word that shares any position with the guess is eliminated.',
      'Always guessing the first survivor ignores how well a guess splits the list: on random 100-word lists it needs more than 10 guesses for about one secret in 15, far more often than the smallest-largest-group pick.',
    ],
    timeComplexity:
      'O(G · n² · L) for G ≤ 10 rounds over n candidates of length L — each pick scores every pair of survivors',
    spaceComplexity: 'O(n) for the shrinking candidate list plus L + 1 group counters',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  DESIGN_SYSTEM_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireDesignSystemProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book design problem is missing: ${id}`);
  return problem;
}
