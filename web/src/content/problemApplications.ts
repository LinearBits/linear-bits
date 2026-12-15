import { hasOwn } from '@/lib/runtime/hasOwn';

/** One-line real use for each problem brief, shown under Watch Out. */
const PROBLEM_APPLICATIONS: Readonly<Record<string, string>> = {
  'binary-search':
    'Look up a price in a sorted catalog by halving the remaining shelf until the tag matches or the shelf is empty.',
  'binary-search-recursive':
    'A phone book lookup where each call keeps one half of the remaining page range and throws the other half away.',
  'bubble-sort':
    'A nearly sorted feed: swap neighbors and stop the moment a pass finds nothing out of order.',
  'burst-balloons':
    'Order the bursts in a row of bonus balloons so each pop scores the neighbors still standing.',
  'climbing-stairs':
    'Count the ways a person can climb a staircase taking one or two steps at a time.',
  'coin-change': 'Make exact change with the fewest coins when every denomination can be reused.',
  'count-palindromic-substrings':
    'Count every mirrored phrase inside a message, including the single letters.',
  'course-schedule': 'Order training modules so each one is taken only after its prerequisites.',
  'decode-ways':
    'Count how many ways a digit code can be read as letters when pairs may form one letter.',
  'department-salaries-core':
    'List the people whose pay is among the three highest distinct salaries in their department.',
  dijkstra:
    'Route a delivery truck from one depot to every stop when road times are never negative.',
  'edit-distance':
    'Count the fewest inserts, deletes, and swaps that turn one word into another, as a spell checker does.',
  'file-line-iterator-core':
    'Read a log one line at a time without pulling the whole file into memory.',
  'frequency-counts-core': 'Tally how often each product id appears in a scan of the warehouse.',
  'heap-operations':
    'Keep the cheapest open bid on top while new bids arrive and the winner is taken off.',
  'heap-sort':
    'Pull the next largest job from a fixed buffer in guaranteed time, with no extra array.',
  'house-robber':
    'Pick the highest-value houses on a street when neighboring houses cannot both be chosen.',
  'imp-0-01-bfs-shortest-reach': 'Measure hop counts on a network where every link costs the same.',
  'imp-0-02-clone-graph':
    'Duplicate a social graph so the copy has the same people and friendships and shares nothing with the original.',
  'imp-0-03-find-shortest-path-with-bfs':
    'Find a route with the fewest roads between two cities on an unweighted map.',
  'imp-0-04-graph-traversal':
    'Visit every reachable page from a start page once, either depth first or breadth first.',
  'imp-0-05-has-path-from-source-to-destination':
    'Ask whether a packet can travel from one host to another at all.',
  'imp-0-06-print-all-paths-from-source-to-destination':
    'List every route between two stations that never repeats a stop.',
  'imp-0-07-shortest-distance-from-all-buildings':
    'Pick an empty lot whose total walking distance to every building is the smallest.',
  'imp-1-subset-component':
    'Score every subset of bit-masks by how many separate clusters its linked bits form.',
  'imp-10-word-ladder':
    'Change one letter at a time to turn a start word into a target with the shortest chain.',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati':
    'Cross a city grid while clearing at most a budget of blocked cells, in the fewest steps.',
  'imp-12-shortest-path-in-binary-matrix':
    'Walk an open grid from corner to corner in the fewest steps, including diagonals.',
  'imp-13-robot-room-cleaner':
    'Clean an unknown room using only move and turn, walking back after each dead end.',
  'imp-14-the-earliest-moment-when-everyone-become-friends':
    'Find the first moment a friendship log connects every person into one group.',
  'imp-15-find-all-possible-recipes-from-given-supplies':
    'List every recipe you can cook when finished dishes may become ingredients for others.',
  'imp-16-detonate-the-maximum-bombs':
    'Choose the first bomb so its blast chain sets off as many others as possible.',
  'imp-17-maximal-network-rank':
    'Pick the city pair whose combined roads, counting a road between them once, is the largest.',
  'imp-18-number-of-good-paths':
    'Count tree paths whose endpoints share a value that nothing in between exceeds.',
  'imp-19-maximum-score-of-a-node-sequence':
    'Find the highest-scoring walk of exactly four distinct nodes on an undirected graph.',
  'imp-2-alien-dictionary':
    'Recover a letter order that explains why a dictionary of words is already sorted.',
  'imp-22-find-degree-of-vertex': 'Count how many wires touch one socket in a circuit diagram.',
  'imp-23-detect-cycle':
    'Detect whether a workflow of tasks can loop back to a task already in progress.',
  'imp-25-critical-connections-in-a-network':
    'Find the network links whose failure would split some servers off from the rest.',
  'imp-27-combinations': 'List every lineup of k players chosen from a roster, ignoring order.',
  'imp-28-combination-of-subset-strings':
    'Generate every length-k code when each position may reuse any character from the alphabet.',
  'imp-29-combination-sum-ii':
    'List each distinct set of items that adds to a budget, using each item at most once.',
  'imp-3-remove-invalid-parentheses':
    'Delete as few parentheses as possible and list every distinct string that becomes valid.',
  'imp-30-decode-numbers':
    'List every way a digit string can be split into letter codes from 1 to 26.',
  'imp-31-expression-add-operators':
    'Insert plus, minus, or times between digits so the expression equals a target.',
  'imp-32-generate-binary-strings': 'List every n-bit pattern a set of switches can show.',
  'imp-33-strobogrammatic-number-ii':
    'List every n-digit number that still reads correctly after a 180 degree turn.',
  'imp-34-generate-parentheses':
    'List every way to place n pairs of parentheses so they stay balanced.',
  'imp-36-letter-combinations-of-a-phone-number':
    'List every word a phone keypad could spell from a sequence of digits.',
  'imp-37-maximum-length-of-a-concatenated-string-with-uni':
    'Join words so the result has no repeated letter and is as long as possible.',
  'imp-38-nested-list-weight-sum':
    'Score a nested bill of materials by multiplying each part by how deeply it is nested.',
  'imp-39-different-ways-to-add-parentheses':
    'Evaluate an arithmetic expression under every way of grouping its operators.',
  'imp-4-floyd-city-of-blinding-lights':
    'Answer many shortest-route questions on a small city map after one all-pairs pass.',
  'imp-40-restore-ip-addresses': 'Split a digit string into every valid four-part IPv4 address.',
  'imp-41-permutations': 'List every order a set of distinct tasks can be scheduled.',
  'imp-42-cartesian-product-of-multiple-arrays':
    'List every combination that picks exactly one option from each menu.',
  'imp-43-permutations': 'List every rearrangement of the letters in a short password.',
  'imp-44-word-search':
    'Find whether a word can be traced through adjacent letters on a grid without reusing a cell.',
  'imp-45-word-search-ii': 'Find every dictionary word that can be traced on one letter board.',
  'imp-46-search-in-rotated-sorted-array':
    'Find a record in a sorted log that was rotated, by always discarding the unsorted half.',
  'imp-47-maximum-length-of-ribbon-cut':
    'Cut ribbons into the longest equal pieces that still yield at least k pieces.',
  'imp-48-find-smallest-letter-greater-than-target':
    'In a sorted alphabet strip, find the next letter after a target, wrapping to the start.',
  'imp-49-kth-largest-element-in-an-array':
    'Find the k-th highest score without sorting the whole leaderboard.',
  'imp-5-swim-in-rising-water':
    'Cross a rising-water grid on a path whose highest cell is as low as possible.',
  'imp-50-find-right-interval':
    'For each booking, find the next interval that starts at or after it ends.',
  'imp-51-missing-number-in-arithmetic-progression':
    'Find the one missing term in an otherwise even sequence of readings.',
  'imp-52-missing-number':
    'Find the one id missing from a nearly complete range of serial numbers.',
  'imp-53-find-first-and-last-position-of-element-in-sorte':
    'Find the first and last page where a sorted index lists the same term.',
  'imp-54-find-peak-element':
    'Find any local high point in a terrain of readings by walking uphill from the middle.',
  'imp-55-leftmost-column-with-at-least-a-one':
    'In a matrix of sorted rows, find the leftmost column that contains a 1.',
  'imp-56-squares-of-a-sorted-array':
    'Square a sorted list of temperatures, including negatives, and keep the squares sorted.',
  'imp-57-check-if-an-original-string-exists-given-two-enc':
    'Check whether two encoded strings can be the same message once digit runs expand.',
  'imp-59-coin-change':
    'Make an amount with the fewest coins from a till that can reuse each coin.',
  'imp-60-coin-change-ii':
    'Count the ways to make an amount when the order of coins does not matter.',
  'imp-62-filling-bookcase-shelves':
    'Shelve books in order, choosing line breaks so the total shelf height is as small as possible.',
  'imp-63-0-1-knapsack':
    'Pack a knapsack for the most value when each item can be taken at most once.',
  'imp-64-perfect-squares': 'Write a number as a sum of as few perfect squares as possible.',
  'imp-65-longest-common-subsequence':
    'Find how much of two documents is the same when gaps are allowed but order must hold.',
  'imp-66-longest-increasing-subsequence':
    'Find the longest chain of rising measurements, not necessarily contiguous.',
  'imp-67-longest-palindromic-subsequence':
    'Find the longest mirrored sequence you can keep by deleting letters from a string.',
  'imp-68-longest-string-chain':
    'Chain words where each word adds exactly one letter to the word before it.',
  'imp-69-longest-valid-parentheses':
    'Find the longest stretch of a formula whose parentheses are properly matched.',
  'imp-70-maximal-rectangle': 'Find the largest rectangle of 1s inside a binary floor plan.',
  'imp-71-maximal-square': 'Find the largest square of solid 1s in a binary image.',
  'imp-72-maximum-and-sum-of-array':
    'Assign numbers to slots, at most two each, to maximize the sum of bitwise ANDs.',
  'imp-73-maximum-number-of-points-with-cost':
    'Pick one cell per row of a score grid, paying the distance from the cell chosen above.',
  'imp-74-minimum-path-sum':
    'Walk a cost grid from the top-left to the bottom-right, moving only right or down, as cheaply as possible.',
  'imp-75-minimum-deletions-to-make-string-balanced':
    'Delete as few letters as possible so every a comes before every b.',
  'imp-76-distinct-subsequences':
    'Count how many ways a short pattern appears as a subsequence of a longer text.',
  'imp-77-unique-paths': 'Count the routes across a grid when you may only step right or down.',
  'imp-78-decode-ways':
    'Count the ways a numeric message can be split into letter codes from 1 through 26.',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-':
    'Split a list of weights into two groups whose totals are as close as possible.',
  'imp-8-merging-communities':
    "Merge friend groups and answer how large a person's community is after each join.",
  'imp-80-race-car':
    'Reach a target position with a car that accelerates by doubling speed or reverses.',
  'imp-81-range-sum-query-2d-immutable':
    'Answer many rectangle-sum questions on a fixed spreadsheet after one precompute.',
  'imp-82-regular-expression-matching':
    'Match a string against a pattern that allows any-character dots and star repeats.',
  'imp-83-sentence-screen-fitting':
    'Count how many times a sentence fits on a screen of fixed rows and columns.',
  'imp-84-student-attendance-record-ii':
    'Count attendance strings of a given length that stay within the absence and late rules.',
  'imp-85-valid-palindrome-iii':
    'Decide whether a string can become a palindrome after at most k deletions.',
  'imp-9-similar-string-groups':
    'Group words that are equal or one swap apart, including words linked through a chain.',
  'insertion-sort': 'Slide each new score into a board that is already almost sorted.',
  'interval-scheduling':
    'Book the most non-overlapping jobs on one calendar by always taking the one that ends soonest.',
  'is-bipartite':
    'Split a contact graph into two teams so every relationship runs between the teams.',
  'linked-list-cycle':
    'Detect a loop in a one-way chain of requests without storing every node you have seen.',
  'longest-common-subsequence':
    'Measure how much of two DNA strands matches when gaps are allowed but order is kept.',
  'longest-increasing-subsequence':
    'Find the longest rising trend in a series of prices, skipping days that do not fit.',
  'longest-substring': 'Find the longest stretch of a log with no repeated character.',
  'lru-cache-core':
    'Keep a fixed-size cache that drops the item unused for the longest time when a new key arrives.',
  'max-subarray-sum-k': 'Find the busiest k-minute window in a stream of per-minute counts.',
  'maximal-square': 'Find the largest solid square of occupied cells in a binary map.',
  'merge-intervals-core':
    'Merge overlapping meeting blocks on a calendar into the few ranges that remain.',
  'merge-sort':
    'Stably merge two sorted shipment logs, keeping equal items in their original order.',
  'minimum-path-sum':
    'Route a robot across a toll grid, stepping only right or down, for the smallest total toll.',
  'minimum-window-substring-core':
    'Find the shortest headline that still contains every required letter, with repeats.',
  'n-queens': 'Place n queens on a chessboard so no two share a row, column, or diagonal.',
  'number-of-islands': 'Count separate land masses in a satellite grid of water and land.',
  'partition-equal-subset-sum':
    'Decide whether a set of weights can be split into two groups with the same total.',
  'powx-n-core':
    'Raise a base to a huge power by squaring, instead of multiplying once per exponent.',
  'prep-arrays-find-duplicate-and-missing':
    'From a set of ids that should be 1 through n, name the one repeated id and the one missing id.',
  'prep-arrays-find-duplicate-number':
    'Find the repeated door number in a hallway where values point at the next door.',
  'prep-arrays-find-intersection-of-two-sorted':
    'List the values that appear on both of two already-sorted tapes.',
  'prep-arrays-find-majority-element':
    'Find the choice that has more than half the votes by cancelling rival pairs.',
  'prep-arrays-jump-game':
    'See whether you can reach the last platform when each pad tells you how far you may jump.',
  'prep-arrays-max-product-of-subarray':
    'Find the contiguous run of factors whose product is the largest, including sign flips.',
  'prep-arrays-max-profit-selling-stocks':
    'Buy and sell a stock once for the best profit by remembering the cheapest price so far.',
  'prep-arrays-max-rectangle-in-histogram':
    'Find the largest rectangle that fits under a skyline of bar heights.',
  'prep-arrays-max-sum-of-subarray-size-k':
    'Find the k-day window with the highest total in a sequence of daily totals.',
  'prep-arrays-merge-two-sorted-arrays':
    'Merge two sorted lists into one sorted list, writing from the back so nothing is overwritten.',
  'prep-arrays-move-all-zeros-to-end':
    'Pack the real readings to the front of a buffer and slide the zeros to the end.',
  'prep-arrays-next-permutation':
    'Advance a lock combination to the next larger arrangement of the same digits.',
  'prep-arrays-remove-duplicates-in-place':
    'Shrink a sorted list so each value is kept only once, without a second array.',
  'prep-arrays-reverse-array': 'Reverse a playlist in place by swapping tracks from both ends.',
  'prep-arrays-rotate-array': 'Rotate a buffer by k places using reversals, with no extra array.',
  'prep-arrays-self-exclude-product':
    'For each price, compute the product of every other price without using division.',
  'prep-arrays-task-scheduler':
    'Schedule tasks with a cooldown so the same task never runs again too soon.',
  'prep-arrays-trap-most-water':
    'Choose two walls of a tank that hold the most water, moving the shorter wall inward.',
  'prep-arrays-trap-rain-water':
    'Measure how much rain a row of bars can trap between their heights.',
  'prep-arrays-two-sum': 'Find the two line items in an unsorted ledger that add up to a target.',
  'prep-design-amount-of-new-area-painted-each-day':
    "Report how much fresh wall each day's paint covers after earlier days are skipped.",
  'prep-design-design-an-expression-tree-with-evaluate-function':
    'Build a calculator tree from a postfix expression and evaluate it.',
  'prep-design-design-in-memory-file-system':
    'Keep an in-memory filesystem that lists directories and appends file contents by path.',
  'prep-design-design-parking-system':
    'Admit cars into big, medium, and small spots, refusing a car when its size is full.',
  'prep-design-design-tic-tac-toe':
    'Detect the winning move on a large board by tracking each row, column, and diagonal.',
  'prep-design-detect-squares':
    'Count how many stored points complete an axis-aligned square with a query corner.',
  'prep-design-dictionary-and-spell':
    'Store words so you can check a spelling and suggest the first matches of a prefix.',
  'prep-design-dot-product-of-two-sparse-vectors':
    'Multiply two mostly empty vectors by walking only the nonzero coordinates.',
  'prep-design-exclusive-time-of-functions':
    'From a single-thread log, charge each function only the time it actually ran.',
  'prep-design-find-median-from-data-stream':
    'Report the median after every new measurement in a stream that never stops.',
  'prep-design-find-servers-that-handled-most-number-of-requests':
    'Assign timed jobs to the next free server and name the servers that handled the most.',
  'prep-design-guess-the-word':
    'Find a secret word in a few guesses by picking the word that splits the remaining list best.',
  'prep-design-insert-delete-getrandom-o1':
    'Keep a set that can insert, delete, and draw a uniform random member in constant time.',
  'prep-design-load-balancer':
    'Hand the next request to servers in turn, staying fair as servers are added and removed.',
  'prep-design-log-analyzer': 'Count log lines by severity as they arrive, plus a running total.',
  'prep-design-logger-rate-limiter':
    'Print a message only if that same message has not printed in the last 10 seconds.',
  'prep-design-meeting-rooms-iii':
    'Assign meetings to numbered rooms, delaying when needed, and name the busiest room.',
  'prep-design-my-calendar-i':
    'Accept a booking only when it does not overlap a meeting already on the calendar.',
  'prep-design-phone-directory':
    'Look up a contact by exact number and list everyone whose number starts with a prefix.',
  'prep-design-random-pick-index':
    'Pick a uniform random index of a target value when you do not know how many matches exist.',
  'prep-design-random-pick-with-weight':
    'Draw an item with probability proportional to its weight.',
  'prep-design-range-module':
    'Track huge half-open ranges so you can add, remove, and ask whether a span is fully covered.',
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times':
    'Read a file n characters at a time when the underlying reader only returns four, keeping the leftovers.',
  'prep-design-rle-iterator':
    'Walk a run-length encoded tape and return the last value consumed by each request, without expanding it.',
  'prep-design-sequentially-ordinal-rank-tracker':
    'After each new score, answer the next rank in a best-first list that keeps growing.',
  'prep-design-snapshot-array':
    'Take snapshots of a huge array and later read a cell as it was at a chosen snapshot.',
  'prep-design-stock-price-fluctuation':
    'Correct a stock price by timestamp and still answer the current, highest, and lowest prices.',
  'prep-design-tiny-url':
    'Issue a short code for a long URL and resolve that same code back to the original.',
  'prep-design-version-control-snapshot':
    'Save a new version of a key-value map on every write and read any earlier version.',
  'prep-hash-maps-find-k-closest-to-center': 'Return the k map pins closest to the origin.',
  'prep-hash-maps-find-kth-largest':
    'Find the k-th largest reading without sorting the entire sample.',
  'prep-hash-maps-find-most-popular-cost-books':
    'List every book whose price is the price shared by the most books.',
  'prep-hash-maps-find-top-k-frequent-elements':
    'Surface the k values that show up most often in a click log.',
  'prep-hash-maps-find-top-k-tweet-words-in-last':
    'Name the k most common words tweeted inside a recent time window.',
  'prep-hash-maps-find-x-to-make-array-sum-to-k':
    'Find the smallest cap so that clipping every value at that cap still reaches a target sum.',
  'prep-hash-maps-find-year-with-most-population':
    'Find the earliest year when the most people in a birth-and-death list are alive.',
  'prep-hash-maps-object-as-key':
    'Join grades to students when identity is the whole record, not a single field.',
  'prep-hash-maps-remove-duplicate-contacts':
    'Merge contacts that share an email, even through a chain, into one person.',
  'prep-hash-maps-sort-pairs':
    'Rebuild a single trip from origin-destination tickets that are handed over out of order.',
  'prep-intervals-count-intervals-range':
    'Count the distinct integers covered by a pile of overlapping ranges.',
  'prep-intervals-distance-of-nearest-stores':
    'For each customer, report the squared distance to the nearest store.',
  'prep-intervals-draw-skyline':
    'Trace the outline of overlapping buildings as the height changes along the ground.',
  'prep-intervals-insert-interval':
    'Insert one new meeting into an already merged calendar and merge whatever it touches.',
  'prep-intervals-is-overlapped':
    'Decide whether two rectangles share area, ignoring edges that only touch.',
  'prep-intervals-is-square':
    'Check whether four points are the corners of a square, even if the square is rotated.',
  'prep-intervals-meeting-rooms-ii':
    'Find how many rooms a set of meetings needs at the busiest moment.',
  'prep-intervals-schedule-meetings':
    'See whether one person can attend every meeting without two of them overlapping.',
  'prep-intervals-weighted-job-scheduler':
    'Pick non-overlapping jobs for the most profit, not merely the most jobs.',
  'prep-linked-lists-add-two-numbers':
    'Add two big integers stored digit by digit, ones place first, carrying as you go.',
  'prep-linked-lists-copy-list-with-random-pointer':
    'Clone a list whose nodes also point at arbitrary other nodes, using no extra map.',
  'prep-linked-lists-deep-copy-random-pointers':
    'Deep-copy a playlist where each track may also point at a random other track.',
  'prep-linked-lists-delete-every-kth-node-in-dll':
    'Walk a two-way list and remove every k-th node from both directions.',
  'prep-linked-lists-delete-node':
    'Delete a node when you hold only that node, by copying the next node over it.',
  'prep-linked-lists-detect-loop':
    'Find where a looping conveyor belt starts, using only two walkers.',
  'prep-linked-lists-find-intersection-of-two-lists':
    'Find the first shared node of two lists that merge into one tail.',
  'prep-linked-lists-find-node': 'Find the first node in a one-way list that holds a given value.',
  'prep-linked-lists-flatten-doubly-linked-list':
    'Flatten a nested two-way list so each child list sits between its parent and the old next node.',
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list':
    'Insert a value into a sorted ring so the ring stays sorted.',
  'prep-linked-lists-last-men-standing':
    'Find the last person left when every k-th person in a circle is removed.',
  'prep-linked-lists-merge-k-sorted-lists':
    'Merge many sorted shipment lists into one sorted list.',
  'prep-linked-lists-merge-two-sorted-lists':
    'Zip two sorted lists into one by always taking the smaller head.',
  'prep-linked-lists-print-from-end':
    'Print a one-way list from the tail back to the head without reversing the links.',
  'prep-linked-lists-reverse-linked-list': 'Reverse a one-way chain of nodes in place.',
  'prep-linked-lists-reverse-nodes-in-k-group':
    'Reverse a list in blocks of k, leaving a short tail as it is.',
  'prep-linked-lists-sort-linked-list':
    'Sort a one-way list by splitting, sorting the halves, and merging them.',
  'prep-math-add-binary': 'Add two binary strings that are too long to fit in a machine word.',
  'prep-math-add-two-big-string-numbers': 'Add two decimal numbers that have thousands of digits.',
  'prep-math-base-26-encoding': 'Turn a column number into an Excel-style letter label such as AA.',
  'prep-math-basic-calculator-ii':
    'Evaluate a calculator string where times and divide happen before plus and minus.',
  'prep-math-cinema-seat-allocation':
    'Count how many families of four fit in a cinema when a few seats are already reserved.',
  'prep-math-convert-decimal-to-base-n': 'Write an integer in a chosen base from 2 through 16.',
  'prep-math-convert-integer-to-roman-numeral': 'Print a year as a standard Roman numeral.',
  'prep-math-convert-string-to-integer':
    'Parse a leading integer from messy text and clamp it to a 32-bit range.',
  'prep-math-count-set-bits-in-number': 'Count the 1 bits in a hardware flag word.',
  'prep-math-factorial-number':
    'Compute n factorial for a small n by multiplying a running product.',
  'prep-math-fibonacci-number':
    'Compute a Fibonacci number from the two terms before it, without a full table.',
  'prep-math-find-missing-number':
    'Find the one missing id in a set that should contain every value from 0 through n.',
  'prep-math-find-single-number':
    'Find the sensor id that appears once when every other id is paired.',
  'prep-math-fizzbuzz': 'Label each count with Fizz, Buzz, or both when it is divisible by 3 or 5.',
  'prep-math-hamming-distance': 'Count how many bit positions differ between two flags.',
  'prep-math-integer-to-english-words': 'Read a number aloud in English, group by group.',
  'prep-math-is-binary': 'Check whether a capacity is an exact power of two.',
  'prep-math-is-odd-number': 'Check whether an integer is odd by looking at its lowest bit.',
  'prep-math-is-palindromic-number':
    'Check whether a ticket number reads the same forwards and backwards.',
  'prep-math-is-strobogrammatic-number':
    'Check whether a digit code still looks right after a half turn.',
  'prep-math-k-closest-points-to-origin':
    'Return the k map points closest to a depot at the origin.',
  'prep-math-log-two': 'Find how many times a size can be halved before it reaches 1.',
  'prep-math-maximum-number-of-visible-points':
    'Aim a camera with a fixed angle so it sees as many landmarks as possible.',
  'prep-math-maximum-split-of-positive-even-integers':
    'Split an even total into as many distinct positive even parts as possible.',
  'prep-math-maximum-swap':
    'Swap two digits of an amount at most once to make the largest possible number.',
  'prep-math-minimum-cost-to-set-cooking-time':
    'Type a microwave time as cheaply as possible, counting moves and button presses.',
  'prep-math-minimum-moves-to-equal-array-elements':
    'Level every pile down to the shortest one, counting each unit removed.',
  'prep-math-multiply-string-numbers': 'Multiply two huge decimal strings digit by digit.',
  'prep-math-multiply-strings':
    'Multiply two numbers given as strings without a big-integer library.',
  'prep-math-next-greater-element-iii':
    'Find the next larger amount that uses exactly the same digits.',
  'prep-math-power-two': 'Check whether a buffer size is a positive power of two.',
  'prep-math-power-x-of-y':
    'Compute a power with a handful of squarings instead of one multiply per step.',
  'prep-math-prime-number':
    'Test whether a number is prime by checking divisors only up to its square root.',
  'prep-math-random-number':
    'Draw a uniform random integer from an inclusive range with a seeded generator.',
  'prep-math-random-number-not-in-array':
    'Draw a uniform id from a range while skipping ids that are already taken.',
  'prep-math-reverse-number': 'Reverse the digits of an account number and keep its sign.',
  'prep-math-square-root': 'Find the greatest integer whose square does not exceed a given area.',
  'prep-math-sum-of-digits': 'Add the decimal digits of an integer, ignoring its sign.',
  'prep-matrices-battleships-in-a-board':
    "Count ships on a board by marking each ship's top-left cell once.",
  'prep-matrices-check-if-word-can-be-placed-in-crossword':
    'See whether a word fills a whole gap between walls on a crossword, in either direction.',
  'prep-matrices-diagonal-traverse': 'Read a matrix in zigzag diagonals, bouncing off the borders.',
  'prep-matrices-fill-rows-and-columns-with-1s':
    'Paint every row and column that already holds a mark, using the first row and column as notes.',
  'prep-matrices-find-path-between-cells':
    'Find any open path between two cells on a grid of walls.',
  'prep-matrices-longest-increasing-path':
    'Find the longest climb through a height map, stepping only to a higher neighbor.',
  'prep-matrices-longest-increasing-path-in-a-matrix':
    'Find the longest strictly rising path across a terrain grid.',
  'prep-matrices-longest-line-of-consecutive-one-in-matrix':
    'Find the longest straight run of 1s in a binary image, including diagonals.',
  'prep-matrices-max-region': 'Find the largest connected blob of 1s, counting diagonal neighbors.',
  'prep-matrices-min-distance-of-meeting-point':
    'Pick a meeting cell that minimizes the total Manhattan walk from every home.',
  'prep-matrices-nearest-bikes': 'Find the closest worker-and-bike pair on an open grid.',
  'prep-matrices-print-matrix-in-spiral-order':
    'Read a matrix in a clockwise spiral from the outside inward.',
  'prep-matrices-remove-all-ones-with-row-and-column-flips':
    'See whether flipping whole rows and columns can clear a binary board.',
  'prep-matrices-rotate-matrix-by-90-degrees':
    'Rotate a photo 90 degrees clockwise without a second image.',
  'prep-matrices-search-a-2d-matrix-ii':
    'Search a spreadsheet whose rows and columns are both sorted, dropping a row or a column each step.',
  'prep-matrices-spiral-matrix':
    'Emit a matrix in clockwise rings, retiring each side as it is read.',
  'prep-matrices-word-search-on-board':
    'Trace a word through adjacent letters on a board, backing up when a path fails.',
  'prep-prefix-sum-array-manipulation':
    'Apply many range bonuses to an array and then read the highest cell.',
  'prep-prefix-sum-continuous-subarray-sum':
    'Detect a stretch of transactions whose total is a multiple of k.',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations':
    'Balance two scoreboards by changing the fewest die faces, spending the biggest legal bump first.',
  'prep-sorting-max-chunks-to-make-sorted-ii':
    'Split a shipping tape into the most batches that can be sorted alone and still leave in global order.',
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique':
    'Trim a caption so no two letters occur the same number of times, deleting as few characters as possible.',
  'prep-sorting-sort-integers-by-the-power-value':
    'Rank ids by how many reduction steps they take to reach 1, then return the k-th.',
  'prep-sorting-the-number-of-weak-characters-in-the-game':
    'Drop player builds that some other build beats on both attack and defense.',
  'prep-sorting-top-k-frequent-elements':
    'Surface the k most common error codes without sorting the whole log.',
  'prep-stacks-queues-basic-calculator':
    'Evaluate a plus-and-minus expression that nests inside parentheses.',
  'prep-stacks-queues-buildings-with-an-ocean-view':
    'List the buildings that can see the ocean because nothing taller stands to their right.',
  'prep-stacks-queues-calculate-infix':
    'Evaluate an infix expression where multiply and divide outrank plus and minus.',
  'prep-stacks-queues-calculate-postfix': 'Evaluate a postfix expression with a stack of values.',
  'prep-stacks-queues-decode-string':
    'Expand a string where a count in brackets repeats the text inside, including nested groups.',
  'prep-stacks-queues-find-max-in-sliding-window':
    'Report the max of every k-wide window as it slides across a stream.',
  'prep-stacks-queues-find-moving-average-in-sliding':
    'Report a moving average as each new sample arrives and the oldest sample leaves.',
  'prep-stacks-queues-implement-queue-with-max':
    'Run a queue that can also report its current maximum in constant time.',
  'prep-stacks-queues-implement-stack-with-min':
    'Run a stack that remembers the minimum under each push.',
  'prep-stacks-queues-infix-to-postfix':
    'Rewrite an infix formula as postfix so operators wait until tighter ones are done.',
  'prep-stacks-queues-prefix-to-postfix':
    'Turn a prefix formula into postfix by finishing operands before their operator.',
  'prep-stacks-queues-simplify-path':
    'Clean a Unix path, dropping dots and letting each double-dot undo the last folder.',
  'prep-stacks-queues-trapping-rain-water':
    'Measure rain trapped between bars by closing in from both ends.',
  'prep-streams-io-add-spaces-around-parentheses-in':
    'Space parentheses in a formula so they never sit against another character without a gap.',
  'prep-streams-io-binary-tree-in-order-iterator':
    'Walk a binary tree in sorted order one node at a time, keeping only the current left spine.',
  'prep-streams-io-check-palindrome-in-stream':
    'After a stream of letters ends, say whether the whole stream reads the same both ways.',
  'prep-streams-io-clean-directories-recursively':
    'Delete folders that are empty, or that become empty once their empty children are gone.',
  'prep-streams-io-count-words-in-file':
    'Count the words in a file by scanning tokens instead of loading the file.',
  'prep-streams-io-find-files-size-larger-than-5m':
    'List every file under a folder that is larger than 5 megabytes.',
  'prep-streams-io-find-kth-largest-in-stream':
    'Keep the k-th largest value seen so far in a stream that never ends.',
  'prep-streams-io-find-median-in-stream':
    'Report the median after every new number in a live feed.',
  'prep-streams-io-merge-k-sorted-streams-in-one':
    'Merge several sorted streams by always taking the smallest current head.',
  'prep-streams-io-rate-limiter-iterator':
    'Yield items no faster than a token bucket allows, waiting when the bucket is empty.',
  'prep-streams-io-reverse-content-of-file-in-place':
    'Reverse the bytes of a file in place, swapping from both ends.',
  'prep-strings-count-words-obtained-after-adding-a-letter':
    'Count dictionary words you can spell by adding one letter to a starter and rearranging.',
  'prep-strings-custom-sort-string':
    'Reorder a string so letters follow a custom alphabet and the rest may sit anywhere.',
  'prep-strings-find-all-subset-words':
    'List the words whose letters, with repeats, all fit inside a source text.',
  'prep-strings-find-anagram-substring-indices':
    'Find every place a window of a text is a rearrangement of a pattern.',
  'prep-strings-find-and-replace-in-string':
    'Apply several edits to a string at once, each checked against the original text.',
  'prep-strings-find-first-unique-character':
    'Find the first character in a message that appears only once.',
  'prep-strings-find-repeated-substrings-size-k':
    'List the length-k snippets that occur at least twice in a text.',
  'prep-strings-group-anagrams': 'Group words that use the same letters, regardless of order.',
  'prep-strings-group-shifted-strings':
    'Group words that are the same shape shifted along the alphabet.',
  'prep-strings-is-anagram':
    'Check whether two strings use exactly the same letters the same number of times.',
  'prep-strings-is-isomorphic':
    'Check whether one string can be renamed letter by letter into another, one to one.',
  'prep-strings-longest-common-prefix':
    'Find the longest folder prefix shared by every path in a list.',
  'prep-strings-longest-happy-string':
    'Build the longest string from letter budgets without three identical letters in a row.',
  'prep-strings-longest-palindromic-substring':
    'Find the longest mirrored stretch inside a string.',
  'prep-strings-longest-substring-with-unique':
    'Find the longest run of a string that never repeats a character.',
  'prep-strings-min-insertions-to-form-palin':
    'Count the fewest letters to insert so a string reads the same both ways.',
  'prep-strings-min-window-substring':
    'Find the shortest snippet of a page that still covers every required character.',
  'prep-strings-minimum-add-to-make-parentheses-valid':
    'Count the fewest parentheses to insert so a bracket string becomes valid.',
  'prep-strings-minimum-remove-to-make-valid-parentheses':
    'Delete as few parentheses as possible so a mixed string of letters and brackets is valid.',
  'prep-strings-minimum-time-difference':
    'Find the smallest gap between clock times, including the wrap past midnight.',
  'prep-strings-minimum-time-to-make-rope-colorful':
    'In each run of the same color, keep the balloon that costs the most to remove.',
  'prep-strings-number-of-matching-subsequences':
    'Count how many words can be spelled by picking letters from a text in order.',
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation':
    'Count the halve-or-add-one steps that reduce a long binary number to 1.',
  'prep-strings-ransom-note':
    'See whether a note can be cut from a magazine without reusing a letter.',
  'prep-strings-reverse-words':
    'Reverse the order of words while keeping the inner gaps as they are.',
  'prep-strings-reverse-words-in-a-string':
    'Reverse the words of a sentence and collapse the spacing to single gaps.',
  'prep-strings-rotate-string':
    'Check whether one string is another with some leading characters moved to the end.',
  'prep-strings-run-length-encoding':
    'Compress a string by writing each run of identical characters with its count.',
  'prep-strings-shortest-subarray-contains-all':
    'Find the shortest window of positive numbers whose sum reaches a target.',
  'prep-strings-shortest-way-to-form-string':
    'Spell a target with as few left-to-right passes over a source string as possible.',
  'prep-strings-strings-differ-by-one-character':
    'See whether any two equal-length words differ at exactly one position.',
  'prep-strings-sum-of-prefix-scores-of-strings':
    'For each word, add up how many words share each of its prefixes.',
  'prep-strings-swap-adjacent-in-lr-string':
    'See whether L pieces can drift left and R pieces right, through blanks, to match a target.',
  'prep-strings-swap-even-odd':
    'Swap a string in fixed pairs, leaving a final leftover character alone.',
  'prep-strings-text-justification':
    'Pack words into lines of a fixed width, spreading extra spaces toward the left.',
  'prep-strings-valid-number':
    'Accept or reject a string as a number, including decimals and exponents.',
  'prep-strings-word-break': 'See whether a headline can be cut into dictionary words.',
  'prep-strings-word-wrap':
    'Break a paragraph into lines of a maximum width with the least wasted space.',
  'prep-trees-binary-search-tree-iterator':
    'Yield the next value of a binary search tree on demand, in sorted order.',
  'prep-trees-binary-tree-maximum-path-sum':
    'Find the richest path of connected nodes in a tree, even if it does not pass through the root.',
  'prep-trees-binary-tree-right-side-view':
    'List the rightmost node you would see on each level of a tree.',
  'prep-trees-binary-tree-traversal-iteratively':
    'List a binary tree in order using an explicit stack instead of recursion.',
  'prep-trees-binary-tree-vertical-order-traversal':
    'Group a tree by column, top to bottom and left to right.',
  'prep-trees-binary-tree-zigzag-level-order-traversal':
    'Read a tree level by level, alternating left-to-right and right-to-left.',
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list':
    'Turn a binary search tree into a sorted circular list by relinking its nodes.',
  'prep-trees-convert-binary-tree-to-doubly':
    'Turn a binary tree into a two-way list of its in-order values.',
  'prep-trees-convert-sorted-array-to-bst':
    'Build a balanced search tree from a sorted array by rooting each range at its middle.',
  'prep-trees-convert-sorted-linked-list-to-bst':
    'Build a balanced search tree from a sorted list by consuming values in order.',
  'prep-trees-count-good-nodes-in-binary-tree':
    'Count nodes that are at least as large as everything on the path from the root.',
  'prep-trees-find-distance-of-two-nodes':
    'Count the edges between two nodes by adding the legs below their common ancestor.',
  'prep-trees-find-kth-largest-in-bst':
    'Find the k-th largest value in a search tree by walking the large side first.',
  'prep-trees-find-leaves-of-binary-tree':
    'Peel a tree one layer of leaves at a time and list each layer.',
  'prep-trees-flip-tree': 'Mirror a binary tree by swapping every left and right child.',
  'prep-trees-get-diameter': 'Find the longest path between any two nodes in a tree.',
  'prep-trees-get-height': 'Measure a tree by the longest chain of nodes from the root to a leaf.',
  'prep-trees-inorder-successor-in-bst':
    'Find the next larger key after a given node in a search tree.',
  'prep-trees-is-balanced':
    'Check that every node in a tree has subtrees whose heights differ by at most one.',
  'prep-trees-is-bst':
    'Check that every node sits strictly between the bounds inherited from its ancestors.',
  'prep-trees-is-complete': 'Check that a tree fills every level from the left, with no gaps.',
  'prep-trees-is-subtree': 'See whether one tree appears as an exact piece of another.',
  'prep-trees-is-symmetric': 'Check whether a tree is a mirror image of itself.',
  'prep-trees-level-order': 'List a tree row by row, from the root downward.',
  'prep-trees-longest-path-with-different-adjacent-characters':
    'Find the longest path in a labeled tree whose neighboring letters all differ.',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree':
    'Find the deepest folder that contains both of two files in a tree.',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii':
    'Find the first shared ancestor of two nodes when you can only walk up parent links.',
  'prep-trees-nary-tree-diameter':
    'Find the longest path in a tree where nodes may have many children.',
  'prep-trees-nary-tree-distance-of-two-nodes':
    'Count the edges between two nodes in a tree with many children per node.',
  'prep-trees-nary-tree-height': 'Measure an n-ary tree by its longest root-to-leaf chain.',
  'prep-trees-nary-tree-level-order': 'List an n-ary tree one generation at a time, left to right.',
  'prep-trees-nary-tree-lowest-common-ancestor':
    'Find the deepest node whose subtree holds both of two chosen nodes.',
  'prep-trees-nary-tree-monarchy-succession':
    'List a royal line as each person followed by their descendants in birth order.',
  'prep-trees-nary-tree-traversal-iteratively':
    'Walk an n-ary tree in preorder with an explicit stack.',
  'prep-trees-path-sum-to-k': 'Count downward paths in a tree whose values add to a target.',
  'prep-trees-populate-next-pointers-to-right':
    'Link each node to its right-hand neighbor on the same level.',
  'prep-trees-print-all-root-to-leaf-paths':
    'List every path from the root of a tree down to a leaf.',
  'prep-trees-print-leaves': 'List the leaves of a tree from left to right.',
  'prep-trees-print-side-view':
    'List what you would see looking at a tree from the right, top to bottom.',
  'prep-trees-print-vertical': 'Group a tree into vertical columns from left to right.',
  'prep-trees-recover-binary-search-tree':
    'Repair a search tree after exactly two values were swapped.',
  'prep-trees-serialize-and-deserialize':
    'Save a binary tree to a string and rebuild the same shape later.',
  'prep-trees-serialize-and-deserialize-binary-tree':
    'Round-trip a binary tree through a string that marks every missing child.',
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another':
    'Give the shortest left, right, and up steps between two nodes in a tree.',
  'prep-trees-sum-of-nodes': 'Add every value stored in a tree.',
  'prep-trees-vertical-order-traversal-of-a-binary-tree':
    'Report a tree column by column, breaking same-cell ties by the smaller value.',
  'prep-tries-find-distinct-palindromic-sub':
    'Count the different palindromic pieces inside a string, each distinct text once.',
  'prep-tries-longest-repeated-substring':
    'Find the longest snippet that occurs at least twice in a document.',
  'quick-sort':
    'Rank prices in place by parking each pivot in its final slot, then sorting the two sides.',
  'reverse-linked-list': 'Reverse a singly linked chain so the old tail becomes the head.',
  'selection-sort': 'Fill each rank by pulling the smallest remaining item, one swap per slot.',
  'sorted-matrix-search-core':
    'Find a key in a matrix sorted along every row and column by ruling out a row or a column at a time.',
  'stock-with-cooldown':
    'Maximize stock profit when a sale forces you to skip the next day before buying again.',
  'subarray-sum-k-core':
    'Count the contiguous stretches of a ledger that add up to a target, even when values go negative.',
  subsets: 'List every subset of a set of options, including the empty set.',
  'three-sum-core':
    'Ledger cleanup: list every distinct trio of line items that nets to zero, once each.',
  'topological-sort':
    'Order build steps so every dependency finishes before the step that needs it.',
  'tree-traversals': 'Visit every node of a tree in preorder, inorder, postorder, or level order.',
  trie: 'Store many words that share prefixes and test whether a query was inserted as a whole word.',
  'trie-methods-core':
    'Insert words and answer exact lookups and prefix checks from one letter tree.',
  'two-sum-sorted':
    'Find two prices on a sorted shelf that add to a budget, moving inward from both ends.',
  'union-find': 'Connect sites with the cheapest links that do not form a cycle.',
  'unique-paths': 'Count the ways to cross a grid when each step is only right or down.',
  'valid-palindrome-core':
    'Check whether a phrase is a palindrome after dropping punctuation and case.',
  'validate-parentheses-core':
    'Check that brackets in a snippet close in the right order and type.',
  'word-break': 'See whether a string can be segmented into words from a dictionary.',
  'zero-one-knapsack':
    'Choose items for a bag so the value is highest and the weight stays under a limit.',
  'imp-0-08-topological-sort-with-dfs':
    'Order build steps so every dependency finishes before the step that needs it.',
  'imp-20-course-schedule':
    'Order training modules so each one is taken only after its prerequisites.',
  'imp-24-number-of-islands': 'Count separate land masses in a satellite grid of water and land.',
  'imp-26-subsets': 'List every subset of a set of options, including the empty set.',
  'imp-58-climbing-stairs':
    'Count the ways a person can climb a staircase taking one or two steps at a time.',
  'imp-6-find-shortest-path-with-dijkstra-s':
    'Route a delivery truck from one depot to every stop when road times are never negative.',
  'imp-61-edit-distance':
    'Count the fewest inserts, deletes, and swaps that turn one word into another, as a spell checker does.',
  'imp-7-is-graph-bipartite':
    'Split a contact graph into two teams so every relationship runs between the teams.',
  'prep-database-customer-order-counts':
    'List every customer with their order count on an admin page, showing 0 for those who never ordered.',
  'prep-database-customers-above-average-spend':
    'Flag the customers whose total spend beats the average customer, counting non-spenders as zero.',
  'prep-database-customers-without-orders':
    'Find signed-up customers who never placed an order, for a win-back email.',
  'prep-database-department-top-three-salaries':
    'List the people whose pay is among the three highest distinct salaries in their department.',
  'prep-database-duplicate-active-emails':
    'Catch active accounts that share one email address before a login migration.',
  'prep-database-employee-department-roster':
    "Print a staff roster that names each employee's department, skipping badges with no department.",
  'prep-database-latest-order-per-customer':
    'Show each customer only their most recent order on an account page, a same-day tie going to the newer order.',
  'prep-database-managers-with-two-reports':
    'List the managers with at least two direct reports for a span-of-control review.',
  'prep-database-monthly-payment-totals':
    'Build a monthly finance summary with paid and refunded totals side by side.',
  'prep-database-reporting-hierarchy-depth':
    'Show how many levels below the top of the org chart each employee sits.',
  'prep-database-second-highest-distinct-salary':
    'Report the runner-up pay level for a salary review, counting tied salaries once.',
  'prep-design-lru-cache':
    'Keep a fixed-size cache that drops the item unused for the longest time when a new key arrives.',
  'prep-hash-maps-get-all-element-counts':
    'Tally how often each product id appears in a scan of the warehouse.',
  'prep-intervals-merge-intervals':
    'Merge overlapping meeting blocks on a calendar into the few ranges that remain.',
  'prep-math-powx-n':
    'Raise a base to a huge power by squaring, instead of multiplying once per exponent.',
  'prep-matrices-search-in-sorted-matrix':
    'Find a key in a matrix sorted along every row and column by ruling out a row or a column at a time.',
  'prep-prefix-sum-subarray-sum-equals-k':
    'Count the contiguous stretches of a ledger that add up to a target, even when values go negative.',
  'prep-sliding-window-minimum-window-substring':
    'Find the shortest headline that still contains every required letter, with repeats.',
  'prep-sorting-3sum':
    'Ledger cleanup: list every distinct trio of line items that nets to zero, once each.',
  'prep-stacks-queues-validate-parentheses':
    'Check that brackets in a snippet close in the right order and type.',
  'prep-streams-io-file-line-iterator':
    'Read a log one line at a time without pulling the whole file into memory.',
  'prep-strings-is-palindrome':
    'Check whether a phrase is a palindrome after dropping punctuation and case.',
  'prep-tries-implement-trie-methods':
    'Insert words and answer exact lookups and prefix checks from one letter tree.',
};

