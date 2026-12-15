/**
 * Compact input-bound chips for problem briefs.
 * Priority: curated override → generated → tag/title inference.
 */

export type BriefConstraintSource = {
  id: string;
  title?: string;
  summary?: string;
  tags?: readonly string[];
  pattern?: string;
};

/** Hand-tuned bounds for high-traffic / memory-hub problems. */
export const CURATED_CONSTRAINTS: Readonly<Record<string, readonly string[]>> = {
  // Arrays / two pointers / sliding window
  'prep-arrays-two-sum': [
    '2 ≤ n ≤ 10⁴',
    '−10⁹ ≤ nums[i] ≤ 10⁹',
    '−10⁹ ≤ target ≤ 10⁹',
    'exactly one valid pair; an element cannot be used twice',
  ],
  'two-sum-sorted': [
    '2 ≤ n ≤ 3·10⁴',
    'numbers is sorted in non-decreasing order',
    '−10⁹ ≤ numbers[i], target ≤ 10⁹',
    'at most one pair sums to target',
  ],
  'prep-arrays-find-intersection-of-two-sorted': [
    '1 ≤ n, m ≤ 10⁴',
    'both arrays sorted ↑',
    '−10⁹ ≤ aᵢ, bⱼ ≤ 10⁹',
  ],
  'prep-arrays-merge-two-sorted-arrays': [
    '0 ≤ m, n and 1 ≤ m + n ≤ 200',
    'a has length m + n (last n slots are placeholders)',
    'both arrays sorted ↑',
  ],
  'prep-arrays-move-all-zeros-to-end': ['1 ≤ n ≤ 10⁴', '−2³¹ ≤ aᵢ ≤ 2³¹−1'],
  'prep-arrays-remove-duplicates-in-place': [
    '1 ≤ n ≤ 3·10⁴',
    '−100 ≤ nums[i] ≤ 100',
    'nums is sorted in non-decreasing order',
  ],
  'prep-arrays-reverse-array': ['1 ≤ n ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹'],
  'prep-arrays-rotate-array': ['1 ≤ n ≤ 10⁵', '0 ≤ k ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹'],
  'prep-arrays-next-permutation': ['1 ≤ n ≤ 100', '0 ≤ aᵢ ≤ 100'],
  'prep-arrays-max-sum-of-subarray-size-k': ['1 ≤ k ≤ n ≤ 10⁵', '−10⁴ ≤ aᵢ ≤ 10⁴'],
  'max-subarray-sum-k': ['1 ≤ k ≤ n ≤ 10⁵', '−10⁴ ≤ aᵢ ≤ 10⁴'],
  'longest-substring': ['0 ≤ n ≤ 5·10⁴', 's consists of English letters, digits, symbols'],
  'prep-arrays-max-profit-selling-stocks': ['1 ≤ n ≤ 10⁵', '0 ≤ price ≤ 10⁴'],
  'prep-arrays-jump-game': ['1 ≤ n ≤ 10⁴', '0 ≤ aᵢ ≤ 10⁵'],
  'prep-arrays-find-majority-element': ['1 ≤ n ≤ 5·10⁴', 'majority element exists'],
  'prep-arrays-task-scheduler': [
    '1 ≤ len(tasks) ≤ 10⁴',
    '0 ≤ n ≤ 100',
    'each task is an uppercase letter A–Z',
  ],
  'prep-arrays-self-exclude-product': [
    '2 ≤ n ≤ 10⁵',
    '−30 ≤ nums[i] ≤ 30',
    'every prefix and suffix product of nums fits in a 32-bit integer',
  ],
  'prep-arrays-max-product-of-subarray': [
    '1 ≤ n ≤ 2·10⁴',
    '−10 ≤ aᵢ ≤ 10',
    'every subarray product fits in a 32-bit int',
  ],
  'prep-arrays-trap-most-water': ['2 ≤ n ≤ 10⁵', '0 ≤ height ≤ 10⁴'],
  'prep-arrays-trap-rain-water': ['1 ≤ n ≤ 2·10⁴', '0 ≤ height ≤ 10⁵'],
  'prep-arrays-max-rectangle-in-histogram': ['1 ≤ n ≤ 10⁵', '0 ≤ height ≤ 10⁴'],
  'prep-arrays-find-duplicate-and-missing': ['2 ≤ n ≤ 10⁴', 'values in 1…n'],
  'prep-arrays-find-duplicate-number': [
    'length n + 1, 1 ≤ n ≤ 10⁵',
    'values in 1…n',
    'one value repeats (may appear 2+ times)',
  ],
  'bubble-sort': ['1 ≤ n ≤ 10³', '−10⁹ ≤ nums[i] ≤ 10⁹'],
  'selection-sort': ['1 ≤ n ≤ 10³', '−10⁹ ≤ nums[i] ≤ 10⁹'],
  'insertion-sort': ['1 ≤ n ≤ 10³', '−10⁹ ≤ nums[i] ≤ 10⁹'],
  'merge-sort': ['1 ≤ n ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹'],
  'quick-sort': ['1 ≤ n ≤ 10³', '−10⁹ ≤ nums[i] ≤ 10⁹'],
  'heap-sort': ['1 ≤ n ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹'],
  'binary-search': [
    '1 ≤ n ≤ 10⁴',
    'values are distinct and sorted in ascending order',
    '−10⁴ ≤ values[i], target ≤ 10⁴',
  ],

  // DP memory hub
  'climbing-stairs': ['1 ≤ n ≤ 45', 'steps are 1 or 2'],
  'imp-78-decode-ways': [
    '1 ≤ s.length ≤ 100',
    's contains only digits and may start with 0',
    'the answer fits in a 32-bit signed integer',
  ],
  'prep-strings-word-break': ['1 ≤ n ≤ 300', '1 ≤ |dict| ≤ 1000', 'a–z only'],
  'imp-63-0-1-knapsack': ['1 ≤ n ≤ 100', '1 ≤ W ≤ 10³', '0 ≤ wᵢ, vᵢ ≤ 100'],
  'imp-59-coin-change': ['1 ≤ coins.length ≤ 12', '1 ≤ coins[i] ≤ 2³¹ − 1', '0 ≤ amount ≤ 10⁴'],
  'imp-77-unique-paths': ['1 ≤ m, n ≤ 100', 'answer fits 32-bit int'],
  'imp-74-minimum-path-sum': ['1 ≤ m, n ≤ 200', '0 ≤ cell ≤ 100'],
  'imp-71-maximal-square': ['1 ≤ m, n ≤ 300', 'cells ∈ {0, 1}'],
  'imp-65-longest-common-subsequence': ['1 ≤ n, m ≤ 1000', 'a–z / A–Z'],
  'edit-distance': ['0 ≤ n, m ≤ 500', 'lowercase a–z'],
  'imp-66-longest-increasing-subsequence': ['1 ≤ n ≤ 2500', '−10⁴ ≤ aᵢ ≤ 10⁴'],
  'imp-61-edit-distance': ['0 ≤ n, m ≤ 500', 'lowercase a–z'],
  'imp-76-distinct-subsequences': ['1 ≤ n, m ≤ 1000', 'a–z / A–Z'],
  'imp-82-regular-expression-matching': [
    '0 ≤ s.length ≤ 20',
    '1 ≤ p.length ≤ 20',
    "s has lowercase letters; p has lowercase letters, '.' and '*'",
    "every '*' follows a letter or '.'",
  ],
  'imp-68-longest-string-chain': ['1 ≤ |words| ≤ 1000', '1 ≤ |word| ≤ 16', 'a–z only'],
  'imp-75-minimum-deletions-to-make-string-balanced': ['1 ≤ n ≤ 10⁵', 'chars ∈ ab'],
  'prep-stacks-queues-decode-string': ['1 ≤ n ≤ 30', 'letters, digits, []'],
  'prep-stacks-queues-basic-calculator': ['1 ≤ |s| ≤ 3·10⁵', 'digits, +, −, spaces, ()'],
  'prep-math-basic-calculator-ii': [
    '1 ≤ |s| ≤ 3·10⁵',
    "s holds digits, '+', '-', '*', '/' and spaces, and is a valid expression",
    'every integer is in [0, 2³¹ − 1]; the answer fits in a 32-bit integer',
    'integer division truncates toward zero',
  ],
  'prep-stacks-queues-prefix-to-postfix': [
    '1 ≤ |expression|',
    'single-character operands',
    'operators ∈ {+, −, *, /}',
    'valid binary prefix expression',
  ],
  'prep-math-multiply-strings': [
    '1 ≤ num1.length, num2.length ≤ 200',
    'num1 and num2 contain digits only',
    'no leading zeros except "0" itself',
  ],
  'prep-math-multiply-string-numbers': [
    '1 ≤ num1.length, num2.length ≤ 200',
    'num1 and num2 contain digits only',
    'no leading zeros except "0" itself',
  ],
  'prep-math-add-two-big-string-numbers': [
    '1 ≤ |a|, |b| ≤ 10⁴',
    'a and b contain only the digits 0–9',
    'no leading zeros except the number "0" itself',
  ],
  'prep-math-convert-string-to-integer': [
    '0 ≤ |s| ≤ 200',
    "s consists of English letters, digits, ' ', '+', '-' and '.'",
    'the result is clamped to [−2³¹, 2³¹ − 1]',
  ],

  // Linked list / subsets landmarks
  'linked-list-cycle': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁵ ≤ val ≤ 10⁵',
    'loopAt = −1 (the tail ends in null) or 0 ≤ loopAt < nodes (the tail links back to that index)',
  ],
  subsets: ['1 ≤ n ≤ 10', '−10 ≤ aᵢ ≤ 10', 'distinct values'],

  // Common string prep
  'prep-strings-longest-common-prefix': ['1 ≤ |words| ≤ 200', '0 ≤ |word| ≤ 200', 'a–z only'],
  'prep-strings-ransom-note': ['1 ≤ |ransom|, |magazine| ≤ 10⁵', 'a–z only'],
  'prep-strings-is-isomorphic': ['1 ≤ n ≤ 5·10⁴', 'same length', 'printable ASCII'],
  'prep-strings-find-first-unique-character': ['1 ≤ n ≤ 10⁵', 'a–z only'],
  'prep-strings-reverse-words': [
    '1 ≤ |s| ≤ 10⁴',
    's holds English letters, digits and spaces',
    'leading, trailing and repeated spaces may appear',
  ],
  'prep-strings-reverse-words-in-a-string': [
    '1 ≤ |s| ≤ 10⁴',
    's holds English letters, digits and spaces',
    'leading, trailing and repeated spaces may appear',
  ],
  'prep-strings-rotate-string': [
    '1 ≤ |s|, |goal| ≤ 100 (the two lengths may differ)',
    'lowercase letters a–z only',
  ],
  'prep-strings-minimum-add-to-make-parentheses-valid': ['1 ≤ n ≤ 10³', 'chars ∈ ()'],
  'prep-strings-minimum-remove-to-make-valid-parentheses': ['1 ≤ n ≤ 10⁵', 's = ( ) and letters'],
  'prep-strings-custom-sort-string': [
    '1 ≤ order.length ≤ 26',
    '1 ≤ s.length ≤ 200',
    'lowercase a–z; the letters of order are distinct',
  ],
  'prep-strings-run-length-encoding': ['1 ≤ n ≤ 10⁴', 'letters & digits'],

  // Graph classics
  'imp-10-word-ladder': [
    '1 ≤ beginWord.length ≤ 10; endWord and every listed word have that same length',
    '1 ≤ wordList.length ≤ 5000, all words distinct, lowercase a–z only',
    'beginWord ≠ endWord (beginWord need not be in wordList)',
  ],
  'number-of-islands': ['1 ≤ R, C ≤ 300', 'cells ∈ {"1","0"}'],
  'prep-database-duplicate-active-emails': [
    'Users rows have id, email and isActive fields',
    'ignore inactive users and empty emails',
    'compare email strings exactly; output order does not matter',
  ],
  'prep-database-employee-department-roster': [
    'Employee.departmentId matches Department.id only when a department exists',
    'unmatched employees produce no output row',
    'output row order does not matter',
  ],
  'prep-database-latest-order-per-customer': [
    'Orders rows have id, customerId and ISO YYYY-MM-DD placedAt fields',
    'choose the latest date per customer; break same-day ties by larger order ID',
    'output row order does not matter',
  ],
  'prep-database-managers-with-two-reports': [
    'Employee rows have id, name and managerId fields; managerId = 0 marks no manager',
    'count direct reports only and keep managers with at least two',
    'output row order does not matter',
  ],
  'prep-database-monthly-payment-totals': [
    'month uses YYYY-MM; status ∈ {paid, refunded, pending}',
    'amount is a nonnegative integer',
    'every present month appears once; output row order does not matter',
  ],
  // Reviewed against each reference solution (content review)
  'prep-strings-is-palindrome': [
    '1 ≤ s.length ≤ 2·10⁵',
    's consists of printable ASCII characters',
  ],
  'prep-strings-count-words-obtained-after-adding-a-letter': [
    '1 ≤ startWords.length, targetWords.length ≤ 5·10⁴',
    '1 ≤ word length ≤ 26',
    'lowercase a–z; no letter repeats within a word',
  ],
  'prep-strings-find-all-subset-words': [
    '1 ≤ words.length ≤ 1000',
    '1 ≤ text.length, words[i].length ≤ 100',
    'lowercase a–z',
  ],
  'prep-strings-find-anagram-substring-indices': [
    '1 ≤ s.length, p.length ≤ 3·10⁴',
    'lowercase a–z',
  ],
  'prep-strings-find-and-replace-in-string': [
    '1 ≤ s.length ≤ 1000',
    '1 ≤ k ≤ 100; 0 ≤ indices[i] < s.length',
    '1 ≤ sources[i].length, targets[i].length ≤ 50; lowercase a–z',
  ],
  'prep-strings-find-repeated-substrings-size-k': [
    '1 ≤ s.length ≤ 10⁴',
    '1 ≤ k ≤ 100',
    'lowercase a–z',
  ],
  'prep-strings-group-anagrams': [
    '1 ≤ strs.length ≤ 10⁴',
    '0 ≤ strs[i].length ≤ 100',
    'strs[i] consists of lowercase English letters',
  ],
  'prep-strings-group-shifted-strings': [
    '1 ≤ strings.length ≤ 200',
    '1 ≤ strings[i].length ≤ 50',
    'strings[i] consists of lowercase English letters',
  ],
  'prep-strings-is-anagram': [
    '1 ≤ s.length, t.length ≤ 5·10⁴',
    's and t consist of lowercase English letters',
  ],
  'prep-strings-longest-happy-string': ['0 ≤ a, b, c ≤ 100', 'a + b + c > 0'],
  'prep-strings-longest-palindromic-substring': [
    '1 ≤ s.length ≤ 1000',
    's consists of English letters and digits',
  ],
  'prep-strings-longest-substring-with-unique': [
    '0 ≤ s.length ≤ 5·10⁴',
    's consists of English letters, digits, symbols and spaces',
  ],
  'prep-strings-min-window-substring': [
    '1 ≤ |s|, |t| ≤ 10⁵',
    's, t: English letters (case-sensitive)',
  ],
  'prep-strings-min-insertions-to-form-palin': ['1 ≤ n ≤ 500', 'a–z only'],
  'prep-strings-minimum-time-difference': ['2 ≤ n ≤ 2·10⁴', 'times are "HH:MM", 00:00–23:59'],
  'prep-strings-minimum-time-to-make-rope-colorful': [
    '1 ≤ n ≤ 10⁵',
    'colors: a–z only',
    '1 ≤ neededTime[i] ≤ 10⁴',
  ],
  'prep-strings-number-of-matching-subsequences': [
    '1 ≤ |s| ≤ 5·10⁴',
    '1 ≤ words ≤ 5000, 1 ≤ |word| ≤ 50',
    'a–z only',
  ],
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation': [
    '1 ≤ |s| ≤ 500',
    's[i] ∈ {0, 1}, s[0] = 1',
  ],
  'prep-strings-shortest-subarray-contains-all': [
    '1 ≤ n ≤ 10⁵',
    '1 ≤ nums[i] ≤ 10⁴',
    '1 ≤ target ≤ 10⁹',
  ],
  'prep-strings-shortest-way-to-form-string': [
    '1 ≤ |source|, |target| ≤ 1000',
    'lowercase letters a–z only',
  ],
  'prep-strings-strings-differ-by-one-character': [
    '1 ≤ n · L ≤ 10⁵ (total characters)',
    'every word has the same length L',
    'words are distinct and use lowercase letters a–z',
  ],
  'prep-strings-sum-of-prefix-scores-of-strings': [
    '1 ≤ words.length ≤ 1000',
    '1 ≤ words[i].length ≤ 1000',
    'words[i] consists of lowercase English letters',
  ],
  'prep-strings-swap-adjacent-in-lr-string': [
    '1 ≤ start.length ≤ 10⁴',
    'target.length == start.length',
    "start and target contain only 'L', 'R' and 'X'",
  ],
  'prep-strings-text-justification': [
    '1 ≤ words.length ≤ 300',
    '1 ≤ words[i].length ≤ 20',
    'words[i].length ≤ maxWidth ≤ 100',
    'words[i] has no spaces (English letters and symbols)',
  ],
  'prep-strings-valid-number': [
    '1 ≤ s.length ≤ 20',
    "s contains only English letters, digits 0–9, '+', '-' and '.'",
  ],
  'prep-strings-word-wrap': [
    '1 ≤ words.length ≤ 500',
    '1 ≤ words[i].length ≤ 1000',
    '1 ≤ maxWidth ≤ 2000',
    'words[i] has no spaces; a word longer than maxWidth makes the answer null',
  ],
  'prep-hash-maps-find-k-closest-to-center': [
    '1 ≤ k ≤ n ≤ 10⁴',
    '−10⁴ ≤ xᵢ, yᵢ ≤ 10⁴',
    'the k closest points are unique (no tie at the k-th distance); any order is accepted',
  ],
  'prep-hash-maps-find-most-popular-cost-books': [
    '1 ≤ n ≤ 10⁵ books',
    '0 ≤ cost ≤ 10⁹; ids are non-empty strings',
    'exactly one cost has the highest count; any order of ids is accepted',
  ],
  'prep-hash-maps-find-top-k-frequent-elements': [
    '1 ≤ n ≤ 10⁵',
    '−10⁹ ≤ aᵢ ≤ 10⁹',
    '1 ≤ k ≤ number of distinct values',
    'the k most frequent values are unique (no tie at the k-th count); any order is accepted',
  ],
  'prep-hash-maps-find-top-k-tweet-words-in-last': [
    '1 ≤ n ≤ 10⁵ tweets, one word each',
    '0 ≤ timeᵢ, now, window ≤ 10⁹',
    '1 ≤ k ≤ 10⁵',
    'window is [now − window, now]; ties rank alphabetically',
  ],
  'prep-hash-maps-find-x-to-make-array-sum-to-k': [
    '1 ≤ n ≤ 10⁵',
    '1 ≤ aᵢ ≤ 10⁹',
    '1 ≤ target ≤ Σaᵢ',
  ],
  'prep-hash-maps-find-year-with-most-population': [
    '1 ≤ n ≤ 10⁵ people',
    '0 ≤ birth ≤ death ≤ 10⁹',
    'a person is alive in both the birth and the death year',
  ],
  'prep-hash-maps-object-as-key': [
    '1 ≤ n ≤ 10⁵ students',
    '0 ≤ g ≤ 10⁵ grade rows, at most one per {ID, Name}',
    '0 ≤ Grade ≤ 100',
  ],
  'prep-hash-maps-remove-duplicate-contacts': [
    '1 ≤ n ≤ 10⁴ contacts',
    '0 ≤ emails per contact ≤ 10',
    'contact IDs are unique',
  ],
  'prep-hash-maps-sort-pairs': [
    '1 ≤ n ≤ 10⁵ pairs',
    'each origin appears once and each stop is a destination at most once',
    'the pairs form one chain with no cycle',
  ],
  'prep-linked-lists-add-two-numbers': [
    '1 ≤ nodes in each list ≤ 100',
    '0 ≤ val ≤ 9',
    'Neither number has leading zeros, except the number 0 itself',
  ],
  'prep-linked-lists-copy-list-with-random-pointer': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'random[i] is null or a node index 0 ≤ random[i] < nodes',
  ],
  'prep-linked-lists-deep-copy-random-pointers': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'nodes[i].next = i + 1 (null for the last node)',
    'nodes[i].random is null or a node index 0 ≤ random < nodes',
  ],
  'prep-linked-lists-delete-node': [
    '2 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    '0 ≤ target ≤ nodes − 2 (the given node is never the tail)',
  ],
  'prep-linked-lists-detect-loop': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'loopAt = −1 (no cycle) or 0 ≤ loopAt < nodes (the tail links back to that index)',
  ],
  'prep-linked-lists-delete-every-kth-node-in-dll': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    '1 ≤ k ≤ 10⁴ (k > nodes deletes nothing)',
  ],
  'prep-linked-lists-find-intersection-of-two-lists': [
    '0 ≤ nodes in each list ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'The lists share either no node or one common tail (shared), and neither has a cycle',
  ],
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': [
    '0 ≤ nodes ≤ 5·10⁴',
    '−10⁶ ≤ val, insertVal ≤ 10⁶',
    'circular; non-descending from its smallest node',
    'head may be any node',
  ],
  'prep-linked-lists-last-men-standing': ['1 ≤ n ≤ 500', '1 ≤ k ≤ 500'],
  'prep-linked-lists-merge-k-sorted-lists': [
    '0 ≤ k ≤ 10⁴',
    '0 ≤ total nodes ≤ 10⁴',
    '−10⁴ ≤ val ≤ 10⁴',
    'each list sorted ascending',
  ],
  'prep-linked-lists-merge-two-sorted-lists': [
    '0 ≤ nodes in each list ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'both lists sorted non-decreasing',
  ],
  'prep-linked-lists-reverse-nodes-in-k-group': [
    '0 ≤ nodes ≤ 5000',
    '1 ≤ k ≤ 5000',
    '−10⁹ ≤ val ≤ 10⁹',
  ],
  'prep-stacks-queues-validate-parentheses': ['0 ≤ |s| ≤ 10⁴', 's contains only ( ) [ ] { }'],
  'prep-stacks-queues-buildings-with-an-ocean-view': ['1 ≤ n ≤ 10⁵', '1 ≤ heights[i] ≤ 10⁹'],
  'prep-stacks-queues-calculate-infix': [
    '1 ≤ |exp| ≤ 10⁵',
    'non-negative integers, + − * / and spaces; no parentheses or unary signs',
    'no division by zero; every value fits in a signed 64-bit integer',
  ],
  'prep-stacks-queues-calculate-postfix': [
    '1 ≤ tokens.length ≤ 10⁴',
    'each token is +, −, *, / or an integer in [−200, 200]',
    'valid expression; no division by zero; values fit in a 32-bit int',
  ],
  'prep-stacks-queues-find-max-in-sliding-window': ['1 ≤ k ≤ n ≤ 10⁵', '−10⁴ ≤ nums[i] ≤ 10⁴'],
  'prep-stacks-queues-find-moving-average-in-sliding': [
    '1 ≤ k ≤ 10³',
    '1 ≤ stream length ≤ 10⁴',
    '−10⁵ ≤ val ≤ 10⁵',
  ],
  'prep-stacks-queues-implement-queue-with-max': [
    '1 ≤ operations ≤ 10⁵',
    '−10⁹ ≤ val ≤ 10⁹',
    'dequeue() and max() on an empty queue return 0',
  ],
  'prep-stacks-queues-implement-stack-with-min': [
    '1 ≤ operations ≤ 10⁵',
    '−10⁹ ≤ val ≤ 10⁹',
    'pop() and min() on an empty stack return 0',
  ],
  'prep-stacks-queues-infix-to-postfix': [
    '1 ≤ |exp| ≤ 10⁴',
    'operands are single digits 0–9',
    'operators ∈ {+, −, *, /}; no parentheses; spaces allowed',
    'exp is a valid infix expression',
  ],
  'prep-stacks-queues-simplify-path': [
    '1 ≤ |path| ≤ 3000',
    "path has letters, digits, '.', '/' and '_'",
    "path is absolute (starts with '/')",
  ],
  'prep-stacks-queues-trapping-rain-water': ['1 ≤ n ≤ 2·10⁴', '0 ≤ height[i] ≤ 10⁵'],
  'tree-traversals': [
    '0 ≤ number of nodes ≤ 100',
    '−100 ≤ Node.val ≤ 100',
    'order is one of "preorder", "inorder", "postorder", "levelorder"',
  ],
  trie: [
    '1 ≤ insert.length ≤ 10⁴',
    '1 ≤ |word|, |search| ≤ 100',
    'words and search use lowercase a–z only',
  ],
  'prep-trees-binary-tree-maximum-path-sum': [
    '1 ≤ number of nodes ≤ 3·10⁴',
    '−1000 ≤ Node.val ≤ 1000',
  ],
  'prep-trees-convert-sorted-array-to-bst': [
    '0 ≤ nums.length ≤ 10⁴',
    '−10⁹ ≤ nums[i] ≤ 10⁹',
    'nums is sorted in strictly increasing order',
  ],
  'prep-trees-convert-sorted-linked-list-to-bst': [
    '0 ≤ list length ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'list values are sorted in strictly increasing order',
  ],
  'prep-trees-count-good-nodes-in-binary-tree': ['1 ≤ nodes ≤ 10⁴', '−10⁹ ≤ val ≤ 10⁹'],
  'prep-trees-find-distance-of-two-nodes': [
    '1 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'all node values are unique; p and q are values of nodes in the tree',
  ],
  'prep-trees-nary-tree-distance-of-two-nodes': [
    '1 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ label ≤ 10⁹',
    'labels are unique; a and b are labels of nodes in the tree',
  ],
  'prep-trees-find-kth-largest-in-bst': [
    '1 ≤ k ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'BST with distinct values',
  ],
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'BST with distinct values',
  ],
  'prep-trees-nary-tree-lowest-common-ancestor': [
    '1 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'all values are distinct',
    'a and b are both nodes of the tree',
  ],
  'prep-trees-inorder-successor-in-bst': [
    '1 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'all values are distinct and follow BST order',
    'p is a node of the tree',
  ],
  'prep-trees-is-bst': [
    '0 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'any binary tree (it may or may not be a BST)',
  ],
  'prep-trees-longest-path-with-different-adjacent-characters': [
    '1 ≤ n ≤ 10⁴; parent.length = s.length = n',
    'parent[0] = −1; the other entries describe a tree rooted at node 0',
    's consists of lowercase English letters',
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': [
    '2 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'p ≠ q, and both are indices of non-null entries in tree',
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': [
    '2 ≤ nodes ≤ 10⁵',
    '−10⁹ ≤ val ≤ 10⁹, all values unique',
    'p ≠ q, and both are nodes of the tree',
  ],
  'prep-trees-nary-tree-monarchy-succession': [
    '2 ≤ people ≤ 10⁴',
    'each line: a parent name, then ≥ 1 child name, separated by spaces',
    'the first line starts with the monarch; everyone else is a child in exactly one line',
  ],
  'prep-trees-nary-tree-traversal-iteratively': [
    '1 ≤ nodes ≤ 10⁴',
    '−10⁹ ≤ val ≤ 10⁹',
    'any number of children per node, listed in order',
  ],
  'prep-trees-path-sum-to-k': ['0 ≤ nodes ≤ 1000', '−10⁹ ≤ val ≤ 10⁹', '−1000 ≤ k ≤ 1000'],
  'prep-trees-populate-next-pointers-to-right': [
    '0 ≤ nodes ≤ 2¹² − 1',
    '−1000 ≤ val ≤ 1000',
    'the tree is perfect: every internal node has two children and all leaves are on the same level',
  ],
  'prep-trees-recover-binary-search-tree': [
    '2 ≤ nodes ≤ 1000',
    '−10⁹ ≤ val ≤ 10⁹',
    'All values are distinct',
    'Exactly two nodes have had their values swapped',
  ],
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': [
    '2 ≤ n ≤ 10⁵',
    'Node values are distinct integers from 1 to n',
    'startValue and destValue both appear in the tree',
    'startValue ≠ destValue',
  ],
  'prep-matrices-battleships-in-a-board': [
    '1 ≤ rows, cols ≤ 200',
    "board[i][j] is 'X' or '.'",
    'ships are straight (1 × k or k × 1) and no two ships touch horizontally or vertically',
  ],
  'prep-matrices-check-if-word-can-be-placed-in-crossword': [
    '1 ≤ rows × cols ≤ 2 × 10⁵',
    "board[i][j] is ' ' (empty), '#' (blocked) or a lowercase letter",
    '1 ≤ word.length ≤ max(rows, cols); word has only lowercase letters',
  ],
  'prep-matrices-fill-rows-and-columns-with-1s': ['1 ≤ rows, cols ≤ 1000', 'mat[i][j] is 0 or 1'],
  'prep-matrices-find-path-between-cells': [
    '1 ≤ rows, cols ≤ 100',
    'mat[i][j] is 0 (open) or 1 (wall)',
    '0 ≤ sx, dx < rows and 0 ≤ sy, dy < cols',
  ],
  'prep-matrices-search-in-sorted-matrix': [
    '1 ≤ rows, cols ≤ 10³',
    '−10⁹ ≤ mat[i][j], key ≤ 10⁹; all mat values are distinct',
    'each row is sorted ascending left to right and each column ascending top to bottom',
  ],
  'prep-matrices-longest-increasing-path': ['1 ≤ R, C ≤ 200', '0 ≤ cell ≤ 2³¹−1'],
  'prep-matrices-longest-increasing-path-in-a-matrix': ['1 ≤ R, C ≤ 200', '0 ≤ cell ≤ 2³¹−1'],
  'prep-matrices-longest-line-of-consecutive-one-in-matrix': [
    '1 ≤ R, C ≤ 10⁴',
    'R·C ≤ 10⁴',
    'cells ∈ {0, 1}',
  ],
  'prep-matrices-max-region': ['1 ≤ R, C ≤ 10', 'cells ∈ {0, 1}'],
  'prep-matrices-min-distance-of-meeting-point': [
    '1 ≤ R, C ≤ 200',
    'cells ∈ {0, 1}',
    'at least one 1',
  ],
  'prep-matrices-nearest-bikes': [
    '1 ≤ R, C ≤ 100',
    'cells ∈ {X, Y, .}',
    'at least one X and one Y',
  ],
  'prep-matrices-remove-all-ones-with-row-and-column-flips': [
    '1 ≤ m, n ≤ 300',
    'grid[i][j] is 0 or 1',
  ],
  'prep-matrices-rotate-matrix-by-90-degrees': [
    'mat is square: n × n with 1 ≤ n ≤ 10³',
    '−10⁹ ≤ mat[i][j] ≤ 10⁹',
  ],
  'prep-matrices-search-a-2d-matrix-ii': [
    '1 ≤ m, n ≤ 300',
    '−10⁹ ≤ matrix[i][j], target ≤ 10⁹',
    'each row is sorted ascending left to right and each column ascending top to bottom',
  ],
  'prep-matrices-word-search-on-board': [
    '1 ≤ m, n ≤ 6',
    '1 ≤ word.length ≤ 15',
    'board and word consist of English letters (case-sensitive)',
  ],
  'n-queens': ['1 ≤ n ≤ 9', 'the board is n × n and exactly n queens must be placed'],
  'imp-27-combinations': ['1 ≤ n ≤ 20', '1 ≤ k ≤ n'],
  'imp-28-combination-of-subset-strings': [
    '1 ≤ |chars| ≤ 10',
    '1 ≤ k ≤ 5',
    'chars are distinct a–z',
  ],
  'imp-29-combination-sum-ii': ['1 ≤ n ≤ 100', '1 ≤ aᵢ ≤ 50', '1 ≤ target ≤ 30'],
  'imp-30-decode-numbers': ['1 ≤ |digits| ≤ 15', 'digits 0–9 only', 'keys 1→a … 26→z'],
  'imp-31-expression-add-operators': [
    '1 ≤ |num| ≤ 10',
    'num: digits only',
    '−2³¹ ≤ target ≤ 2³¹ − 1',
  ],
  'imp-32-generate-binary-strings': [
    '1 ≤ n ≤ 15',
    'the output holds exactly 2ⁿ strings of length n',
  ],
  'imp-33-strobogrammatic-number-ii': ['1 ≤ n ≤ 14', 'only the digits 0, 1, 6, 8 and 9 appear'],
  'imp-34-generate-parentheses': [
    '1 ≤ n ≤ 8',
    'the output holds the n-th Catalan number of strings (1430 for n = 8)',
  ],
  'imp-36-letter-combinations-of-a-phone-number': ['0 ≤ |digits| ≤ 4', "digits[i] ∈ '2'–'9'"],
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': [
    '1 ≤ |arr| ≤ 16',
    '1 ≤ |arr[i]| ≤ 26',
    'a–z only',
  ],
  'imp-38-nested-list-weight-sum': ['1 ≤ |nestedList| ≤ 50', '−100 ≤ value ≤ 100', 'depth ≤ 50'],
  'imp-39-different-ways-to-add-parentheses': [
    '1 ≤ |expression| ≤ 20',
    'digits and + − * only',
    '0 ≤ each number ≤ 99',
  ],
  'imp-40-restore-ip-addresses': [
    '1 ≤ digits.length ≤ 20',
    'digits consists of decimal digits only',
  ],
  'imp-41-permutations': [
    '1 ≤ nums.length ≤ 6',
    '−10 ≤ nums[i] ≤ 10',
    'All integers in nums are distinct',
  ],
  'imp-42-cartesian-product-of-multiple-arrays': [
    '0 ≤ lists.length ≤ 8',
    '0 ≤ lists[i].length ≤ 10',
    'The product of all list lengths is at most 10⁴',
    'Elements are strings; a list may repeat an element',
  ],
  'imp-43-permutations': ['1 ≤ s.length ≤ 8', 's consists of distinct lowercase English letters'],
  'imp-44-word-search': [
    'm == board.length, n == board[i].length',
    '1 ≤ m, n ≤ 6',
    '1 ≤ word.length ≤ 15',
    'board and word consist of uppercase and lowercase English letters',
  ],
  'imp-45-word-search-ii': [
    'm == board.length, n == board[i].length',
    '1 ≤ m, n ≤ 12',
    '1 ≤ words.length ≤ 3 × 10⁴',
    '1 ≤ words[i].length ≤ 10',
    'board and words consist of lowercase English letters; all words are distinct',
  ],
  'imp-7-is-graph-bipartite': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ number of edges ≤ 10⁵',
    'adj is symmetric (undirected): v appears in adj[u] exactly when u appears in adj[v]; every entry is a node index in [0, n)',
  ],
  'imp-0-08-topological-sort-with-dfs': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ number of edges ≤ 10⁵',
    'the graph is a DAG (no directed cycles); every adj entry is a node index in [0, n)',
  ],
  'imp-20-course-schedule': [
    '1 ≤ numCourses ≤ 10⁴',
    '0 ≤ number of prerequisite pairs ≤ 10⁵',
    'each pair [course, pre] holds course indices in [0, numCourses)',
  ],
  'imp-6-find-shortest-path-with-dijkstra-s': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ number of edges ≤ 10⁵',
    '0 ≤ weight ≤ 10⁴',
    '0 ≤ src < n; edges are undirected',
  ],
  'imp-0-01-bfs-shortest-reach': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ number of edges ≤ 10⁵',
    'nodes are numbered 1..n; each edge [u, v] is undirected with 1 ≤ u, v ≤ n',
    'every edge has length 6',
  ],
  'imp-0-02-clone-graph': [
    '0 ≤ n ≤ 100 (n = 0 is an empty graph: src is null)',
    'adj is symmetric; node i has label i and every entry of adj[i] is in [0, n)',
    'the graph is connected, so every node is reachable from node 0',
  ],
  'imp-0-03-find-shortest-path-with-bfs': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ edges ≤ 10⁵; the graph is unweighted and undirected (adj is symmetric)',
    '0 ≤ src, dst < n',
  ],
  'imp-0-04-graph-traversal': [
    '1 ≤ n ≤ 500 (the recursive DFS goes up to n calls deep)',
    'adj is symmetric; node i has label i and every entry of adj[i] is in [0, n)',
  ],
  'imp-0-05-has-path-from-source-to-destination': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ edges ≤ 10⁵; every entry of adj[i] is in [0, n)',
    '0 ≤ src, dst < n',
  ],
  'imp-0-06-print-all-paths-from-source-to-destination': [
    '1 ≤ n ≤ 15 (the number of paths can grow exponentially)',
    'the graph is directed and may contain cycles; every entry of adj[i] is in [0, n)',
    '0 ≤ src, dest < n',
  ],
  'imp-0-07-shortest-distance-from-all-buildings': [
    '1 ≤ m, n ≤ 50',
    'grid[i][j] is 0 (empty land), 1 (building) or 2 (obstacle)',
    'the grid contains at least one building',
  ],
  'imp-1-subset-component': ['1 ≤ n ≤ 20', '0 ≤ d[i] < 2⁶⁴ (unsigned 64-bit)'],
  'imp-2-alien-dictionary': [
    '1 ≤ words.length ≤ 100',
    '1 ≤ words[i].length ≤ 100',
    'words[i] consists of lowercase English letters',
  ],
  'imp-3-remove-invalid-parentheses': [
    '1 ≤ s.length ≤ 25',
    "s consists of lowercase English letters and the characters '(' and ')'",
    's contains at most 20 parentheses',
  ],
  'imp-4-floyd-city-of-blinding-lights': [
    '2 ≤ n ≤ 400',
    'roads [u, v, w]: 0 ≤ u, v < n, 1 ≤ w ≤ 350, one-way',
    '1 ≤ queries.length ≤ 10⁵, each query [x, y] with 0 ≤ x, y < n',
  ],
  'imp-5-swim-in-rising-water': [
    '1 ≤ n ≤ 50, grid is n × n',
    '0 ≤ grid[i][j] < n²',
    'all values in grid are distinct',
  ],
  'imp-8-merging-communities': [
    '1 ≤ n ≤ 10⁵ (people are numbered 1 … n)',
    '1 ≤ q ≤ 2·10⁵ operations, each "M i j" or "Q i" with 1 ≤ i, j ≤ n',
    'an M may name people already in one community, even i = j',
  ],
  'imp-9-similar-string-groups': [
    '1 ≤ strs.length ≤ 300',
    '1 ≤ strs[i].length ≤ 300, lowercase a–z',
    'all strings have the same length and are anagrams of each other',
  ],
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': [
    'm = grid.length, n = grid[i].length',
    '1 ≤ m, n ≤ 40',
    '1 ≤ k ≤ m · n',
    'grid[i][j] is 0 or 1',
    'grid[0][0] = grid[m − 1][n − 1] = 0',
  ],
  'imp-12-shortest-path-in-binary-matrix': [
    'n = grid.length = grid[i].length',
    '1 ≤ n ≤ 100',
    'grid[i][j] is 0 or 1',
  ],
  'imp-13-robot-room-cleaner': [
    'm = room.length, n = room[i].length',
    '1 ≤ m ≤ 100, 1 ≤ n ≤ 200',
    'room[i][j] is 0 (wall) or 1 (open)',
    'start = [row, col] is an open cell, and every open cell is reachable from it',
  ],
  'imp-14-the-earliest-moment-when-everyone-become-friends': [
    '2 ≤ n ≤ 100',
    '1 ≤ logs.length ≤ 10⁴, logs[i] = [timestamp, x, y]',
    '0 ≤ timestamp ≤ 10⁹, and all timestamps are distinct',
    '0 ≤ x, y ≤ n − 1, x ≠ y, and each pair appears at most once',
  ],
  'imp-15-find-all-possible-recipes-from-given-supplies': [
    'n = recipes.length = ingredients.length, 1 ≤ n ≤ 100',
    '1 ≤ ingredients[i].length, supplies.length ≤ 100',
    'Every name is 1–10 lowercase letters',
    'All recipe and supply names are distinct, and no ingredient repeats within ingredients[i]',
  ],
  'imp-16-detonate-the-maximum-bombs': [
    '1 ≤ bombs.length ≤ 100',
    'bombs[i] = [xi, yi, ri]',
    '0 ≤ xi, yi ≤ 10⁵',
    '1 ≤ ri ≤ 10⁵',
  ],
  'imp-17-maximal-network-rank': [
    '2 ≤ n ≤ 100',
    '0 ≤ roads.length ≤ n·(n − 1)/2, roads[i] = [ai, bi]',
    '0 ≤ ai, bi ≤ n − 1, ai ≠ bi',
    'Each pair of cities has at most one road',
  ],
  'imp-18-number-of-good-paths': [
    '1 ≤ n ≤ 10⁴',
    'edges.length = n − 1 and the edges form a tree',
    '0 ≤ vals[i] ≤ 10⁵',
  ],
  'imp-19-maximum-score-of-a-node-sequence': [
    '4 ≤ n ≤ 5·10⁴',
    '0 ≤ edges.length ≤ 5·10⁴',
    '1 ≤ scores[i] ≤ 10⁸',
    'no self-loops or duplicate edges',
  ],
  'imp-22-find-degree-of-vertex': [
    '1 ≤ n ≤ 10⁴',
    '0 ≤ edges ≤ 10⁵',
    '0 ≤ v < n',
    "adj lists each undirected edge in both endpoints' rows",
  ],
  'imp-25-critical-connections-in-a-network': [
    '2 ≤ n ≤ 10⁴',
    'n − 1 ≤ connections.length ≤ 10⁵',
    'the network is connected',
    'no self-loops or repeated connections',
  ],
  'binary-search-recursive': [
    '1 ≤ n ≤ 10⁴',
    'values are distinct and sorted in ascending order',
    '−10⁴ ≤ values[i], target ≤ 10⁴',
  ],
  'imp-46-search-in-rotated-sorted-array': [
    '1 ≤ n ≤ 5000',
    'values are distinct: an ascending array rotated at an unknown pivot',
    '−10⁴ ≤ values[i], target ≤ 10⁴',
  ],
  'imp-47-maximum-length-of-ribbon-cut': ['1 ≤ n ≤ 10⁵', '1 ≤ ribbons[i] ≤ 10⁵', '1 ≤ k ≤ 10⁹'],
  'imp-48-find-smallest-letter-greater-than-target': [
    '2 ≤ n ≤ 10⁴',
    'letters[i] and target are lowercase English letters',
    'letters is sorted in non-decreasing order and holds at least two distinct letters',
  ],
  'imp-50-find-right-interval': [
    '1 ≤ n ≤ 2·10⁴',
    '−10⁶ ≤ startᵢ ≤ endᵢ ≤ 10⁶',
    'all starts are distinct',
  ],
  'imp-51-missing-number-in-arithmetic-progression': [
    '3 ≤ n ≤ 10⁵',
    '−10⁹ ≤ aᵢ ≤ 10⁹',
    'a is an arithmetic progression (d may be 0) with one term removed that was neither the first nor the last',
  ],
  'imp-52-missing-number': ['1 ≤ n ≤ 10⁴', '0 ≤ nums[i] ≤ n', 'All values in nums are distinct'],
  'imp-53-find-first-and-last-position-of-element-in-sorte': [
    '0 ≤ n ≤ 10⁵',
    '−10⁹ ≤ nums[i], target ≤ 10⁹',
    'nums is sorted in non-decreasing order',
  ],
  'imp-54-find-peak-element': [
    '1 ≤ n ≤ 1000',
    '−2³¹ ≤ nums[i] ≤ 2³¹ − 1',
    'nums[i] ≠ nums[i + 1] for every valid i',
  ],
  'imp-55-leftmost-column-with-at-least-a-one': [
    '1 ≤ rows, cols ≤ 100',
    'grid[i][j] is 0 or 1',
    'Each row is sorted in non-decreasing order',
  ],
  'imp-56-squares-of-a-sorted-array': [
    '1 ≤ n ≤ 10⁴',
    '−10⁴ ≤ nums[i] ≤ 10⁴',
    'nums is sorted in non-decreasing order',
  ],
  'imp-57-check-if-an-original-string-exists-given-two-enc': [
    '1 ≤ s1.length, s2.length ≤ 40',
    's1 and s2 contain only lowercase English letters and the digits 1–9',
    'no more than 3 consecutive digits appear in either string',
  ],
  'imp-60-coin-change-ii': [
    '1 ≤ coins.length ≤ 300',
    '1 ≤ coins[i] ≤ 5000, all distinct',
    '0 ≤ amount ≤ 5000',
    'the answer fits in a signed 32-bit integer',
  ],
  'imp-62-filling-bookcase-shelves': [
    '1 ≤ books.length ≤ 1000',
    '1 ≤ thicknessᵢ ≤ shelfWidth ≤ 1000',
    '1 ≤ heightᵢ ≤ 1000',
  ],
  'imp-64-perfect-squares': [
    '1 ≤ n ≤ 10⁴',
    'the answer is at most 4 (every integer is a sum of four squares)',
  ],
  'imp-67-longest-palindromic-subsequence': [
    '1 ≤ s.length ≤ 1000',
    's consists only of lowercase English letters',
  ],
  'imp-69-longest-valid-parentheses': ['0 ≤ s.length ≤ 3·10⁴', "s[i] is '(' or ')'"],
  'imp-70-maximal-rectangle': ['1 ≤ rows, cols ≤ 200', "matrix[i][j] is '0' or '1'"],
  'imp-72-maximum-and-sum-of-array': [
    '1 ≤ numSlots ≤ 9',
    '1 ≤ nums.length ≤ 2 · numSlots',
    '1 ≤ nums[i] ≤ 15',
  ],
  'imp-73-maximum-number-of-points-with-cost': [
    '1 ≤ m, n ≤ 10⁵',
    '1 ≤ m · n ≤ 10⁵',
    '0 ≤ points[r][c] ≤ 10⁵',
  ],
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': [
    'nums.length = 2n, 1 ≤ n ≤ 15',
    '−10⁷ ≤ nums[i] ≤ 10⁷',
  ],
  'imp-80-race-car': ['1 ≤ target ≤ 10⁴', 'instructions are only A and R'],
  'imp-81-range-sum-query-2d-immutable': [
    '1 ≤ m, n ≤ 200',
    '−10⁴ ≤ matrix[i][j] ≤ 10⁴',
    '0 ≤ row1 ≤ row2 < m, 0 ≤ col1 ≤ col2 < n',
    'up to 10⁴ queries',
  ],
  'imp-83-sentence-screen-fitting': [
    '1 ≤ sentence.length ≤ 100',
    '1 ≤ sentence[i].length ≤ 10, lowercase letters',
    '1 ≤ rows, cols ≤ 2·10⁴',
  ],
  'imp-84-student-attendance-record-ii': ['1 ≤ n ≤ 10⁵', 'the answer is returned modulo 10⁹ + 7'],
  'imp-85-valid-palindrome-iii': [
    '1 ≤ s.length ≤ 1000',
    's consists of lowercase English letters',
    '1 ≤ k ≤ s.length',
  ],
  'prep-sorting-3sum': ['3 ≤ n ≤ 3000', '−10⁵ ≤ aᵢ ≤ 10⁵', 'triplets in any order'],
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': [
    '1 ≤ n, m ≤ 10⁵',
    '1 ≤ nums1[i], nums2[j] ≤ 6',
  ],
  'prep-sorting-max-chunks-to-make-sorted-ii': [
    '1 ≤ n ≤ 2000',
    '0 ≤ arr[i] ≤ 10⁸',
    'values may repeat',
  ],
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': [
    '1 ≤ |s| ≤ 10⁵',
    's has lowercase English letters only',
  ],
  'prep-sorting-sort-integers-by-the-power-value': ['1 ≤ lo ≤ hi ≤ 1000', '1 ≤ k ≤ hi − lo + 1'],
  'prep-sorting-the-number-of-weak-characters-in-the-game': [
    '2 ≤ n ≤ 10⁵',
    '1 ≤ attack, defense ≤ 10⁵',
  ],
  'prep-sorting-top-k-frequent-elements': [
    '1 ≤ n ≤ 10⁵',
    '−10⁴ ≤ nums[i] ≤ 10⁴',
    '1 ≤ k ≤ distinct values; the answer is unique',
  ],
  'prep-intervals-merge-intervals': [
    '1 ≤ n ≤ 10⁴ intervals',
    '−10⁹ ≤ start ≤ end ≤ 10⁹',
    'intervals may arrive in any order',
  ],
  'prep-intervals-count-intervals-range': [
    '0 ≤ n ≤ 10⁴ intervals',
    '−10⁹ ≤ start ≤ end ≤ 10⁹, endpoints inclusive',
    'intervals may arrive in any order',
  ],
  'prep-intervals-distance-of-nearest-stores': [
    '1 ≤ s ≤ 10³ stores',
    '0 ≤ c ≤ 10³ customers',
    '−10⁵ ≤ x, y ≤ 10⁵ (integers)',
  ],
  'prep-intervals-draw-skyline': [
    '1 ≤ n ≤ 10³ buildings',
    '0 ≤ left < right ≤ 2³¹ − 1',
    '1 ≤ height ≤ 2³¹ − 1',
  ],
  'prep-intervals-insert-interval': [
    '0 ≤ n ≤ 10⁴ intervals',
    'input sorted by start and pairwise disjoint',
    '−10⁹ ≤ start ≤ end ≤ 10⁹ (x included)',
  ],
  'prep-intervals-is-overlapped': [
    'p1.x < p2.x and p1.y < p2.y; q1.x < q2.x and q1.y < q2.y (p1, q1 are bottom-left corners, p2, q2 top-right)',
    '−10⁹ ≤ every coordinate ≤ 10⁹',
    'Rectangles that only touch along an edge or at a corner do not overlap',
  ],
  'prep-intervals-is-square': [
    'points has exactly 4 entries, in any order',
    '−10⁹ ≤ x, y ≤ 10⁹ (integers)',
  ],
  'prep-intervals-meeting-rooms-ii': [
    '1 ≤ n ≤ 10⁴ meetings',
    '0 ≤ start < end ≤ 10⁶',
    'intervals may arrive in any order',
  ],
  'prep-intervals-schedule-meetings': [
    '0 ≤ n ≤ 10⁴ meetings',
    '0 ≤ start < end ≤ 10⁶',
    'meetings may arrive in any order',
  ],
  'prep-intervals-weighted-job-scheduler': [
    '1 ≤ n ≤ 5·10⁴ jobs',
    '1 ≤ start < end ≤ 10⁹',
    '1 ≤ profit ≤ 10⁴',
    'jobs may arrive in any order',
  ],
  'prep-math-powx-n': [
    '−100 < x < 100 (x is a real number)',
    '−2³¹ ≤ n ≤ 2³¹−1',
    'x ≠ 0 when n ≤ 0',
    '−10⁴ ≤ xⁿ ≤ 10⁴',
  ],
  'prep-math-add-binary': [
    '1 ≤ |a|, |b| ≤ 10⁴',
    "a and b contain only '0' and '1'",
    'no leading zeros except the number "0" itself',
  ],
  'prep-math-base-26-encoding': [
    '1 ≤ n ≤ 2³¹ − 1',
    'the title uses only the letters A–Z, at most 7 of them',
  ],
  'prep-math-cinema-seat-allocation': [
    '1 ≤ n ≤ 10⁹',
    '1 ≤ reservedSeats.length ≤ min(10·n, 10⁴)',
    'reservedSeats[i] = [row, seat] with 1 ≤ row ≤ n and 1 ≤ seat ≤ 10; all pairs are distinct',
  ],
  'prep-math-convert-decimal-to-base-n': [
    '−10⁹ ≤ n ≤ 10⁹',
    '2 ≤ base ≤ 16',
    'digit values 10–15 are written A–F',
  ],
  'prep-math-convert-integer-to-roman-numeral': [
    '1 ≤ num ≤ 3999',
    'the numeral is at most 15 symbols long (3888 = MMMDCCCLXXXVIII)',
  ],
  'prep-math-count-set-bits-in-number': [
    '−2⁶³ ≤ n ≤ 2⁶³ − 1',
    "a negative n is counted in its 64-bit two's-complement form",
  ],
  'prep-math-factorial-number': [
    'n ≤ 20; a negative n returns 0',
    '20! = 2 432 902 008 176 640 000 fits a signed 64-bit integer; 21! does not',
  ],
  'prep-math-fibonacci-number': [
    '0 ≤ n ≤ 92',
    'F(92) = 7 540 113 804 746 346 429 is the largest Fibonacci number that fits a signed 64-bit integer',
  ],
  'prep-math-find-missing-number': [
    '1 ≤ n = nums.length ≤ 10⁴',
    '0 ≤ nums[i] ≤ n, all values distinct (exactly one number of 0..n is absent)',
  ],
  'prep-math-find-single-number': [
    '1 ≤ n ≤ 3·10⁴ (n is odd)',
    '−3·10⁴ ≤ nums[i] ≤ 3·10⁴',
    'every value appears exactly twice except one, which appears once',
  ],
  'prep-math-fizzbuzz': ['1 ≤ n ≤ 10⁴', 'the result holds exactly n strings, one per number 1..n'],
  'prep-math-hamming-distance': ['0 ≤ x, y ≤ 2³¹ − 1', '0 ≤ answer ≤ 31'],
  'prep-math-integer-to-english-words': ['0 ≤ num ≤ 2³¹ − 1', 'scale words go up to Billion'],
  'prep-math-is-binary': ['−2³¹ ≤ n ≤ 2³¹ − 1', 'n ≤ 0 is never a power of two'],
  'prep-math-is-odd-number': ['−2³¹ ≤ n ≤ 2³¹ − 1', 'negative n counts too: −3 is odd'],
  'prep-math-is-palindromic-number': ['−2³¹ ≤ n ≤ 2³¹ − 1', 'any negative n answers false'],
  'prep-math-is-strobogrammatic-number': ['1 ≤ |s| ≤ 50', 's contains only the digits 0–9'],
  'prep-math-k-closest-points-to-origin': [
    '1 ≤ k ≤ n ≤ 10⁴',
    '−10⁴ ≤ x, y ≤ 10⁴',
    'no tie between the kth and (k+1)th distances',
  ],
  'prep-math-log-two': ['−2⁶³ ≤ n ≤ 2⁶³ − 1', 'n ≤ 0 has no logarithm: return −1'],
  'prep-math-maximum-number-of-visible-points': [
    '1 ≤ n ≤ 10⁵',
    '0 ≤ angle < 360',
    '0 ≤ xᵢ, yᵢ, location coordinates ≤ 100',
  ],
  'prep-math-maximum-split-of-positive-even-integers': [
    '1 ≤ finalSum ≤ 10¹⁰',
    'any maximum-size split is accepted, in any order',
  ],
  'prep-math-maximum-swap': ['0 ≤ num ≤ 10⁸', 'num has at most 9 digits'],
  'prep-math-minimum-cost-to-set-cooking-time': [
    '0 ≤ startAt ≤ 9',
    '1 ≤ moveCost, pushCost ≤ 10⁵',
    '1 ≤ targetSeconds ≤ 6039',
  ],
  'prep-math-minimum-moves-to-equal-array-elements': [
    '1 ≤ n ≤ 10⁵',
    '−10⁹ ≤ nums[i] ≤ 10⁹',
    'the answer fits in a 32-bit integer',
  ],
  'prep-math-next-greater-element-iii': [
    '1 ≤ n ≤ 2³¹ − 1 (at most 10 digits)',
    'Return −1 when no larger arrangement exists or when it exceeds 2³¹ − 1: the answer must fit a signed 32-bit int',
  ],
  'prep-math-power-two': [
    '−2³¹ ≤ n ≤ 2³¹ − 1',
    'Return a boolean: 1 = 2⁰ counts; 0 and negative numbers are never powers of two',
  ],
  'prep-math-power-x-of-y': [
    '−2³¹ ≤ exp ≤ 2³¹ − 1; a negative exp returns 0',
    'For exp ≥ 0, base^exp fits in a signed 64-bit integer (0^0 = 1)',
  ],
  'prep-math-prime-number': [
    '−2³¹ ≤ n ≤ 2³¹ − 1',
    'Return a boolean; every n < 2 (0, 1 and negatives) is not prime',
  ],
  'prep-math-random-number': [
    '−10⁹ ≤ minVal, maxVal ≤ 10⁹; when minVal > maxVal the two ends are swapped',
    "seed is any 64-bit integer; equal inputs must give equal picks (the reference seeds Go's math/rand)",
  ],
  'prep-streams-io-file-line-iterator': [
    '0 ≤ file size ≤ 10⁸ bytes; the iterator must not load the whole file',
    "each line is at most 64 KB (bufio.Scanner's default token limit)",
    'lines end with \\n (a \\r before it is dropped); the last line may have no newline',
  ],
  'prep-streams-io-add-spaces-around-parentheses-in': [
    '0 ≤ |s| ≤ 10⁵',
    "s consists of printable ASCII characters; ' ' is the only whitespace",
  ],
  'prep-streams-io-binary-tree-in-order-iterator': [
    '0 ≤ number of nodes ≤ 10⁴',
    '−10⁹ ≤ node value ≤ 10⁹',
    'next() is called only while hasNext() is true',
  ],
  'prep-streams-io-check-palindrome-in-stream': [
    '0 ≤ stream length ≤ 10⁵',
    'characters are compared exactly (case-sensitive, no normalization)',
  ],
  'prep-streams-io-clean-directories-recursively': [
    '1 ≤ directories + files ≤ 10⁴',
    'directory depth ≤ 100',
    'symbolic links are never followed',
  ],
  'prep-streams-io-count-words-in-file': [
    '0 ≤ file size ≤ 10⁸ bytes; the file need not fit in memory',
    'words are separated by any whitespace (spaces, tabs, newlines)',
    "no word is longer than 64 KB (bufio.Scanner's default token limit)",
  ],
  'prep-streams-io-find-files-size-larger-than-5m': [
    '1 ≤ entries ≤ 10⁴; entry 0 is the root directory and every other path lies under it',
    '0 ≤ file size ≤ 10¹² bytes',
    '"larger than 5M" means size > 5 × 1024 × 1024 = 5,242,880 bytes',
    'return the matching paths sorted lexicographically',
  ],
  'prep-streams-io-find-kth-largest-in-stream': [
    '1 ≤ k ≤ 10⁴',
    '0 ≤ len(nums) ≤ 10⁴; at most 10⁴ add calls',
    '−10⁴ ≤ nums[i], val ≤ 10⁴',
    'at least k values have been seen whenever add returns',
  ],
  'prep-design-lru-cache': [
    '1 ≤ capacity ≤ 3000',
    '0 ≤ key ≤ 10⁴',
    '0 ≤ value ≤ 10⁵',
    'At most 2 · 10⁵ calls to get and put',
  ],
  'prep-design-amount-of-new-area-painted-each-day': [
    '1 ≤ paint.length ≤ 10⁵',
    'paint[i] = [start_i, end_i] with 0 ≤ start_i < end_i ≤ 5 · 10⁴',
    'Day i paints the half-open stretch [start_i, end_i), which has end_i − start_i unit cells',
  ],
  'prep-design-find-median-from-data-stream': [
    '1 ≤ nums.length ≤ 5·10⁴',
    '−10⁵ ≤ nums[i] ≤ 10⁵',
    'findMedian is only called after at least one addNum',
  ],
  'prep-design-find-servers-that-handled-most-number-of-requests': [
    '1 ≤ k ≤ 10⁵',
    '1 ≤ arrival.length = load.length ≤ 10⁵',
    '1 ≤ arrival[i], load[i] ≤ 10⁹; arrival is strictly increasing',
  ],
  'prep-design-random-pick-index': [
    '1 ≤ nums.length ≤ 2·10⁴',
    '−2³¹ ≤ nums[i] ≤ 2³¹ − 1',
    'target always occurs in nums',
    'at most 10⁴ calls to pick',
  ],
  'prep-design-random-pick-with-weight': [
    '1 ≤ w.length ≤ 10⁴',
    '1 ≤ w[i] ≤ 10⁵',
    'pickIndex is called at most 10⁴ times',
  ],
  'prep-design-range-module': [
    '1 ≤ left < right ≤ 10⁹',
    'at most 10⁴ calls in total to addRange, queryRange and removeRange',
  ],
  'prep-tries-implement-trie-methods': [
    '1 ≤ calls ≤ 3·10⁴',
    '1 ≤ |word|, |prefix| ≤ 2000',
    'words and prefixes use lowercase a–z only',
  ],
  'prep-tries-find-distinct-palindromic-sub': [
    '1 ≤ |s| ≤ 300',
    's consists of lowercase English letters',
  ],
  'interval-scheduling': ['0 ≤ n ≤ 10⁴ intervals', '−10⁹ ≤ start ≤ end ≤ 10⁹'],
  'prep-sliding-window-minimum-window-substring': [
    '1 ≤ |s|, |t| ≤ 10⁵',
    's, t: English letters (case-sensitive)',
  ],
  // Reviewed against each reference solution (content review)
  'prep-math-random-number-not-in-array': [
    '0 ≤ maxVal ≤ 10⁵; 0 ≤ blocked.length ≤ 10⁵',
    '−10⁹ ≤ blocked[i] ≤ 10⁹; repeats and values outside [0, maxVal] block nothing extra',
    'seed is any 64-bit integer; return −1 when every value in [0, maxVal] is blocked',
  ],
  'prep-math-reverse-number': [
    '−2³¹ ≤ n ≤ 2³¹ − 1',
    "The reversal keeps n's sign and can pass 2³¹ − 1 (1534236469 → 9646324351); return it as a 64-bit integer, with no clamping",
  ],
  'prep-math-square-root': [
    '0 ≤ x ≤ 2³¹ − 1',
    'Return ⌊√x⌋: the fractional part is dropped (8 → 2)',
  ],
  'prep-math-sum-of-digits': [
    '−2³¹ ≤ n ≤ 2³¹ − 1',
    'The sign is ignored: return the digit sum of |n| (0 → 0)',
  ],
  'prep-streams-io-find-median-in-stream': [
    '1 ≤ number of values ≤ 5·10⁴',
    '−10⁵ ≤ val ≤ 10⁵',
    "an even count's median is the mean of the two middle values and may be fractional",
  ],
  'prep-streams-io-merge-k-sorted-streams-in-one': [
    "0 ≤ k ≤ 10⁴; 0 ≤ each stream's length ≤ 500",
    'total number of values N ≤ 10⁴',
    '−10⁴ ≤ val ≤ 10⁴',
    'each stream is sorted ascending',
  ],
  'prep-streams-io-rate-limiter-iterator': [
    '0 ≤ len(source) ≤ 10⁴',
    '0 < rate ≤ 10³ tokens per second; 1 ≤ burst ≤ 10³',
    'the bucket starts full; next() blocks until a token is available',
    'samples: stepSec is the gap between next() attempts in the animation (the first attempt is at t = 0)',
  ],
  'prep-streams-io-reverse-content-of-file-in-place': [
    '0 ≤ file size ≤ 10⁶ bytes (the reference holds the whole file in memory)',
    'bytes are reversed, not characters, so multi-byte UTF-8 text does not survive',
  ],
  'prep-design-design-in-memory-file-system': [
    '1 ≤ path.length, filePath.length ≤ 100',
    'Paths are absolute: they start with "/" and do not end with "/", except the root "/"',
    'Names contain only lowercase letters, and names within one directory are unique',
    '1 ≤ content.length ≤ 50',
    "At most 300 calls; ls and read only target paths that exist, and a file's parent directory exists",
  ],
  'prep-design-design-parking-system': [
    '0 ≤ big, medium, small ≤ 1000',
    'carType is 1 (big), 2 (medium) or 3 (small)',
    'At most 1000 calls to addCar',
  ],
  'prep-design-design-tic-tac-toe': [
    '2 ≤ n ≤ 100',
    'player is 1 or 2',
    '0 ≤ row, col < n, and every move takes a different, empty cell',
    'At most n² calls to move, and no move is made after a win',
  ],
  'prep-design-detect-squares': [
    'point = [x, y] with 0 ≤ x, y ≤ 1000',
    'At most 3000 calls to add and count in total',
    'Duplicate points are allowed and count as separate points',
  ],
  'prep-design-guess-the-word': [
    '1 ≤ words.length ≤ 100',
    'words[i].length == 6, lowercase English letters, all distinct',
    'secret is one of words; at most 10 calls to guess',
    'The word list is chosen so that a careful guessing strategy finds the secret within 10 guesses',
  ],
  'prep-design-insert-delete-getrandom-o1': [
    '−2³¹ ≤ val ≤ 2³¹ − 1',
    'at most 2·10⁵ calls to insert, remove and getRandom',
    'getRandom is only called while the set is non-empty',
  ],
  'prep-design-load-balancer': [
    '0 ≤ servers.length ≤ 10⁴; server names are unique strings',
    '1 ≤ ops ≤ 10⁵ (next, add, remove)',
    'nextServer on an empty pool returns nothing',
  ],
  'prep-design-log-analyzer': [
    '1 ≤ lines ≤ 10⁵, each line at most 10³ characters',
    'a level token is never the word TOTAL',
    'report() is called after the last ingest',
  ],
  'prep-design-logger-rate-limiter': [
    '0 ≤ timestamp ≤ 10⁹, non-decreasing across calls',
    '1 ≤ message.length ≤ 30',
    'at most 10⁴ calls',
  ],
  'prep-design-meeting-rooms-iii': [
    '1 ≤ n ≤ 100',
    '1 ≤ meetings.length ≤ 10⁵',
    '0 ≤ startᵢ < endᵢ ≤ 5·10⁵; all start times are distinct',
  ],
  'prep-design-my-calendar-i': ['0 ≤ start < end ≤ 10⁹', 'at most 1000 calls to book'],
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': [
    '1 ≤ file length ≤ 500; the file holds English letters and digits',
    '1 ≤ number of read calls ≤ 10',
    '1 ≤ n ≤ 500 in each read call',
  ],
  'prep-design-rle-iterator': [
    '2 ≤ encoding.length ≤ 1000, and encoding.length is even',
    '0 ≤ encoding[i] ≤ 10⁹',
    '1 ≤ n ≤ 10⁹',
    'at most 1000 calls to next',
  ],
  'prep-design-sequentially-ordinal-rank-tracker': [
    'name is 1–10 lowercase English letters, and all names are distinct',
    '1 ≤ score ≤ 10⁵',
    'at most 4·10⁴ calls in total to add and get',
    'get is never called more times than add has been called so far',
  ],
  'prep-design-snapshot-array': [
    '1 ≤ length ≤ 5·10⁴',
    '0 ≤ index < length',
    '0 ≤ val ≤ 10⁹',
    '0 ≤ snapId < the number of snap() calls made so far',
    'at most 5·10⁴ calls in total to set, snap and get',
  ],
  'prep-tries-longest-repeated-substring': [
    '1 ≤ |str| ≤ 2000',
    'str consists of lowercase English letters',
  ],
  'heap-operations': [
    '1 ≤ operations ≤ 10⁴',
    '−10⁹ ≤ value ≤ 10⁹',
    'extract is only called when the heap is non-empty',
  ],
  'prep-database-customers-above-average-spend': [
    'customers with no orders contribute 0 to the average',
    'compare each customer total with the average across all customers',
    'return only totals strictly above the average; row order does not matter',
  ],
  'prep-database-customers-without-orders': [
    'match Orders.customerId to Customer.id, not to a name',
    'distinct customer rows remain distinct even when names repeat',
    'result row order does not matter',
  ],
  'prep-database-department-top-three-salaries': [
    '0 ≤ |Employee| ≤ 10⁴, 1 ≤ |Department| ≤ 10⁴',
    'every Employee.departmentId matches a Department.id',
    'salaries are integers; several employees may share one',
  ],
  'prep-prefix-sum-subarray-sum-equals-k': ['1 ≤ n ≤ 2·10⁴', '−1000 ≤ aᵢ ≤ 1000', '−10⁷ ≤ k ≤ 10⁷'],
  'prep-prefix-sum-array-manipulation': [
    '3 ≤ n ≤ 10⁷',
    '1 ≤ m ≤ 2·10⁵',
    '1 ≤ a ≤ b ≤ n',
    '0 ≤ k ≤ 10⁹',
  ],
  'prep-prefix-sum-continuous-subarray-sum': ['1 ≤ n ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹', '1 ≤ k ≤ 2³¹ − 1'],
  // Reviewed against each reference solution (content review)
  'prep-design-dictionary-and-spell': [
    'Words and prefixes use lowercase letters a–z; words are non-empty, and a prefix may be empty',
    '0 ≤ initial words ≤ 10⁴, each of length ≤ 100',
    '1 ≤ limit ≤ 100',
    'At most 10⁴ calls to addWord, search and suggest',
  ],
  'prep-design-phone-directory': [
    '1 ≤ contacts ≤ 10⁴; numbers are distinct strings of 1–15 digits',
    '0 ≤ prefix length ≤ 15, digits only',
    'at most 10⁵ calls',
  ],
  'prep-design-stock-price-fluctuation': [
    '1 ≤ timestamp, price ≤ 10⁹',
    'at most 10⁵ calls in total to update, current, maximum and minimum',
    'current, maximum and minimum are only called after at least one update',
  ],
  // Reviewed against each reference solution (content review)
  'prep-design-dot-product-of-two-sparse-vectors': [
    'n == nums1.length == nums2.length',
    '1 ≤ n ≤ 10⁵',
    '0 ≤ nums1[i], nums2[i] ≤ 100',
  ],
  'prep-design-exclusive-time-of-functions': [
    '1 ≤ n ≤ 100',
    '1 ≤ logs.length ≤ 500',
    '0 ≤ function_id < n and 0 ≤ timestamp ≤ 10⁹',
    'No two start events share a timestamp, and no two end events share a timestamp',
    'Every start has a matching end, and calls nest properly',
  ],
  'prep-design-design-an-expression-tree-with-evaluate-function': [
    '1 ≤ tokens.length < 100, and tokens.length is odd',
    'Each number is a non-negative integer ≤ 10⁵; the operators are +, -, *, /',
    'The expression is valid, never divides by zero, and every intermediate value has absolute value ≤ 10⁹',
  ],
  'prep-design-tiny-url': [
    '1 ≤ longUrl.length ≤ 10⁴, and longUrl is a valid URL',
    'decode(shortUrl) only needs an answer for links that encode returned',
  ],
  'prep-design-version-control-snapshot': [
    'keys are non-empty strings and values are integers',
    'at most 10³ calls in total to set, get and currentVersion (each set copies the whole map)',
    'get may name any integer version; versions outside 0 … currentVersion() read as (0, false)',
  ],
};

