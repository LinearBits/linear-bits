export const CURATED_QUIZ_OVERRIDES = {
  'union-find': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Kruskal accepts edges (0,1,1) and (1,2,2). What does union(0,2) report for the remaining edge?',
      choices: [
        { label: 'True: every weighted edge belongs in an MST.' },
        { label: 'True: different endpoint numbers mean different components.' },
        { label: 'False: 0 and 2 share a root; this edge creates a cycle.', correct: true },
        { label: 'False only when the edge weight is negative.' },
      ],
      explain:
        'The first two unions connect all three vertices. find(0) and find(2) now return the same root; accepting (0,2) would create a cycle.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'How many edges does a spanning tree of five connected vertices contain?',
      choices: [
        { label: 'Four, connecting every vertex without a cycle.', correct: true },
        { label: 'Five, one for each vertex.' },
        { label: 'Six, including one edge to test for a cycle.' },
        { label: 'Any number; a spanning tree has no fixed edge count.' },
      ],
      explain:
        'Every tree with V vertices has V-1 edges. Kruskal can stop after four accepted edges when all five vertices are connected.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt:
        'For edges (0,1,2), (0,3,6), (1,2,3), (1,3,8), (1,4,5), (2,4,7), (3,4,9), what total weight does Kruskal accept?',
      choices: [
        { label: '17: accept weights 2, 3, 5, and 7.' },
        { label: '16: accept weights 2, 3, 5, and 6.', correct: true },
        { label: '18: accept weights 2, 3, 5, and 8.' },
        { label: '31: add every edge that touches vertex 1.' },
      ],
      explain:
        'Sorted edges first join 0-1 (2), 1-2 (3), 1-4 (5), then 0-3 (6). Four accepted edges connect all five vertices, for total weight 16.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'A four-vertex graph has only edges (0,1,1) and (2,3,2). What should Kruskal report?',
      choices: [
        { label: 'A spanning tree of weight 3 because both edges were accepted.' },
        { label: 'A spanning tree of weight 2 after dropping the heavier edge.' },
        { label: 'A cycle, because the graph has two components.' },
        { label: 'A two-edge forest; no spanning tree exists.', correct: true },
      ],
      explain:
        'The two unions leave {0,1} and {2,3} disconnected. A four-vertex spanning tree needs three accepted edges; Kruskal must distinguish this forest from a full MST.',
    },
  ],
  'linked-list-cycle': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The list 3→2→0→−4 loops back to node 2. What observation proves a cycle?',
      choices: [
        { label: 'The value 2 appears twice in the traversal.' },
        { label: 'Slow and fast reach the same node after advancing.', correct: true },
        { label: 'Fast reaches the end of the list.' },
        { label: 'The list contains a negative value.' },
      ],
      explain:
        'Pointer identity proves a cycle: with fast moving two links and slow one, they meet inside the loop. Repeated values alone do not prove repeated nodes.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'On 1→2→3→null, when does Floyd’s cycle check return false?',
      choices: [
        { label: 'When slow reaches the middle node.' },
        { label: 'As soon as slow and fast hold different values.' },
        { label: 'After exactly three slow-pointer steps.' },
        { label: 'When fast or fast.Next is null.', correct: true },
      ],
      explain:
        'An acyclic list ends. If fast cannot take its next two-step move, there is no cycle; a finite list lets it run off the tail.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Inside a cycle of length k, why must slow and fast eventually meet?',
      choices: [
        { label: 'Fast gains one position per iteration modulo k.', correct: true },
        { label: 'They compare node values, which must repeat.' },
        { label: 'Slow pauses whenever fast reaches the tail.' },
        { label: 'Both pointers move at the same speed after entering the loop.' },
      ],
      explain:
        'Once both are in the cycle, fast advances one extra link relative to slow on each iteration. Their relative offset visits every residue modulo k, including zero.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'Which loop guard safely lets fast advance two links on an acyclic list?',
      choices: [
        { label: 'slow != null' },
        { label: 'fast.Next.Next != null' },
        { label: 'fast != null && fast.Next != null', correct: true },
        { label: 'slow != fast' },
      ],
      explain:
        'Check fast before reading fast.Next, then check fast.Next before advancing to fast.Next.Next. Without both checks, a short acyclic list can dereference null.',
    },
  ],
  'max-subarray-sum-k': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'The first size-3 window of [2,1,5,1,3,2] sums to 8. What is the next window sum?',
      choices: [
        { label: '6: subtract 2 but forget the new 1.' },
        { label: '7: subtract 2 and add the next 1.', correct: true },
        { label: '9: add 3 before the window reaches it.' },
        { label: '8: keep the previous total unchanged.' },
      ],
      explain:
        'Sliding from [2,1,5] to [1,5,1] removes 2 and adds 1, so the running sum changes from 8 to 7.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'For [4,2,1] with k=3, how many complete windows must be checked?',
      choices: [
        { label: 'Zero: there is no window until the array has four values.' },
        { label: 'Two: one window before and one after a slide.' },
        { label: 'Three: start at every index.' },
        { label: 'One: the whole array is the only size-3 window.', correct: true },
      ],
      explain:
        'When k equals the array length, the seeded first window is also the last. Its sum is 7; no slide occurs.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'What maximum size-3 sum does [2,1,5,1,3,2] contain?',
      choices: [
        { label: '8, from the first window [2,1,5].' },
        { label: '7, from [1,5,1].' },
        { label: '9, from [5,1,3].', correct: true },
        { label: '10, from a noncontiguous choice of values.' },
      ],
      explain:
        'The size-3 window totals are 8, 7, 9, and 6. The maximum is 9 from the contiguous window [5,1,3].',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'For [-8,-3,-6] with k=2, what must the maximum-window routine return?',
      choices: [
        { label: '-9: initialize best from the first valid window.', correct: true },
        { label: '0: initialize best to zero even though no window sums to zero.' },
        { label: '-3: choose the largest single value.' },
        { label: '-11: never compare the second window.' },
      ],
      explain:
        'The two valid window sums are -11 and -9. Seeding best with the first sum, then comparing after the slide, returns -9; seeding best with zero would be wrong.',
    },
  ],
  'longest-substring': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'What is the longest duplicate-free substring length in "abcabcbb"?',
      choices: [
        { label: '3: "abc" is one longest unique span.', correct: true },
        { label: '2: stop at the first repeated character.' },
        { label: '4: include both occurrences of "a".' },
        { label: '8: use the length of the whole string.' },
      ],
      explain:
        'The window grows through "abc" and then shrinks when "a" repeats. No duplicate-free window longer than three appears.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'For "bbbbb", what longest duplicate-free length should the window report?',
      choices: [
        { label: '0: every character repeats somewhere.' },
        { label: '5: the full string contains five characters.' },
        { label: '1: any single "b" is unique within its window.', correct: true },
        { label: '2: keep one old and one new "b".' },
      ],
      explain:
        'Each new "b" forces the left edge past the previous one, so every valid window has length one.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'In "abba", where should left move when the second "b" arrives at index 2?',
      choices: [
        { label: '0: keep the original window.' },
        { label: '1: move left only one step.' },
        { label: '3: skip the new "b" as well.' },
        { label: '2: move past the earlier "b" at index 1.', correct: true },
      ],
      explain:
        'The earlier "b" is at index 1. Setting left to 1+1 removes it, leaving the valid window containing the new "b".',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'At the final "a" in "abba", its old index is 0 and left is 2. What happens?',
      choices: [
        { label: 'Move left back to 1 to include the old "a".' },
        { label: 'Keep left at 2; the old "a" is outside the window.', correct: true },
        { label: 'Move left to 4 because the new "a" is a duplicate.' },
        { label: 'Reset left to 0 and start the scan again.' },
      ],
      explain:
        'Only a duplicate still inside the current window can advance left. The old "a" at index 0 is behind left=2, so left must never move backward.',
    },
  ],
  trie: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'After inserting "cat", "car", and "card", how is their shared "ca" prefix stored?',
      choices: [
        { label: 'Three separate c→a chains, one per word.' },
        { label: 'One c→a chain shared before the words branch.', correct: true },
        { label: 'One ca node that stores the whole prefix as a single edge.' },
        { label: 'Only three terminal nodes, with no prefix path.' },
      ],
      explain:
        'All three words reuse root→c→a. The paths branch below a, and "card" extends the existing path for "car".',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'Only "cat" was inserted. What should searching for "ca" return?',
      choices: [
        { label: 'Found, because c→a exists.' },
        { label: 'Found, because every prefix is stored as a word.' },
        { label: 'An error, because the search ended early.' },
        { label: 'Not found, because the a node is not a word ending.', correct: true },
      ],
      explain:
        'A path proves a prefix exists. Exact-word search also needs the terminal flag, which is set on t for "cat" but not on a for "ca".',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'After inserting "in" and "inn", why does searching for "in" succeed?',
      choices: [
        { label: 'The first n node is terminal even though it has a child.', correct: true },
        { label: 'Search stops at the shortest word without checking a flag.' },
        { label: 'The second n node is removed when "in" is inserted.' },
        { label: 'Both words must end at the same leaf.' },
      ],
      explain:
        'The first n node marks the end of "in"; the next n extends the path for "inn". Terminal nodes can also have children.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'A search walks every character in "car" after only "card" was inserted. What check remains?',
      choices: [
        { label: 'Check that the current node has no children.' },
        { label: 'Return true because the whole path was traversed.' },
        { label: 'Check the current node’s terminal flag.', correct: true },
        { label: 'Check that this path has the depth of a leaf.' },
      ],
      explain:
        'The path for "car" exists as a prefix of "card", but no word ends at r. Exact-word search succeeds only when the final node is terminal.',
    },
  ],
  'insertion-sort': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'In [2,5,1,4], what is the array just after insertion sort places key=1?',
      choices: [
        { label: '[2,1,5,4]: shift only the 5.' },
        { label: '[2,5,1,4]: leave the key in place.' },
        { label: '[1,2,5,4]: shift both 5 and 2, then insert 1.', correct: true },
        { label: '[1,5,2,4]: swap 1 directly with 2.' },
      ],
      explain:
        'The sorted prefix [2,5] shifts right while its values exceed the key. After moving 5 and 2, place 1 in the gap at index 0.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'How many element shifts does insertion sort perform on [1,2,3,4]?',
      choices: [
        { label: 'Zero: every new key already follows the sorted prefix.', correct: true },
        { label: 'Three: one shift per outer-loop step.' },
        { label: 'Six: every pair must be moved.' },
        { label: 'Four: every value moves once.' },
      ],
      explain:
        'The inner condition never finds a larger predecessor, so no elements shift. The algorithm still checks each next key, giving linear best-case work.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Why does stable insertion sort shift while nums[j] > key, rather than >= key?',
      choices: [
        { label: 'The >= comparison would prevent all shifts.' },
        { label: 'The > comparison makes the worst case linear.' },
        { label: 'The > comparison avoids reading the last element.' },
        { label: 'Equal earlier values stay before the new key.', correct: true },
      ],
      explain:
        'Stopping at an equal predecessor inserts the new key after earlier equal values. Shifting on >= could reverse their original order.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'How many shifts does insertion sort need for reverse input [5,4,3,2,1]?',
      choices: [
        { label: 'Four: each key shifts one predecessor.' },
        { label: 'Ten: the keys shift 1+2+3+4 predecessors.', correct: true },
        { label: 'Five: one shift per value.' },
        { label: 'Twenty-five: every value crosses every value.' },
      ],
      explain:
        'Each new key is smaller than the entire sorted prefix, so the four passes shift 1, 2, 3, and 4 elements. That totals 10 and illustrates quadratic worst-case work.',
    },
  ],
  'selection-sort': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'After the first selection-sort round on [5,2,8,1], what is the array?',
      choices: [
        { label: '[2,5,8,1]: stop scanning at the first smaller value.' },
        { label: '[1,2,8,5]: swap the suffix minimum into index 0.', correct: true },
        { label: '[1,5,8,2]: swap 1 with the adjacent 2.' },
        { label: '[5,2,1,8]: move the minimum only one position.' },
      ],
      explain:
        'Scan the whole unsorted suffix to find 1 at index 3, then swap it with 5 at index 0. The sorted prefix is now [1].',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'On already sorted [1,2,3,4], how many value comparisons does selection sort make?',
      choices: [
        { label: 'Zero: sorted input skips every suffix scan.' },
        { label: 'Three: compare only adjacent pairs.' },
        { label: 'Four: compare each value once.' },
        { label: 'Six: scan suffixes of lengths 3, 2, and 1.', correct: true },
      ],
      explain:
        'Selection sort still scans each remaining suffix, even when no swap is needed. For four values it makes 3+2+1=6 comparisons.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Why track minIdx through a round instead of swapping on every new minimum?',
      choices: [
        { label: 'One final swap places the minimum with fewer writes.', correct: true },
        { label: 'Each candidate swap would make comparisons impossible.' },
        { label: 'The index identifies the array midpoint.' },
        { label: 'It changes the comparison count to linear.' },
      ],
      explain:
        'The inner scan only remembers the smallest remaining value. Swapping once after that scan grows the sorted prefix while keeping writes low.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'Why is ordinary swap-based selection sort not stable on [2a,2b,1]?',
      choices: [
        { label: 'It cannot sort values with equal keys.' },
        { label: 'The scan skips the value 1.' },
        { label: 'Swapping 1 with 2a leaves 2b before 2a.', correct: true },
        { label: 'Equal values always swap with each other directly.' },
      ],
      explain:
        'The first swap turns [2a,2b,1] into [1,2b,2a]. The two equal-key values changed relative order, even though the numeric sort is correct.',
    },
  ],
  'merge-sort': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'In the first merge pass on [5,2,8,1], what do the two sorted runs become?',
      choices: [
        { label: '[5,2] and [8,1]: merging waits until the final pass.' },
        { label: '[1,2] and [5,8]: sort the whole array immediately.' },
        { label: '[2,5] and [1,8]: merge each adjacent pair.', correct: true },
        { label: '[2,1] and [5,8]: compare values across unrelated runs.' },
      ],
      explain:
        'At width 1, each element is already a sorted run. Merging adjacent singletons yields [2,5] and [1,8]; the next pass combines those runs.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'When merging sorted runs [2,5] and [1,8], which value is written first?',
      choices: [
        { label: '1: it is the smaller front value.', correct: true },
        { label: '2: the left run always writes first.' },
        { label: '5: compare the back of each run first.' },
        { label: '8: write the right run in reverse order.' },
      ],
      explain:
        'Compare only the fronts of the two sorted runs: 2 versus 1. Write 1, advance the right pointer, and continue merging.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Why does the merge step choose the left value when both fronts are equal?',
      choices: [
        { label: 'It removes duplicate values from the output.' },
        { label: 'It lowers the extra space below O(n).' },
        { label: 'It prevents a run from having an odd length.' },
        { label: 'It preserves the original order of equal values.', correct: true },
      ],
      explain:
        'Using <= for the left front writes an earlier equal value before a later one. This tie rule keeps merge sort stable.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'Why does merge sort still take O(n log n) time on reverse input [5,4,3,2,1]?',
      choices: [
        { label: 'Reverse input skips every merge pass.' },
        { label: 'Each pass touches O(n) values and run width doubles.', correct: true },
        { label: 'Every pair of values is compared once.' },
        { label: 'The scratch buffer turns all merges into O(1) work.' },
      ],
      explain:
        'Each pass merges across the array in linear work. Doubling the run width takes about log₂ n passes, regardless of input order.',
    },
  ],
  'heap-sort': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'After bottom-up max-heap construction on [5,2,8,1], what is the array?',
      choices: [
        { label: '[5,2,8,1]: leave the largest value at index 2.' },
        { label: '[8,2,5,1]: sift 8 to the root.', correct: true },
        { label: '[1,2,5,8]: fully sort during heap construction.' },
        { label: '[8,5,2,1]: sort the remaining values descending.' },
      ],
      explain:
        'Sift down the last parent, then the root. The root 5 swaps with its larger child 8, producing max-heap [8,2,5,1].',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'From max-heap [8,2,5,1], what becomes fixed after the first root-to-tail swap?',
      choices: [
        { label: '1 at index 0: the smallest value is already sorted.' },
        { label: '2 at index 1: every heap child is fixed.' },
        { label: '5 at index 2: the larger child is fixed.' },
        { label: '8 at index 3: the maximum enters the sorted tail.', correct: true },
      ],
      explain:
        'The max root 8 swaps with the last heap value 1. Index 3 is now a sorted suffix and must stay outside later sifts.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'After that swap gives [1,2,5,8], how should the size-3 heap be repaired?',
      choices: [
        { label: 'Swap 1 with larger child 5, giving [5,2,1,8].', correct: true },
        { label: 'Swap 1 with smaller child 2, giving [2,1,5,8].' },
        { label: 'Compare 1 with the sorted 8 and swap them back.' },
        { label: 'Leave 1 at the root because the tail is sorted.' },
      ],
      explain:
        'A max-heap parent must be at least as large as both children. Among 2 and 5, choose 5; the heap prefix becomes [5,2,1].',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt: 'Why must siftDown use heap size end after the maximum moves to index end?',
      choices: [
        { label: 'To make heap construction O(1).' },
        { label: 'To preserve the original order of equal values.' },
        { label: 'To keep the sorted tail out of later heap repairs.', correct: true },
        { label: 'To skip comparing the heap root with its children.' },
      ],
      explain:
        'The heap is the prefix [0,end); indices from end onward already hold the largest values in order. Including them could pull a fixed value back into the heap.',
    },
  ],
  'quick-sort': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'Using the last value 2 as pivot, what is [3,1,4,2] after one Lomuto partition?',
      choices: [
        { label: '[2,1,4,3]: put the pivot at the first index.' },
        { label: '[1,2,4,3]: move 1 left, then seat the pivot.', correct: true },
        { label: '[1,3,2,4]: leave 3 before the pivot.' },
        { label: '[1,2,3,4]: partition also sorts the right side.' },
      ],
      explain:
        'Only 1 is smaller than pivot 2, so it moves to the left boundary. Swapping the pivot into the next slot produces [1,2,4,3].',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'After a Lomuto partition seats pivot 2 at index 1, which ranges still need sorting?',
      choices: [
        { label: 'The whole array, including the seated pivot.' },
        { label: 'Only the left range, because the right is already sorted.' },
        { label: 'Only the right range, because the left is already sorted.' },
        { label: 'The ranges strictly left and right of index 1.', correct: true },
      ],
      explain:
        'The pivot is in its final position. Partition guarantees values to its left are smaller and values to its right are not smaller; each side still sorts independently.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'With the last element as pivot, what happens on already sorted [1,2,3,4,5]?',
      choices: [
        {
          label: 'Every pivot is the maximum, leaving an empty side and O(n²) work.',
          correct: true,
        },
        { label: 'Every pivot splits the range in half, giving O(n log n) work.' },
        { label: 'No partitions run because the array is sorted.' },
        { label: 'The pivot moves to the first index on every pass.' },
      ],
      explain:
        'The last pivot is always the largest remaining value. Each partition scans nearly the whole range but shrinks it by only one, producing quadratic work.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'Why must the range-stack version skip a range when lo >= hi before reading nums[hi]?',
      choices: [
        { label: 'It makes every nonempty partition stable.' },
        { label: 'It avoids allocating the range stack.' },
        { label: 'Empty input has hi=-1; singleton ranges need no partition.', correct: true },
        { label: 'It prevents equal values from entering the right range.' },
      ],
      explain:
        'The initial range for an empty slice is (0,-1). Guarding lo >= hi avoids an invalid pivot read and also skips already sorted singleton ranges.',
    },
  ],
  'n-queens': [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt: 'For n=4, a queen is at row 0, column 0. Which is the first safe column in row 1?',
      choices: [
        { label: 'Column 0: reuse the occupied column.' },
        { label: 'Column 2: avoid the same column and diagonal.', correct: true },
        { label: 'Column 1: adjacent columns cannot attack.' },
        { label: 'No column: every square in row 1 is attacked.' },
      ],
      explain:
        'Column 0 shares a column and column 1 is diagonal to (0,0). Column 2 is the first candidate safe from that queen.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'What should a first-solution N-Queens search report for n=3?',
      choices: [
        { label: 'Three columns even if the final queens attack.' },
        { label: 'A partial board and success=true.' },
        { label: 'The count of all attempted placements.' },
        { label: 'No placement and success=false.', correct: true },
      ],
      explain:
        'No arrangement of three nonattacking queens exists on a 3×3 board. Backtracking exhausts the branches and reports failure, not a partial solution.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'A queen is at (row 0, col 1). Is (row 2, col 3) safe from that queen?',
      choices: [
        { label: 'No: both row and column gaps are 2, so it is diagonal.', correct: true },
        { label: 'Yes: it is in a different row and column.' },
        { label: 'No: all cells in later rows are attacked.' },
        { label: 'Yes: diagonal attacks reach only adjacent rows.' },
      ],
      explain:
        'The row difference and absolute column difference are both 2. Equal differences mean the squares share a diagonal.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'A deeper recursive call fails after setting queens[row]=col. What must happen before trying another column?',
      choices: [
        { label: 'Return success immediately because one row was filled.' },
        { label: 'Keep the old column so the next trial has two queens in this row.' },
        { label: 'Reset queens[row] to -1, then continue the column loop.', correct: true },
        { label: 'Restart the search from row 0 without changing the board.' },
      ],
      explain:
        'Backtracking removes the failed placement before exploring the next choice. Restoring the row to -1 keeps the partial board consistent.',
    },
  ],
};
