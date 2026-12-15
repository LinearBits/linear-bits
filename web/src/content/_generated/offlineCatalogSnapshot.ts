/* AUTO-GENERATED — do not edit.
 * Regenerate:
 *   npm run pull-content-snapshot -- --from-static
 *   CONTENT_API_BASE=… npm run pull-content-snapshot
 */
import type { CourseDef } from '../types';

type OfflineCatalogSnapshot = {
  generatedAt: string;
  source: 'api' | 'static';
  courses: CourseDef[];
};

export const offlineCatalogSnapshot = {
  "generatedAt": "2026-12-15T08:43:13.910Z",
  "source": "static",
  "courses": [
    {
      "id": "backtracking",
      "title": "Backtracking",
      "topics": [
        {
          "id": "backtracking-reference",
          "title": "Reference problems",
          "summary": "18 imported reference solutions",
          "items": [
            {
              "id": "imp-32-generate-binary-strings",
              "kind": "problem",
              "pluginId": "imp-32-generate-binary-strings",
              "status": "todo",
              "curriculumRole": "reference",
              "requiredForCompletion": false,
              "title": "Generate Binary Strings",
              "summary": "Branch by appending '0' or '1' until length n",
              "difficulty": "Easy",
              "tags": [
                "backtracking",
                "string"
              ],
              "learningObjectives": [
                "Apply the DFS generate binary strings approach to solve Generate Binary Strings.",
                "Model the string input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n · 2^n) time and O(n · 2^n) auxiliary-space bounds."
              ]
            }
          ]
        }
      ],
      "summary": "Explore a decision tree depth-first, undoing choices that lead to dead ends.",
      "icon": "GitBranch"
    },
    {
      "id": "graphs",
      "title": "Graphs",
      "topics": [
        {
          "id": "traversal-coloring",
          "title": "Traversal & coloring",
          "items": [
            {
              "id": "imp-0-04-graph-traversal",
              "kind": "problem",
              "pluginId": "imp-0-04-graph-traversal",
              "curriculumRole": "practice",
              "requiredForCompletion": false,
              "estimatedMinutes": 20,
              "prereqs": [
                "graphs-representation"
              ],
              "skillIds": [
                "graphs",
                "graph-representation",
                "bfs",
                "dfs"
              ],
              "learningObjectives": [
                "Build adjacency lists from an edge list and traverse them in O(V + E)."
              ],
              "title": "Graph Traversal",
              "summary": "Visited set guards both; DFS recurses, BFS drains a queue",
              "difficulty": "Easy",
              "tags": [
                "graph",
                "dfs",
                "bfs"
              ]
            }
          ],
          "summary": "BFS / DFS sweeps and 2-coloring."
        },
        {
          "id": "graphs-reference",
          "title": "Reference problems",
          "summary": "24 imported reference solutions",
          "items": [
            {
              "id": "imp-0-05-has-path-from-source-to-destination",
              "kind": "problem",
              "pluginId": "imp-0-05-has-path-from-source-to-destination",
              "status": "todo",
              "curriculumRole": "reference",
              "requiredForCompletion": false,
              "title": "Has Path From Source to Destination",
              "summary": "BFS out from src; true the moment dest is reached",
              "difficulty": "Easy",
              "tags": [
                "graph",
                "bfs"
              ],
              "learningObjectives": [
                "Apply the BFS reachability approach to solve Has Path From Source to Destination.",
                "Model the graph input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(V+E) time and O(V) auxiliary-space bounds."
              ]
            }
          ]
        }
      ],
      "summary": "Model relationships as nodes and edges, then traverse, color, and search them.",
      "icon": "Network"
    },
    {
      "id": "binary-search",
      "title": "Binary search",
      "topics": [
        {
          "id": "fundamentals",
          "title": "Fundamentals",
          "items": [
            {
              "id": "binary-search",
              "kind": "problem",
              "pluginId": "binary-search",
              "estimatedMinutes": 15,
              "prereqs": [
                "binary-search-monotonic-predicate",
                "binary-search-boundaries-without-off-by-one"
              ],
              "learningObjectives": [
                "Locate a target while preserving a shrinking sorted-range invariant."
              ],
              "title": "Binary Search",
              "summary": "Halve a sorted window each step: compare the middle, then keep the side that can contain the target.",
              "difficulty": "Easy",
              "tags": [
                "array",
                "binary-search"
              ]
            }
          ],
          "summary": "Classic binary search on a sorted array."
        }
      ],
      "summary": "Shrink a sorted search space with a monotonic predicate.",
      "icon": "Search"
    },
    {
      "id": "dynamic-programming",
      "title": "Dynamic programming",
      "topics": [
        {
          "id": "one-dimensional",
          "title": "1-D tables",
          "items": [
            {
              "id": "climbing-stairs",
              "kind": "problem",
              "pluginId": "imp-58-climbing-stairs",
              "estimatedMinutes": 15,
              "prereqs": [
                "dp-overlapping-subproblems"
              ],
              "learningObjectives": [
                "Count stair-climbing paths with a constant-space recurrence."
              ],
              "title": "Climbing Stairs",
              "summary": "Each step is reached from one-below or two-below",
              "difficulty": "Easy",
              "tags": [
                "dynamic-programming",
                "math"
              ]
            }
          ],
          "summary": "A single dp array filled left to right."
        }
      ],
      "summary": "Break a problem into overlapping subproblems and fill a table bottom-up.",
      "icon": "Table"
    },
    {
      "id": "arrays",
      "title": "Arrays",
      "topics": [
        {
          "id": "sliding-window",
          "title": "Sliding window",
          "items": [
            {
              "id": "max-subarray-sum-k",
              "kind": "problem",
              "pluginId": "max-subarray-sum-k",
              "estimatedMinutes": 15,
              "prereqs": [
                "arrays-fixed-window"
              ],
              "learningObjectives": [
                "Find the maximum fixed-window sum with a running total."
              ],
              "title": "Maximum Subarray Sum of Size K",
              "summary": "Seed the sum of the first k elements, then slide the window one step at a time, adding the entering value and dropping the leaving one, to track the best window in O(n).",
              "difficulty": "Easy",
              "tags": [
                "array",
                "sliding-window"
              ]
            }
          ],
          "summary": "Slide a contiguous window and maintain a running answer."
        }
      ]
    },
    {
      "id": "trees",
      "title": "Trees",
      "topics": [
        {
          "id": "traversal",
          "title": "Traversal",
          "items": [
            {
              "id": "tree-traversals",
              "kind": "problem",
              "pluginId": "tree-traversals",
              "estimatedMinutes": 18,
              "prereqs": [
                "trees-recursion-subtree",
                "trees-four-traversals"
              ],
              "learningObjectives": [
                "Implement depth-first and breadth-first tree traversals."
              ],
              "title": "Tree Traversals",
              "summary": "Given a binary tree and an order name, return its values in preorder, inorder, postorder or level order, building the visit sequence step by step.",
              "difficulty": "Easy",
              "tags": [
                "tree",
                "dfs",
                "bfs"
              ]
            }
          ],
          "summary": "Depth-first and breadth-first visit orders."
        }
      ],
      "summary": "Recursive node structures: traverse, search, and build them.",
      "icon": "ListTree"
    },
    {
      "id": "linked-lists",
      "title": "Linked lists",
      "topics": [
        {
          "id": "rewiring",
          "title": "Rewiring",
          "items": [
            {
              "id": "reverse-linked-list",
              "kind": "problem",
              "pluginId": "reverse-linked-list",
              "estimatedMinutes": 15,
              "prereqs": [
                "linked-lists-save-next-first"
              ],
              "learningObjectives": [
                "Reverse a linked list iteratively without losing the remaining chain."
              ],
              "title": "Reverse Linked List",
              "summary": "Walk the list once, flipping each node’s next pointer to its predecessor; the old tail becomes the new head.",
              "difficulty": "Easy",
              "tags": [
                "linked-list"
              ]
            }
          ],
          "summary": "Reverse and restructure by moving next-pointers."
        },
        {
          "id": "fast-slow",
          "title": "Fast & slow pointers",
          "items": [
            {
              "id": "linked-list-cycle",
              "kind": "problem",
              "pluginId": "linked-list-cycle",
              "estimatedMinutes": 15,
              "prereqs": [
                "linked-lists-cycle-detection"
              ],
              "learningObjectives": [
                "Detect a linked-list cycle with constant extra space."
              ],
              "title": "Linked List Cycle",
              "summary": "Run two pointers — a slow tortoise (1 step) and a fast hare (2 steps). If the hare falls off the end there is no cycle; if it ever catches the tortoise, the list loops.",
              "difficulty": "Easy",
              "tags": [
                "linked-list",
                "two-pointers"
              ]
            }
          ],
          "summary": "Floyd's cycle detection."
        }
      ],
      "summary": "Pointer-rewiring on chained nodes.",
      "icon": "Link"
    },
    {
      "id": "strings",
      "title": "Strings",
      "topics": [
        {
          "id": "strings-foundation",
          "title": "Foundation",
          "items": [
            {
              "id": "valid-palindrome-core",
              "kind": "problem",
              "pluginId": "prep-strings-is-palindrome",
              "curriculumRole": "practice",
              "requiredForCompletion": true,
              "estimatedMinutes": 20,
              "prereqs": [
                "strings-two-pointer-invariant"
              ],
              "skillIds": [
                "strings",
                "two-pointers",
                "normalization"
              ],
              "learningObjectives": [
                "Normalize characters without losing the positions needed by the algorithm.",
                "Maintain a two-pointer invariant while skipping irrelevant characters.",
                "Explain the linear-time and constant-space bounds of a palindrome scan."
              ],
              "title": "Valid Palindrome",
              "summary": "l and r march inward, skipping junk, comparing lowercased",
              "difficulty": "Easy",
              "tags": [
                "string",
                "two-pointers"
              ]
            }
          ],
          "summary": "Learn the invariant, apply it independently, then pass the Strings checkpoint."
        }
      ],
      "summary": "Reason about character sequences with invariants, counts, and two pointers."
    },
    {
      "id": "hash-maps",
      "title": "Hash maps",
      "topics": [
        {
          "id": "hash-maps-foundation",
          "title": "Foundation",
          "items": [
            {
              "id": "frequency-counts-core",
              "kind": "problem",
              "pluginId": "prep-hash-maps-get-all-element-counts",
              "curriculumRole": "practice",
              "requiredForCompletion": true,
              "estimatedMinutes": 20,
              "prereqs": [
                "hash-maps-frequency-table"
              ],
              "skillIds": [
                "hash-maps",
                "frequency-counting"
              ],
              "learningObjectives": [
                "Choose stable keys that represent the values being counted.",
                "Update a frequency table correctly in one pass.",
                "State the expected time and space costs of hash-map counting."
              ],
              "title": "Build a Frequency Table",
              "summary": "Tally every value into a count map",
              "difficulty": "Easy",
              "tags": [
                "hash-map"
              ]
            }
          ],
          "summary": "Learn the invariant, apply it independently, then pass the Hash maps checkpoint."
        }
      ],
      "summary": "Turn repeated lookup and counting work into direct key-based access."
    },
    {
      "id": "stacks-queues",
      "title": "Stacks & queues",
      "topics": [
        {
          "id": "stacks-queues-foundation",
          "title": "Foundation",
          "items": [
            {
              "id": "validate-parentheses-core",
              "kind": "problem",
              "pluginId": "prep-stacks-queues-validate-parentheses",
              "curriculumRole": "practice",
              "requiredForCompletion": true,
              "estimatedMinutes": 20,
              "prereqs": [
                "stacks-queues-lifo-invariants"
              ],
              "skillIds": [
                "stacks-queues",
                "stack",
                "invariants"
              ],
              "learningObjectives": [
                "Recognize when nested structure requires last-in-first-out processing.",
                "Maintain a stack of unmatched opening delimiters.",
                "Reject mismatches and unfinished input without unsafe stack access."
              ],
              "title": "Valid Parentheses",
              "summary": "Push every open; each close must equal the stack top",
              "difficulty": "Easy",
              "tags": [
                "stack"
              ]
            }
          ],
          "summary": "Learn the invariant, apply it independently, then pass the Stacks & queues checkpoint."
        }
      ],
      "summary": "Use order-aware containers to preserve pending work, nested structure, and breadth-first frontiers."
    },
    {
      "id": "sorting",
      "title": "Sorting",
      "topics": [
        {
          "id": "sorting",
          "title": "Sorting algorithms",
          "items": [
            {
              "id": "insertion-sort",
              "kind": "problem",
              "pluginId": "insertion-sort",
              "estimatedMinutes": 12,
              "prereqs": [
                "arrays-sorting-invariants"
              ],
              "learningObjectives": [
                "Insert each value into the correct place in a sorted prefix."
              ],
              "title": "Insertion Sort",
              "summary": "Grow a sorted prefix by taking each next element as a key, shifting larger sorted elements right, and dropping the key into the gap.",
              "difficulty": "Easy",
              "tags": [
                "array",
                "sorting"
              ]
            }
          ],
          "summary": "Reorder a sequence and watch the invariants build."
        }
      ],
      "summary": "Use ordering to expose structure, remove duplicates, and enable two-pointer scans."
    },
    {
      "id": "prep-arrays",
      "title": "Arrays · prep library",
      "summary": "20 Arrays problems from your prep study collection.",
      "icon": "Table",
      "topics": [
        {
          "id": "prep-arrays-all",
          "title": "Arrays",
          "summary": "Practice indexed-sequence techniques such as two pointers, in-place transforms, prefix state, and windows that replace repeated scans with deliberate linear passes.",
          "items": [
            {
              "id": "prep-arrays-max-profit-selling-stocks",
              "kind": "problem",
              "pluginId": "prep-arrays-max-profit-selling-stocks",
              "status": "todo",
              "title": "Best Time to Buy and Sell Stock",
              "summary": "Walk prices remembering the cheapest buy behind you",
              "difficulty": "Easy",
              "tags": [
                "array"
              ],
              "learningObjectives": [
                "Apply the One pass min price approach to solve Best Time to Buy and Sell Stock.",
                "Model the array input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n) time and O(1) auxiliary-space bounds."
              ]
            },
            {
              "id": "prep-arrays-merge-two-sorted-arrays",
              "kind": "problem",
              "pluginId": "prep-arrays-merge-two-sorted-arrays",
              "status": "todo",
              "title": "Merge Two Sorted Arrays",
              "summary": "Fill a from the back, dropping in the larger tail each step",
              "difficulty": "Easy",
              "tags": [
                "array",
                "two-pointers"
              ],
              "learningObjectives": [
                "Apply the Merge from end approach to solve Merge Two Sorted Arrays.",
                "Model the array input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n+m) time and O(1) auxiliary-space bounds."
              ]
            },
            {
              "id": "prep-arrays-two-sum",
              "kind": "problem",
              "pluginId": "prep-arrays-two-sum",
              "status": "todo",
              "title": "Two Sum",
              "summary": "Use a complement hash map to return the two indices whose values add to the target.",
              "difficulty": "Easy",
              "tags": [
                "array",
                "hash-map"
              ],
              "learningObjectives": [
                "Apply the Hash map approach to solve Two Sum.",
                "Model the array input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n) time and O(n) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-strings",
      "title": "Strings · prep library",
      "summary": "39 Strings problems from your prep study collection.",
      "icon": "Type",
      "topics": [
        {
          "id": "prep-strings-all",
          "title": "Strings",
          "summary": "Practice character counting, parsing, palindrome checks, substring windows, and construction techniques while preserving the exact meaning of each character position.",
          "items": [
            {
              "id": "prep-strings-is-anagram",
              "kind": "problem",
              "pluginId": "prep-strings-is-anagram",
              "status": "todo",
              "title": "Valid Anagram",
              "summary": "Same letter tally; ++ for s, -- for t cancels to zero",
              "difficulty": "Easy",
              "tags": [
                "string"
              ],
              "learningObjectives": [
                "Apply the Frequency count approach to solve Valid Anagram.",
                "Model the string input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n) time and O(1) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-trees",
      "title": "Trees · prep library",
      "summary": "46 Trees problems from your prep study collection.",
      "icon": "ListTree",
      "topics": [
        {
          "id": "prep-trees-all",
          "title": "Trees",
          "summary": "Practice recursive subtree contracts, traversal orders, binary-search-tree invariants, path aggregation, and level-by-level reasoning over branching structures.",
          "items": [
            {
              "id": "prep-trees-flip-tree",
              "kind": "problem",
              "pluginId": "prep-trees-flip-tree",
              "status": "todo",
              "title": "Invert Binary Tree",
              "summary": "Invert by swapping left and right at every node",
              "difficulty": "Easy",
              "tags": [
                "tree"
              ],
              "learningObjectives": [
                "Apply the Swap children approach to solve Invert Binary Tree.",
                "Model the tree input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n) time and O(h) auxiliary-space bounds."
              ]
            },
            {
              "id": "prep-trees-get-height",
              "kind": "problem",
              "pluginId": "prep-trees-get-height",
              "status": "todo",
              "title": "Maximum Depth of Binary Tree",
              "summary": "Height is 1 plus the taller child",
              "difficulty": "Easy",
              "tags": [
                "tree"
              ],
              "learningObjectives": [
                "Apply the Post-order height approach to solve Maximum Depth of Binary Tree.",
                "Model the tree input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n) time and O(h) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-matrices",
      "title": "Matrices · prep library",
      "summary": "18 Matrices problems from your prep study collection.",
      "icon": "Grid",
      "topics": [
        {
          "id": "prep-matrices-all",
          "title": "Matrices",
          "summary": "Practice coordinate-safe grid traversal, row and column invariants, boundary handling, flood fill, and dynamic state across two-dimensional inputs.",
          "items": [
            {
              "id": "prep-matrices-nearest-bikes",
              "kind": "problem",
              "pluginId": "prep-matrices-nearest-bikes",
              "status": "todo",
              "title": "Nearest Bikes",
              "summary": "Minimum Manhattan distance over every worker-bike pair",
              "difficulty": "Easy",
              "tags": [
                "grid"
              ],
              "learningObjectives": [
                "Apply the Nearest pair by Manhattan distance approach to solve Nearest Bikes.",
                "Model the grid input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(m·n + W·B) time and O(W + B) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-intervals",
      "title": "Intervals · prep library",
      "summary": "10 Intervals problems from your prep study collection.",
      "icon": "CalendarRange",
      "topics": [
        {
          "id": "prep-intervals-all",
          "title": "Intervals",
          "summary": "Practice sorting by endpoints, detecting overlap, merging ranges, scheduling compatible work, and preserving boundary semantics for open and closed intervals.",
          "items": [
            {
              "id": "prep-intervals-schedule-meetings",
              "kind": "problem",
              "pluginId": "prep-intervals-schedule-meetings",
              "status": "todo",
              "title": "Schedule Meetings",
              "summary": "Sort by start; any meeting starting before the previous end conflicts",
              "difficulty": "Easy",
              "tags": [
                "intervals",
                "sorting"
              ],
              "learningObjectives": [
                "Apply the Sort by start + adjacency check approach to solve Schedule Meetings.",
                "Model the interval input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n log n) time and O(n) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-math",
      "title": "Math · prep library",
      "summary": "39 Math problems from your prep study collection.",
      "icon": "Sigma",
      "topics": [
        {
          "id": "prep-math-all",
          "title": "Math",
          "summary": "Practice number representation, modular arithmetic, combinatorics, geometry, and numerical invariants while accounting for overflow and boundary cases.",
          "items": [
            {
              "id": "prep-math-add-binary",
              "kind": "problem",
              "pluginId": "prep-math-add-binary",
              "status": "todo",
              "title": "Add Binary",
              "summary": "Add right-to-left with a carry bit (base 2)",
              "difficulty": "Easy",
              "tags": [
                "math",
                "string"
              ],
              "learningObjectives": [
                "Apply the Binary string addition approach to solve Add Binary.",
                "Model the string input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(max(len)) time and O(max(len)) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-design",
      "title": "Design · prep library",
      "summary": "30 Design problems from your prep study collection.",
      "icon": "Boxes",
      "topics": [
        {
          "id": "prep-design-all",
          "title": "Design",
          "summary": "Practice composing arrays, maps, linked structures, heaps, and counters so every public operation preserves state and meets its required complexity.",
          "items": [
            {
              "id": "prep-design-design-parking-system",
              "kind": "problem",
              "pluginId": "prep-design-design-parking-system",
              "status": "todo",
              "title": "Design Parking System",
              "summary": "Track remaining spaces by car type and accept a car only when its matching capacity is available.",
              "difficulty": "Easy",
              "tags": [
                "design"
              ],
              "learningObjectives": [
                "Apply the Capacity Counters by Car Type approach to solve Design Parking System.",
                "Model the design input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(1) time and O(1) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    },
    {
      "id": "prep-streams-io",
      "title": "Streams & I/O · prep library",
      "summary": "12 Streams & I/O problems from your prep study collection.",
      "icon": "Waves",
      "topics": [
        {
          "id": "prep-streams-io-all",
          "title": "Streams & I/O",
          "summary": "Practice incremental parsing, buffering, batching, iterator state, and partial reads so unbounded input can be processed without loading it all at once.",
          "items": [
            {
              "id": "prep-streams-io-check-palindrome-in-stream",
              "kind": "problem",
              "pluginId": "prep-streams-io-check-palindrome-in-stream",
              "status": "todo",
              "title": "Check Palindrome in Stream",
              "summary": "Buffer the whole stream; every mirrored pair must match",
              "difficulty": "Easy",
              "tags": [
                "design",
                "string"
              ],
              "learningObjectives": [
                "Apply the Buffered mirror compare approach to solve Check Palindrome in Stream.",
                "Model the string input with explicit state, invariants, and boundary cases.",
                "Meet the expected O(n) total time and O(n) auxiliary-space bounds."
              ]
            }
          ]
        }
      ]
    }
  ]
} as OfflineCatalogSnapshot;

export const hasOfflineCatalogSnapshot = offlineCatalogSnapshot.courses.length > 0;