function haystackOf(source: BriefConstraintSource): string {
  return [
    source.id,
    source.title ?? '',
    source.summary ?? '',
    source.pattern ?? '',
    ...(source.tags ?? []),
  ]
    .join(' ')
    .toLowerCase();
}

function tagSet(source: BriefConstraintSource): Set<string> {
  return new Set((source.tags ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean));
}

function hasAny(haystack: string, needles: readonly string[]): boolean {
  return needles.some((needle) => haystack.includes(needle));
}

/** `bst` must be its own token — as a plain substring it matches "substring". */
function mentionsBst(haystack: string): boolean {
  return /(^|[^a-z])bst([^a-z]|$)/.test(haystack);
}

function pushUnique(out: string[], chip: string | undefined): void {
  if (!chip) return;
  const trimmed = chip.trim();
  if (!trimmed || out.includes(trimmed)) return;
  out.push(trimmed);
}

function stringCharsetChip(haystack: string): string {
  if (hasAny(haystack, ['parenthes', 'bracket', '()', 'valid paren'])) return 'chars ∈ ()';
  if (hasAny(haystack, ['binary string', 'bits', '0/1 string', 'generate binary'])) {
    return 'chars ∈ {0, 1}';
  }
  if (hasAny(haystack, ['lr string', 'swap adjacent in lr'])) return 'chars ∈ LRX';
  if (hasAny(haystack, ['string balanced', 'balanced string'])) return 'chars ∈ ab';
  if (hasAny(haystack, ['ip address', 'restore ip'])) return 'digits and dots';
  if (hasAny(haystack, ['strobogrammatic'])) return 'digits 0–9';
  if (hasAny(haystack, ['decode string', 'encoded string', 'expression add'])) {
    return 'letters, digits, brackets';
  }
  if (
    hasAny(haystack, [
      'digit',
      'decode way',
      'numeric',
      'number string',
      'time difference',
      'big string number',
      'multiply string',
      'add two big',
      'atoi',
      'string to integer',
    ])
  ) {
    return 'digits 0–9';
  }
  if (hasAny(haystack, ['regular expression', 'regex', 'wildcard'])) {
    return 'letters plus . *';
  }
  if (
    hasAny(haystack, [
      'lowercase',
      'a-z',
      'anagram',
      'palindrome',
      'ransom',
      'isomorphic',
      'word break',
      'word ladder',
      'common prefix',
      'shifted string',
      'alien',
      'dictionary',
      'string chain',
      'concatenated string',
      'unique character',
      'permutation',
      'subset string',
      'sentence',
    ]) ||
    haystack.includes('prep-strings')
  ) {
    return 'a–z only';
  }
  if (hasAny(haystack, ['letter', 'alphabet', 'words', 'word'])) return 'English letters';
  return 'ASCII text';
}