const TAG_APPLICATION_FALLBACKS: Readonly<Record<string, string>> = {
  'sliding-window':
    'Maintain a live rolling metric over a contiguous stream window without re-scanning interior elements.',
  'two-pointers':
    'Coordinate two indices across a sequence to prune quadratic pair comparisons down to linear time.',
  'binary-search': 'Halve a monotonic search space or feasibility threshold in logarithmic steps.',
  bfs: 'Explore unweighted network hops layer by layer to guarantee minimal step count.',
  dijkstra:
    'Route traffic across non-negative weighted links by greedily settling the closest frontier node.',
  'topological-sort':
    'Schedule dependent build tasks or curriculum modules so prerequisites always run first.',
  'union-find':
    'Maintain dynamic connected components and detect cycle-creating edges in near-constant time.',
  'dynamic-programming':
    'Cache overlapping subproblem states to optimize multi-stage decisions without exponential re-work.',
  backtracking:
    'Search combinatorial configurations systematically while pruning dead-end prefixes early.',
  trie: 'Index shared string prefixes in a character tree for O(L) prefix and dictionary queries.',
  heap: 'Continuously extract the highest-priority task or maintain a streaming top-k leaderboard.',
  'window-functions':
    'Compute partitioned rankings and running analytics in SQL without collapsing detail rows.',
};

export function problemApplicationFor(
  id: string | undefined,
  tags?: readonly string[],
): string | undefined {
  if (id && hasOwn(PROBLEM_APPLICATIONS, id)) return PROBLEM_APPLICATIONS[id];
  for (const tag of tags ?? []) {
    if (hasOwn(TAG_APPLICATION_FALLBACKS, tag)) return TAG_APPLICATION_FALLBACKS[tag];
  }
  return undefined;
}
