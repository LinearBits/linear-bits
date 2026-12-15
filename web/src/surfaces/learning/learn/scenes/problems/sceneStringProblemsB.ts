import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical strings memory records — mirror hall, parser desk, prefix archive
 * and transform workshop.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs, stacks & queues and
 * matrices are authored directly in Scene Book shape. Strings had neither: the
 * only text in the app was whatever `buildDataStructureMemoryHub.ts`
 * synthesized from `problemBriefs.ts`, and a generated invariant ("During
 * <Pattern>, preserve this rule: …") names a pattern instead of stating what is
 * true every time the loop comes round. These records are hand-authored from
 * the briefs and the shipped solutions, and are the canonical source: the
 * memory hub, the Scene Book, and any future `memorize-string` palace should
 * read from here rather than restate an invariant, because two copies of an
 * invariant is one copy too many.
 *
 * Ids are catalog item ids; `studioItemId` carries the plugin id that the
 * "Open problem" link resolves when it differs (only the foundation-course
 * `valid-palindrome-core` does, which maps to `prep-strings-is-palindrome`).
 *
 * Where the card manifest already carried a hand-written override
 * (`valid-palindrome-core`, `prep-strings-longest-palindromic-substring`,
 * `prep-strings-min-insertions-to-form-palin`), that wording is preserved in
 * substance and sharpened here.
 *
 * Families are the manifest's own group ids. `string-transform-workshop` holds
 * two problems that ship the same underlying routine — `prep-strings-reverse-
 * words` and `prep-strings-reverse-words-in-a-string` — so their records are
 * written against the two mechanisms that reach that answer: the in-place
 * double reversal, which preserves interior spacing and costs O(1), and the
 * tokenize-and-join, which normalizes spacing and costs O(n).
 */
const STRING_SCENE_PROBLEMS_B = [
  {
    id: 'valid-palindrome-core',
    family: 'string-mirror-hall',
    title: 'Valid palindrome',
    invariant:
      'Every letter or digit outside the window s[l..r] has already been matched, case-folded, with its mirror partner (skipped junk never counts), so the verdict depends only on what is still between the two pointers.',
    steps: [
      'Start l at 0 and r at the last index.',
      'Advance l past non-alphanumeric characters and retreat r past them, both skips guarded by l < r.',
      'Case-fold the two characters and compare: return false on a mismatch, otherwise step both pointers inward.',
    ],
    mnemonic: 'Skip the junk from both ends, fold the case, then compare.',
    pitfall:
      'Skipping non-alphanumerics without the l < r guard inside the skip loops — on an input like ".,," the left skip runs past every character and reads s[3], beyond the end of the string, so the check crashes instead of returning true.',
    edgeCases: [
      'A string with no alphanumeric characters at all is a palindrome: the skips close the window without ever finding a mismatched pair.',
      'Digits are content, not punctuation, so "0P" is not a palindrome: the 0 is compared with p, and they differ.',
      'An odd count of letters and digits leaves a middle one with no partner; at most it is compared with itself ("ab,a"), so it never causes a mismatch.',
      'Case folding happens at comparison time; building a cleaned copy first answers the question but gives up the O(1) space claim.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
    studioItemId: 'prep-strings-is-palindrome',
  },
  {
    id: 'prep-strings-longest-palindromic-substring',
    family: 'string-mirror-hall',
    title: 'Longest palindromic substring',
    invariant:
      'While an expansion is running, s[l..r] is a palindrome; the loop exits one step past the last match, so the span it found is r − l − 1 characters starting at l + 1.',
    steps: [
      'For every index i run expand(i, i) for the odd center and expand(i, i + 1) for the even one.',
      'Inside expand, widen while both ends are in range and the two characters are equal.',
      'On exit, keep start = l + 1 and length = r − l − 1 whenever that beats the best span so far.',
    ],
    mnemonic: 'There are 2n − 1 centers: every character, and every seam between two.',
    pitfall:
      'Running only the odd centers — an answer that straddles a seam is then missed, so "cbbd" comes back as a single character instead of "bb".',
    edgeCases: [
      'Every single character is a palindrome, so a non-empty input never returns an empty answer.',
      'The off-by-one is the whole trick: after the widening loop, l and r are each one step too far, so the length is r − l − 1.',
      '"aaaa" reaches length 3 from two odd centers, but only the middle seam grows to the whole string; strict > in the best-span update keeps the first of any equal-length winners.',
      'An empty input needs no special case: the center loop never runs, and the empty slice s[0:0] is returned.',
    ],
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-min-insertions-to-form-palin',
    family: 'string-mirror-hall',
    title: 'Minimum insertions to form a palindrome',
    invariant:
      'dp[l][r] is the length of the longest palindromic subsequence of exactly s[l..r], and it is written only after the three shorter intervals it reads — dp[l+1][r−1], dp[l+1][r], dp[l][r−1] — are already final.',
    steps: [
      'Seed dp[i][i] = 1: one character is a palindrome of length 1.',
      'Run l from n − 2 downward and r from l + 1 upward: on s[l] == s[r] take dp[l+1][r−1] + 2, otherwise max(dp[l+1][r], dp[l][r−1]).',
      'Answer n − dp[0][n−1] — every character outside the longest palindromic subsequence needs exactly one mirror inserted.',
    ],
    mnemonic:
      'Keep the longest palindromic subsequence; insert one mirror for each character left over.',
    pitfall:
      'Filling l in increasing order — dp[l+1][…] is then still 0 when it is read, the subsequence comes out too short, and the insertion count comes out too large.',
    edgeCases: [
      'An already-palindromic string answers 0, because its longest palindromic subsequence is the whole string.',
      'A string of all-distinct characters answers n − 1, the worst case.',
      'Length 0 must return 0 before touching the table (there is no dp[0][−1]); length 1 answers 1 − dp[0][0] = 0.',
      'Insertions may go anywhere, not only at the end — that is why this is the subsequence complement and not a prefix/suffix comparison.',
    ],
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(n²), reducible to O(n) with two rolling rows',
  },
  {
    id: 'prep-strings-minimum-add-to-make-parentheses-valid',
    family: 'string-parser-desk',
    title: 'Minimum Add to Make Parentheses Valid',
    invariant:
      'open counts the "(" not yet matched by a later ")", and close counts the ")" that found open at 0 when they were read — a later ")" can still pay off an open, but nothing later can repair a counted close.',
    steps: [
      'Scan left to right, incrementing open on every "(".',
      'On ")", decrement open when it is positive; otherwise increment close, because every opener before that closer is already matched.',
      'Return open + close.',
    ],
    mnemonic: 'A stray ")" is unfixable the moment it appears; a stray "(" only at the end.',
    pitfall:
      'Tracking one signed balance and reporting |balance| — a later "(" then silently cancels an earlier orphan ")", so "())((" answers 1 instead of 3; insertion cannot reorder characters.',
    edgeCases: [
      'The empty string and any already-valid string answer 0.',
      '"(((" answers 3 from open alone; ")))" answers 3 from close alone.',
      '")(" answers 2: the ")" is counted before the "(" arrives, and that "(" is never closed.',
      'The answer is the sum of the two counters, never their difference — they count independent, non-canceling defects.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-minimum-remove-to-make-valid-parentheses',
    family: 'string-parser-desk',
    title: 'Minimum Remove to Make Valid Parentheses',
    invariant:
      'The stack holds the indices of the "(" still unmatched, and every ")" that found the stack empty is already marked for deletion — a mark, once made, is never revisited.',
    steps: [
      'Scan the buffer and push the index of each "(".',
      'On ")", pop when the stack is non-empty; otherwise overwrite that position with a deletion sentinel.',
      'After the scan, sentinel every index still on the stack, then rebuild the string skipping the sentinels.',
    ],
    mnemonic: 'Mark the orphans by index, then delete them all in one final sweep.',
    pitfall:
      'Deleting the leftover "(" positions one by one in ascending order instead of marking them — each cut shifts every later stacked index left, so "(a(b" loses the b and returns the unbalanced "a(".',
    edgeCases: [
      'Only parentheses are ever removed; letters survive untouched, so "a)b(c)d" becomes "ab(c)d".',
      'Already-balanced input, like "lee(t(c)o)", must come back unchanged.',
      'The leftover-stack pass is what removes unmatched openers; without it "(a" is returned unbalanced.',
      'Several minimal answers can exist — "()())()" can become "()()()" or "(())()" — so a test must accept any valid minimum, not one fixed string.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation',
    family: 'string-parser-desk',
    title: 'Number of Steps to Reduce a Number in Binary to One',
    invariant:
      'Scanning right to left, every bit already passed has been reduced away, and carry is exactly what the additions performed so far owe to the bit now under the cursor.',
    steps: [
      'Walk indices from the last down to 1 — index 0 is the leading "1" you are reducing to and is never processed — with steps = 0 and carry = 0.',
      'Take bit = digit + carry: when bit is 1 the value is odd, so add 1 and then halve — two steps, and carry becomes 1; otherwise it is even, so halve — one step, and carry is unchanged.',
      'Return steps + carry: a carry that reaches the leading 1 turns it into "10" and costs one final halving.',
    ],
    mnemonic:
      'Odd costs two, even costs one; walk right to left and let the carry travel with you.',
    pitfall:
      'Testing the raw character instead of digit + carry — a 0 with a carry riding into it is odd, so "1001" comes out at 5 instead of its 7 steps.',
    edgeCases: [
      '"1" answers 0: the loop body never runs and no carry exists.',
      '"10" answers 1 — a single halving.',
      'All ones ("111") carries the whole way to the leading 1, so the returned + carry is one last halving: 7 → 8 → 4 → 2 → 1 is 4 steps.',
      'Including index 0 in the loop adds phantom steps; the leading bit contributes only through the final carry.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-run-length-encoding',
    family: 'string-parser-desk',
    title: 'Run length encoding',
    invariant:
      'c is the character of the run currently open and run is its length so far, so everything before that run has already been flushed into the output and is never revisited.',
    steps: [
      'Return empty for an empty input; otherwise seed c with the first character and run = 1.',
      'For each later character, increment run when it equals c; otherwise emit (c, run) and restart the run at the new character.',
      'Emit the final run after the loop — the last run has no successor to trigger its flush.',
    ],
    mnemonic: 'A run closes when the next character disagrees — or when the string ends.',
    pitfall:
      'Omitting the flush after the loop, which silently drops the last run: "aaabbc" encodes to "a3b2" with the trailing "c1" missing.',
    edgeCases: [
      'The empty string returns empty and must not read s[0] to seed the run.',
      'Counts are written in decimal, so a run of twelve encodes as "a12"; appending the single byte \'0\' + run would print "a<" instead.',
      'An input with no repeats encodes to twice its length, so the "compression" can grow the string.',
      'Digits inside the input make the output ambiguous unless the count width is fixed.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the output',
  },
  {
    id: 'prep-strings-valid-number',
    family: 'string-parser-desk',
    title: 'Valid Number',
    invariant:
      'seenDigit means the segment currently being read — mantissa before an "e", exponent after it — has produced a digit, while seenDot and seenExp record which one-shot separators are already spent.',
    steps: [
      'A digit sets seenDigit; a "+" or "-" is legal only at index 0 or immediately after "e"/"E".',
      'An "e"/"E" requires seenDigit and no earlier exponent; accept it, set seenExp, and reset seenDigit to false so the exponent must supply digits of its own.',
      'A "." requires no earlier dot and no exponent yet; anything else rejects immediately, and the final answer is seenDigit.',
    ],
    mnemonic: 'One dot, one exponent — and the exponent wipes the digit flag clean.',
    pitfall:
      'Not resetting seenDigit at the "e" — the mantissa\'s digit is then credited to the exponent, so "1e" and "3e+" are wrongly accepted.',
    edgeCases: [
      '"." and "+." are rejected by the closing seenDigit test, while ".1" and "1." are both valid.',
      '"2e-3" is valid; "e9" fails because "e" demands a digit before it.',
      'A dot after an exponent ("1e2.5") is rejected — exponents are integers, which is what the seenExp check on "." enforces.',
      'This version tolerates no whitespace at all: a leading space falls into the final else branch and rejects.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-longest-common-prefix',
    family: 'string-prefix-archive',
    title: 'Longest common prefix',
    invariant:
      'Column i is only ever examined after every string has already agreed on columns 0 … i − 1, so the first i characters of the first string are the common prefix of the whole list at that moment.',
    steps: [
      'Return empty for an empty list; otherwise take the first string as the yardstick.',
      'For each column i of it, compare that character against column i of every other string.',
      "Return the yardstick's prefix of length i at the first string that is too short or disagrees; if the columns run out, the whole first string is the prefix.",
    ],
    mnemonic: 'Scan down the columns, not along the words — the first disagreement ends it.',
    pitfall:
      'Reading strs[j][i] before checking that strs[j] is at least i + 1 long — the shortest string then throws instead of capping the answer, so the length test has to come first in the same condition.',
    edgeCases: [
      'One empty string anywhere forces an empty answer at column 0.',
      'A single-element list answers that element in full.',
      'No shared first character ("dog", "racecar") answers empty with no extra branch.',
      'The answer is bounded by the shortest string, and the length guard is what enforces that — no precomputed minimum is needed.',
    ],
    timeComplexity: 'O(total characters across all strings)',
    spaceComplexity: 'O(1) beyond the returned prefix',
  },
  {
    id: 'prep-strings-sum-of-prefix-scores-of-strings',
    family: 'string-prefix-archive',
    title: 'Sum of Prefix Scores of Strings',
    invariant:
      "Every trie node stores how many inserted words pass through it, which is exactly the number of words having that node's path as a prefix — so a word's score is the sum of the counts along its own path.",
    steps: [
      'Insert every word, incrementing count on each child node you step into; the root is never counted.',
      'Walk each word down the finished trie a second time, adding the count of every node entered.',
      'Return the scores in input order.',
    ],
    mnemonic: "Count the traffic through each node; a word's score is the toll on its own path.",
    pitfall:
      'Counting at word ends instead of on every step — the score then only counts words equal to a prefix, so "abc" in ["abc","ab","bc","b"] scores 2 instead of 5.',
    edgeCases: [
      'A word always scores at least its own length, because its own insertion incremented every node on its path.',
      "Duplicate words raise each other's score and end up sharing the same value.",
      'Both passes must be separate: scoring during insertion misses every word that arrives later.',
      'The increment belongs on the child you move into, never on the root — a counted root would add the entire word list to every score.',
    ],
    timeComplexity: 'O(total characters across all words)',
    spaceComplexity: 'O(total characters × alphabet size)',
  },
  {
    id: 'prep-strings-text-justification',
    family: 'string-prefix-archive',
    title: 'Text Justification',
    invariant:
      'Each line is the greedy maximal run of words that fits maxWidth with one space between neighbors; once the run is fixed its words never change, only the widths of the gaps between them.',
    steps: [
      'Extend the line while lineLen + 1 + len(next word) ≤ maxWidth — that fixes which words this line holds.',
      'For a non-final line with two or more words, spread totalSpaces = maxWidth − sum of word lengths over the gaps: perGap = totalSpaces / gaps everywhere, plus one extra to the leftmost totalSpaces % gaps gaps.',
      'Left-justify the last line and any single-word line, padding with trailing spaces to maxWidth.',
    ],
    mnemonic:
      'Pack greedily, then pour the leftover spaces into the left-hand gaps — except on the last line.',
    pitfall:
      'Applying the even-spread rule to the last line or to a one-word line — both have to be left-justified with all padding at the end, and a single-word line has zero gaps to divide by.',
    edgeCases: [
      'A word of exactly maxWidth occupies its own line with no padding.',
      'The remainder goes to the leftmost gaps, so a left gap is never narrower than a right one.',
      'The fit test must include the joining space (lineLen + 1 + word); without it a line can take more words than its gaps can hold — ["a","b","c","d"] at width 3 would glue the first line into "abc".',
      'Every returned line is exactly maxWidth long, the padded last line included.',
    ],
    timeComplexity: 'O(total characters)',
    spaceComplexity: 'O(1) beyond the output',
  },
  {
    id: 'prep-strings-word-break',
    family: 'string-prefix-archive',
    title: 'Word break',
    invariant:
      'dp[i] is true exactly when the prefix s[0..i) splits entirely into dictionary words, so every cell depends only on strictly shorter prefixes.',
    steps: [
      'Set dp[0] = true — the empty prefix is segmentable by definition.',
      'For each end i, look for a cut j < i where dp[j] is true and s[j..i) is in the dictionary; mark dp[i] and stop scanning that i.',
      'Answer dp[n].',
    ],
    mnemonic:
      'A prefix is reachable when some earlier reachable prefix is followed by one whole word.',
    pitfall:
      'Taking the longest matching word greedily instead of trying every cut — with s = "cars" and {"car","ca","rs"} the greedy "car" strands "s", while the DP finds "ca" + "rs".',
    edgeCases: [
      'dp[0] = true is a deliberate contract decision (the empty string is segmentable), not an initialization accident.',
      'Words may be reused any number of times, and leftover dictionary words are fine.',
      'A word only counts after a lit prefix: in "catsandog" with {"cats","dog","sand","and","cat"}, "dog" follows the unsegmentable "catsan", so dp[9] stays false.',
      'Dictionary lookups belong in a hash set; scanning the word list inside the inner loop multiplies the cost by the dictionary size.',
    ],
    timeComplexity: 'O(n³) when every substring is materialized; O(n²) with a trie or rolling hash',
    spaceComplexity: 'O(n + dictionary size)',
  },
  {
    id: 'prep-strings-word-wrap',
    family: 'string-prefix-archive',
    title: 'Word wrap',
    invariant:
      'dp[i] is the minimum total cost of wrapping the suffix words[i..], and next[i] is the first word of the line after the one starting at i — so the cost is only ever charged to lines that are not last.',
    steps: [
      'Fill dp from the right with dp[n] = 0; for each i extend j while the packed length of words i..j (their lengths plus one space per gap) still fits the width.',
      "Score a candidate as (width − packedLength)² + dp[j+1], but charge 0 when j is the final word — the last line's slack is free.",
      'Record the winning cut in next[i], then walk next from 0 to emit the lines.',
    ],
    mnemonic: 'Pay the square of the slack on every line but the last.',
    pitfall:
      'Charging the last line for its slack — that turns a free tail into a cost the optimizer tries to shrink, so ["a","b","c","d"] at width 5 comes back as two 2-word lines costing 8 instead of the correct "a b c" / "d" costing 0.',
    edgeCases: [
      'A word longer than the width can never be placed, so the solution returns null before filling the table; without that check dp[i] keeps its sentinel and next[i] never advances.',
      'An empty word list returns null up front; without that check nothing breaks — both loops are skipped and an empty list comes back instead.',
      'The packed length has to add one space per gap (length += 1 when j > i); otherwise every multi-word line is measured short by its gap count, so overlong lines slip in and slack costs come out wrong.',
      'Greedy first-fit is not optimal here — that is exactly what separates this from Text Justification, where greedy packing is the stated contract.',
    ],
    timeComplexity: 'O(n²)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-strings-find-and-replace-in-string',
    family: 'string-transform-workshop',
    title: 'Find and Replace in String',
    invariant:
      "Every index in the replacement list refers to the ORIGINAL string, so the scan advances over original positions while the output is appended separately — no replacement ever reads another replacement's output.",
    steps: [
      'Test each operation against the original string and file only the matching ones in a map index → (source, target); applied replacements never overlap, so at most one entry per index survives.',
      'Walk i over the original string: when i has an entry, append its target and jump i forward by the source length.',
      'Otherwise copy one character and advance by one.',
    ],
    mnemonic: 'Indices are original indices: a hit jumps by the source length, a miss by one.',
    pitfall:
      'Splicing replacements into the string as you go — a target of a different length shifts every later index, so the next replacement checks the wrong offset; the map plus a single left-to-right build is what makes the replacements simultaneous.',
    edgeCases: [
      'A source that does not actually occur at its index is skipped entirely: "abcd" with source "ec" at index 2 leaves "cd" alone.',
      'Targets may be longer or shorter than their sources, which is precisely why output position and input position diverge.',
      'Indices arrive unsorted and may repeat; filing only operations that match means a non-matching one can never overwrite a matching one at the same index.',
      'A source that would run past the end of the string must fail the bounds check before the comparison.',
    ],
    timeComplexity: 'O(n + total source and target lengths)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-strings-longest-happy-string',
    family: 'string-transform-workshop',
    title: 'Longest Happy String',
    invariant:
      'The result never ends in three identical characters, and the three counts are always the exact stock still available — so appending the largest remaining letter that is not already doubled at the tail can never strand a longer answer.',
    steps: [
      'Sort the three (count, letter) pairs by count, largest first — re-sort on every iteration.',
      'Pick the first letter with a positive count that is not already the last two characters of the result; append it and decrement its count.',
      'Stop when no letter qualifies: either every count is 0, or the only stock left is the letter already doubled at the tail.',
    ],
    mnemonic:
      'Always spend from the biggest pile — unless it is already sitting doubled at the end.',
    pitfall:
      'Spending a spacer right after every pick from the biggest pile instead of only when the tail is already doubled — the scarce letters run out early, so a = 1, b = 1, c = 7 yields "cacbcc" (length 6) instead of the length-8 "ccaccbcc".',
    edgeCases: [
      'Two identical characters in a row are legal; only three are not, so the guard inspects the last TWO characters.',
      'All three counts zero returns the empty string.',
      'Leftover stock is expected, not a bug: a = 0, b = 0, c = 7 can only produce "cc".',
      'Re-sorting after every append matters — sorting once at the start freezes an order that stops matching the piles as they drain: a = 4, b = 4, c = 0 then ends at "aabaabb" (length 7) instead of 8.',
    ],
    timeComplexity: 'O(a + b + c)',
    spaceComplexity: 'O(1) beyond the output',
  },
  {
    id: 'prep-strings-minimum-time-difference',
    family: 'string-transform-workshop',
    title: 'Minimum Time Difference',
    invariant:
      'On the 1440-minute clock circle the closest pair is always adjacent in sorted order, where the last and first entries count as adjacent across midnight.',
    steps: [
      'Convert each "HH:MM" to minutes as hours × 60 + minutes, then sort.',
      'Seed the answer with the wrap gap 1440 − last + first.',
      'Sweep adjacent pairs and keep the smallest difference.',
    ],
    mnemonic: 'Sort the day into a circle — the wrap pair is a neighbor too.',
    pitfall:
      'Comparing only the sorted neighbors and skipping the wrap gap, which makes ["23:59","00:00"] answer 1439 instead of 1.',
    edgeCases: [
      'Duplicate times answer 0, so more than 1440 inputs can be answered immediately by pigeonhole.',
      '["12:00","12:05","23:00"] answers 5: an interior gap can beat the wrap gap (780 here), so both kinds must be compared.',
      'Valid inputs run 00:00–23:59; "24:00" is not a second spelling of midnight.',
      'Fewer than two times has no pair at all — a contract decision, not a sweep that indexes the last element of an empty list.',
    ],
    timeComplexity: 'O(n log n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-strings-minimum-time-to-make-rope-colorful',
    family: 'string-transform-workshop',
    title: 'Minimum Time to Make Rope Colorful',
    invariant:
      'Inside a maximal run of one color exactly one balloon survives and it is the most expensive one, so the run contributes (sum of its times − its maximum time) and nothing else.',
    steps: [
      'Walk the colors carrying sum and max for the current run, both seeded from index 0.',
      'Extend the run while the color repeats; on a color change add sum − max to the answer and restart sum and max from the new balloon.',
      "Add the final run's sum − max after the loop ends.",
    ],
    mnemonic: 'Per run of one color: pay for everything except the priciest balloon.',
    pitfall:
      'Comparing each balloon against its immediate predecessor instead of the run\'s running maximum — once a balloon is removed the next comparison must be against the survivor, so "aaa" with [3,1,2] pays 2 instead of the correct 3.',
    edgeCases: [
      'No two adjacent balloons sharing a color answers 0, because every run is a single balloon and sum − max is 0.',
      'The last run needs its own flush after the loop, exactly like a run-length encoder.',
      'Runs longer than two are the point: one balloon survives per run, not one per adjacent pair.',
      'Times are positive, so sum − max is never negative and a one-balloon run costs exactly 0.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-reverse-words',
    family: 'string-transform-workshop',
    title: 'Reverse words',
    invariant:
      "After the trimmed buffer is reversed once, the words already stand in their final order and only each word's own characters are backwards — so the second pass fixes each span independently of every other.",
    steps: [
      'Trim leading and trailing spaces off the buffer.',
      'Reverse the entire buffer in place.',
      'Walk the spans between spaces and reverse each span in place.',
    ],
    mnemonic: 'Reverse everything once, then un-reverse each word.',
    pitfall:
      'Driving the second pass off spaces alone — the last word ends at the buffer end rather than at a space, so it is never re-reversed and "the sky is" comes out "is sky eht".',
    edgeCases: [
      'Skip the trim and the edge spaces survive, mirrored: "  hi bob" would come out "bob hi  ".',
      'A single word is reversed twice and comes back unchanged.',
      'An all-spaces input trims to empty, and both reversal passes must survive an empty buffer.',
      'Interior runs of spaces are preserved (a run reverses to itself), so single-spacing the output is a separate decision this variant does not make.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the mutable byte copy, O(1) extra',
  },
  {
    id: 'prep-strings-reverse-words-in-a-string',
    family: 'string-transform-workshop',
    title: 'Reverse Words in a String',
    invariant:
      'The token list holds exactly the non-empty words in input order and carries no spacing information at all, so reversing the list and joining with one space is already the final answer.',
    steps: [
      'Split on whitespace and drop every empty token — that one filter absorbs leading, trailing and repeated spaces.',
      'Reverse the token order, or walk the list backwards.',
      'Join with exactly one space between tokens.',
    ],
    mnemonic: 'Tokenize, drop the blanks, join backwards with a single space.',
    pitfall:
      'Splitting on a single space without filtering the empty tokens — "  hello   world  " then rejoins with the original blank runs still embedded in the output.',
    edgeCases: [
      'Interior runs of spaces collapse to one, which is the visible difference from the in-place double-reversal variant that preserves them.',
      'An input of only spaces produces no tokens and must answer the empty string, not a lone space.',
      'A single word answers itself unchanged.',
      'The token list costs O(n) extra space; the in-place double reversal needs only O(1) beyond its mutable byte buffer.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-strings-rotate-string',
    family: 'string-transform-workshop',
    title: 'Rotate string',
    invariant:
      'Every rotation of s is a length-|s| window of s + s, and every such window is a rotation — so with equal lengths, "is a rotation" and "is a substring of s + s" are the same statement.',
    steps: [
      'Reject immediately when the two lengths differ.',
      'Build the doubled string s + s.',
      'Answer whether goal occurs anywhere inside it.',
    ],
    mnemonic: 'Every rotation hides inside s + s.',
    pitfall:
      'Dropping the length check — "ab" is a substring of "abcabc" without being a rotation of "abc", so the doubled-string test alone accepts short fragments.',
    edgeCases: [
      'Two empty strings are rotations of each other; the empty needle is found at position 0.',
      's equal to goal is the zero-shift rotation and must answer true.',
      'A repetitive s like "abab" matches goal "baba" at two offsets of the doubled string; the first match already answers true.',
      'The naive substring scan is O(n²); KMP or Z over s + s brings it to O(n) when the contract cares.',
    ],
    timeComplexity: 'O(n²) with a naive substring scan, O(n) with KMP',
    spaceComplexity: 'O(n) for the doubled string',
  },
  {
    id: 'prep-strings-shortest-way-to-form-string',
    family: 'string-transform-workshop',
    title: 'Shortest Way to Form String',
    invariant:
      'At the start of every round j is the length of the target prefix already covered and res is the number of source copies spent covering it; one round consumes source exactly once and extends that prefix as far as a single pass allows.',
    steps: [
      'While target is unfinished, remember prev = j and sweep source once from its start, advancing j whenever source[i] equals target[j].',
      'If the pass ended with j still equal to prev, target holds a character source does not contain — return −1.',
      'Otherwise count that pass and repeat; the number of passes is the answer.',
    ],
    mnemonic: 'One full pass of source per subsequence; zero progress in a pass means impossible.',
    pitfall:
      "Omitting the no-progress guard — when target contains a character absent from source, j stalls at that character and the outer loop spins forever instead of returning −1; that guard is the loop's only termination proof.",
    edgeCases: [
      'Greedy matching is optimal here: taking the earliest possible match in each pass never costs an extra subsequence.',
      'A target that is a subsequence of source answers 1, and target equal to source is that same case.',
      'Order, not presence, costs passes even when every character exists: "abcbc" from "abc" needs 2, and so does "ba" from "ab".',
      'An empty target answers 0 before the first pass begins.',
    ],
    timeComplexity: 'O(|source| × answer)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-swap-adjacent-in-lr-string',
    family: 'string-transform-workshop',
    title: 'Swap Adjacent in LR String',
    invariant:
      'X is a movable blank: deleting the Xs must leave the same sequence of L and R in both strings, and each surviving letter may only have drifted in its own legal direction — L leftward, R rightward.',
    steps: [
      'Advance two pointers, i over start and j over target, each skipping its own Xs independently.',
      'Both walks must run out together, and the letters they land on must be equal.',
      'Reject the pair when the letter is L and i < j (an L can never move right) or R and i > j (an R can never move left); otherwise step both and continue.',
    ],
    mnemonic:
      'Delete the Xs and the letters must match; then L may only slide left and R only right.',
    pitfall:
      'Checking only that the two strings agree once the Xs are stripped — "XL" → "LX" is legal but "LX" → "XL" is not, and only the index comparison separates them.',
    edgeCases: [
      'Equal indices are fine for either letter: the constraints are i ≥ j for L and i ≤ j for R, not strict.',
      'The two pointer walks must finish together — a letter left over on either side is a rejection, even at equal string lengths.',
      'Two all-X strings of the same length transform trivially.',
      'L and R can never cross each other, which is why comparing the stripped letter sequences in order is enough before the index test.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-strings-swap-even-odd',
    family: 'string-transform-workshop',
    title: 'Swap even odd',
    invariant:
      'The cursor only ever lands on even indices, so each pair (i, i + 1) is swapped exactly once and no position is touched by two different swaps.',
    steps: [
      'Copy the string into a mutable buffer.',
      'From i = 0, while i + 1 < n, swap buffer[i] with buffer[i + 1].',
      'Advance i by 2 and return the buffer when the guard fails.',
    ],
    mnemonic: 'Step by two, swap the pair you land on.',
    pitfall:
      'Advancing by 1 instead of 2 — each swap then carries the first character one step further, so it travels to the end and the string rotates instead of pairing up: "abcd" becomes "bcda", not "badc".',
    edgeCases: [
      'Odd length leaves the final character untouched, which is what the i + 1 < n guard enforces: "algorithm" ends in "m".',
      'An empty string or a single character comes back unchanged.',
      'The transform is its own inverse — applying it twice restores the input exactly.',
      'The Go version swaps bytes, which would split a multi-byte character; the input is lowercase a–z, where bytes and characters coincide.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n) for the copy, O(1) when the buffer is mutated in place',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  STRING_SCENE_PROBLEMS_B.map((problem) => [problem.id, problem]),
);

export function requireStringProblemB(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book strings problem is missing: ${id}`);
  return problem;
}
