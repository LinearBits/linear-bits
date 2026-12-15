import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical streams-and-IO memory records.
 *
 * The streams topic has no memory palace behind it: its catalog items are Go
 * design exercises whose briefs generate templated prose ("During <Pattern>,
 * preserve this rule…"), which would give the Scene Book a memorable picture
 * wrapped around unmemorable text. So the records below are authored by hand
 * and are the canonical source for the topic.
 *
 * One idea binds all twelve: the input is bigger than the memory allowed to
 * hold it. Every record therefore says what stays bounded — one line, one
 * token, k crates, h frames — while the tape runs past exactly once.
 *
 * Ids are the catalog item ids; `studioItemId` carries the plugin id that
 * "Open problem" resolves when it differs.
 */
const STREAM_SCENE_PROBLEMS = [
  {
    id: 'file-line-iterator-core',
    family: 'one-pass-reader',
    title: 'File line iterator',
    invariant:
      'Every byte of the file crosses the scanner buffer exactly once and at most one unread line is parked — the one hasNext() already scanned — so the file is never rewound and never held whole.',
    steps: [
      'Wrap the file in a bufio.Scanner so the buffer, not the caller, decides how many read syscalls a line costs.',
      'Let hasNext() do the reading: it calls Scan(), parks the line it found, and caches the verdict so two hasNext() calls consume one line, not two.',
      'next() hands over the parked line and clears the park, so a next() called without a preceding hasNext() has to run Scan() itself.',
    ],
    mnemonic: 'hasNext does the reading; next only hands it over.',
    pitfall:
      'Calling Scan() inside next() as well as hasNext() — on "alpha\\nbeta\\ngamma" the loop `for it.hasNext() { print(it.next()) }` prints beta and then an empty string, because hasNext ate alpha and gamma and next got what was left.',
    edgeCases: [
      'A file whose last line has no trailing newline still yields it: "hello\\nworld" is 2 lines, because Scan() returns true once more on the unterminated tail.',
      'A trailing newline does not add a phantom line: "alpha\\nbeta\\n" is still 2 lines, since Scan() returns false on the empty remainder.',
      'An empty file yields 0 lines — the first hasNext() is false, and next() must error rather than return "" that reads like a blank line.',
      'A line past the 64 KB default stops the scan: Scan() returns false and Err() is bufio.ErrTooLong, so success and failure look identical unless Err() is checked.',
    ],
    timeComplexity:
      'O(file size) over the whole iteration; each hasNext()/next() pair costs O(length of that line)',
    spaceComplexity: 'O(longest line) for the buffer, O(1) beyond it',
    studioItemId: 'prep-streams-io-file-line-iterator',
  },
  {
    id: 'prep-streams-io-count-words-in-file',
    family: 'one-pass-reader',
    title: 'Count words in file',
    invariant:
      'The counter equals the number of maximal non-whitespace runs consumed so far, so a run of blanks, tabs or newlines between two words never moves it — only the crossing from whitespace into a run does.',
    steps: [
      'Call scanner.Split(bufio.ScanWords) so the split function, not the line, decides what a token is.',
      'Increment once per Scan() that returns true and never look at the token itself — the text is thrown away as soon as it is counted.',
      'Check scanner.Err() after the loop, because a false Scan() means either end-of-file or a token that overflowed the buffer.',
    ],
    mnemonic: 'One Scan, one word; the blanks between are free.',
    pitfall:
      'Counting with len(strings.Split(text, " ")) — "hello  world" splits into three fields with an empty one in the middle and answers 3 instead of 2, and "one\\ttwo" has no space at all so it answers 1 instead of 2.',
    edgeCases: [
      'An empty file, or one holding only spaces and newlines, yields no tokens at all and answers 0 rather than 1.',
      'Leading and trailing whitespace is skipped before the first token and after the last, so "  hello world  " still answers 2.',
      'Only whitespace splits: "hello,world" is one token and answers 1, while "don’t stop" is two.',
      'A single token past the 64 KB buffer ends the scan early with Err() set to bufio.ErrTooLong, so an unchecked loop reports a short count as if it were the truth.',
    ],
    timeComplexity: 'O(file size) — every byte is classified once',
    spaceComplexity: 'O(longest token) for the buffer, O(1) for the counter',
  },
  {
    id: 'prep-streams-io-add-spaces-around-parentheses-in',
    family: 'one-pass-reader',
    title: 'Add Spaces Around Parentheses in a String',
    invariant:
      'The builder only ever appends, and it appends a space only when the byte it last wrote was not already a space, so no gap in the output is ever wider than one character.',
    steps: [
      'Walk s once: a "(" or ")" gets a space before it and one after it, an input space becomes a single space, and any other character is copied as is.',
      'Keep prevSpace — true at the start and after every space or paren written — and write a space in front only while it is false; that guard collapses runs.',
      'Trim the end: a paren or space at the end of s leaves one trailing space, while prevSpace starting true already kept the front clean.',
    ],
    mnemonic: 'Pad both sides, never twice, then trim the ends.',
    pitfall:
      'Padding unconditionally and never collapsing, as a bare strings.ReplaceAll(s, "(", " ( ") does — touching parens each contribute their own space, so "(())" comes out "(  (  )  )" with doubled gaps instead of "( ( ) )".',
    edgeCases: [
      'Touching parens are the whole point of the guard: "()" answers "( )" with one space between them, not two.',
      'A paren at the end leaves a trailing space: the builder holds "( a ( b ) c ) " for "(a(b)c)", and TrimSpace turns it into "( a ( b ) c )".',
      'Spaces the input already carried collapse by the same rule: "a ( b" stays "a ( b" rather than growing to "a  (  b".',
      'The empty string answers the empty string — the trim must not index a builder that holds no bytes.',
    ],
    timeComplexity: 'O(n) — one pass, each character appended at most three bytes',
    spaceComplexity: 'O(n) for the output builder, O(1) of state beyond it',
  },
  {
    id: 'prep-streams-io-reverse-content-of-file-in-place',
    family: 'one-pass-reader',
    title: 'Reverse content of file in place',
    invariant:
      'Each swap finalizes two bytes at once, so after k swaps the outer k bytes at each end are in their final places and the untouched middle is 2k bytes shorter — the length never changes.',
    steps: [
      'Read the whole file into one byte slice; "in place" means the same path, not the same memory.',
      'Run one index from 0 and one from n−1, swapping and stepping inward while left < right.',
      'Write the slice back with os.WriteFile(path, data, 0644): it truncates and rewrites the same file (the mode only applies if the file must be created), and a crash mid-write can still leave it partial — writing a temp file and renaming it is the atomic variant.',
    ],
    mnemonic: 'Both ends inward; the middle byte never moves.',
    pitfall:
      'Looping i over the whole length instead of stopping at n/2 — "abcd" is swapped into "dcba" by the first half of the loop and swapped straight back into "abcd" by the second, so the file comes out unchanged.',
    edgeCases: [
      'Odd length leaves the center alone: "hello" answers "olleh" with the middle "l" never swapped with anything.',
      'An empty file answers empty — the two indices start already crossed, so the loop body never runs.',
      'Multi-byte UTF-8 breaks under a byte reverse: the two bytes of "é" come back in the wrong order as an invalid rune, so text needs a rune-wise reverse.',
      'A trailing newline is just another byte: "abcd\\n" reverses to "\\ndcba", which now opens with a blank line.',
    ],
    timeComplexity: 'O(file size) — n/2 swaps plus one read and one write',
    spaceComplexity: 'O(file size), because the whole content is held to reverse it',
  },
  {
    id: 'prep-streams-io-binary-tree-in-order-iterator',
    family: 'paused-walk',
    title: 'Binary tree in-order iterator',
    invariant:
      'The stack holds the next node to emit plus exactly those of its ancestors not yet emitted, deepest on top, so the top is always the next value in order and nothing beneath it can come sooner.',
    steps: [
      'In the constructor push the whole left spine from the root — root, root.left, its left — down to nil.',
      'next() pops that top node and, before returning it, pushes the left spine of the popped node’s right child.',
      'hasNext() is simply "the stack is non-empty" — no lookahead node, no extra walking, no materialized list.',
    ],
    mnemonic: 'Stack the left spine; pop, then dive right.',
    pitfall:
      'Pushing the right child itself instead of its left spine — on the tree [4,2,6,1,3,5,7] the walk emits 1, 2, 3, 4, then 6 and 7, and loses 5 entirely, because 6 was stacked without descending into it.',
    edgeCases: [
      'A tree that is one long right chain never stacks more than one node, so the stack stays O(1) even though h = n.',
      'A tree that is one long left chain pushes all n nodes in the constructor, so the stack really is O(h) = O(n), and every next() after that is O(1).',
      'next() on an exhausted iterator must error rather than return a zero value; hasNext() is the only legal guard.',
      'Each node is pushed once and popped once across the whole traversal, so n calls cost O(n) even though a single call can push h nodes.',
    ],
    timeComplexity: 'O(1) amortized per next(), O(n) for the full traversal',
    spaceComplexity: 'O(h) for the stack — the height, not the node count',
  },
  {
    id: 'prep-streams-io-check-palindrome-in-stream',
    family: 'paused-walk',
    title: 'Check palindrome in stream',
    invariant:
      'The verdict depends only on pairs (i, n−1−i), and n is unknown until the stream ends, so no arriving letter can be judged at the moment it arrives — it can only be stored.',
    steps: [
      'letter(c) appends to the buffer and compares nothing, because the mirror partner of c has not necessarily been seen yet.',
      'isPalindrome(), called once the stream has ended, runs one index from each end, comparing and stepping inward while left < right.',
      'Return false at the first mismatched pair, true once the two indices meet or cross.',
    ],
    mnemonic: 'Buffer now, mirror later; the crossing is the yes.',
    pitfall:
      'Rejecting as soon as the letters so far are not a palindrome — on "abccba" the prefix "ab" already fails, so a stream that reads the same both ways is turned down at its second letter.',
    edgeCases: [
      'Odd length is fine: "aba" answers true, and the middle b is never compared to anything.',
      'A single letter and the empty stream both answer true, because the indices start equal or already crossed.',
      '"abc" answers false on the very first pair, a against c, without ever comparing the middle b.',
      'Case and punctuation are not normalized unless the statement says so — "Aba" answers false, because "A" and "a" are different bytes.',
    ],
    timeComplexity: 'O(1) amortized per letter(), O(n) for the one isPalindrome() sweep',
    spaceComplexity: 'O(n) — the whole stream is buffered, which is the price of not knowing n',
  },
  {
    id: 'prep-streams-io-rate-limiter-iterator',
    family: 'paused-walk',
    title: 'Rate limiter iterator',
    invariant:
      'The token count never exceeds burst, grows only by elapsed × rate at each refill, and drops by exactly one per released item, so over any t seconds at most burst + rate × t items can leave, however long the iterator idled.',
    steps: [
      'On each request refill first: tokens = min(burst, tokens + elapsed × rate), then reset the stored clock.',
      'If tokens is still below one, keep waiting: the reference sleeps 10 ms and refills again (the calculated-wait alternative sleeps exactly (1 − tokens) / rate).',
      'Spend one token and release the item — the spend, not the refill, is what paces the stream.',
    ],
    mnemonic: 'Refill by the clock, spend by the item, cap at burst.',
    pitfall:
      'Dropping the min() cap — with burst=2 and rate=1, a caller that spends the burst, idles ten seconds and then asks five times gets all five at once, because the bucket banked 10 tokens instead of 2.',
    edgeCases: [
      'With burst=2 and rate=1, five back-to-back calls return at about 0 s, 0 s, 1 s, 2 s and 3 s: the banked burst leaves at once, then one item per second.',
      'An hour of idling still leaves exactly burst tokens — min() clamps the accumulation, so idling never buys a backlog.',
      'burst=1 with rate=2 refills a token every 0.5 s, so items offered every 0.25 s still leave at 0 s, 0.5 s and 1 s — the bucket, not the producer, sets the spacing.',
      'rate=0 never refills: once the burst is spent the reference next() waits forever, while the calculated-wait alternative gives up and reports no value.',
    ],
    timeComplexity:
      'O(1) per item outside the wait; while a token accrues, the reference wakes every 10 ms to refill',
    spaceComplexity: 'O(1) — a token count and one timestamp',
  },
  {
    id: 'prep-streams-io-find-kth-largest-in-stream',
    family: 'bounded-memory',
    title: 'Find Kth largest in stream',
    invariant:
      'The min-heap holds the k largest values seen so far (all of them while fewer than k have arrived), so its root is the kth largest; an evicted value was already beaten by k others and can never be the answer again.',
    steps: [
      'Push every arriving value into a min-heap without testing it first — the heap decides, not an if.',
      'If the heap now holds k+1 values, pop the minimum: that value is the (k+1)th largest and is dead forever.',
      'Return heap[0] after every add — the problem guarantees at least k values exist by then, so the root is always a real kth largest.',
    ],
    mnemonic: 'Keep k, drop the smallest; the root is the answer.',
    pitfall:
      'Skipping any value not above the root before the heap is full — with k=3 and init [4,5], add(2) must be filed; skipping it leaves the root at 4, but the third largest of 4, 5 and 2 is 2.',
    edgeCases: [
      'k=1 turns the heap into a single slot holding the running maximum, since the pop after each push keeps only the larger.',
      'Duplicates are separate values: with k=2 the stream 5, 5, 5 answers 5 rather than complaining about distinctness.',
      'An init list longer than k is trimmed first: k=2 with init [5,6,7] keeps 6 and 7, so add(1) returns 6 and add(8) returns 7.',
      'Arrival order is irrelevant: k=2 over 3, 1, 4, 1, 5 answers 4, exactly as it would over the sorted 1, 1, 3, 4, 5.',
    ],
    timeComplexity: 'O(log k) per add, O(n log k) over a stream of n values',
    spaceComplexity: 'O(k) — bounded by the question, not by the stream',
  },
  {
    id: 'prep-streams-io-find-median-in-stream',
    family: 'bounded-memory',
    title: 'Find median in stream',
    invariant:
      'Every value in the low max-heap is ≤ every value in the high min-heap and the two sizes differ by at most one, so the median is always readable from the two roots without touching anything beneath them.',
    steps: [
      'Push the new value into the low max-heap, then immediately move low’s top into the high min-heap — that hop is what enforces the order between the halves.',
      'If high is now the larger heap, pop its top — a real pop that sifts the moved last element down — and push it into low, so the extra element on odd counts always sits in low.',
      'Read the median: low’s root on an odd count, the average of the two roots on an even one.',
    ],
    mnemonic: 'Push low, hand the top across, even up; read the two crowns.',
    pitfall:
      'Pushing straight into whichever heap is smaller — feeding 1, 2, 3, 4, 5 that way leaves low holding 1, 3, 5 and high holding 2, 4, so the median reads low’s root 5 when the true median is 3.',
    edgeCases: [
      'One element: low holds it, high is empty, and the odd branch returns it — the two-root average must not run.',
      'Even counts average the two roots: 5, 15, 1, 3 sorts to 1, 3, 5, 15 and answers (3+5)/2 = 4, while 1, 2 answers 1.5 — so the return type has to be fractional.',
      'Duplicates split freely across the halves: 2, 2, 2, 2 answers 2 wherever each copy landed.',
      'Summing two large roots in a 32-bit int overflows, and integer halving drops the .5; widen before adding, as the Java reference’s (long) cast does, then divide by 2.0.',
    ],
    timeComplexity: 'O(log n) per add, O(1) per median read',
    spaceComplexity: 'O(n) — the median genuinely needs every value seen so far',
  },
  {
    id: 'prep-streams-io-merge-k-sorted-streams-in-one',
    family: 'bounded-memory',
    title: 'Merge K sorted streams in one',
    invariant:
      'The heap holds one item per still-live stream — that stream’s smallest unconsumed item — so its root is the global minimum of everything not yet emitted, no matter how long the streams run.',
    steps: [
      'Seed the heap with the first item of each non-empty stream, each tagged with the stream it came from.',
      'Pop the root, append it to the output, and push the next item from that same tagged stream.',
      'Stop when the heap empties; a stream that runs out simply never refills its slot again.',
    ],
    mnemonic: 'One head per tap; pop, then refill the lane you drained.',
    pitfall:
      'Popping the root without pushing that stream’s successor — merging [1,4,7], [2,5,8] and [3,6,9] then emits 1, 2, 3 and stops, because the heap drains to empty after exactly k pops.',
    edgeCases: [
      'An empty stream must not be seeded at all: reading its head s[0] panics before the merge starts, so [[-2,0,5],[],[0,0,3],[7]] needs the emptiness check.',
      'Uneven lengths are fine: [1,10] with [2,3,4] answers [1,2,3,4,10] — 10 waits in the heap while the other stream drains, and each stream stops refilling once it runs out.',
      'Equal values across streams are all emitted; the tie order is arbitrary unless the heap also compares the stream index.',
      'k=1 degenerates to copying one stream, and the heap never holds more than a single item.',
    ],
    timeComplexity: 'O(total × log k) — one push and one pop per item, over a heap of size k',
    spaceComplexity:
      'O(k) for the heap, independent of how long the streams are, plus the O(total) merged list that is returned',
  },
  {
    id: 'prep-streams-io-clean-directories-recursively',
    family: 'tree-walk',
    title: 'Clean directories recursively',
    invariant:
      'A directory is judged only after every one of its children has been judged and possibly removed, so "has no entries left" is always read off the state on the way out, never the state on the way in.',
    steps: [
      'List this directory’s entries, then recurse into each subdirectory before deciding anything about this one.',
      'Once the children return, re-check: if no files and no surviving subdirectories remain, remove this directory.',
      'Pass any error straight up — a failed ReadDir or Remove stops the walk — so what is left on disk is the whole answer.',
    ],
    mnemonic: 'Children first; emptiness is a fact you learn on the way out.',
    pitfall:
      'Testing emptiness on the way in — in the chain root/a/b with b empty, the pre-order check sees that a still contains b and spares it, so only b is removed and the now-empty a is left behind, although both were due.',
    edgeCases: [
      'The root follows the same rule: a root whose only entry is an empty child loses that child and is then removed itself, leaving nothing to list.',
      'A directory holding a single file survives: root with x.txt and one empty child loses only that child and keeps root/x.txt.',
      'Hidden entries are still entries: a directory containing only .DS_Store is not empty, so a listing that skips dotfiles calls Remove on a non-empty directory and the walk fails.',
      'Symlinked directories must not be followed; a link pointing at an ancestor sends the recursion round a cycle until the stack dies.',
    ],
    timeComplexity:
      'O(entries log entries) — each directory is read twice (before and after its children), os.ReadDir returns every listing sorted, and each directory is removed at most once',
    spaceComplexity:
      'O(entries) in the worst case — O(depth) call frames, each keeping its whole directory listing alive while its subdirectories are cleaned, so a pathological chain wants an explicit stack and one huge directory costs its full listing',
  },
  {
    id: 'prep-streams-io-find-files-size-larger-than-5m',
    family: 'tree-walk',
    title: 'Find files size larger than 5M',
    invariant:
      'Every entry is visited exactly once and directories are never weighed, so matches always holds the paths — only the paths, never the bytes — of the walked files strictly larger than 5 MiB.',
    steps: [
      'Walk with filepath.Walk and check the err argument before touching info — the reference returns it, which stops the walk and hands the error to the caller.',
      'Return nil for a directory without weighing it: that declines only the directory itself, and Walk still descends into it (filepath.SkipDir would drop the whole subtree).',
      'Keep a file when Size() > 5*1024*1024 with a strict >, append only its path, and sort.Strings the matches once the walk returns.',
    ],
    mnemonic: 'Walk everything, weigh only files, keep only paths, sort them last.',
    pitfall:
      'Writing the threshold as 5_000_000 instead of 5*1024*1024 — a 5 200 000-byte log is 4.96 MiB, so the decimal test reports it as a match while the real 5 MiB rule, 5 242 880 bytes, excludes it.',
    edgeCases: [
      'A file of exactly 5*1024*1024 bytes is not larger than 5 MiB: strict > excludes it, while >= would add one phantom match.',
      'Directories carry a size of their own — root reports 0 here, but a directory whose listing has grown past 5 MiB is reported as a match unless isDir skips it first.',
      'A tree with nothing over the threshold answers 0 matches and an empty slice — the caller must not have to tell empty from nil.',
      'A symlink reports the size of the link, not the target, and following it can also count one large file twice under two paths.',
    ],
    timeComplexity:
      'O(entries log entries) — one lstat per entry, plus the name sorts: Walk sorts each directory listing, and the matches are sorted once at the end',
    spaceComplexity:
      'O(entries) — the kept paths plus the sorted name list Walk holds for each directory on the current path (one flat directory holds them all); file contents are never read',
  },
] as const satisfies readonly SceneProblem[];

type StreamSceneProblemId = (typeof STREAM_SCENE_PROBLEMS)[number]['id'];

const BY_ID = new Map<string, SceneProblem>(
  STREAM_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

/**
 * The catalog also reaches the line iterator by its plugin id, so both spellings
 * resolve to the one record rather than to a second copy of the same invariant.
 */
const ID_ALIASES: Readonly<Record<string, StreamSceneProblemId>> = {
  'prep-streams-io-file-line-iterator': 'file-line-iterator-core',
};

export function requireStreamProblem(id: string): SceneProblem {
  const problem = BY_ID.get(ID_ALIASES[id] ?? id);
  if (!problem) throw new Error(`Scene Book stream problem is missing: ${id}`);
  return problem;
}
