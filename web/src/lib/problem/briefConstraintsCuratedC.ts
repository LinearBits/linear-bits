export const CURATED_CONSTRAINTS_C: Readonly<Record<string, readonly string[]>> = {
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
