import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical strings memory records — part A: the counter vault and the window
 * train.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs, stacks & queues and
 * matrices are authored directly in Scene Book shape (`sceneGraphProblems.ts`,
 * `sceneStackQueueProblems.ts`, `sceneMatrixProblems.ts`). Strings had neither:
 * the only text in the app was whatever `buildDataStructureMemoryHub.ts`
 * synthesized from `problemBriefs.ts`, and a generated invariant ("During
 * <Pattern>, preserve this rule: …") names the pattern instead of stating what
 * is true every time the loop comes round. These records are hand-authored and
 * are the canonical source — the memory hub, the Scene Book, and any future
 * `memorize-string` palace should read from here rather than restate an
 * invariant, because two copies of an invariant is one copy too many.
 *
 * Ids are catalog item ids, and every id in this file is also its plugin id, so
 * no record needs a `studioItemId`.
 *
 * Families keep the card manifest's ids. `string-counter-vault` is the family
 * whose answer is decided by a tally or a signature computed over whole words —
 * the loop never has to be contiguous. `string-window-train` is the family
 * whose answer is a contiguous run, so the state is a window with a left edge
 * that must be moved deliberately. Problems that share a mechanism still differ
 * in the detail that separates them: grouping anagrams keys on the letter
 * census and ignores order, while grouping shifted strings keys on the gaps
 * between letters and ignores the letters themselves.
 */
const STRING_SCENE_PROBLEMS_A = [
  {
    id: 'prep-strings-count-words-obtained-after-adding-a-letter',
    family: 'string-counter-vault',
    title: 'Count Words Obtained After Adding a Letter',
    invariant:
      'A word’s 26-bit mask is the set of letters it holds, and since every word has distinct letters the mask is a faithful identity — so a target is reachable exactly when clearing one of its set bits leaves a mask that is in the start set.',
    steps: [
      'Build a set of masks, one per start word, with bit c set when letter c appears.',
      'For each target word form its mask, then clear each set bit in turn and look the reduced mask up.',
      'Count the target on the first hit and stop testing it; count nothing when no reduced mask is present.',
    ],
    mnemonic: 'Exactly one letter added means exactly one bit dropped — then look it up.',
    pitfall:
      'Testing the target’s own unreduced mask against the start set — that accepts targets needing no new letter at all, so "act" against the start word "act" is wrongly counted.',
    edgeCases: [
      'Exactly one letter is added, so a start word never yields a target of its own length ("act" cannot make "cat").',
      'Rearranging is free on both sides, which is why the key is a mask and not a string.',
      'A one-letter target reduces to the empty mask, which only an empty start word can match.',
      'A target reachable from several start words still counts once, so break on the first hit.',
    ],
    timeComplexity: 'O(total characters + 26 × number of target words)',
    spaceComplexity: 'O(number of start words)',
  },
  {
    id: 'prep-strings-custom-sort-string',
    family: 'string-counter-vault',
    title: 'Custom Sort String',
    invariant:
      'The output is grown strictly along order: when order[j] is emitted, every character of order[0..j − 1] present in s has already been written and no unlisted character has been written yet.',
    steps: [
      'Count every character of s into a tally.',
      'Walk order and append each of its characters count[c] times, zeroing that count as you go.',
      'Append whatever counts remain — the characters order never mentions — in any arrangement.',
    ],
    mnemonic: 'Order dictates the front; the leftovers ride at the back.',
    pitfall:
      'Marking the letters of order as seen and emitting each once, instead of count[c] times, drops the repeats: order = "cba", s = "aabbcd" comes back as "cbad", four letters instead of six.',
    edgeCases: [
      'Characters of s that order never mentions must still appear in the answer; they may sit anywhere, and appending them last is simply the easiest place.',
      'Characters of order missing from s contribute nothing, so a count of 0 must be tolerated, not indexed blindly.',
      'Duplicates in s all have to be emitted, which is why this counts rather than marks seen.',
      'Letters order never mentions are unconstrained, so "dcba" is as correct as "cbad" for order = "cba", s = "abcd"; only the letters order names must keep its precedence.',
    ],
    timeComplexity: 'O(|s| + |order|)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-find-all-subset-words',
    family: 'string-counter-vault',
    title: 'Find all subset words',
    invariant:
      'A word qualifies exactly when its own letter count never exceeds text’s count for that letter, and text’s tally is never spent — so every word is judged against the full pile.',
    steps: [
      'Tally text once into a count table.',
      'For each word, tally the word and fail the moment wordCount[c] exceeds textCount[c].',
      'Collect every word that survives its own comparison.',
    ],
    mnemonic: 'Each word borrows from the same pile and puts it straight back.',
    pitfall:
      'Decrementing the shared text tally as words are accepted — the words then compete for letters, so once "code" and "base" have consumed theirs, "cab", "ace" and "bad" fail against a text that plainly contains them.',
    edgeCases: [
      'Multiplicity is the whole test: "aab" needs two a’s, so a set-of-letters check wrongly accepts it against "ab".',
      'The empty word fits inside any text.',
      'A word longer than text can be rejected on length before any counting.',
      'Duplicate words are judged separately against the same pile, so ["ab", "ab"] against text "ab" returns both.',
    ],
    timeComplexity: 'O(|text| + total length of all words)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-find-first-unique-character',
    family: 'string-counter-vault',
    title: 'Find first unique character',
    invariant:
      'After the counting pass, count[c] is c’s total across the whole string, so the answer is the first index of the original string — not of the table — whose character counts exactly 1.',
    steps: [
      'Pass one: tally every character of s.',
      'Pass two: walk s by index and return the first i with count[s[i]] === 1.',
      'Return −1 when that second pass ends without a hit.',
    ],
    mnemonic: 'Count everything first, then read the string left to right — never the table.',
    pitfall:
      'Scanning the 26-slot table alphabetically instead of rescanning s — that returns the alphabetically first unique letter, so "cba" answers index 2 instead of 0, and it hands back a character where the question wants an index.',
    edgeCases: [
      'No unique character ("aabb") must return the agreed sentinel −1, not 0 and not null.',
      'The empty string returns −1 through the same path, with no special case.',
      'A one-character string always answers 0.',
      'A letter that repeats only later still disqualifies itself: in "loveleetcode" both l and o recur further on, so the answer is 2, the v.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-group-anagrams',
    family: 'string-counter-vault',
    title: 'Group anagrams',
    invariant:
      'Two words share a bucket exactly when their 26-length letter censuses are identical, and reordering a word never changes its census — so the key is invariant under the very operation the question is about.',
    steps: [
      'For each word count its letters into a 26-slot array and turn the whole array into the key — one byte per slot, or the counts joined with a separator.',
      'Push the word onto map[key], creating the list on first sight.',
      'Return the map’s values as the groups.',
    ],
    mnemonic: 'Key on the letter census; rearranging a word cannot change the census.',
    pitfall:
      'Joining the counts without a separator — [11, 1, 0, …] and [1, 11, 0, …] both flatten to "1110…", so a word with eleven a’s and one b buckets with its mirror image.',
    edgeCases: [
      'The empty string is its own group, keyed by an all-zero census.',
      'Group order and within-group order are unspecified; asserting one is a test bug, not a solution bug.',
      'A single input word yields one group of one, not an empty result.',
      'The 26-slot key assumes lowercase ASCII; mixed case or Unicode wants a sorted-string or hash-map key instead.',
    ],
    timeComplexity: 'O(total characters)',
    spaceComplexity: 'O(total characters)',
  },
  {
    id: 'prep-strings-group-shifted-strings',
    family: 'string-counter-vault',
    title: 'Group Shifted Strings',
    invariant:
      'The key is the sequence of gaps between consecutive characters taken modulo 26, and shifting a whole word moves every character by the same amount, so every gap survives untouched.',
    steps: [
      'For each word compute (word[i] − word[i − 1] + 26) % 26 for every i ≥ 1 and join those numbers into a key.',
      'Append the word to map[key].',
      'Return the map’s values as the groups.',
    ],
    mnemonic: 'Not the letters — the gaps between them, and gaps wrap around at z.',
    pitfall:
      'Dropping the +26 before a Go or Java % (which keeps the sign), or the modulo entirely — "az" has gap 25 and "ba" has gap −1, yet "ba" is "az" shifted by one, so the pair splits into two groups instead of one.',
    edgeCases: [
      'Every one-character word has an empty gap sequence, so "a" and "z" land in the same group.',
      'Words of different lengths can never collide, because their gap sequences have different lengths.',
      'Wrap-around is the point of the modulo: "za" and "ab" are the same shift class.',
      'Contrast with grouping anagrams: there the key is the letter census and order is irrelevant; here order is everything and the actual letters are irrelevant.',
    ],
    timeComplexity: 'O(total characters)',
    spaceComplexity: 'O(total characters)',
  },
  {
    id: 'prep-strings-is-anagram',
    family: 'string-counter-vault',
    title: 'Is anagram',
    invariant:
      'After index i, every counter holds that letter’s occurrences in s[0..i] minus its occurrences in t[0..i], so s and t are anagrams exactly when all counters are back at 0 when the scan ends.',
    steps: [
      'Reject immediately when the lengths differ — only equal lengths can cancel.',
      'In one pass over the shared index range, increment count[s[i]] and decrement count[t[i]].',
      'Return true only when every counter is 0.',
    ],
    mnemonic: 'One tally, two signs: s adds, t subtracts, and zero means anagram.',
    pitfall:
      'Skipping the length check while walking only the indices of s — "aab" then passes against "aabb": every counter cancels to 0 because t’s extra b is never even read.',
    edgeCases: [
      'Two empty strings are anagrams: the loop never runs and every counter is already 0.',
      'Equal length is necessary but not sufficient — "rat" and "car" match on length and not on tally.',
      'The alphabet fixes the table: 26 slots only works for lowercase ASCII, and Unicode needs a hash map.',
      'This is about multiplicity, not membership: "aab" and "abb" use the same letter set and are not anagrams.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-is-isomorphic',
    family: 'string-counter-vault',
    title: 'Is isomorphic',
    invariant:
      'The two maps always agree — map1[a] = b holds exactly when map2[b] = a — so the pairing built so far is a bijection between the letters of s seen and the letters of t seen.',
    steps: [
      'Reject unequal lengths, then walk both strings in step with a = s[i] and b = t[i].',
      'If a is already mapped its image must be b, and if b is already mapped backwards its source must be a; otherwise return false.',
      'Otherwise record both directions and continue — surviving the walk means true.',
    ],
    mnemonic: 'Two maps, one handshake: every letter needs a partner and no partner is shared.',
    pitfall:
      'Keeping only the s → t map — "ab" against "aa" never contradicts it (a → a, b → a), so a one-map version answers true for a mapping that is not invertible.',
    edgeCases: [
      'A letter may map to itself, so "egg" and "egg" are isomorphic.',
      'Unequal lengths must be rejected before the walk, not discovered by indexing off the end.',
      'The two-way check makes the relation symmetric: isomorphic(s, t) equals isomorphic(t, s).',
      'Two empty strings are isomorphic under the empty mapping.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-number-of-matching-subsequences',
    family: 'string-counter-vault',
    title: 'Number of Matching Subsequences',
    invariant:
      'Every word parked in bucket c has already matched a prefix of itself inside the part of s consumed so far, and is waiting for c as its next character.',
    steps: [
      'Bucket each word under its first character, carrying a progress index of 0.',
      'Sweep s once; at character c, detach the whole bucket for c and empty it, then advance each waiting word by one.',
      'Count a word when its index reaches its length; otherwise re-bucket it under its new next character.',
    ],
    mnemonic: 'Words queue on the letter they are waiting for, and one sweep of s calls them up.',
    pitfall:
      'Re-bucketing into the bucket currently being iterated — detach and clear it first, or a word whose next character repeats the current one is advanced twice by a single character of s.',
    edgeCases: [
      'Subsequence, not substring: the matched characters need not be adjacent in s.',
      'Duplicate words each count, so any deduplication must carry the multiplicity back into the total.',
      'A word longer than s can never match, and the sweep discovers that with no special case.',
      'Words are non-empty by contract: the reference files each word under w[0], so an empty word would need its own count before the sweep.',
    ],
    timeComplexity: 'O(|s| + total length of all words)',
    spaceComplexity: 'O(total length of all words)',
  },
  {
    id: 'prep-strings-ransom-note',
    family: 'string-counter-vault',
    title: 'Ransom Note',
    invariant:
      'The tally holds exactly the magazine letters not yet spent, so a note character can be placed only while its count is above 0, and placing it spends one copy.',
    steps: [
      'Tally every letter of the magazine.',
      'Walk the note and return false the moment the current letter’s count is 0.',
      'Otherwise decrement that count and continue; reaching the end of the note means true.',
    ],
    mnemonic: 'Letters are spent, not merely seen — decrement on every cut-out.',
    pitfall:
      'Testing membership instead of decrementing — a magazine holding one "a" then satisfies the note "aa", because the letter is present on both lookups.',
    edgeCases: [
      'An empty note is always satisfiable, whatever the magazine holds.',
      'A note longer than the magazine must fail, though the spend loop already catches it without a length check.',
      'Counting the note and comparing the two tallies is equivalent; counting only the note’s distinct letters is not.',
      'The direction is asymmetric — the magazine is counted and the note is spent, and swapping them answers a different question.',
    ],
    timeComplexity: 'O(|note| + |magazine|)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-strings-differ-by-one-character',
    family: 'string-counter-vault',
    title: 'Strings differ by one character',
    invariant:
      'While column i is swept, the set holds exactly the earlier words with position i blanked, so a hit means the current word agrees with one of them everywhere except position i.',
    steps: [
      'For each column i, start an empty set.',
      'For each word, blank position i with a sentinel "*" and return true if that pattern is already in the set.',
      'Otherwise file the pattern and continue; when every column has been swept, return false.',
    ],
    mnemonic: 'Blank one column at a time; a repeated blank is a one-character difference.',
    pitfall:
      'Filing a pattern before looking it up — every pattern then finds itself, so even a single-word input answers true.',
    edgeCases: [
      'The difference must sit at the same index: "abcd" and "abdc" differ in two positions and must answer false, so this is not an edit-distance-of-one test.',
      'Words are distinct by contract: an exact duplicate would collide in every column and answer true, although it differs in zero positions.',
      'All words share a length here; words of different lengths can never form a valid pair under this definition.',
      'A single word, or an empty list, has no pair at all and answers false.',
    ],
    timeComplexity: 'O(n × m²) for n words of length m — n × m patterns, each built in O(m)',
    spaceComplexity: 'O(n × m) — one column’s n patterns of length m at a time',
  },
  {
    id: 'prep-strings-find-anagram-substring-indices',
    family: 'string-window-train',
    title: 'Find anagram substring indices',
    invariant:
      'Once the window is full it is always exactly |p| characters wide, and its 26-slot tally equals p’s tally exactly when the window is an anagram of p.',
    steps: [
      'Tally p, then walk r across s adding s[r] to the window tally.',
      'As soon as r ≥ |p|, remove s[r − |p|] so the width stays pinned at |p|.',
      'Record the start r − |p| + 1 whenever the two tallies match.',
    ],
    mnemonic: 'Fixed width: one letter in, one letter out, then compare.',
    pitfall:
      'Adding s[r] without removing s[r − |p|] — the tally then describes the whole prefix instead of a |p|-wide window, so no window after the first can ever match: "cbaebabacd" with p = "abc" returns [0] instead of [0, 6].',
    edgeCases: [
      '|p| longer than |s| yields no indices, and the eviction must not fire while r < |p|.',
      'Matches overlap: "abab" against p = "ab" answers [0, 1, 2].',
      'When s equals p there is exactly one full window, so the answer is [0].',
      'Anagram means the same multiset, so a p with repeats ("aab") needs counts and not a seen-set.',
    ],
    timeComplexity: 'O(|s| + |p|), treating the 26-slot comparison as constant',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-find-repeated-substrings-size-k',
    family: 'string-window-train',
    title: 'Find repeated substrings of size K',
    invariant:
      'The map holds the occurrence count of every length-k substring starting at or before the current start, so the count returned by the current increment is that substring’s running total.',
    steps: [
      'Slide a length-k window across s and take the substring at each start.',
      'Increment its count in the map.',
      'Emit the substring exactly when its count first becomes 2.',
    ],
    mnemonic: 'Count every window; report it the moment it repeats, not every time after.',
    pitfall:
      'Emitting on every count ≥ 2 rather than on the transition to 2 — a substring occurring three times is then listed twice in the answer.',
    edgeCases: [
      'k larger than |s| produces no windows and an empty answer.',
      'Windows overlap, which is what makes "banana" with k = 3 repeat "ana" at starts 1 and 3.',
      'k equal to |s| gives exactly one window, which can never repeat.',
      'The natural answer order is order of second occurrence; a set-based rewrite loses it, which matters only if the contract asks for order.',
    ],
    timeComplexity:
      'O(n × k): each window is hashed or compared as a whole length-k string, even in the collision-checked rolling hash',
    spaceComplexity: 'O(n × k)',
  },
  {
    id: 'prep-strings-longest-substring-with-unique',
    family: 'string-window-train',
    title: 'Longest substring with unique characters',
    invariant:
      's[l..r] never holds a repeated character, because l is never permitted to sit at or to the left of the previous occurrence of s[r].',
    steps: [
      'Keep last[c], the most recent index of each character, and l, the window’s left edge.',
      'At each r, when last[s[r]] exists and is ≥ l, jump l to last[s[r]] + 1.',
      'Then set last[s[r]] = r and update the best length with r − l + 1.',
    ],
    mnemonic: 'Jump the left edge past the duplicate, and never let it walk backwards.',
    pitfall:
      'Setting l = last[c] + 1 without the ≥ l guard — a stale index from before the current window drags l leftward, so "abba" reports 3 instead of 2.',
    edgeCases: [
      'An empty string answers 0.',
      'All-identical input ("bbbb") answers 1, with the left edge advancing on every step.',
      '"pwwkew" answers 3 for the contiguous "wke", not 4 for the scattered "pwke" — this is a substring, not a subsequence.',
      'The best length must be updated at every r, not only on the steps where the window shrank.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-min-window-substring',
    family: 'string-window-train',
    title: 'Minimum window substring',
    invariant:
      'formed counts the distinct characters of t whose required multiplicity the window already meets, so the window covers t exactly when formed equals the number of distinct characters in t.',
    steps: [
      'Count t into need, then extend r, updating have[s[r]] and incrementing formed when have[c] reaches need[c].',
      'While formed is complete, record the window if it beats the best, then drop s[l] — decrementing formed only when have[c] falls below need[c] — and advance l.',
      'Return the best window recorded, or the empty string if none ever was.',
    ],
    mnemonic: 'Grow until covered, shrink while still covered, record at the tightest point.',
    pitfall:
      'Decrementing formed on every removed character instead of only when have[c] drops below need[c] — the shrink loop then stops while the window still covers t, so "ADOBECODEBANC" reports the valid but longer "ADOBEC" instead of "BANC".',
    edgeCases: [
      'No covering window may exist ("a" against "aa"), and the sentinel is the empty string.',
      't may repeat letters: "aa" needs two a’s, which need[c] captures and a seen-set does not.',
      'Characters of s outside t ride inside the window and must be shrunk past, but they never touch formed.',
      'The best window has to be captured inside the shrink loop, before l advances past its start.',
    ],
    timeComplexity: 'O(|s| + |t|)',
    spaceComplexity: 'O(alphabet)',
  },
  {
    id: 'prep-strings-shortest-subarray-contains-all',
    family: 'string-window-train',
    title: 'Shortest subarray with sum at least target',
    invariant:
      'sum is always exactly the total of nums[l..r], and l is pushed rightward only while that total still reaches target, so every recorded length is a valid window, and the squeeze keeps recording until dropping one more left element would fall below target.',
    steps: [
      'Extend r, adding nums[r] to a running sum.',
      'While sum ≥ target, take r − l + 1 as a candidate best, subtract nums[l], and advance l.',
      'Return the smallest length recorded, or 0 when the sum never reached target.',
    ],
    mnemonic: 'Add on the right, squeeze from the left while the sum still qualifies.',
    pitfall:
      'Shrinking with an if instead of a while — one large element can make several leading elements redundant at once, so [1, 1, 1, 10] against target 10 answers 4 instead of 1.',
    edgeCases: [
      'When no window reaches target the answer is the sentinel 0, not Infinity — [1, 1, 1, 1] against 6 answers 0.',
      'A single element that already meets target is a length-1 answer, so the shrink loop must be able to run down to one element.',
      'The whole array meeting target exactly still requires the shrink loop to execute once so the length is recorded.',
      'The sliding window relies on non-negative values; with negatives the sum is not monotonic in the window and a prefix-sum deque is needed instead.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  STRING_SCENE_PROBLEMS_A.map((problem) => [problem.id, problem]),
);

export function requireStringProblemA(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book strings problem is missing: ${id}`);
  return problem;
}
