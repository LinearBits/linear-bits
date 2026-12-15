import type { DataStructureTopicSceneId } from '@/lib/memory/palaceMemorySceneAssets';

export type TwoPointerSecondSolutionRoom = Readonly<{
  id: string;
  approachId: string;
  apparatus: string;
  structures: readonly DataStructureTopicSceneId[];
  trace: string;
  motion: string;
  paradox: string;
  question: string;
  invariant: string;
  code: string;
  wrongMove: string;
  wrongResult: string;
  cost: string;
}>;

export const TWO_POINTER_SECOND_SOLUTION_ROOMS: readonly TwoPointerSecondSolutionRoom[] = [
  {
    id: 'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii',
    approachId: 'ancestor-set',
    apparatus: 'ancestor set',
    structures: ['binary-search-tree', 'set'],
    trace: 'p=7 stores ancestors 7,2,5,3; q=8 climbs 8,1,3 and first meets the set at 3.',
    motion: 'The orange ancestor token 3 touches the blue peg already stored on the board.',
    paradox:
      'The heights are still unequal, but the first shared ancestor is recognized without switching paths.',
    question: 'Which ancestor should q return when p’s entire climb has been stored?',
    invariant:
      'Store p and every parent in a set; climb q until its current node identity appears in that set.',
    code: 'for n := p; n != nil; n = n.Parent { seen[n] = true }; for n := q; n != nil; n = n.Parent { if seen[n] { return n } }',
    wrongMove: 'Store values rather than node identities.',
    wrongResult: 'Two different nodes with the same value could look shared.',
    cost: 'O(h) time · O(h) space',
  },
  {
    id: 'prep-arrays-find-intersection-of-two-sorted',
    approachId: 'frequency-counted-intersection',
    apparatus: 'frequency cabinet',
    structures: ['array', 'hash-table'],
    trace:
      'A=[1,2,4,5,6] fills one bead per key; B=[2,3,5,7] consumes keys 2 and 5, yielding [2,5].',
    motion: 'The B tile 2 takes its matching bead from the brass key 2 hook.',
    paradox:
      'The two rails no longer advance together, yet the same shared values reach the output.',
    question: 'What stored fact lets each B tile decide whether it may be emitted?',
    invariant:
      'Count A values in a map, scan B, and emit a value only while its stored count remains positive.',
    code: 'counts := count(A); for _, value := range B { if counts[value] > 0 { out = append(out, value); counts[value]-- } }',
    wrongMove: 'Emit every B value whose key merely exists.',
    wrongResult: 'A duplicate in B can be emitted more often than it occurs in A.',
    cost: 'O(n+m) time · O(n) space',
  },
  {
    id: 'prep-linked-lists-find-intersection-of-two-lists',
    approachId: 'visited-node-set',
    apparatus: 'visited node set',
    structures: ['linked-list', 'set'],
    trace: 'A=3→7→8→4→5 places its node identities in a set; B=9→8→4→5 first hits the same node 8.',
    motion: 'B bypasses 9 and the identity latch lights when it touches A’s stored node 8.',
    paradox:
      'The lists have unequal private prefixes, but the shared node is found without a nil switch.',
    question: 'What must the set store so equal values in separate nodes cannot fool it?',
    invariant:
      'Store references to all A nodes, then return the first B node whose identity is in the set.',
    code: 'for n := a; n != nil; n = n.Next { seen[n] = true }; for n := b; n != nil; n = n.Next { if seen[n] { return n } }',
    wrongMove: 'Key the set by node value.',
    wrongResult: 'Distinct nodes carrying the same number become a false intersection.',
    cost: 'O(n+m) time · O(n) space',
  },
  {
    id: 'linked-list-cycle',
    approachId: 'identity-visited-set',
    apparatus: 'visited node set',
    structures: ['linked-list', 'set'],
    trace: 'In 3→2→0→4↺2, the set contains 3,2,0,4 before the traversal returns to node 2.',
    motion: 'The returning link from 4 strikes the already occupied identity peg for node 2.',
    paradox:
      'The walker needs only one speed, yet the repeated physical node still proves a cycle.',
    question: 'What repeated observation proves a loop rather than a repeated value?',
    invariant:
      'Insert each node identity as it is visited; a node already in the set proves a cycle.',
    code: 'for n := head; n != nil; n = n.Next { if seen[n] { return true }; seen[n] = true }; return false',
    wrongMove: 'Track node values instead of references.',
    wrongResult: 'Two separate equal-valued nodes can falsely signal a cycle.',
    cost: 'O(n) time · O(n) space',
  },
  {
    id: 'prep-linked-lists-merge-two-sorted-lists',
    approachId: 'recursive-merge',
    apparatus: 'recursive call stack',
    structures: ['linked-list', 'stack'],
    trace: 'A=1→2→4 and B=1→3→4 recursively link into 1→1→2→3→4→4.',
    motion:
      'The first frame chooses B’s 1 on a tie, and deeper frames resolve the remaining heads before links unwind.',
    paradox:
      'The output is assembled from recursive returns while the next comparison waits on a call stack.',
    question: 'Which head may become the current result before the recursive remainder is known?',
    invariant:
      'Return the smaller current head and set its Next to the recursive merge of the remaining lists.',
    code: 'if a == nil { return b }; if b == nil { return a }; if a.Val < b.Val { a.Next = merge(a.Next,b); return a }; b.Next = merge(a,b.Next); return b',
    wrongMove: 'Recurse without connecting the chosen head to the returned tail.',
    wrongResult: 'The output chain breaks after that head.',
    cost: 'O(n+m) time · O(n+m) space',
  },
  {
    id: 'prep-strings-is-palindrome',
    approachId: 'normalize-and-reverse',
    apparatus: 'normalized array',
    structures: ['string', 'array'],
    trace: '“Ab_a!” normalizes to “aba”; its reversed materialized array also reads “aba”.',
    motion: 'Punctuation falls away and two letter trays align cell for cell.',
    paradox:
      'The original ends do not visibly match, yet the materialized normalized copy equals its reverse.',
    question: 'What changes must happen before comparing a string with its reversed copy?',
    invariant:
      'Keep only alphanumeric characters, lowercase them, then compare the normalized sequence with its reverse.',
    code: 'clean := normalize(s); return clean == reverse(clean)',
    wrongMove: 'Reverse the raw string before removing punctuation.',
    wrongResult: 'Ignored characters can make a valid normalized palindrome look unequal.',
    cost: 'O(n) time · O(n) space',
  },
  {
    id: 'prep-arrays-remove-duplicates-in-place',
    approachId: 'seen-set-compaction',
    apparatus: 'seen set',
    structures: ['array', 'set'],
    trace: '[1,1,2,2,3] tests each tile against a set and writes the unique prefix [1,2,3].',
    motion: 'The second 2 meets an occupied set peg and the write hand leaves its slot unused.',
    paradox:
      'Some input tiles are skipped, yet the ordered unique prefix remains packed in the same array.',
    question: 'How does the write hand know whether the current value belongs in the prefix?',
    invariant:
      'For each read value absent from the set, add it to the set and write it at the next prefix slot.',
    code: 'if !seen[nums[read]] { seen[nums[read]] = true; nums[write] = nums[read]; write++ }',
    wrongMove: 'Advance write after every read.',
    wrongResult: 'Duplicate values remain inside the reported prefix.',
    cost: 'O(n) time · O(n) space',
  },
  {
    id: 'prep-arrays-find-duplicate-number',
    approachId: 'hash-set-lookup',
    apparatus: 'seen values',
    structures: ['array', 'set'],
    trace: '[1,3,4,2,2] fills the seen set with 1,3,4,2; the last 2 hits an occupied peg.',
    motion: 'The fifth tile 2 presses the already latched value-2 hook.',
    paradox:
      'No cycle needs to be walked, yet the same duplicate 2 is exposed by the occupied set slot.',
    question: 'Which observation proves the next value is a duplicate?',
    invariant: 'Scan values and return the first value already stored in the set.',
    code: 'for _, value := range nums { if seen[value] { return value }; seen[value] = true }',
    wrongMove: 'Insert first and then check membership.',
    wrongResult: 'The first value would appear duplicated immediately.',
    cost: 'O(n) time · O(n) space',
  },
  {
    id: 'prep-arrays-trap-rain-water',
    approachId: 'monotonic-stack-basins',
    apparatus: 'monotonic stack',
    structures: ['array', 'stack'],
    trace:
      'For [4,2,0,3,2,5], arrival of height 3 pops index 2 for 2 units and index 1 for 1; final water is 9.',
    motion: 'Index 3 closes two basins as the stack pops their lower floors.',
    paradox:
      'Water above a low bar is counted only when the new right wall closes a basin against a stored left wall.',
    question: 'Which three heights determine the water exposed by a stack pop?',
    invariant:
      'Maintain decreasing bar indices; when a higher bar arrives, pop a floor and add bounded height times the width to the new left boundary.',
    code: 'while stack not empty && h[i] > h[stack.top] { floor := pop(); if stack empty { break }; left := stack.top; water += (min(h[left],h[i])-h[floor])*(i-left-1) }',
    wrongMove: 'Count a popped floor without a left boundary.',
    wrongResult: 'Water is invented where the basin is open.',
    cost: 'O(n) time · O(n) space',
  },
  {
    id: 'prep-strings-longest-palindromic-substring',
    approachId: 'dynamic-programming-table',
    apparatus: 'DP table',
    structures: ['string', 'matrix'],
    trace:
      'For “cbbd”, the 4×4 table marks each single letter and cell (1,2) for “bb”; best is “bb”.',
    motion: 'The two adjacent b tiles light cell (1,2) in the substring matrix.',
    paradox:
      'An even palindrome appears as a true matrix cell although there is no single middle character.',
    question:
      'What smaller substring must already be known before a longer pair can be marked true?',
    invariant:
      'A substring i..j is palindromic when its ends match and its interior is empty, one character, or already marked true.',
    code: 'dp[i][j] = s[i] == s[j] && (j-i < 2 || dp[i+1][j-1])',
    wrongMove: 'Mark matching ends true without checking a longer interior.',
    wrongResult: 'A nonpalindromic interior can be accepted.',
    cost: 'O(n²) time · O(n²) space',
  },
  {
    id: 'prep-strings-shortest-way-to-form-string',
    approachId: 'next-occurrence-table',
    apparatus: 'next occurrence table',
    structures: ['string', 'matrix'],
    trace:
      'Source “abc” and target “abcbc” use the lookup table to finish “abc”, reset, then finish “bc”: 2 passes.',
    motion:
      'The source cursor resets at the end, then the b and c columns locate the remaining target letters.',
    paradox:
      'The source is never manually rescanned for each target letter, yet the target still consumes two passes.',
    question:
      'Which precomputed fact lets a target letter jump to its next usable source position?',
    invariant:
      'Precompute the next occurrence of each alphabet symbol from every source position; follow target characters, starting a new pass only when a lookup fails.',
    code: 'next[position][char] = earliest source index >= position; if lookup fails { passes++; position = 0 }; position = next[position][char] + 1',
    wrongMove: 'Reset without consuming a source pass.',
    wrongResult: 'The count is too small when target needs another copy of the source.',
    cost: 'O(|source|·Σ+|target|) time · O(|source|·Σ) space',
  },
  {
    id: 'prep-linked-lists-detect-loop',
    approachId: 'visited-node-set',
    apparatus: 'visited node set',
    structures: ['linked-list', 'set'],
    trace:
      'In 1→2→3→4→5↺2, the set holds identities 1–5 before the link from 5 reaches node 2 again.',
    motion: 'The returning pointer touches the occupied identity peg for node 2.',
    paradox: 'The loop entrance appears on the first repeated node without a fast/slow collision.',
    question: 'Why is the first node seen twice the entrance of the cycle?',
    invariant:
      'Walk one link at a time, inserting node identities; return the first node already in the set.',
    code: 'for n := head; n != nil; n = n.Next { if seen[n] { return n }; seen[n] = true }',
    wrongMove: 'Return the last new node before repetition.',
    wrongResult: 'The answer would be node 5 instead of entrance node 2.',
    cost: 'O(n) time · O(n) space',
  },
];
