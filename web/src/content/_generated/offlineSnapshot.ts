/* AUTO-GENERATED — do not edit.
 * Regenerate:
 *   npm run pull-content-snapshot -- --from-static
 *   CONTENT_API_BASE=… npm run pull-content-snapshot
 */
import type { CourseDef } from '../types';
import type { BrowseCategory, BrowseTrack } from '../taxonomy.data';
import type { PatternCard } from '../patterns';
import type { LessonDef } from '../lessons/types';
import type { CheckpointDef } from '../checkpoints/types';

type OfflineSnapshot = {
  generatedAt: string;
  source: 'api' | 'static';
  courses: CourseDef[];
  tracks: BrowseTrack[];
  categories: BrowseCategory[];
  patterns: PatternCard[];
  lessons: Record<string, LessonDef>;
  checkpoints: Record<string, CheckpointDef>;
};

export const offlineSnapshot = {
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
  ],
  "tracks": [
    {
      "id": "data-structures",
      "title": "Data Structures",
      "summary": "Arrays, trees, heaps, linked lists, and core structures.",
      "icon": "ListTree",
      "categoryIds": [
        "arrays",
        "strings",
        "hash-maps",
        "linked-lists",
        "stacks-queues",
        "trees",
        "tries",
        "heaps",
        "matrices",
        "database"
      ]
    },
    {
      "id": "algorithms",
      "title": "Algorithms",
      "summary": "Graphs, DP, backtracking, binary search, and techniques.",
      "icon": "Network",
      "categoryIds": [
        "backtracking",
        "graphs",
        "binary-search",
        "dynamic-programming",
        "greedy",
        "sliding-window",
        "sorting",
        "intervals",
        "prefix-sum",
        "math",
        "streams-io",
        "patterns-scanning",
        "patterns-search-order",
        "patterns-links-bits",
        "patterns-graph-traversal",
        "patterns-graph-connectivity",
        "patterns-choices",
        "pointer-memory-class"
      ]
    },
    {
      "id": "design",
      "title": "Design",
      "summary": "System design and object-oriented data structure APIs.",
      "icon": "Boxes",
      "categoryIds": [
        "design"
      ]
    },
    {
      "id": "golang-tiny",
      "title": "Go (Micro)",
      "summary": "Tiny Go code shapes that combine into full algorithms and data structures.",
      "icon": "Braces",
      "categoryIds": [
        "go-values-types",
        "go-arrays-slices",
        "go-maps-sets",
        "go-control-flow",
        "go-functions-recursion",
        "go-structs-pointers",
        "go-stacks-queues",
        "go-sorting-searching",
        "go-heaps-union-find",
        "go-graphs-traversal",
        "go-dp-backtracking",
        "go-bits-math-strings",
        "go-concurrency-testing"
      ]
    },
    {
      "id": "java-micro-coding",
      "title": "Java (Micro)",
      "summary": "Tiny Java code shapes that combine into full algorithms and data structures.",
      "icon": "Braces",
      "categoryIds": [
        "java-values-types",
        "java-arrays-lists",
        "java-maps-sets",
        "java-control-flow",
        "java-methods-recursion",
        "java-classes-references",
        "java-stacks-queues",
        "java-sorting-searching",
        "java-heaps-union-find",
        "java-graphs-traversal",
        "java-dp-backtracking",
        "java-bits-math-strings",
        "java-streams-generics-concurrency"
      ]
    },
    {
      "id": "ext-math-calculus",
      "title": "Calculus",
      "summary": "Build intuition for limits, slopes, accumulated change, and infinite series with graphs and runnable examples, then count, reason about chance, and compute with remainders.",
      "icon": "Sigma",
      "categoryIds": [
        "ext-math-limits",
        "ext-math-derivatives",
        "ext-math-integrals",
        "ext-math-series",
        "ext-math-discrete-probability"
      ]
    },
    {
      "id": "python-micro-coding",
      "title": "Python (Micro)",
      "summary": "Tiny Python code shapes that combine into full algorithms and data structures.",
      "icon": "Braces",
      "categoryIds": [
        "python-values-types",
        "python-lists-grids",
        "python-dicts-sets",
        "python-control-flow",
        "python-functions-recursion",
        "python-classes-references",
        "python-stacks-queues",
        "python-sorting-searching",
        "python-heaps-union-find",
        "python-graphs-traversal",
        "python-dp-backtracking",
        "python-bits-math-strings",
        "python-iterators-resources",
        "python-async-typing-packaging"
      ]
    },
    {
      "id": "interview-prep",
      "title": "Interview Preparation",
      "summary": "Every category — browse all problems by topic.",
      "icon": "Target",
      "categoryIds": [
        "arrays",
        "strings",
        "hash-maps",
        "linked-lists",
        "stacks-queues",
        "trees",
        "tries",
        "heaps",
        "matrices",
        "database",
        "backtracking",
        "graphs",
        "binary-search",
        "dynamic-programming",
        "greedy",
        "sliding-window",
        "sorting",
        "intervals",
        "prefix-sum",
        "math",
        "streams-io",
        "design"
      ]
    }
  ],
  "categories": [
    {
      "id": "arrays",
      "title": "Arrays",
      "summary": "Searching, two pointers, and array manipulation.",
      "description": "Linear sequences are the foundation of most algorithm problems; master in-place manipulation with two-pointer and sliding-window sweeps. Recognizing sorted-order structure and index arithmetic unlocks clean O(n) solutions.",
      "icon": "Table",
      "sources": [
        {
          "courseId": "arrays",
          "topicIds": [
            "searching",
            "prep-arrays-all"
          ]
        }
      ]
    },
    {
      "id": "strings",
      "title": "Strings",
      "summary": "Character arrays, parsing, and string algorithms.",
      "description": "Treat text as an indexed sequence while choosing deliberately between bytes, characters, and normalized tokens. Two-pointer scans, frequency tables, and sliding windows solve most string tasks without repeatedly rebuilding substrings.",
      "icon": "Type",
      "sources": [
        {
          "courseId": "strings",
          "topicIds": [
            "strings-foundation",
            "prep-strings-all"
          ]
        }
      ]
    },
    {
      "id": "hash-maps",
      "title": "Hash Maps",
      "summary": "Key–value lookups, counting, and frequency maps.",
      "description": "Trade extra memory for expected constant-time lookup by storing exactly the state future steps need. Frequency counts, complement maps, and last-seen positions turn repeated searches into clean one-pass algorithms.",
      "icon": "Hash",
      "sources": [
        {
          "courseId": "hash-maps",
          "topicIds": [
            "hash-maps-foundation",
            "prep-hash-maps-all"
          ]
        }
      ]
    },
    {
      "id": "linked-lists",
      "title": "Linked Lists",
      "summary": "Rewiring nodes, fast & slow pointers, and list tricks.",
      "description": "Linked lists reward local pointer reasoning because nodes cannot be indexed directly. Save the next link before rewiring, use sentinels at fragile boundaries, and apply fast/slow pointers when relative motion reveals a midpoint or cycle.",
      "icon": "Link",
      "sources": [
        {
          "courseId": "linked-lists"
        }
      ]
    },
    {
      "id": "stacks-queues",
      "title": "Stacks & Queues",
      "summary": "LIFO/FIFO structures and monotonic patterns.",
      "description": "Choose a stack when the newest unfinished item must resolve first and a queue when work must remain in discovery order. These order guarantees power nested parsing, monotonic scans, breadth-first search, and scheduling.",
      "icon": "Layers",
      "sources": [
        {
          "courseId": "stacks-queues",
          "topicIds": [
            "stacks-queues-foundation",
            "prep-stacks-queues-all"
          ]
        }
      ]
    },
    {
      "id": "trees",
      "title": "Trees",
      "summary": "Traversals, BSTs, and recursive tree walks.",
      "description": "Solve a tree by defining what one subtree returns, then combine child summaries at the parent. Traversal order controls when a node is processed, while explicit base cases keep height, balance, path, and search logic correct.",
      "icon": "ListTree",
      "sources": [
        {
          "courseId": "trees"
        }
      ]
    },
    {
      "id": "tries",
      "title": "Tries",
      "summary": "Prefix trees for autocomplete and word search.",
      "description": "A trie stores shared prefixes once, with each edge consuming one character and terminal markers separating complete words from prefixes. Insert and lookup take O(word length), making tries natural for autocomplete and multi-word search.",
      "icon": "GitBranch",
      "sources": [
        {
          "courseId": "tries",
          "topicIds": [
            "tries-foundation",
            "prep-tries-all"
          ]
        }
      ]
    },
    {
      "id": "heaps",
      "title": "Heaps",
      "summary": "Priority queues, heap operations, and top-K.",
      "description": "A heap maintains only enough order to expose the next minimum or maximum at its root. Sift operations preserve that invariant in O(log n), which makes heaps effective for top-k selection, streaming medians, and priority scheduling.",
      "icon": "Triangle",
      "sources": [
        {
          "courseId": "heaps"
        }
      ]
    },
    {
      "id": "matrices",
      "title": "Matrices",
      "summary": "2-D grids, traversal, and matrix manipulation.",
      "description": "Matrix problems combine array indexing with two-dimensional neighborhood and boundary rules. Pick an iteration order that preserves dependencies, track visited cells when movement can cycle, and exploit sorted rows or columns to eliminate regions.",
      "icon": "Grid",
      "sources": [
        {
          "courseId": "matrices",
          "topicIds": [
            "matrices-foundation",
            "prep-matrices-all"
          ]
        }
      ]
    },
    {
      "id": "database",
      "title": "Database",
      "summary": "SQL-style queries and relational patterns.",
      "description": "Relational problems are solved by shaping rows through joins, grouping, filtering, and window calculations. State the grain of each intermediate result, handle ties and nulls deliberately, and apply ordering only where the final contract requires it.",
      "icon": "Database",
      "sources": [
        {
          "courseId": "database",
          "topicIds": [
            "database-foundation",
            "prep-database-all"
          ]
        }
      ]
    },
    {
      "id": "backtracking",
      "title": "Backtracking",
      "summary": "Explore decision trees depth-first, undo dead ends.",
      "description": "Explore every candidate solution by building it one choice at a time, pruning branches the moment a constraint is violated. The recursion tree expresses the full search space; backtracking keeps it tractable.",
      "icon": "GitBranch",
      "sources": [
        {
          "courseId": "backtracking"
        }
      ]
    },
    {
      "id": "graphs",
      "title": "Graphs",
      "summary": "Traverse, color, order, and search weighted graphs.",
      "description": "Model problems as nodes connected by edges, then traverse with BFS for shortest paths and DFS for connectivity and cycle detection. Core patterns — topological sort, bipartite checking, union-find — unlock most graph interview problems.",
      "icon": "Network",
      "sources": [
        {
          "courseId": "graphs"
        }
      ]
    },
    {
      "id": "binary-search",
      "title": "Binary Search",
      "summary": "Halve the search space on sorted data.",
      "description": "Eliminate half the search space each step by evaluating a monotonic predicate at the midpoint. Applies far beyond sorted arrays — any answer space with a yes/no boundary can be binary-searched.",
      "icon": "Search",
      "sources": [
        {
          "courseId": "binary-search"
        }
      ]
    },
    {
      "id": "dynamic-programming",
      "title": "Dynamic Programming",
      "summary": "Tabulate overlapping subproblems for optimal answers.",
      "description": "Identify overlapping subproblems and cache their results to avoid redundant recomputation. Build the solution bottom-up by filling a table where each cell depends only on previously computed entries.",
      "icon": "Table",
      "sources": [
        {
          "courseId": "dynamic-programming"
        }
      ]
    },
    {
      "id": "greedy",
      "title": "Greedy",
      "summary": "Make locally optimal choices for global solutions.",
      "description": "A greedy algorithm commits to the best-looking safe choice without revisiting earlier decisions. Sorting often exposes that choice, but correctness still needs an exchange or stays-ahead argument showing the local move cannot damage an optimum.",
      "icon": "TrendingUp",
      "sources": [
        {
          "courseId": "greedy"
        }
      ]
    },
    {
      "id": "sliding-window",
      "title": "Sliding Window",
      "summary": "Maintain a window over arrays and strings.",
      "description": "Maintain a contiguous range while each boundary moves forward at most once, updating counts or sums as values enter and leave. The key is an exact validity invariant that tells you when to expand, when to contract, and when to record an answer.",
      "icon": "RectangleHorizontal",
      "sources": [
        {
          "courseId": "arrays",
          "topicIds": [
            "sliding-window"
          ]
        },
        {
          "courseId": "sliding-window",
          "topicIds": [
            "sliding-window-foundation",
            "prep-sliding-window-all"
          ]
        }
      ]
    },
    {
      "id": "sorting",
      "title": "Sorting",
      "summary": "Comparison sorts, merge sort, quicksort, and heap sort.",
      "description": "Sorting creates order that exposes duplicates, enables binary search, and makes neighboring comparisons meaningful. Compare algorithms by time, auxiliary space, stability, and input sensitivity, then choose whether the result may be produced in place.",
      "icon": "ArrowDownUp",
      "sources": [
        {
          "courseId": "sorting",
          "topicIds": [
            "sorting-foundation",
            "sorting",
            "prep-sorting-all"
          ]
        }
      ]
    },
    {
      "id": "intervals",
      "title": "Intervals",
      "summary": "Merge, insert, and schedule interval problems.",
      "description": "Sort intervals by the boundary that matches the goal, then maintain one active range or the earliest finishing choice. Declare whether endpoints are closed or half-open before coding so touching, overlap, and merge conditions stay consistent.",
      "icon": "CalendarRange",
      "sources": [
        {
          "courseId": "intervals",
          "topicIds": [
            "intervals-foundation",
            "prep-intervals-all"
          ]
        }
      ]
    },
    {
      "id": "prefix-sum",
      "title": "Prefix Sum",
      "summary": "Precompute cumulative sums for range queries.",
      "description": "A prefix sum records the total before each boundary so any range becomes one subtraction. Pairing running totals with a frequency map also counts target-sum subarrays in one pass, provided the zero prefix is seeded correctly.",
      "icon": "Sigma",
      "sources": [
        {
          "courseId": "prefix-sum",
          "topicIds": [
            "prefix-sum-foundation",
            "prep-prefix-sum-all"
          ]
        }
      ]
    },
    {
      "id": "math",
      "title": "Math",
      "summary": "Number theory, combinatorics, and arithmetic tricks.",
      "description": "Translate arithmetic structure into repeated halving, modular identities, divisibility, or combinatorial counting instead of simulation. Track sign, overflow, precision, and modulo rules explicitly because small numeric assumptions often decide correctness.",
      "icon": "Sigma",
      "sources": [
        {
          "courseId": "math",
          "topicIds": [
            "math-foundation",
            "prep-math-all"
          ]
        }
      ]
    },
    {
      "id": "streams-io",
      "title": "Streams & I/O",
      "summary": "Merge streams, iterators, and sequential data.",
      "description": "Process streams incrementally so memory depends on the active buffer rather than the full data source. Separate advancing from consuming, preserve state across calls, and make end-of-stream, partial reads, and errors part of the interface contract.",
      "icon": "Waves",
      "sources": [
        {
          "courseId": "streams-io",
          "topicIds": [
            "streams-io-foundation",
            "prep-streams-io-all"
          ]
        }
      ]
    },
    {
      "id": "design",
      "title": "System Design",
      "summary": "Design data structures and APIs for real-world systems.",
      "description": "Design problems begin with an operation contract, then combine data structures so every method meets its promised cost. Write the state invariants first, account for updates across every index or cache, and test long sequences rather than isolated calls.",
      "icon": "Boxes",
      "sources": [
        {
          "courseId": "design",
          "topicIds": [
            "design-foundation",
            "prep-design-all"
          ]
        }
      ]
    },
    {
      "id": "go-values-types",
      "title": "Values & Types",
      "summary": "A variable shelf, constants, zero values, conversions, and type inference.",
      "description": "Start from one sorted shelf of the scalar, container, pointer, and state declarations reused across the solution bank. Then learn how zero values, constants, and explicit conversions determine what each shape stores.",
      "icon": "Type",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-values-types"
          ]
        }
      ]
    },
    {
      "id": "go-arrays-slices",
      "title": "Arrays & Slices",
      "summary": "Fixed arrays, dynamic slices, multidimensional data, and copying.",
      "description": "Arrays own fixed-size storage while slices describe a window over a backing array. Master length, capacity, append, copy, aliasing, and multidimensional layouts before using slices as algorithm workspaces.",
      "icon": "Table",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-arrays-slices"
          ]
        }
      ]
    },
    {
      "id": "go-maps-sets",
      "title": "Maps & Sets",
      "summary": "Key-value lookup, counting, membership, and set patterns.",
      "description": "Use Go maps for lookup, counting, grouping, and set membership while respecting the value-plus-ok access form. Understand nil maps, deletion, unordered iteration, and which types are valid comparable keys.",
      "icon": "Hash",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-maps-sets"
          ]
        }
      ]
    },
    {
      "id": "go-control-flow",
      "title": "Control Flow",
      "summary": "Conditions, loops, range, switch, two pointers, and sliding windows.",
      "description": "Go expresses repetition with one flexible for statement and keeps branching compact with short declarations and switch. Apply those forms to index loops, range iteration, two pointers, and sliding windows without losing boundary invariants.",
      "icon": "Workflow",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-control-flow"
          ]
        }
      ]
    },
    {
      "id": "go-functions-recursion",
      "title": "Functions & Recursion",
      "summary": "Signatures, multiple returns, closures, recursion, and helper functions.",
      "description": "Functions define explicit input and output contracts, including multiple returns and first-class closures. Build recursive solutions from a terminating base case and a smaller subproblem, then recognize when a helper or iterative form is safer.",
      "icon": "Braces",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-functions-recursion"
          ]
        }
      ]
    },
    {
      "id": "go-structs-pointers",
      "title": "Structs & Pointers",
      "summary": "Bare tree nodes, linked structures, methods, and pointer updates.",
      "description": "Copy the bare binary-tree node before adding traversal logic, then use the same pointer rules for linked lists and tries. Structs group state, while pointer receivers make mutations persist.",
      "icon": "Shapes",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-structs-pointers"
          ]
        }
      ]
    },
    {
      "id": "go-stacks-queues",
      "title": "Stacks & Queues",
      "summary": "Conditional push/pop, LIFO stacks, FIFO queues, and efficient queue heads.",
      "description": "Practice the two guarded BFS moves: pop only while work exists and push only when a state is new. Then build stacks, indexed queues, and monotonic deques from the same small slice operations.",
      "icon": "Layers",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-stacks-queues"
          ]
        }
      ]
    },
    {
      "id": "go-sorting-searching",
      "title": "Sorting & Searching",
      "summary": "Go sort helpers, custom ordering, binary search, and bounds.",
      "description": "Use Go sorting helpers and comparator functions to put data in the order an algorithm needs. Then express binary-search predicates with precise lower and upper bounds, checking the returned insertion point before indexing.",
      "icon": "ArrowDownUp",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-sorting-searching"
          ]
        }
      ]
    },
    {
      "id": "go-heaps-union-find",
      "title": "Heaps & Union-Find",
      "summary": "Separate min/max heaps, priority queues, disjoint sets, and path compression.",
      "description": "Learn min-heap and max-heap as separate runnable facets whose only structural difference is the priority comparison. Pair them with union-find’s parent, size, and path-compression invariants.",
      "icon": "Triangle",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-heaps-union-find"
          ]
        }
      ]
    },
    {
      "id": "go-graphs-traversal",
      "title": "Graphs & Traversal",
      "summary": "Adjacency structures, BFS, DFS, visited state, and topological order.",
      "description": "Represent graphs with adjacency lists, then choose BFS for level order and unweighted distance or DFS for recursive structure. Mark visited state at the correct moment and track indegrees or post-order when dependencies require a topological order.",
      "icon": "Network",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-graphs-traversal"
          ]
        }
      ]
    },
    {
      "id": "go-dp-backtracking",
      "title": "DP & Backtracking",
      "summary": "Memoization, tables, choice trees, pruning, and undo steps.",
      "description": "Dynamic programming stores reusable subproblem answers, while backtracking explores and reverses choices in a decision tree. In Go, choose table and memo shapes deliberately, copy slices only when a result must outlive later mutations, and always undo branch state.",
      "icon": "GitBranch",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-dp-backtracking"
          ]
        }
      ]
    },
    {
      "id": "go-bits-math-strings",
      "title": "Bits, Math & Strings",
      "summary": "Bit operations, numeric helpers, byte and rune handling, and parsing.",
      "description": "Combine Go’s bit operators and numeric helpers with careful overflow and sign reasoning. For text, choose byte indexing for encoded bytes or rune iteration for Unicode characters, then parse with explicit error handling.",
      "icon": "Sigma",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-bits-math-strings"
          ]
        }
      ]
    },
    {
      "id": "go-concurrency-testing",
      "title": "Concurrency & Testing",
      "summary": "Channels, select, mutexes, context cancellation, and table-driven tests.",
      "description": "Hand values between goroutines with channels, wait on several at once with select, and guard shared maps with a mutex. Stop work cleanly with context cancellation and deadlines, then prove behavior with table-driven tests from the testing package, all on Go 1.16.",
      "icon": "Cpu",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "golang-tiny",
          "topicIds": [
            "go-concurrency-testing"
          ]
        }
      ]
    },
    {
      "id": "java-values-types",
      "title": "Values & Types",
      "summary": "Program shape, a variable shelf, primitives, references, wrappers, and conversions.",
      "description": "Start with one readable shelf of Java primitives, arrays, collections, and node references. Then distinguish copied primitive values from shared object references while making casts, wrappers, constants, and null behavior explicit.",
      "icon": "Type",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-values-types"
          ]
        }
      ]
    },
    {
      "id": "java-arrays-lists",
      "title": "Arrays & Lists",
      "summary": "Fixed arrays, dynamic lists, grids, indexed mutation, copying, and prefixes.",
      "description": "Use arrays for fixed indexed storage and lists when the sequence must grow or shrink. Practice grids, copying, alias-safe updates, prefix accumulation, and the conversions that connect primitive arrays with collection APIs.",
      "icon": "Table",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-arrays-lists"
          ]
        }
      ]
    },
    {
      "id": "java-maps-sets",
      "title": "Maps & Sets",
      "summary": "Lookup, defaults, counting, grouping, membership, and nested collections.",
      "description": "Build Java lookup tables, frequency maps, grouped values, and membership sets with explicit generic types. Learn default-value helpers, nested collection initialization, and the equality rules that determine whether a key behaves predictably.",
      "icon": "Hash",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-maps-sets"
          ]
        }
      ]
    },
    {
      "id": "java-control-flow",
      "title": "Control Flow",
      "summary": "Branches, switch expressions, loop forms, two pointers, and sliding windows.",
      "description": "Combine Java branches, switch forms, counted loops, enhanced loops, and early exits into small reusable shapes. Apply them to two-pointer and sliding-window scans while keeping every boundary and update order visible.",
      "icon": "Workflow",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-control-flow"
          ]
        }
      ]
    },
    {
      "id": "java-methods-recursion",
      "title": "Methods & Recursion",
      "summary": "Signatures, arrays and lists at boundaries, lambdas, base cases, and memoization.",
      "description": "Write Java method contracts that make inputs, outputs, mutation, and generic containers clear. Then reduce recursive work to a base case and a smaller call, adding lambdas or memoization only when the problem shape requires them.",
      "icon": "Braces",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-methods-recursion"
          ]
        }
      ]
    },
    {
      "id": "java-classes-references",
      "title": "Classes & References",
      "summary": "Object identity, bare trees, linked lists, tries, interfaces, and comparators.",
      "description": "Copy the smallest useful Java class for a tree node, list node, trie node, or traversal state. Track object identity and null references carefully, then use interfaces and comparators to express the behavior an algorithm needs.",
      "icon": "Shapes",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-classes-references"
          ]
        }
      ]
    },
    {
      "id": "java-stacks-queues",
      "title": "Stacks & Queues",
      "summary": "ArrayDeque as a stack, conditional BFS queues, both deque ends, and monotonic queues.",
      "description": "Use ArrayDeque for both LIFO and FIFO work without switching data structures. Practice guarded push and pop operations, breadth-first frontiers, both deque ends, and the monotonic removal rule used by window algorithms.",
      "icon": "Layers",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-stacks-queues"
          ]
        }
      ]
    },
    {
      "id": "java-sorting-searching",
      "title": "Sorting & Searching",
      "summary": "Array and collection sorting, safe comparators, and binary-search bounds.",
      "description": "Sort Java arrays and collections with a comparator that encodes every tie-break explicitly. Then write lower-bound and upper-bound searches with overflow-safe midpoints and validate the returned insertion point before indexing.",
      "icon": "ArrowDownUp",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-sorting-searching"
          ]
        }
      ]
    },
    {
      "id": "java-heaps-union-find",
      "title": "Heaps & Union-Find",
      "summary": "Separate min/max priority queues and disjoint sets with path compression.",
      "description": "Treat Java min-heaps and max-heaps as separate PriorityQueue facets whose comparator determines removal order. Pair those snippets with a compact disjoint-set implementation using parent links, path compression, and union by size.",
      "icon": "Triangle",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-heaps-union-find"
          ]
        }
      ]
    },
    {
      "id": "java-graphs-traversal",
      "title": "Graphs & Traversal",
      "summary": "Adjacency lists, BFS families, grid flood fill, DFS, and topological order.",
      "description": "Represent Java graphs with typed adjacency lists and choose a queue or recursive helper to control traversal order. Reuse the same visited, distance, indegree, and grid-direction facets across BFS, DFS, flood fill, and topological sorting.",
      "icon": "Network",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-graphs-traversal"
          ]
        }
      ]
    },
    {
      "id": "java-dp-backtracking",
      "title": "DP & Backtracking",
      "summary": "Rolling states, memoized grids, snapshots, pruning, and undo steps.",
      "description": "Store Java dynamic-programming states in arrays or maps sized to the subproblem shape. For backtracking, add one choice, recurse, snapshot completed answers when needed, and undo the same choice before exploring the next branch.",
      "icon": "GitBranch",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-dp-backtracking"
          ]
        }
      ]
    },
    {
      "id": "java-bits-math-strings",
      "title": "Bits, Math & Strings",
      "summary": "Bit operations, wide arithmetic, Unicode-aware text, parsing, I/O, and exceptions.",
      "description": "Use Java bit operators and long arithmetic without allowing an intermediate int to overflow first. Choose characters, code points, strings, or encoded bytes deliberately, then parse input and handle exceptional cases explicitly.",
      "icon": "Sigma",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-bits-math-strings"
          ]
        }
      ]
    },
    {
      "id": "java-streams-generics-concurrency",
      "title": "Streams, Generics & Concurrency",
      "summary": "Generic classes and bounded methods, stream pipelines, thread pools with futures, and safe shared state.",
      "description": "Write generic classes and bounded methods that the compiler checks for every type, then turn loops into stream pipelines with collectors that fix their output order. Finish by running tasks on a thread pool, reading futures in order, and guarding shared state with synchronized, atomics, or ConcurrentHashMap.merge.",
      "icon": "Cpu",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "java-micro-coding",
          "topicIds": [
            "java-streams-generics-concurrency"
          ]
        }
      ]
    },
    {
      "id": "ext-math-limits",
      "title": "Limits & Rates of Change",
      "summary": "Approaching values, continuity, the foundational limit definition of calculus, and comparing growth rates at infinity.",
      "description": "Follow a graph from both sides of a point, test continuity, rank asymptotic growth rates at infinity, and trap oscillating functions with the Squeeze Theorem.",
      "icon": "MoveHorizontal",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "ext-math-calculus",
          "topicIds": [
            "ext-math-limits"
          ]
        }
      ]
    },
    {
      "id": "ext-math-derivatives",
      "title": "Differential Calculus & Optimization",
      "summary": "Instantaneous change, tangent lines, derivative rules, and finding extrema.",
      "description": "Shrink a secant into a tangent, compute derivatives with rules, find extrema with critical points, and differentiate implicit curves and coupled related rates.",
      "icon": "TrendingUp",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "ext-math-calculus",
          "topicIds": [
            "ext-math-derivatives"
          ]
        }
      ]
    },
    {
      "id": "ext-math-integrals",
      "title": "Integral Calculus & Accumulation",
      "summary": "Area under curves, Riemann sums, the Fundamental Theorem of Calculus, improper integrals, and probability densities.",
      "description": "Add signed rectangles to approximate accumulated change, evaluate exact areas with antiderivatives and u-substitution, and extend integrals to probability densities.",
      "icon": "Sigma",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "ext-math-calculus",
          "topicIds": [
            "ext-math-integrals"
          ]
        }
      ]
    },
    {
      "id": "ext-math-series",
      "title": "Series & Approximation",
      "summary": "Infinite sums, convergence tests, Taylor polynomials, error bounds, and Newton's method.",
      "description": "Add infinitely many terms, approximate functions with Taylor polynomials, solve equations with Newton's method, and bound alternating series remainders.",
      "icon": "Infinity",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "ext-math-calculus",
          "topicIds": [
            "ext-math-series"
          ]
        }
      ]
    },
    {
      "id": "ext-math-discrete-probability",
      "title": "Discrete Math & Probability",
      "summary": "Sets and logic, counting, probability and expectation, and modular arithmetic: the discrete math behind algorithms, hashing and randomized code.",
      "description": "Combine sets and implications, count arrangements and selections, compute exact probabilities and expected values, and work modulo m with gcd, inverses and fast powers.",
      "icon": "Dices",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "ext-math-calculus",
          "topicIds": [
            "ext-math-discrete-probability"
          ]
        }
      ]
    },
    {
      "id": "python-values-types",
      "title": "Values & Types",
      "summary": "Scripts, a sorted variable shelf, numeric behavior, sentinels, and type hints.",
      "description": "Begin with a complete Python script and one sorted shelf of the values and containers reused by algorithms. Learn name binding, numeric behavior, sentinel choices, and type hints without mistaking annotations for runtime enforcement.",
      "icon": "Type",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-values-types"
          ]
        }
      ]
    },
    {
      "id": "python-lists-grids",
      "title": "Lists & Grids",
      "summary": "List construction, copying, mutation, matrices, and prefix accumulation.",
      "description": "Use Python lists as dynamic sequences, stacks, rows, and algorithm workspaces while keeping aliases visible. Practice safe grid construction, slicing, shallow copying, indexed mutation, and prefix accumulation without sharing unintended nested rows.",
      "icon": "Table",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-lists-grids"
          ]
        }
      ]
    },
    {
      "id": "python-dicts-sets",
      "title": "Dictionaries & Sets",
      "summary": "Lookup, counting, grouping, membership, and nested collections.",
      "description": "Build Python dictionaries for lookup, counting, grouping, and memoization, and sets for fast membership. Use get, defaultdict, and setdefault deliberately while keeping mutable default values and hashable-key requirements in view.",
      "icon": "Hash",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-dicts-sets"
          ]
        }
      ]
    },
    {
      "id": "python-control-flow",
      "title": "Control Flow",
      "summary": "Branches, loop forms, comprehensions, two pointers, and sliding windows.",
      "description": "Combine Python conditions, range loops, direct iteration, enumeration, and comprehensions into compact readable shapes. Apply those forms to two-pointer and sliding-window scans while preserving the order of boundary checks and updates.",
      "icon": "Workflow",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-control-flow"
          ]
        }
      ]
    },
    {
      "id": "python-functions-recursion",
      "title": "Functions & Recursion",
      "summary": "Signatures, unpacking, closures, recursive base cases, and caching.",
      "description": "Define Python function boundaries with clear parameters, return values, unpacking, and optional type hints. Then pair every recursive call with a base case and add closures or caching only when shared state or repeated subproblems justify them.",
      "icon": "Braces",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-functions-recursion"
          ]
        }
      ]
    },
    {
      "id": "python-classes-references",
      "title": "Classes & References",
      "summary": "Bare nodes, linked structures, tries, dataclasses, protocols, and shared references.",
      "description": "Copy the smallest Python class needed for a tree node, linked node, trie node, or traversal state. Track shared references and None checks carefully, then use dataclasses or protocols when they clarify stored data or expected behavior.",
      "icon": "Shapes",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-classes-references"
          ]
        }
      ]
    },
    {
      "id": "python-stacks-queues",
      "title": "Stacks & Queues",
      "summary": "List-backed stacks, conditional deque operations, BFS frontiers, and monotonic deques.",
      "description": "Use a list for LIFO work and collections.deque for efficient FIFO operations at both ends. Practice conditional append and popleft steps, breadth-first frontiers, and the monotonic removal rule behind fast window queries.",
      "icon": "Layers",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-stacks-queues"
          ]
        }
      ]
    },
    {
      "id": "python-sorting-searching",
      "title": "Sorting & Searching",
      "summary": "Key functions, deterministic tie-breakers, bisect helpers, and manual bounds.",
      "description": "Express Python ordering with key functions and tuple tie-breakers before scanning the sorted result. Use bisect helpers or a manual half-open binary search while checking insertion points before indexing the sequence.",
      "icon": "ArrowDownUp",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-sorting-searching"
          ]
        }
      ]
    },
    {
      "id": "python-heaps-union-find",
      "title": "Heaps & Union-Find",
      "summary": "Separate min/max heap facets, priority tuples, and disjoint-set compression.",
      "description": "Use heapq directly for a min-heap and negate priorities for a separate max-heap facet. Add tuple tie-breakers when values share a priority, then pair the heap snippets with path compression and union by size.",
      "icon": "Triangle",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-heaps-union-find"
          ]
        }
      ]
    },
    {
      "id": "python-graphs-traversal",
      "title": "Graphs & Traversal",
      "summary": "Adjacency lists, BFS, DFS, grid movement, indegrees, and topological order.",
      "description": "Represent Python graphs with adjacency lists and choose deque-driven BFS or recursive DFS for the required order. Reuse visited sets, distance arrays, indegrees, and direction tuples across graph and grid traversals.",
      "icon": "Network",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-graphs-traversal"
          ]
        }
      ]
    },
    {
      "id": "python-dp-backtracking",
      "title": "DP & Backtracking",
      "summary": "Rolling state, memoized grids, mutable paths, snapshots, and undo steps.",
      "description": "Store Python dynamic-programming results in lists, dictionaries, or a cached recursive function that matches the state shape. For backtracking, append a choice, recurse, copy completed paths, and pop before the next branch.",
      "icon": "GitBranch",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-dp-backtracking"
          ]
        }
      ]
    },
    {
      "id": "python-bits-math-strings",
      "title": "Bits, Math & Strings",
      "summary": "Masks, XOR, digit carry, Unicode, byte data, parsing, exceptions, and assertions.",
      "description": "Combine Python masks, XOR, digit carry, and arbitrary-precision integers with explicit invariants. Distinguish Unicode text from encoded bytes, parse inputs deliberately, and use exceptions or assertions for truly exceptional states.",
      "icon": "Sigma",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-bits-math-strings"
          ]
        }
      ]
    },
    {
      "id": "python-iterators-resources",
      "title": "Iterators, Context Managers & Decorators",
      "summary": "Lazy generators, the iterator protocol, with-statement cleanup, and function wrappers.",
      "description": "Produce values lazily with generators and the iterator protocol, release resources reliably with with-statements and contextlib, and wrap functions with decorators that keep their metadata through functools.wraps.",
      "icon": "Waves",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-iterators-resources"
          ]
        }
      ]
    },
    {
      "id": "python-async-typing-packaging",
      "title": "Async, Typing & Packaging",
      "summary": "Cooperative asyncio tasks, TypeVar generics, virtual environments, and pyproject.toml.",
      "description": "Run cooperative asyncio tasks that switch only at await, describe reusable code with TypeVar generics that checkers verify, and isolate each project in a virtual environment declared by pyproject.toml.",
      "icon": "Blocks",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "python-micro-coding",
          "topicIds": [
            "python-async-typing-packaging"
          ]
        }
      ]
    },
    {
      "id": "patterns-scanning",
      "title": "Scanning & windows",
      "summary": "Two pointers, sliding windows, prefix sums, hash lookups, and sort-first scans.",
      "description": "Linear passes that touch each element a constant number of times: converging pointers over sorted data, windows that expand and shrink around an invariant, cumulative prefix sums, complement lookups in hash maps, and the sort-then-scan preprocessing move.",
      "icon": "Waves",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "algorithm-patterns",
          "topicIds": [
            "patterns-scanning"
          ]
        }
      ]
    },
    {
      "id": "patterns-search-order",
      "title": "Search & ordering",
      "summary": "Binary search, monotonic stacks, interval merging, and heap-backed top-k.",
      "description": "Patterns that exploit order to skip work: halving a sorted search space behind a monotonic predicate, stacks that stay sorted so each element pops once, sweep-line merging of sorted intervals, and heaps that keep the k best candidates on hand.",
      "icon": "ArrowDownUp",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "algorithm-patterns",
          "topicIds": [
            "patterns-search-order"
          ]
        }
      ]
    },
    {
      "id": "patterns-links-bits",
      "title": "Pointers, tries & bits",
      "summary": "Fast/slow pointers, in-place list surgery, prefix trees, and bit tricks.",
      "description": "Structural moves on linked nodes and binary representations: tortoise-and-hare cycle detection, three-pointer in-place list reversal, walk-or-create trie insertion for shared prefixes, and XOR or mask arithmetic that replaces whole data structures.",
      "icon": "Link",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "algorithm-patterns",
          "topicIds": [
            "patterns-links-bits"
          ]
        }
      ]
    },
    {
      "id": "patterns-graph-traversal",
      "title": "Graph traversal",
      "summary": "BFS layers, DFS depth, two-coloring parity, and dependency ordering.",
      "description": "Visiting every node with intent: queue-driven breadth-first sweeps that settle shortest hop counts, depth-first exploration with backtracking, parity coloring that certifies bipartite structure, and Kahn-style topological ordering of dependency graphs.",
      "icon": "Network",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "algorithm-patterns",
          "topicIds": [
            "patterns-graph-traversal"
          ]
        }
      ]
    },
    {
      "id": "patterns-graph-connectivity",
      "title": "Connectivity & shortest paths",
      "summary": "Union-find components, minimum spanning trees, and Dijkstra distances.",
      "description": "Global structure over weighted and unweighted graphs: disjoint-set forests that merge components in near-constant time, cut-property greedy sweeps that span every vertex at minimum cost, and priority-queue relaxation that settles shortest distances.",
      "icon": "GitBranch",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "algorithm-patterns",
          "topicIds": [
            "patterns-graph-connectivity"
          ]
        }
      ]
    },
    {
      "id": "patterns-choices",
      "title": "Choices & tables",
      "summary": "Greedy commitments, backtracking search, DP tables, and divide & conquer.",
      "description": "Strategies for problems built from choices: greedy commitments justified by exchange arguments, choose-explore-unchoose backtracking over decision trees, dynamic-programming tables that solve each overlapping subproblem once, and divide-and-conquer splits.",
      "icon": "Workflow",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "algorithm-patterns",
          "topicIds": [
            "patterns-choices"
          ]
        }
      ]
    },
    {
      "id": "pointer-memory-class",
      "title": "Two-Pointer Memory Class",
      "summary": "Infer why each pointer moves across 24 related problems.",
      "description": "Start with LCA III and linked-list intersection: switching at nil equalizes unequal paths. Then compare ordered scans, fast and slow walkers, read/write compaction, inward bounds, and string mirrors through the exact next move each reference solution makes.",
      "icon": "Waypoints",
      "itemMode": "curriculum",
      "curriculumContract": "lesson-only",
      "sources": [
        {
          "courseId": "pointer-memory-class",
          "topicIds": [
            "pointer-memory-class-lessons"
          ]
        }
      ]
    }
  ],
  "patterns": [],
  "lessons": {},
  "checkpoints": {}
} as OfflineSnapshot;

export const hasOfflineSnapshot = offlineSnapshot.courses.length > 0;