function designChips(haystack: string, out: string[]): void {
  pushUnique(out, '1 ≤ ops ≤ 10⁵');
  if (hasAny(haystack, ['stack', 'queue', 'deque'])) {
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
  } else if (hasAny(haystack, ['hash', 'map', 'dict', 'lru', 'lfu', 'cache'])) {
    pushUnique(out, '−10⁹ ≤ key, val ≤ 10⁹');
  } else if (hasAny(haystack, ['heap', 'priority'])) {
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
  } else if (hasAny(haystack, ['trie', 'word'])) {
    pushUnique(out, 'a–z keys');
  } else {
    pushUnique(out, '−10⁹ ≤ key/val ≤ 10⁹');
  }
}

/** Infer compact problem bounds from tags/title when nothing is authored. */
export function inferBriefConstraints(source: BriefConstraintSource): string[] {
  const haystack = haystackOf(source);
  const tags = tagSet(source);
  const out: string[] = [];

  const isGrid =
    tags.has('grid') ||
    hasAny(haystack, ['matrix', 'grid', 'board', 'image', 'island', 'sudoku', 'queen']);
  const isTrie = tags.has('trie') || /(^|[\s-])trie([\s-]|$)/.test(haystack);
  const isTree =
    !isTrie &&
    (tags.has('tree') || hasAny(haystack, ['binary-tree', 'binary tree']) || mentionsBst(haystack));
  const isLinkedList =
    tags.has('linked-list') || hasAny(haystack, ['linked-list', 'linked list', 'listnode']);
  const isGraph =
    tags.has('graph') ||
    tags.has('union-find') ||
    tags.has('topological-sort') ||
    tags.has('dijkstra') ||
    tags.has('mst') ||
    hasAny(haystack, [
      'graph',
      'edges',
      'adjacency',
      'course schedule',
      'alien dictionary',
      'word ladder',
      'similar string group',
    ]);
  // Avoid false positives from titles like "smallest letter greater than target".
  const isString =
    tags.has('string') ||
    hasAny(haystack, [
      'string',
      'substring',
      'anagram',
      'palindrome',
      'word break',
      'word ladder',
      'parentheses',
      'ransom',
      'isomorphic',
    ]) ||
    source.id.startsWith('prep-strings');
  const isIntervals =
    tags.has('intervals') || hasAny(haystack, ['interval', 'meeting', 'calendar']);
  const isBacktracking =
    tags.has('backtracking') ||
    hasAny(haystack, ['permutation', 'combination', 'subset', 'sudoku']);
  const isMath =
    tags.has('math') ||
    tags.has('bitmask') ||
    tags.has('bit-manipulation') ||
    hasAny(haystack, ['prime', 'factorial', 'pow(', 'sqrt', 'modulo', 'digit dp']);
  const isHeap =
    tags.has('heap') || tags.has('priority-queue') || hasAny(haystack, ['heap', 'kth']);
  const isDesign = tags.has('design');
  const isStackQueue =
    tags.has('stack') || tags.has('queue') || hasAny(haystack, ['stack', 'queue', 'monotonic']);
  const isDp = tags.has('dynamic-programming') || tags.has('dp');
  const isSorted = hasAny(haystack, ['sorted', 'non-decreasing', 'nondecreasing', 'ascending']);
  const isTwoSeq = hasAny(haystack, [
    'two array',
    'two-array',
    'two sorted',
    'nums1',
    'nums2',
    'intersection of two',
    'merge two',
    'of two sorted',
  ]);
  const isPositive = hasAny(haystack, ['positive', 'non-negative', 'nonnegative', 'natural']);
  const isBinaryMatrix = hasAny(haystack, [
    'binary matrix',
    '0/1',
    '0-1',
    'ones and zeros',
    'island',
    'maximal square',
    'maximal rectangle',
  ]);
  const isSmallN =
    isBacktracking ||
    hasAny(haystack, ['n-queens', 'n queens', 'sudoku', 'permutation', 'combination', 'subset']);

  if (isGrid) {
    pushUnique(out, isSmallN && haystack.includes('queen') ? '1 ≤ n ≤ 9' : '1 ≤ R, C ≤ 10³');
    pushUnique(
      out,
      isBinaryMatrix || haystack.includes('island') ? 'cells ∈ {0, 1}' : '−10⁹ ≤ cell ≤ 10⁹',
    );
    if (haystack.includes('sudoku')) pushUnique(out, '9×9 board');
  } else if (isTrie) {
    pushUnique(out, '1 ≤ words ≤ 10⁴');
    pushUnique(out, '1 ≤ |word| ≤ 10³');
    pushUnique(out, 'a–z only');
  } else if (isTree) {
    pushUnique(out, '0 ≤ nodes ≤ 10⁴');
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
    if (mentionsBst(haystack) || haystack.includes('binary search tree')) {
      pushUnique(out, 'BST ordered');
    }
  } else if (isLinkedList) {
    pushUnique(out, '0 ≤ nodes ≤ 10⁴');
    pushUnique(out, '−10⁹ ≤ val ≤ 10⁹');
    if (haystack.includes('cycle')) pushUnique(out, 'may contain a cycle');
  } else if (isGraph) {
    if (hasAny(haystack, ['word ladder', 'similar string', 'alien dictionary'])) {
      pushUnique(out, '1 ≤ |words| ≤ 5000');
      pushUnique(out, 'equal word lengths');
      pushUnique(out, 'a–z only');
    } else {
      pushUnique(out, '1 ≤ n ≤ 10⁴');
      pushUnique(out, '0 ≤ edges ≤ 10⁵');
      if (hasAny(haystack, ['dijkstra', 'shortest path', 'distance'])) {
        // Dijkstra's greedy settle is only sound for non-negative weights.
        pushUnique(out, '0 ≤ weight ≤ 10⁴');
      } else if (hasAny(haystack, ['weight', 'cost', 'bellman', 'floyd'])) {
        pushUnique(out, '−10⁴ ≤ weight ≤ 10⁴');
      }
    }
  } else if (isIntervals) {
    pushUnique(out, '1 ≤ n ≤ 10⁴ intervals');
    pushUnique(out, '−10⁹ ≤ start ≤ end ≤ 10⁹');
  } else if (isDesign) {
    designChips(haystack, out);
  } else if (isString || (isStackQueue && hasAny(haystack, ['string', 'decode', 'parenthes']))) {
    if (isSmallN) {
      pushUnique(out, '1 ≤ n ≤ 15');
    } else if (
      isDp &&
      hasAny(haystack, ['edit', 'lcs', 'subsequence', 'regex', 'regular expression'])
    ) {
      pushUnique(out, '1 ≤ n, m ≤ 1000');
    } else {
      pushUnique(out, '1 ≤ n ≤ 10⁵');
    }
    pushUnique(out, stringCharsetChip(haystack));
    if (isDp) pushUnique(out, 'answer fits 32-bit int');
  } else if (
    (isMath || tags.has('math')) &&
    (isString ||
      hasAny(haystack, ['string number', 'multiply string', 'big string', 'string to integer']))
  ) {
    pushUnique(out, '1 ≤ n, m ≤ 10⁴');
    pushUnique(out, 'digit strings');
  } else if (isMath && !tags.has('array') && !isHeap && !isDp) {
    if (hasAny(haystack, ['prime', 'factor', 'sieve'])) {
      pushUnique(out, '1 ≤ n ≤ 10⁷');
    } else if (hasAny(haystack, ['perfect square', 'square'])) {
      pushUnique(out, '1 ≤ n ≤ 10⁴');
    } else if (hasAny(haystack, ['pow', 'power', 'exponent'])) {
      pushUnique(out, '−100 ≤ x ≤ 100');
      pushUnique(out, '−2³¹ ≤ n ≤ 2³¹−1');
    } else {
      pushUnique(out, '1 ≤ n ≤ 10⁹');
    }
    pushUnique(out, isPositive ? 'n ≥ 1' : 'result fits 64-bit int');
  } else if (isHeap) {
    pushUnique(out, '1 ≤ n ≤ 10⁵');
    pushUnique(out, '−10⁹ ≤ aᵢ ≤ 10⁹');
    if (haystack.includes('kth') || /\bk\b/.test(haystack)) pushUnique(out, '1 ≤ k ≤ n');
  } else if (isStackQueue && !isString) {
    pushUnique(out, '1 ≤ n ≤ 10⁵');
    pushUnique(out, '−10⁹ ≤ aᵢ ≤ 10⁹');
  } else {
    // Default sequence / array / dp / binary-search / sorting family.
    if (isTwoSeq) {
      pushUnique(out, isSmallN ? '1 ≤ n, m ≤ 20' : '1 ≤ n, m ≤ 10⁵');
    } else if (isDp && hasAny(haystack, ['path', 'grid', 'matrix'])) {
      pushUnique(out, '1 ≤ m, n ≤ 100');
    } else {
      pushUnique(out, isSmallN ? '1 ≤ n ≤ 15' : '1 ≤ n ≤ 10⁵');
    }
    if (isPositive) {
      pushUnique(out, 'aᵢ ≥ 0');
    } else {
      pushUnique(out, '−10⁹ ≤ aᵢ ≤ 10⁹');
    }
    if (isSorted) pushUnique(out, 'sorted ascending');
    if (isDp) pushUnique(out, 'answer fits 32-bit int');
  }

  // Shared refinements when we still have room.
  if (out.length < 3 && isSorted && !out.some((chip) => chip.includes('sorted'))) {
    pushUnique(out, 'sorted ascending');
  }
  if (
    out.length < 3 &&
    isPositive &&
    !out.some((chip) => chip.includes('≥ 0') || chip.includes('≥ 1') || chip.includes('positive'))
  ) {
    pushUnique(out, 'values ≥ 0');
  }

  // Always ship at least two specific chips.
  if (out.length < 2) pushUnique(out, '1 ≤ n ≤ 10⁵');
  if (out.length < 2) pushUnique(out, '−10⁹ ≤ values ≤ 10⁹');

  return out.slice(0, 4);
}

/** Resolve bounds: curated/override/generated first, else infer. */
export function resolveBriefConstraints(
  source: BriefConstraintSource,
  options: {
    override?: readonly string[];
    generated?: readonly string[];
    /** Extra ids to probe in CURATED_CONSTRAINTS (pluginId + item id). */
    curatedIds?: readonly string[];
  } = {},
): string[] {
  const curated =
    normalizeConstraints(CURATED_CONSTRAINTS[source.id]) ??
    (options.curatedIds ?? []).reduce<string[] | undefined>((found, id) => {
      return found ?? normalizeConstraints(CURATED_CONSTRAINTS[id]);
    }, undefined);
  // An authored list is the problem's real bounds: a one-line list (a lone n)
  // is complete, and padding it with inferred chips invented contradictions
  // such as "1 ≤ n ≤ 8" next to "1 ≤ n ≤ 10⁵".
  const authored = normalizeConstraints(options.override) ?? curated;
  if (authored) return authored.slice(0, 6);
  const picked = normalizeConstraints(options.generated) ?? inferBriefConstraints(source);

  // Guarantee a usable Bounds row for generated and inferred bounds.
  if (picked.length >= 2) return picked.slice(0, 4);
  const inferred = inferBriefConstraints(source);
  for (const chip of inferred) {
    if (picked.length >= 2) break;
    if (!picked.includes(chip)) picked.push(chip);
  }
  if (picked.length < 2) picked.push('1 ≤ n ≤ 10⁵');
  if (picked.length < 2) picked.push('−10⁹ ≤ values ≤ 10⁹');
  return picked.slice(0, 4);
}

export function normalizeConstraints(
  constraints: readonly string[] | undefined,
): string[] | undefined {
  if (!constraints?.length) return undefined;
  const cleaned = constraints.map((line) => line.trim()).filter(Boolean);
  return cleaned.length > 0 ? cleaned : undefined;
}
