# Problem Catalog — Full List

Updated 2026-10-27 by consolidating the per-category catalogs in `docs/problem-catalog/`.

Every problem — including System Design — is listed here with a single globally unique ID, its name, and a one-line description.

**391 problems total.** New IDs are appended while entries stay grouped by category.

| ID | Problem | Description |
|----|---------|-------------|
| **Arrays** | | |
| 1 | Two sum II (sorted) | Two pointers from both ends of a sorted array; the running sum decides which pointer to move inward. |
| 2 | Max subarray sum (size k) | Return the maximum sum among all contiguous windows of exactly k elements. |
| 3 | Longest substring w/o repeat | Return the length of the longest substring that contains no repeated character. |
| 4 | Bubble sort | Walk the array swapping adjacent out-of-order pairs; each pass floats the next-largest value to its final slot. |
| 5 | Selection sort | Sort the array in ascending order by repeatedly selecting the smallest remaining value. |
| 6 | Insertion sort | Sort the array in ascending order by inserting each value into its sorted prefix. |
| 7 | Merge sort | Sort the array in ascending order by merging successively larger sorted runs. |
| 8 | Quick sort | Sort the array in ascending order with partition-based quicksort. |
| 9 | Heap sort | Sort the array in ascending order in place using a max heap. |
| 10 | Find duplicate and missing | Given n numbers intended to contain 1..n, find the duplicated value and the missing one. |
| 11 | Find duplicate number | Given n+1 integers in the range 1..n, find the single duplicate without modifying the array. |
| 12 | Find intersection of two sorted arrays | Return every value that appears in both sorted arrays. |
| 13 | Find majority element | Find the element that appears more than half the time in the array. |
| 14 | Jump game | Decide whether you can reach the last index by jumping up to nums[i] from each position. |
| 15 | Max product of subarray | Find the largest product of any contiguous subarray in the given array. |
| 16 | Max profit selling stocks | Find the maximum profit from one buy and one sell on the price array. |
| 17 | Max rectangle in histogram | Find the largest rectangle area in a histogram of bar heights. |
| 18 | Max sum of subarray size K | Find the maximum sum among all contiguous subarrays of exactly size k. |
| 19 | Merge two sorted arrays | Merge nums2 into nums1 in sorted order using O(1) extra space. |
| 20 | Move all zeros to end | Move all zeros to the end while keeping the relative order of non-zero elements. |
| 21 | Next permutation | Rearrange nums into the lexicographically next greater permutation, or the lowest if none exists. |
| 22 | Remove duplicates in place | Remove duplicates from a sorted array in place and return the new length. |
| 23 | Reverse array | Reverse the array in place using O(1) extra space. |
| 24 | Rotate array | Rotate the array to the right by k steps in place. |
| 25 | Self exclude product | Return an array where each element is the product of all other numbers in nums. |
| 26 | Task scheduler | Find the least number of CPU intervals needed to schedule all tasks with n cooldown slots. |
| 27 | Trap most water | Find the maximum water two vertical lines can trap together. |
| 28 | Trap rain water | Compute how much rain water is trapped between elevation bars after raining. |
| 29 | Two sum | Find zero-based indices of two values in an unsorted array whose sum is the target. |
| **Strings** | | |
| 30 | Valid palindrome | Given a string s, return true if it reads the same forward and backward after every non-alphanumeric character is removed and every uppercase letter is lowercased, and false otherwise. |
| 31 | Count Words Obtained After Adding a Letter | Given two arrays of lowercase words, startWords and targetWords, where no word repeats a letter, return how many target words can be formed by appending to some start word one letter it does not already contain and then rearranging the letters in any order. |
| 32 | Custom Sort String | Given order, a string of distinct lowercase letters, and a lowercase string s, return any permutation of s in which, whenever x comes before y in order, every x appears before every y; letters that order does not contain may be placed anywhere. |
| 33 | Find all subset words | Given an ASCII-letter string text and a list of ASCII-letter words, return (in any order) every word that can be spelled from text's letters, using each letter at most as many times as it occurs in text; each word is checked on its own against all of text. |
| 34 | Find anagram substring indices | Given strings s and p of lowercase letters, return, in increasing order, every index i such that the substring of s of length \ |
| 35 | Find and Replace in String | Given an ASCII string s and k operations (indices[i], sources[i], targets[i]) containing ASCII text, replace sources[i] with targets[i] wherever sources[i] occurs in the original s starting at indices[i], applying all such replacements simultaneously, and return the resulting string; indices may be unsorted or repeated, and the replacements that apply never overlap. |
| 36 | Find first unique character | Given a string s of lowercase letters, return the index of the first character that appears exactly once in s, or −1 if every character repeats. |
| 37 | Find repeated substrings size K | Given an ASCII string s and a positive integer k, return, in any order, every distinct substring of length k that occurs at least twice in s (occurrences may overlap); return an empty list if there is none. |
| 38 | Group anagrams | Given an array of lowercase words strs, return the words grouped so that each group holds exactly the words that are anagrams of one another; the groups, and the words inside each group, may be in any order. |
| 39 | Group Shifted Strings | Given an array of non-empty lowercase words strings, group the words that are shifts of one another (every letter moved forward by the same number of steps, with z wrapping around to a) and return the groups in any order. |
| 40 | Is anagram | Given two strings s and t of lowercase English letters, return true if t is an anagram of s (it uses exactly the same letters, each the same number of times) and false otherwise. |
| 41 | Is isomorphic | Given two ASCII strings s and t of the same length, return true if the characters of s can be replaced to produce t, with every occurrence of a character replaced by the same character and no two characters replaced by the same one (a character may map to itself), and false otherwise. |
| 42 | Longest common prefix | Given an array of ASCII strings strs, return the longest string that is a prefix of every string in strs, or the empty string if they share no common prefix. |
| 43 | Longest Happy String | Given three non-negative integers a, b and c, return the longest string made of the letters 'a', 'b' and 'c' that uses at most a 'a's, b 'b's and c 'c's and never has three equal letters in a row; if several strings are longest, return any one of them. |
| 44 | Longest palindromic substring | Given an ASCII string s, return the longest substring of s that is a palindrome (reads the same forwards and backwards); if several substrings share the maximum length, any one of them is accepted. |
| 45 | Longest substring with unique characters | Given an ASCII string s, return the length of its longest substring (a contiguous run of characters) that contains no repeated character. |
| 46 | Minimum Insertions to Form a Palindrome | Given an ASCII string s, return the minimum number of characters that must be inserted (at any positions) to make s a palindrome. |
| 47 | Min window substring | Given ASCII strings s and t, return the shortest substring of s that contains every character of t, counting repeats (the leftmost one if several are equally short), or "" if no substring does. |
| 48 | Minimum Add to Make Parentheses Valid | Given a string s of only '(' and ')', return the minimum number of parentheses that must be inserted (at any positions) to make s a valid parentheses string. |
| 49 | Minimum Remove to Make Valid Parentheses | Given a string s of lowercase letters, '(' and ')', remove the minimum number of parentheses so that the result is a valid parentheses string, and return any such result. |
| 50 | Minimum Time Difference | Given a list of at least two 24-hour times in "HH:MM" format, return the minimum difference in minutes between any two of them, measured the shorter way around the clock (23:59 and 00:00 are 1 minute apart). |
| 51 | Minimum Time to Make Rope Colorful | Given an ASCII color string colors and an array neededTime of the same length, where balloon i has color colors[i] and takes neededTime[i] to remove, return the minimum total time to remove balloons so that no two adjacent remaining balloons share a color. |
| 52 | Number of Matching Subsequences | Given an ASCII string s and an array of non-empty ASCII words, return how many of the words are subsequences of s, counting duplicate words separately. |
| 53 | Number of Steps to Reduce a Number in Binary to One | Given the binary representation s of a positive integer (no leading zeros), return the number of steps needed to reduce it to 1, where each step halves the number if it is even and adds 1 to it if it is odd. |
| 54 | Ransom note | Given ASCII-letter strings note and magazine, return true if note can be spelled from the letters of magazine with each magazine letter used at most once; otherwise return false. |
| 55 | Reverse words | Given a string s of words separated by spaces, return s with its words in reverse order and its leading and trailing spaces removed; each gap between two words keeps its width ("a good day" → "day good a"). |
| 56 | Reverse Words in a String | Given a string s of words separated by one or more spaces (possibly with leading or trailing spaces), return its words in reverse order joined by single spaces, with no spaces at either end. |
| 57 | Rotate string | Given two ASCII strings s and goal, return true if goal can be obtained from s by some number of rotations (each moves the first character of s to the end), otherwise false. |
| 58 | Run length encoding | Given an ASCII string s, return its run-length encoding: each maximal run of equal adjacent characters becomes that character followed by the run's length in decimal ("aaabbc" → "a3b2c1"); an empty s returns "". |
| 59 | Shortest subarray with sum at least target | Given an array of positive integers nums and a positive integer target, return the length of the shortest contiguous subarray whose sum is at least target, or 0 if no such subarray exists. |
| 60 | Shortest Way to Form String | Given ASCII strings source and target, return the minimum number of subsequences of source whose concatenation equals target, or -1 if target cannot be formed. |
| 61 | Strings Differ by One Character | Given a list dict of distinct ASCII strings that all have the same length, return true if some two of them differ in exactly one position (the same index in both), otherwise false. |
| 62 | Sum of Prefix Scores of Strings | Given an array words of n non-empty lowercase strings, return an array answer of length n where answer[i] is the sum, over every non-empty prefix p of words[i], of the number of words that start with p (a word counts as a prefix of itself). |
| 63 | Swap Adjacent in LR String | Given two equal-length strings start and target made of 'L', 'R' and 'X', where one move replaces an occurrence of "XL" with "LX" or of "RX" with "XR", return true if some sequence of moves turns start into target, otherwise false. |
| 64 | Swap even odd | Given an ASCII string s, swap the characters at indices 0 and 1, 2 and 3, and so on (each even index with the index after it), leave a final unpaired character in place, and return the resulting string. |
| 65 | Text Justification | Given an array of ASCII words, each no longer than maxWidth, return the text as lines of exactly maxWidth characters: put as many words on each line as fit with at least one space between them, spread each line's spaces as evenly as possible with the extra spaces in the leftmost gaps, and left-justify the last line and any one-word line by padding spaces on the right. |
| 66 | Valid Number | Given a string s, return true if it is a valid number — an optionally signed integer or decimal (such as "7", "7.", ".5" or "-3.25"), optionally followed by 'e' or 'E' and an optionally signed integer — and false otherwise; no spaces or other characters are allowed. |
| 67 | Word break | Given a string s and a list of dictionary words wordDict, return true if s can be split into a sequence of dictionary words (a word may be used more than once), otherwise false; the empty string needs no words and returns true. |
| 68 | Word wrap | Given an array of ASCII words and a width maxWidth, split the words, in order, into lines (words on a line joined by single spaces, each line at most maxWidth long) that minimize the sum of (maxWidth − line length)² over every line except the last, and return the lines; return [] for no words or null if any word is longer than maxWidth. |
| **Hash Maps** | | |
| 69 | Build a frequency table | Given an integer array a, return a map from each distinct value in a to the number of times it appears. |
| 70 | Find K closest to center | Given a list of integer points and an integer k, return the k points closest to the origin (0, 0) by Euclidean distance, in any order. |
| 71 | Find Kth largest | Given a non-empty integer array a and an integer k with 1 ≤ k ≤ length(a), return the k-th largest element of a, counting duplicates separately (the k-th value when a is sorted in descending order). |
| 72 | Find most popular cost books | Given a list of books, each with an id and a cost, where one cost occurs more often than every other cost, return the ids of all books with that cost, in any order; an empty list of books returns an empty list. |
| 73 | Find top K frequent elements | Given a non-empty integer array a and an integer k between 1 and its number of distinct values, return k values that occur most often in a, in any order; if values tie at the cutoff, any of those tied values may be chosen. |
| 74 | Find top K tweet words in a recent window | Given tweets that each carry one word and a timestamp, the current time now, a window length and k, return the k most frequent words among tweets with now − window ≤ timestamp ≤ now, ordered by count (highest first) with ties in alphabetical order — or every such word if there are fewer than k. |
| 75 | Find X to make array sum to K | Binary-search x so capping every value at x makes the array sum equal k. |
| 76 | Find year with most population | Given a non-empty list of people as [birth, death] year pairs, where each person counts as alive in every year from birth through death inclusive, return the earliest year in which the largest number of people were alive. |
| 77 | Object as key | Given a list of students, each an {ID, Name} record, and a list of grade rows {Student: {ID, Name}, Grade}, return a {Student, Grade} row for every entry in the students list that has a grade row with the same ID and the same Name, in the order of the students list. If several grade rows match a student, use the last one; a student listed twice gets a row each time; return an empty list if nothing matches. |
| 78 | Remove duplicate contacts | Union-find contacts sharing an email to merge duplicate accounts. |
| 79 | Sort pairs | Given a map of origin → destination pairs that together form a single chain (no branches or cycles), return the pairs as "origin-destination" strings in the order the chain is traveled, starting from the origin that is never a destination. |
| **Linked Lists** | | |
| 80 | Reverse linked list | Walk the list once, flipping each node’s next pointer to its predecessor; the old tail becomes the new head. |
| 81 | Linked list cycle | Run two pointers — a slow tortoise (1 step) and a fast hare (2 steps). |
| 82 | Add two numbers | Given two non-empty linked lists l1 and l2 whose nodes hold the digits (0–9) of two non-negative integers in reverse order (ones digit first), return their sum as a linked list in the same reverse-digit format. |
| 83 | Copy List with Random Pointer | Given the head of a linked list whose nodes each have a next pointer and a random pointer (to any node of the list or null), return a deep copy: new nodes with the same values whose next and random pointers mirror the original's and never point into the original list. In the samples, random[i] is the 0-based index of node i's random target (∅ = null). |
| 84 | Deep copy random pointers | Given the head of a linked list whose nodes each have a next pointer and a random pointer (to any node of the list or null), return a deep copy in which every node is new and every next and random pointer leads to the matching new node. In the samples, next and random are 0-based node indexes (null = no node). |
| 85 | Delete every Kth node in DLL | Given the head of a doubly linked list and an integer k, delete every k-th node (positions k, 2k, 3k and so on, counted from the head in the original list), keep every surviving prev and next link consistent, and return the new head; the list is returned unchanged when k ≤ 0 or k exceeds its length. |
| 86 | Delete node | Given only a reference to a node of a singly linked list that is not the tail (in the samples, the node at 0-based index target), delete it in place without access to the head; afterwards the list must read as before with exactly that node's value removed. |
| 87 | Detect loop | Given the head of a singly linked list, return the node where its cycle begins (the first node that following next pointers reaches twice), or null if the list has no cycle. In the samples, loopAt is the 0-based index the tail links back to, or −1 when the tail ends in null. |
| 88 | Find intersection of two lists | Given the heads of two singly linked lists, return the node where they merge (the first node reachable from both heads), or null if they share no node. In the samples, list A is prefixA followed by shared and list B is prefixB followed by the same physical shared tail. |
| 89 | Find node | Given the head of a singly linked list and a value val, return the first node whose value equals val (the node itself, so the list reads on from it), or null if no node matches. |
| 90 | Flatten doubly linked list | Given a multilevel doubly linked list as a node table (nodes[i] = {val, next, child}, with indices and −1 for none; node 0 is the head), where any node may point to the head of a child list, flatten it in place into one doubly linked level in which every child list appears right after its parent and before the parent's original next node; set every child pointer to null and return the head. |
| 91 | Insert into a Sorted Circular Linked List | Given a node of a circular linked list whose values are sorted in non-descending order (the given node need not be the smallest; the input lists values starting from it) and a value insertVal, insert a new node holding insertVal so the circle stays sorted and return the given node; if the list is empty, return the new node linked to itself. |
| 92 | Last men standing | Given n ≥ 1 people standing in a circle, numbered 1 to n, and an integer k ≥ 1, start counting at person 1, remove the person counted k, and continue counting from the next person, repeating until one person remains; return that person's number. |
| 93 | Merge K sorted lists | Given an array of k linked lists, each sorted in ascending order, merge all of their nodes into one ascending linked list and return its head (null when there are no nodes). |
| 94 | Merge two sorted lists | Given the heads of two linked lists l1 and l2, each sorted in non-decreasing order, splice their nodes together into one sorted linked list and return its head. |
| 95 | Print from end | Given the head of a singly linked list, return its node values in reverse order, from the tail to the head, without modifying the list. |
| 96 | Reverse linked list | Given the head of a singly linked list, reverse the list in place and return its new head (the old tail). |
| 97 | Reverse Nodes in k-Group | Given the head of a linked list and an integer k ≥ 1, reverse the nodes of each complete group of k consecutive nodes by relinking them (node values stay unchanged), leave a final group of fewer than k nodes in its original order, and return the new head. |
| 98 | Sort linked list | Given the head of a singly linked list, sort its nodes in ascending order and return the head of the sorted list. |
| **Stacks & Queues** | | |
| 99 | Validate parentheses | Given a string s made only of the characters '(', ')', '[', ']', '{' and '}', return true if every closing bracket closes the most recent unclosed opening bracket of the same type and no opening bracket is left unclosed; otherwise return false. |
| 100 | Basic Calculator | Given a string s holding a valid expression of non-negative integers, '+', '-', parentheses and spaces, where '-' may also be unary ("-2", "-(2 + 3)"), return the value of the expression without using a built-in evaluator. |
| 101 | Buildings With an Ocean View | Given an array heights of positive building heights in a row, with the ocean to the right of the last building, return the 0-based indices, in increasing order, of the buildings whose every building to the right is strictly shorter. |
| 102 | Calculate infix | Given a string exp holding a valid infix expression of non-negative integers, the binary operators +, -, * and /, and optional spaces (no parentheses), return its value: * and / bind tighter than + and -, equal-precedence operators apply left to right, and / is integer division. |
| 103 | Calculate postfix | Given an array tokens that forms a valid postfix (Reverse Polish) expression, where each token is an integer (possibly negative) or one of the operators +, -, * and /, return the value of the expression, with division truncating toward zero. |
| 104 | Decode String | Given a valid encoded string s of lowercase letters, digits and square brackets, where k[text] stands for text repeated k times (k ≥ 1, groups may nest), return the decoded string. |
| 105 | Find max in sliding window | Given an integer array nums and a window size k with 1 ≤ k ≤ nums.length, return the maximum of every contiguous window of k elements, in order from left to right. |
| 106 | Find moving average in sliding window | Given a window size k ≥ 1 and a stream of integers passed one at a time to next(val), return the result of every call: the average of the last k values seen, or of all values seen while fewer than k have arrived. |
| 107 | Implement queue with max | Given a sequence of enqueue(val), dequeue() and max() operations on an initially empty queue, return in order the value returned by every dequeue() and max() call, using 0 when the queue is empty. |
| 108 | Implement stack with min | Given a sequence of push(val), pop() and min() operations on an initially empty stack, return in order the value returned by every pop() and min() call, using 0 when the stack is empty. |
| 109 | Infix to postfix | Given a string exp holding a valid infix expression of single-digit operands and the operators +, -, * and / (no parentheses; spaces may appear), return its postfix form without spaces, where * and / bind tighter than + and - and operators of equal precedence group left to right. |
| 110 | Prefix to postfix | Given a string exp holding a valid prefix expression whose operands are single characters and whose operators are the binary +, -, * and / (spaces may appear and are ignored), return the same expression in postfix form without spaces. |
| 111 | Simplify Path | Given an absolute Unix-style path, return its simplified canonical path: a single leading slash followed by the remaining directory names separated by single slashes, where empty parts and "." are ignored and each ".." removes the previous name (doing nothing at the root). |
| 112 | Trapping Rain Water | Given an array height of non-negative integers, where each bar has width 1, return the total units of rain water trapped between the bars. |
| **Trees** | | |
| 113 | Tree traversals | Pre/in/post-order DFS and level-order BFS on one binary tree, building the visit sequence step by step. |
| 114 | Trie (prefix tree) | Insert several words into a prefix tree, then search one — walking and creating child nodes per character. |
| 115 | Binary Search Tree Iterator | Given the root of a binary search tree, implement BSTIterator with next(), which returns the next smallest value, and hasNext(), which reports whether any value remains; the tests call next() while hasNext() is true and return the values produced, in order. |
| 116 | Binary Tree Maximum Path Sum | Given the root of a non-empty binary tree, return the maximum path sum, where a path is a sequence of nodes joined by parent–child edges that uses each node at most once, contains at least one node, and need not pass through the root. |
| 117 | Binary Tree Right Side View | Given the root of a binary tree, return the values of the nodes visible from its right side — the rightmost node at each depth — ordered from top to bottom (an empty tree gives []). |
| 118 | Binary tree traversal iteratively | Given the root of a binary tree, return its in-order traversal (left subtree, node, right subtree) as a list of values, computed without recursion; an empty tree returns []. |
| 119 | Binary Tree Vertical Order Traversal | Given the root of a binary tree, return its node values grouped by vertical column (root at column 0, a left child one column left, a right child one column right), columns ordered left to right; within a column, values go top to bottom, and nodes sharing a row and column appear left to right. An empty tree returns []. |
| 120 | Binary Tree Zigzag Level Order Traversal | Given the root of a binary tree, return its zigzag level order traversal: one row per level, with level 0 read left to right, level 1 right to left, and alternating after that; an empty tree returns []. |
| 121 | Convert Binary Search Tree to Sorted Doubly Linked List | Given the root of a binary search tree with distinct values, rearrange its nodes in place into a sorted circular doubly linked list (left points to the previous node, right to the next, and the largest and smallest nodes point to each other) and return the smallest node, or null for an empty tree. |
| 122 | Convert binary tree to doubly linked list | Given the root of a binary tree, return the head of a new non-circular doubly linked list that holds the tree's values in in-order sequence (left subtree, node, right subtree). Each list node's Prev and Next point to its neighbours, both ends are nil, and an empty tree returns null. |
| 123 | Convert sorted array to BST | Given an integer array nums sorted in strictly increasing order, return the root of a height-balanced binary search tree that contains exactly the values of nums. In a height-balanced tree, every node's two subtrees differ in height by at most 1. Any such tree is accepted, and an empty array returns null. |
| 124 | Convert sorted linked list to BST | Given the head of a singly linked list whose values are sorted in strictly increasing order, return the root of a height-balanced binary search tree that contains exactly those values. In a height-balanced tree, every node's two subtrees differ in height by at most 1. Any such tree is accepted, and an empty list returns null. |
| 125 | Count Good Nodes in Binary Tree | Given the root of a non-empty binary tree, return the number of good nodes. A node is good if no node on the path from the root to it has a value greater than its own. |
| 126 | Find distance of two nodes | Given the root of a binary tree with unique values and two nodes p and q in it, identified by their values, return the number of edges on the path between p and q. |
| 127 | N-ary tree distance of two nodes | Given the root of an n-ary tree whose node labels are unique, and two nodes a and b in it identified by their labels, return the number of edges on the path between a and b. |
| 128 | Find Kth largest in BST | Given the root of a binary search tree with distinct values and an integer k with 1 ≤ k ≤ the number of nodes, return the kth largest value in the tree. |
| 129 | Find Leaves of Binary Tree | Given the root of a binary tree, repeatedly remove all of its current leaves until the tree is empty, and return the values removed in each round as a list of lists, first round first; values within a round may be in any order, and an empty tree returns []. |
| 130 | Find lowest common ancestor | Given the root of an N-ary tree and two nodes a and b that are both in it, return their lowest common ancestor: the deepest node that has both a and b as descendants, where a node counts as a descendant of itself. |
| 131 | Flip tree | Given the root of a binary tree, mirror it in place by swapping the left and right children of every node, and return its root. |
| 132 | Get diameter | Given the root of a binary tree, return its diameter: the number of edges on the longest path between any two nodes (0 for an empty or single-node tree). |
| 133 | N-ary tree diameter | Given the root of an N-ary tree, return its diameter: the number of edges on the longest path between any two nodes (0 for an empty or single-node tree). |
| 134 | Get height | Given the root of a binary tree, return its height: the number of nodes on the longest path from the root down to a leaf (0 for an empty tree). |
| 135 | N-ary tree height | Given the root of an N-ary tree, return its height: the number of nodes on the longest path from the root down to a leaf (0 for an empty tree). |
| 136 | Inorder Successor in BST | Given the root of a binary search tree with distinct values and a node p in it, return the node with the smallest value greater than p.val (p's in-order successor), or null if p holds the largest value. |
| 137 | Is balanced | Given the root of a binary tree, return true if it is height-balanced (at every node, the heights of the left and right subtrees differ by at most 1) and false otherwise. An empty tree is balanced. |
| 138 | Is BST | Given the root of a binary tree, return true if it is a valid binary search tree (every node's value is strictly greater than all values in its left subtree and strictly less than all values in its right subtree) and false otherwise. An empty tree is valid. |
| 139 | Is complete | Given the root of a binary tree, return true if it is complete (every level except possibly the last is completely filled, and the last level's nodes are as far left as possible) and false otherwise. An empty tree is complete. |
| 140 | Is subtree | Given the roots of two binary trees, root and sub, return true if some node of root has a subtree (the node and all its descendants) identical to sub in shape and values, and false otherwise. An empty sub is contained in every tree. |
| 141 | Is symmetric | Given the root of a binary tree, return true if the tree is a mirror image of itself around its center (its left subtree mirrors its right subtree in shape and values) and false otherwise. An empty tree is symmetric. |
| 142 | Level order | Given the root of a binary tree, return its level-order traversal: a list of levels from top to bottom, each holding that level's node values from left to right. An empty tree has no levels (the reference returns null). |
| 143 | N-ary tree level order | Given an n-ary tree as a list of nodes (node 0 is the root; each node has a value and an ordered list of child indices), return its level-order traversal: a list of levels from top to bottom, each holding that level's values from left to right. An empty tree has no levels (the reference returns null). |
| 144 | Longest Path With Different Adjacent Characters | Given a tree of n nodes rooted at node 0 (parent[i] is the parent of node i, and parent[0] = −1) and a string s of n lowercase English letters where s[i] labels node i, return the number of nodes on the longest path in which no two adjacent nodes have the same letter. |
| 145 | Lowest Common Ancestor of a Binary Tree | Given a binary tree as a level-order array tree (null marks a missing node) and two indices p and q of distinct nodes in that array, return the lowest common ancestor of those two nodes: the deepest node whose subtree contains both (a node is in its own subtree). |
| 146 | Lowest Common Ancestor of a Binary Tree III | Given two distinct nodes p and q of a binary tree whose nodes also carry parent pointers (the root is not passed in), return their lowest common ancestor: the deepest node that has both p and q in its subtree (a node is in its own subtree). The tests list the tree in level order and name p and q by their unique values. |
| 147 | Monarchy succession order | Given lines where each line is a parent's name followed by their children's names in birth order (the first line starts with the monarch, and every other person is listed as a child exactly once), return the order of succession: the monarch, then each child's entire line of descent in birth order — a preorder walk of the family tree. |
| 148 | N-ary tree traversal iteratively | Given the root of an n-ary tree (the tests list nodes as {val, children} with child indices, node 0 being the root), return its preorder traversal — each node's value before the values of its subtrees, children taken left to right — computed iteratively rather than recursively. |
| 149 | Path sum to K | Given the root of a binary tree and an integer k, return the number of downward paths whose node values sum to k. A path may start and end at any nodes, including a single node, but must run from parent to child. |
| 150 | Populate next pointers to right | Given the root of a perfect binary tree (every internal node has two children and all leaves are on the same level), set each node's next pointer to the node immediately to its right on the same level, or to null for the last node of each level, and return the root. |
| 151 | Print all root to leaf paths | Given the root of a binary tree, return every root-to-leaf path as a list of node values, with the paths ordered by their leaves from left to right (a leaf is a node with no children; an empty tree has no paths). |
| 152 | Print leaves | Given the root of a binary tree, return the values of its leaves (nodes with no children) in left-to-right order; an empty tree has no leaves. |
| 153 | Print side view | Given the root of a binary tree, return the values of the nodes you can see standing on its right side, ordered from top to bottom (the rightmost node of each level). |
| 154 | Print vertical | Given the root of a binary tree, return its node values grouped by vertical column, from the leftmost column to the rightmost. The root is in column 0, and a left or right child is one column to the left or right of its parent. Within a column, list values from top to bottom, and list values in the same row from left to right. |
| 155 | Recover Binary Search Tree | Given the root of a binary search tree with distinct values in which the values of exactly two nodes were swapped by mistake, restore the tree in place so that it is a valid binary search tree again, without changing its structure. |
| 156 | Serialize and deserialize | Given the root of a binary tree, encode the tree as a string and decode that string back into a tree. Return both the string and the rebuilt tree, which must have exactly the same shape and values as the original. The reference writes the tree in level order, with # for every missing child and commas between tokens; an empty tree becomes the empty string. |
| 157 | Serialize and Deserialize Binary Tree | Design a Codec for binary trees. serialize(root) turns a tree into a string, and deserialize(data) rebuilds a tree from such a string, so that deserialize(serialize(root)) has exactly the same shape and values as root. Any string format is allowed; the reference writes a preorder walk with "null" for every missing child. |
| 158 | Step-By-Step Directions From a Binary Tree Node to Another | Given the root of a binary tree whose n nodes have the distinct values 1 to n, and two different values startValue and destValue, return the shortest route from the start node to the destination node. Write the route as a string of 'L' (move to the left child), 'R' (move to the right child) and 'U' (move to the parent). |
| 159 | Sum of nodes | Given the root of a binary tree, return the sum of all its node values, or 0 if the tree is empty. |
| 160 | Vertical Order Traversal of a Binary Tree | Given the root of a binary tree, return its vertical order traversal. The root is at row 0, column 0; a left child is at (row + 1, column − 1) and a right child at (row + 1, column + 1). List the columns from leftmost to rightmost. Within a column, order the values by row from top to bottom, and put the smaller value first when two nodes share the same row and column. |
| **Tries** | | |
| 161 | Implement trie methods | Given a sequence of insert(word), search(word) and startsWith(prefix) calls on an initially empty trie of lowercase words, return the answers of the search and startsWith calls in order: search is true only if that exact word was inserted, startsWith is true if some inserted word begins with the prefix. |
| 162 | Find Distinct Palindromic Substrings | Given a string s of lowercase letters, return the number of distinct non-empty substrings of s that are palindromes; each different string counts once, however often it occurs. |
| 163 | Longest repeated substring | Given a string str, return its longest substring that occurs at least twice (the two occurrences may overlap), or "" if no substring repeats; when several repeated substrings share the maximum length, any one of them is accepted. |
| **Heaps** | | |
| 164 | Heap operations | Binary min-heap insert and extract-min on a complete tree, showing sift-up and sift-down step by step. |
| **Matrices** | | |
| 165 | Search a sorted matrix | Search in sorted matrix. |
| 166 | Battleships in a Board | Given an m × n board whose cells are 'X' (ship) or '.' (water), where every battleship is a straight 1 × k or k × 1 line of X cells and no two ships touch horizontally or vertically, return the number of battleships. |
| 167 | Check if Word Can Be Placed In Crossword | Given an m × n crossword board whose cells are ' ' (empty), '#' (blocked) or a lowercase letter, and a lowercase word, return true if the word can be written left-to-right, right-to-left, top-to-bottom or bottom-to-top so that no letter lands on '#', every letter lands on an empty cell or the same letter, and the cells directly before and after the word are '#' or off the board; otherwise return false. |
| 168 | Diagonal Traverse | Given an m × n matrix, return all of its elements in zigzag diagonal order: take the anti-diagonals i + j = 0, 1, 2 and onward in turn, reading even-numbered ones from bottom-left to top-right and odd-numbered ones from top-right to bottom-left. |
| 169 | Fill rows and columns with 1s | Given an m × n matrix of 0s and 1s, modify it in place so that every row and every column that contains a 1 in the original matrix becomes all 1s; the function returns nothing. |
| 170 | Find path between cells | Given an m × n grid of 0s (open) and 1s (walls), a start cell (sx, sy) and a destination cell (dx, dy) given as (row, column), return any path of 4-adjacent open cells from the start to the destination as a list of [row, column] pairs including both ends, or null if no such path exists. |
| 171 | Longest increasing path | Given an m × n integer matrix mat, return the length of the longest path whose values strictly increase, where each step moves to the cell directly above, below, left or right (no diagonal moves, no wrap-around). |
| 172 | Longest Increasing Path in a Matrix | Given an m × n integer matrix, return the length of the longest strictly increasing path in it, where each step moves to an adjacent cell up, down, left or right (diagonal moves and wrapping around the border are not allowed). |
| 173 | Longest Line of Consecutive One in Matrix | Given an m × n binary matrix mat, return the length of the longest line of consecutive 1s, where a line may run horizontally, vertically, diagonally or anti-diagonally; return 0 if the matrix has no 1. |
| 174 | Max region | Given an m × n binary matrix mat, return the number of cells in its largest region of 1s, where two 1s are in the same region if they touch horizontally, vertically or diagonally; return 0 if there is no 1. |
| 175 | Min distance of meeting point | Given an m × n binary grid where each 1 marks a person’s home, return the minimum total Manhattan distance for all of them to walk to a single meeting cell, which may be any cell of the grid. |
| 176 | Nearest bikes | Given a grid of row strings where 'Y' marks a worker, 'X' marks a bike and '.' is an empty cell (with at least one worker and one bike), return the smallest Manhattan distance \ |
| 177 | Print matrix in spiral order | Given an m × n integer matrix mat, return all of its elements in clockwise spiral order, starting at the top-left cell and heading right. |
| 178 | Remove All Ones With Row and Column Flips | Given an m × n binary matrix grid, where one operation flips every bit in a chosen row or a chosen column, return true if some sequence of operations can make every cell 0, otherwise false. |
| 179 | Rotate matrix by 90 degrees | Given an n × n integer matrix mat, rotate it 90 degrees clockwise in place; the modified mat is the answer. |
| 180 | Search a 2D Matrix II | Given an m × n integer matrix whose rows are sorted ascending left to right and whose columns are sorted ascending top to bottom, and an integer target, return true if target occurs in the matrix, otherwise false. |
| 181 | Spiral Matrix | Given an m × n integer matrix, return all of its elements in clockwise spiral order, starting at the top-left cell and heading right. |
| 182 | Word search on board | Given an m × n grid of letters board and a string word, return true if word can be spelled along a path of horizontally or vertically adjacent cells that uses each cell at most once, otherwise false. |
| **Database** | | |
| 183 | Department top three salaries | Given an Employee table (id, name, salary, departmentId) and a Department table (id, name), return (Department, Employee, Salary) for every employee whose salary is one of the three highest distinct salaries in their department, in any order. |
| 382 | Employee Department Roster | Join employees to their matching departments. |
| 383 | Customer Order Counts | Keep every customer and count their orders, including zero. |
| 384 | Customers Without Orders | Find customers with no matching order. |
| 385 | Managers With Two Reports | Self join employees and count direct reports. |
| 386 | Duplicate Active Emails | Group eligible users and find repeated emails. |
| 387 | Second Highest Distinct Salary | Find the next distinct salary below the maximum. |
| 388 | Latest Order Per Customer | Rank orders per customer with a deterministic tie break. |
| 389 | Monthly Payment Totals | Aggregate paid and refunded amounts by month. |
| 390 | Customers Above Average Spend | Compare customer totals with the average across all customers. |
| 391 | Reporting Hierarchy Depth | Walk a manager hierarchy with a recursive query. |
| **Backtracking** | | |
| 184 | N-Queens | Place one queen per row; try columns left to right, recurse when a spot is safe, and backtrack when a row runs out. |
| 185 | Subsets | List every possible subset of the given numbers. |
| 186 | Combinations | List every way to choose k numbers from 1 to n. |
| 187 | All Length-K Strings from a Character Set | Build every length-k string from the allowed characters. |
| 188 | Combination Sum II | Find each unique combination of numbers that sums to the target. |
| 189 | Decode Numbers | Split the digit string into words every way the dictionary allows. |
| 190 | Expression Add Operators | Insert +, −, and × between digits so the expression equals the target. |
| 191 | Generate Binary Strings | List every binary string of a given length. |
| 192 | Strobogrammatic Number II | Find every number of length n that reads the same upside down. |
| 193 | Generate Parentheses | List every way to arrange n pairs of parentheses that stay balanced. |
| 194 | Letter Combinations of a Phone Number | List every word those phone-keypad digits could spell. |
| 195 | Maximum Length of a Concatenated String with Unique Characters | Concatenate chosen strings into the longest one with no repeated letter. |
| 196 | Nested List Weight Sum | Sum each integer in the nested list, weighted by how deep it sits. |
| 197 | Different Ways to Add Parentheses | Compute every result you can get by parenthesizing the expression differently. |
| 198 | Restore IP Addresses | Find every valid IP address the digit string could form. |
| 199 | Permutations | List every ordering of the given numbers. |
| 200 | Cartesian Product of Multiple Arrays | List every combination that picks one item from each array. |
| 201 | Permutations (string) | Given a string s of distinct lowercase letters, return all of its permutations, i.e. every string that uses each character of s exactly once (s! strings), in any order. |
| 202 | Word Search | Determine whether the word can be traced through adjacent board cells without reusing a cell. |
| 203 | Word Search II | Return every dictionary word that can be traced through adjacent board cells without reusing a cell. |
| **Graphs** | | |
| 204 | Is Graph Bipartite? | Decide whether the graph's nodes split into two conflict-free groups. |
| 205 | Number of Islands | Given an R × C grid of '1' (land) and '0' (water) characters, return the number of islands: maximal groups of land cells connected horizontally or vertically. |
| 206 | Topological sort (DFS post-order) | Order the nodes so every edge points from an earlier node to a later one. |
| 207 | Course Schedule | Decide whether you can finish all courses given their prerequisites. |
| 208 | Find Shortest Path with Dijkstra's | Compute shortest paths from the source through a graph whose edge weights are nonnegative. |
| 209 | Union-Find · Kruskal MST | Connect the cheapest edges to link every node without forming a cycle. |
| 210 | BFS Shortest Reach | Given n nodes numbered 1..n, undirected edges [u, v] and a start node, return the shortest distance from start to every other node in node order — each edge counts 6, −1 if unreachable — leaving start itself out (all −1 if start is not in 1..n). The examples show the graph as 0-indexed adjacency lists with a 0-indexed start; the judge passes n = len(adj), 1-indexed edge pairs and start + 1. |
| 211 | Clone Graph | Make a deep copy of the graph — every node and edge. |
| 212 | Find Shortest Path with BFS | Given an unweighted, undirected graph as adjacency lists adj and two nodes src and dst, return the nodes of a shortest path from src to dst in order (src first, dst last), or null if dst cannot be reached. |
| 213 | Graph Traversal | Visit every node reachable from the start. |
| 214 | Has Path from Source to Destination | Decide whether a path exists from the source node to the destination. |
| 215 | Print All Paths from Source to Destination | List every path from the source node to the destination. |
| 216 | Shortest Distance from All Buildings | Return the minimum total grid distance from one empty cell to every building, or −1 when no such cell exists. |
| 217 | Subset Component | Group items that share set bits and count the connected groups. |
| 218 | Alien Dictionary | Infer the letter order of an alien alphabet from sorted words. |
| 219 | Remove Invalid Parentheses | Remove the fewest parentheses to make the string valid, every way. |
| 220 | Floyd City of Blinding Lights | Given n cities numbered 0 to n − 1, a list of one-way roads [u, v, w] with w ≥ 1, and a list of queries [x, y], return for each query the length of the shortest route from x to y, or −1 if y cannot be reached from x. A city is 0 away from itself, and when a pair has several roads the cheapest one counts. |
| 221 | Swim in Rising Water | Return the earliest water level at which a path can reach the bottom-right cell. |
| 222 | Merging Communities | Merge communities as they connect and report each one’s size. |
| 223 | Similar String Groups | Group strings that are one swap apart and count the groups. |
| 224 | Word Ladder | Given beginWord, endWord and a list of words of the same length, return the number of words in the shortest sequence from beginWord to endWord in which consecutive words differ in exactly one letter and every word after beginWord is in the list, or 0 if no such sequence exists. |
| 225 | Shortest Path in a Grid with Obstacles Elimination | Return the fewest grid steps from the top-left to the bottom-right while eliminating at most k obstacles. |
| 226 | Shortest Path in Binary Matrix | Return the length of the shortest clear eight-direction path across the binary matrix, or −1 when blocked. |
| 227 | Robot Room Cleaner | Steer the blind robot to clean every reachable cell of the room. |
| 228 | The Earliest Moment When Everyone Become Friends | Given n people labeled 0 to n − 1 and logs where logs[i] = [timestamp, x, y] means x and y became friends at that time (friendship is mutual, and a friend of a friend counts as acquainted), return the earliest timestamp at which every person is acquainted with every other person, or −1 if that never happens. |
| 229 | Find All Possible Recipes from Given Supplies | Find which recipes you can make from your starting supplies. |
| 230 | Detonate the Maximum Bombs | Pick one bomb to trigger the largest chain reaction of blasts. |
| 231 | Maximal Network Rank | Given n cities labeled 0 to n − 1 and roads where roads[i] = [ai, bi] is a two-way road between ai and bi, return the maximal network rank: over all pairs of different cities, the largest number of roads connected to either city, where a road joining the two cities is counted once. |
| 232 | Number of Good Paths | Count paths whose two endpoints are the largest value along the way. |
| 233 | Maximum Score of a Node Sequence | Given an undirected graph with node scores scores[i] and an edge list, return the maximum total score of a sequence of four distinct nodes in which every two consecutive nodes are joined by an edge, or −1 if no such sequence exists. |
| 234 | Find Degree of Vertex | Count how many edges touch the given vertex. |
| 235 | Detect Cycle | Decide whether the graph contains a cycle. |
| 236 | Critical Connections in a Network | Given n servers numbered 0 to n − 1 and a list of undirected connections that form a connected network, return every critical connection in any order. A connection is critical when removing it leaves some server unable to reach another. |
| **Binary Search** | | |
| 237 | Binary search | Given an array of distinct integers sorted in ascending order and a target value, return the index of the target, or -1 if it is not in the array. |
| 238 | Binary search (recursive) | Return the index of a target in a sorted array using recursive binary search, or −1 when it is absent. |
| 239 | Search in Rotated Sorted Array | Find a target's index in a sorted array that has been rotated. |
| 240 | Maximum Length of Ribbon Cut | Given an array ribbons of positive integer lengths and an integer k, return the maximum integer length L such that cutting the ribbons into pieces of length L (leftovers are discarded) yields at least k pieces, or 0 if no positive length does. |
| 241 | Find Smallest Letter Greater Than Target | Given a list of lowercase letters sorted in non-decreasing order and a target letter, return the smallest letter in the list that is strictly greater than the target; if there is no such letter, return the first letter of the list. |
| 242 | Kth Largest Element in an Array | Given an integer array nums and an integer k, return the kth largest element: the element at position k when the array is sorted in descending order, with duplicates counted separately. |
| 243 | Find Right Interval | For each interval, find the nearest one starting at or after its end. |
| 244 | Missing Number in Arithmetic Progression | Given an array a of n numbers that formed an arithmetic progression of n + 1 terms before one term, neither the first nor the last, was removed, return the removed term. |
| 245 | Missing Number | Given an array nums of n distinct numbers taken from the range 0 to n, return the only number in that range that is missing from the array. |
| 246 | Find First and Last Position of Element in Sorted Array | Given an array nums sorted in non-decreasing order and a target, return [first, last], the first and last index at which target appears, or [−1, −1] if it does not appear. |
| 247 | Find Peak Element | Return the index of any element larger than both its neighbors. |
| 248 | Leftmost Column with at Least a One | Return the leftmost column containing a 1 in the row-sorted binary matrix, or −1 when none exists. |
| 249 | Squares of a Sorted Array | Square every value and return the results in nondecreasing order. |
| **Dynamic Programming** | | |
| 250 | Climbing Stairs | Count the ways to climb n stairs taking 1 or 2 steps at a time. |
| 251 | Edit Distance | Return the minimum insertions, deletions, and replacements needed to transform one string into the other. |
| 252 | Check if An Original String Exists Given Two Encoded Strings | Decide if two run-length encodings could decode to the same original string. |
| 253 | Coin Change | Given an array coins of positive denominations, each usable any number of times, and an integer amount, return the fewest coins that add up to exactly amount, or −1 if no combination does (amount 0 needs 0 coins). |
| 254 | Coin Change II | Count the number of ways to make the amount from the coins. |
| 255 | Filling Bookcase Shelves | Place the books in order on shelves to minimize the total height. |
| 256 | 0/1 Knapsack | Pick items within the weight limit to maximize the total value. |
| 257 | Perfect Squares | Given an integer n, return the least number of perfect squares (1, 4, 9, 16 and so on, each usable any number of times) that sum to n. |
| 258 | Longest Common Subsequence | Return the length of the longest subsequence shared by both strings. |
| 259 | Longest Increasing Subsequence | Given an integer array nums, return the length of its longest strictly increasing subsequence — elements taken in their original order, not necessarily adjacent. |
| 260 | Longest Palindromic Subsequence | Given a string s, return the length of its longest palindromic subsequence: the longest sequence of its characters, kept in their original order but not necessarily adjacent, that reads the same forwards and backwards. |
| 261 | Longest String Chain | Given an array of words, return the length of the longest word chain, in which each word is the previous word with exactly one letter inserted anywhere, the other letters keeping their order. A single word is a chain of length 1. |
| 262 | Longest Valid Parentheses | Given a string s made only of '(' and ')', return the length of its longest contiguous substring that is a well-formed parentheses string, or 0 if there is none. |
| 263 | Maximal Rectangle | Given a rows × cols binary matrix filled with the characters '0' and '1', return the area of the largest axis-aligned rectangle that contains only '1's. |
| 264 | Maximal Square | Given an m × n binary matrix filled with the characters '0' and '1', return the area of the largest square that contains only '1's. |
| 265 | Maximum AND Sum of Array | Place numbers into slots to maximize the total AND score. |
| 266 | Maximum Number of Points with Cost | Return the maximum points collected across matrix rows after paying the column-movement cost. |
| 267 | Minimum Path Sum | Return the minimum sum along a path from the top-left to the bottom-right using only right and down moves. |
| 268 | Minimum Deletions to Make String Balanced | Return the fewest deletions needed so no a appears after any b. |
| 269 | Distinct Subsequences | Count how many distinct subsequences of the source equal the target string. |
| 270 | Unique Paths | Count the paths from the top-left to the bottom-right of a grid. |
| 271 | Decode Ways | Count the valid ways to decode the digit string using the mapping 1 through 26. |
| 272 | Partition Array Into Two Arrays to Minimize Sum Difference | Split the numbers into two equal halves with the smallest sum gap. |
| 273 | Race Car | A car starts at position 0 with speed +1; instruction A does position += speed then speed *= 2, and R leaves the position and sets speed to −1 if it was positive, else +1. Given target, return the length of the shortest instruction string that ends with the car at position target. |
| 274 | Range Sum Query 2D - Immutable | Preprocess the immutable matrix and return each requested rectangular range sum. |
| 275 | Regular Expression Matching | Determine whether the entire string matches a pattern containing dot and star operators. |
| 276 | Sentence Screen Fitting | Return how many complete repetitions of the sentence fit on the screen without splitting words. |
| 277 | Student Attendance Record II | Count length-n attendance records that still earn an award. |
| 278 | Valid Palindrome III | Determine whether deleting at most k characters can make the string a palindrome. |
| **Greedy** | | |
| 279 | Interval scheduling (activity selection) | Return the maximum number of mutually non-overlapping intervals that can be selected. |
| **Sliding Window** | | |
| 280 | Minimum window substring | Given strings s and t, return the shortest substring of s that contains every character of t, counting repeats (the leftmost one if several are equally short), or "" if no substring does. |
| **Sorting** | | |
| 281 | 3Sum | Given an integer array nums, return every distinct triplet [a, b, c] of values taken from three different positions with a + b + c = 0, in any order (an empty list when there is none). |
| 282 | Equal Sum Arrays with Minimum Number of Operations | Given two arrays nums1 and nums2 of dice values 1–6, where one operation changes any single value in either array to any value from 1 to 6, return the minimum number of operations that makes the two sums equal, or -1 if that is impossible. |
| 283 | Max Chunks To Make Sorted II | Given an integer array arr, split it into the largest number of contiguous chunks such that sorting each chunk on its own and concatenating the chunks gives arr in sorted order; return that number of chunks. |
| 284 | Minimum Deletions to Make Character Frequencies Unique | Given a string s of lowercase English letters, return the minimum number of characters to delete so that no two different letters remaining in s occur the same number of times. |
| 285 | Sort Integers by The Power Value | Given integers 1 ≤ lo ≤ hi ≤ 1000 and 1 ≤ k ≤ hi − lo + 1, where the power of x is the number of steps to reach 1 by replacing x with x / 2 when x is even and with 3x + 1 when x is odd, sort the integers in [lo, hi] by power ascending (ties by the smaller value) and return the k-th one (1-based). |
| 286 | The Number of Weak Characters in the Game | Given an array properties where properties[i] = [attack, defense] describes a game character, return the number of weak characters — characters for which some other character has both strictly greater attack and strictly greater defense. |
| 287 | Top K Frequent Elements | Given a non-empty integer array nums and an integer k between 1 and the number of distinct values in nums, return the k values that occur most often in nums, in any order; the answer is guaranteed to be unique. |
| **Intervals** | | |
| 288 | Merge intervals | Given an array of closed intervals [start, end] in any order, merge every group of overlapping intervals (intervals that merely touch, like [1,4] and [4,5], overlap) and return the resulting disjoint intervals sorted by start. |
| 289 | Count intervals range | Given a list of inclusive integer intervals [start, end] in any order, return the number of distinct integers covered by at least one interval. |
| 290 | Distance of nearest stores | Binary-search the sorted store positions to find the nearest store for each query. |
| 291 | Draw skyline | Given buildings as [left, right, height] triples (left < right, height > 0), return the skyline's key points [x, height] in increasing x: each point is where the outline's height changes, consecutive points have different heights, and the last one drops to 0. |
| 292 | Insert interval | Given a list of closed intervals sorted by start and pairwise non-overlapping, and a new interval x, insert x and merge it with every interval it overlaps (touching endpoints count), returning the list still sorted and non-overlapping. |
| 293 | Is overlapped | Given two axis-aligned rectangles with positive width and height, A with bottom-left corner p1 and top-right corner p2 and B with bottom-left corner q1 and top-right corner q2, return true if they share a region of positive area and false otherwise; rectangles that only touch along an edge or at a corner do not overlap. |
| 294 | Is square | Given an array points of exactly four points with integer coordinates, listed in any order, return true if they are the four corners of a square with positive side length (the square may be rotated) and false otherwise. |
| 295 | Meeting Rooms II | Given an array intervals of meetings [start, end] (start < end) in any order, where a meeting occupies its room during [start, end) so a room freed at time t can host a meeting starting at t, return the minimum number of rooms needed to hold all the meetings. |
| 296 | Schedule meetings | Given an array intervals of meetings {start, end} (start < end) in any order, return true if one person can attend all of them, meaning no two meetings overlap (a meeting may start exactly when another ends), and false otherwise. |
| 297 | Weighted job scheduler | Sort jobs by end time, then DP with binary search to maximize total weight. |
| **Prefix Sum** | | |
| 298 | Subarray sum equals k | Given an integer array nums and an integer k, return the number of non-empty contiguous subarrays whose elements sum to exactly k. |
| 299 | Array Manipulation | Given n (an array of n zeros, indexed 1..n) and m queries [a, b, k] that each add k to every position from a to b inclusive, return the largest value in the array after all queries are applied. |
| 300 | Continuous Subarray Sum | Given an integer array nums and an integer k ≥ 1, return true if some contiguous subarray of length at least 2 has a sum that is a multiple of k (0 counts as a multiple), and false otherwise. |
| **Math** | | |
| 301 | Pow(x, n) | Given a real number x and an integer n (−2³¹ ≤ n ≤ 2³¹−1, possibly negative), return x raised to the power n. |
| 302 | Add binary | Given two binary strings a and b (only '0' and '1', no leading zeros except "0" itself), return their sum as a binary string. |
| 303 | Add two big string numbers | Given two non-negative integers a and b as decimal digit strings (no leading zeros except "0" itself), return their sum as a decimal string without converting the whole strings to built-in integers. |
| 304 | Base 26 encoding | Given a positive integer n, return its Excel column title (1 → "A", 26 → "Z", 27 → "AA", 28 → "AB"). |
| 305 | Basic Calculator II | Given a string s holding a valid expression of non-negative integers, '+', '-', '*', '/' and spaces (no parentheses), return its value; integer division truncates toward zero. |
| 306 | Cinema Seat Allocation | A cinema has n rows of ten seats numbered 1–10, with aisles after seats 3 and 7. Given n and the reserved seats as [row, seat] pairs, return the maximum number of four-person families that can be seated in four free adjacent seats of one row, where an aisle may only split a family two and two (so the usable blocks are 2–5, 4–7 and 6–9). |
| 307 | Convert decimal to base N | Given an integer n and a base between 2 and 16, return n written in that base using the digits 0–9 and A–F, with a leading '-' when n is negative and "0" when n is 0. |
| 308 | Convert string to integer | Given a string s, return the 32-bit signed integer it begins with: skip leading spaces, read at most one '+' or '-', read digits up to the first non-digit, and clamp the value to [−2³¹, 2³¹ − 1]; return 0 if no digit is read. |
| 309 | Count set bits in number | Given an integer n, return the number of 1 bits in its binary representation; a negative n is counted in its 64-bit two's-complement form (so -1 has 64). |
| 310 | Convert Integer to Roman Numeral | Convert an integer to a Roman numeral. |
| 311 | Factorial number | Given an integer n ≤ 20, return n!, the product of the integers 1 through n (with 0! = 1), or 0 when n is negative. |
| 312 | Fibonacci number | Given an integer n with 0 ≤ n ≤ 92, return the Fibonacci number F(n), where F(0) = 0, F(1) = 1 and F(n) = F(n−1) + F(n−2). |
| 313 | Find missing number | Given an array nums of n distinct integers taken from the range 0..n, return the one number in that range that does not appear in nums. |
| 314 | Find single number | Given a non-empty integer array nums in which every value appears exactly twice except for one value that appears once, return that single value. |
| 315 | Fizzbuzz | Given a positive integer n, return a list of n strings whose i-th entry (for i = 1..n) is "FizzBuzz" if i is divisible by both 3 and 5, "Fizz" if it is divisible only by 3, "Buzz" if it is divisible only by 5, and otherwise i written in decimal. |
| 316 | Hamming distance | Given two non-negative integers x and y, return their Hamming distance: the number of bit positions at which the binary representations of x and y differ. |
| 317 | Integer to English Words | Given a non-negative integer num (at most 2³¹ − 1), return its English words representation with capitalized words separated by single spaces, for example 1234567 → "One Million Two Hundred Thirty Four Thousand Five Hundred Sixty Seven" and 0 → "Zero". |
| 318 | Is power of two | Given an integer n, return true if n is a power of two (n = 2^k for some integer k ≥ 0), and false otherwise; 0 and negative numbers are never powers of two. |
| 319 | Is odd number | Given an integer n, which may be negative, return true if n is odd and false if it is even. |
| 320 | Is palindromic number | Given an integer n, return true if its decimal digits read the same forwards and backwards (for example 121 or 1221), and false otherwise; negative numbers are never palindromes. |
| 321 | Is strobogrammatic number | Given a string s of digits, return true if s reads the same after a 180° rotation (0, 1 and 8 rotate to themselves, 6 and 9 rotate into each other, and 2, 3, 4, 5, 7 cannot be rotated), otherwise false. |
| 322 | K Closest Points to Origin | Given an array of points [x, y] and an integer k (1 ≤ k ≤ n), return the k points closest to the origin (0, 0) by Euclidean distance, in any order; the input guarantees that this set is unique. |
| 323 | Log two | Given an integer n, return floor(log₂ n), the number of times n can be halved (rounding down) before it reaches 1, or −1 if n ≤ 0. |
| 324 | Maximum Number of Visible Points | Given integer points, an integer angle (0 ≤ angle < 360) and your location, return the maximum number of points you can see at once through a field of view angle degrees wide that you may turn to face any direction; points on its edges count, and points at your location are always visible. |
| 325 | Maximum Split of Positive Even Integers | Given an integer finalSum in [0, 10¹⁰], split it into the largest possible number of distinct positive even integers that add up to finalSum and return them in any order, or return an empty list if no such split exists. |
| 326 | Maximum Swap | Given an integer num in [0, 10⁸], return the largest number you can get by swapping two of its digits at most once. |
| 327 | Minimum Cost to Set Cooking Time | Given startAt in [0, 9], moveCost and pushCost in [0, 10⁵], and targetSeconds in [0, 6039], return the minimum cost to set a microwave to targetSeconds. Up to four typed digits are read as mm:ss (minutes and seconds each 0–99). |
| 328 | Minimum Moves to Equal Array Elements | Given a nonempty integer array nums of at most 10⁵ values in [−10⁹, 10⁹], return the minimum number of moves needed to make all elements equal, where one move adds 1 to n − 1 of the elements. |
| 329 | Multiply string numbers | Given two non-negative integers num1 and num2 as decimal strings (no leading zeros except "0" itself), return their product as a decimal string without converting the whole inputs to built-in integers. |
| 330 | Multiply Strings | Given two non-negative integers num1 and num2 as decimal strings (no leading zeros except "0" itself), return their product as a decimal string without converting the whole inputs to built-in integers. |
| 331 | Next Greater Element III | Given a positive integer n (1 ≤ n ≤ 2³¹ − 1), return the smallest integer greater than n that uses exactly the same digits, or −1 if no such integer exists or it does not fit in a signed 32-bit integer. |
| 332 | Power of two | Given an integer n, return true if n is a power of two (n = 2^k for some integer k ≥ 0), and false otherwise. |
| 333 | Power X of Y | Given a signed 64-bit base and integer exp ≤ 100, return base raised to the power exp: 1 when exp is 0 (0^0 included) and 0 when exp is negative. For nonnegative exp, the result is guaranteed to fit in a signed 64-bit integer. |
| 334 | Prime number | Given an integer n, return true if n is a prime number (an integer greater than 1 whose only positive divisors are 1 and itself), and false otherwise. |
| 335 | Random number | Given integers minVal and maxVal in [−10⁹, 10⁹] (in either order) and a signed 64-bit seed, return an integer chosen uniformly at random from their inclusive range using a generator seeded with seed, so the same inputs always give the same result. |
| 336 | Random number not in array | Given maxVal in [0, 10⁹], an integer array blocked and a signed 64-bit seed, return an integer chosen uniformly at random from [0, maxVal] that is not in blocked. Repeated values and values outside that range block nothing. The same inputs always give the same result; return −1 if every value is blocked. |
| 337 | Reverse number | Given a signed 64-bit integer n, reverse its decimal digits while keeping its sign. Leading zeros of the reversal disappear (1200 → 21 and −507 → −705). Return 0 if the reversed value does not fit in a signed 64-bit integer. |
| 338 | Square root | Binary-search the candidate range to find the integer square root of n. |
| 339 | Sum of digits | Given an integer n, return the sum of its decimal digits, ignoring the sign (for example 12345 → 15 and −908 → 9 + 0 + 8 = 17). |
| **Streams & I/O** | | |
| 340 | File line iterator | Given the path of a text file, build an iterator over its lines: hasNext() reports whether another line remains (asking twice must not skip one) and next() returns that line without its newline. Draining it returns every line in file order. |
| 341 | Add Spaces Around Parentheses in a String | Given a string s, return it with every '(' and ')' set apart from its neighbours by exactly one ordinary space, every run of ordinary spaces reduced to one, and no ordinary space at either end; preserve other whitespace characters unchanged. |
| 342 | Binary tree in-order iterator | Given the root of a binary tree, build an iterator whose next() returns the tree's values in in-order (left subtree, node, right subtree), one per call, and whose hasNext() reports whether any value remains. |
| 343 | Check palindrome in stream | Given a stream of ASCII characters delivered one at a time through letter(c), return whether the complete stream reads the same forwards and backwards, comparing characters exactly. |
| 344 | Clean directories recursively | Walk the directory tree depth-first, removing empty or targeted directories. |
| 345 | Count words in file | Given the path of a text file, return the number of words in it, where a word is a maximal run of non-whitespace characters. |
| 346 | Find files size larger than 5M | Walk the filesystem depth-first to find every file larger than five megabytes. |
| 347 | Find Kth largest in stream | Given an integer k ≥ 1 and an initial list of integers nums, build a stream object whose add(val) appends val and returns the kth largest value seen so far (duplicates count separately); at least k values are guaranteed to have been seen whenever add returns. |
| 348 | Find median in stream | Given a stream of integers that arrive one at a time, return after each arrival the median of all values seen so far: the middle value when the count is odd, the mean of the two middle values when it is even. |
| 349 | Merge K sorted streams in one | Given k streams (lists) of integers, each sorted in ascending order and possibly empty, return a single ascending list containing every value from all the streams, duplicates included. |
| 350 | Rate limiter iterator | Given a list of values, a positive refill rate r (tokens per second) and a burst capacity b ≥ 1, implement an iterator: hasNext() reports whether values remain, and next() returns the next value in order, first waiting as long as needed so that a token bucket is never overdrawn. The bucket starts full with b tokens, gains r tokens per elapsed second up to b, and each returned value spends one token. |
| 351 | Reverse content of file in place | Given the path of a file, reverse the order of its bytes and write the result back to that same file (a file holding "hello" ends up holding "olleh"); an empty file stays empty. |
| **System Design** | | |
| 352 | LRU Cache | Given a positive capacity and a sequence of get(key) and put(key, value) calls on an LRU cache, return the result of every get call: the key's current value, or -1 if it is not cached. A get hit or any put makes that key the most recently used, and putting a new key into a full cache first evicts the least recently used key. |
| 353 | Amount of New Area Painted Each Day | Given paint, where paint[i] = [start_i, end_i) is the half-open stretch painted on day i, return an array whose i-th value is how much of day i's stretch had not been painted on any earlier day. |
| 354 | Design In-Memory File System | Design a FileSystem over absolute paths with ls(path), which returns [name] for a file path or the directory's entry names in lexicographic order, mkdir(path), which creates the directory and any missing parents, addContentToFile(filePath, content), which creates the file or appends to it, and readContentFromFile(filePath), which returns its content. Given a sequence of calls, return the results of the ls and read calls in order. |
| 355 | Design Parking System | Given the numbers of big, medium and small parking spaces and a sequence of addCar(carType) calls (1 = big, 2 = medium, 3 = small), return for each call whether that car can park, that is, whether a space of its own size is still free; parking uses up that space. |
| 356 | Design Tic-Tac-Toe | Given n and a sequence of valid moves (row, col, player) on an n × n Tic-Tac-Toe board, where player is 1 or 2 and each move takes an empty cell, return for each move the player's number if that move completes a full row, column or diagonal of that player's marks, and 0 otherwise. |
| 357 | Detect Squares | Given a sequence of add(point) and count(point) calls on 2D integer points, where repeated additions count as separate points, return for each count call the number of ways to choose three added points that form an axis-aligned square of positive area together with the query point. |
| 358 | Dictionary and spell | Given an initial list of lowercase words and a sequence of addWord(word), search(word) and suggest(prefix, limit) calls, return in order the result of every search (whether that exact word has been added) and every suggest (the lexicographically smallest limit added words that start with prefix, in lexicographic order, or all of them if there are fewer). |
| 359 | Dot Product of Two Sparse Vectors | Given two integer arrays nums1 and nums2 of the same length, build a SparseVector from each that stores the vector compactly, and return the dot product of the two vectors, the sum of nums1[i] · nums2[i] over all i. |
| 360 | Exclusive Time of Functions | Given n functions and a time-ordered list of logs 'id:start:t' and 'id:end:t' from a single-threaded CPU, where a start begins at the start of tick t and an end finishes at the end of tick t, return an array whose i-th value is the exclusive time of function i: the ticks it spent running, not counting the ticks of the calls it made. |
| 361 | Expression Tree / Design an Expression Tree | Given a valid postfix expression as a list of tokens (non-negative integers and the operators +, -, *, /), build the corresponding binary expression tree and return the integer its root's evaluate() returns, where / truncates toward zero. |
| 362 | Find Median from Data Stream | Given a stream of integers nums, implement MedianFinder with addNum(num) and findMedian(); call findMedian after each addNum and return the list of medians, where an even count's median is the mean of its two middle values. |
| 363 | Find Servers That Handled Most Number of Requests | Given k servers numbered 0 to k-1 and requests with strictly increasing arrival times, where request i keeps its server busy from arrival[i] until arrival[i] + load[i] (the server is free again at that moment), send request i to the first free server at or after i mod k (wrapping around), or drop it if every server is busy; return the ids of all servers that handled the most requests, in any order. |
| 364 | Guess the Word | Given a list of distinct six-letter words that contains a hidden secret, and a master whose guess(word) returns how many positions word shares with the secret, call guess at most 10 times so that one call guesses the secret. No strategy that guesses from the list can always do this (26 words that differ in every position may need 26 guesses), so the list is chosen so that a careful strategy finds the secret within 10 guesses. |
| 365 | Insert Delete GetRandom O(1) | Given a sequence of operations on a RandomizedSet, where insert(val) and remove(val) return whether the set changed and getRandom() returns a uniformly random current element, return each call's result, with every operation running in O(1) average time. |
| 366 | Load balancer | Given an initial list of unique server names and a sequence of next/add/remove calls, implement a round-robin load balancer that walks the list with a cursor: nextServer() returns the server at the cursor and advances the cursor cyclically (nothing for an empty pool), addServer(name) appends a name that is not already in the list, and removeServer(name) deletes it without making any other server skip a turn. Return the servers handed out by the nextServer calls. |
| 367 | Log analyzer | Given log lines fed one at a time to ingest(line), return report(): a map holding TOTAL, the number of lines ingested, plus the number of lines at each level seen. A line's level is its first whitespace-separated token, upper-cased, with one trailing colon removed; blank lines have no level. |
| 368 | Logger Rate Limiter | Given shouldPrintMessage(timestamp, message) calls in non-decreasing timestamp order, return for each call whether the message prints. It prints unless the same message last printed at a time t with timestamp < t + 10, and only printed calls update that time. |
| 369 | Meeting Rooms III | Given n rooms numbered 0 to n−1 and meetings [start, end) with distinct start times, book the meetings in start order. Each goes to the lowest-numbered free room; if none is free, it is delayed, keeping its duration, into the room that frees first (lowest number on ties). Return the room that held the most meetings, lowest number on ties. |
| 370 | My Calendar I | Given a sequence of book(start, end) calls for half-open intervals [start, end), return for each call whether the interval can be added without overlapping any previously accepted booking (touching endpoints is allowed); accepted bookings are kept. |
| 371 | Phone directory | Design a phone directory with three calls: addContact(number, name) stores a contact under a digit-string number not previously added; lookup(number) returns its name, or nothing; suggest(prefix) returns the names of all contacts whose number starts with prefix, in the order they were added. Return the results of the lookup and suggest calls. |
| 372 | Random Pick Index | Given an integer array nums that may contain duplicates, answer repeated pick(target) calls: return an index i with nums[i] == target, chosen uniformly at random among all such indices. The target always occurs in nums. |
| 373 | Random Pick with Weight | Given an array w of positive integers, implement pickIndex(), which returns a random index i in [0, w.length) with probability w[i] / sum(w). |
| 374 | Range Module | Implement RangeModule: addRange(left, right) starts tracking every real number in [left, right), queryRange(left, right) returns whether every number in [left, right) is currently tracked, and removeRange(left, right) stops tracking [left, right). |
| 375 | Read N Characters Given Read4 II - Call Multiple Times | Given read4(buf4), which reads up to 4 characters from a file into buf4 and returns how many it read (0 at the end of the file), implement read(buf, n) that copies up to n characters into buf and returns how many it copied; read may be called multiple times on the same file. |
| 376 | RLE Iterator | Given a run-length encoded array encoding, where encoding[2i] says how many times encoding[2i+1] repeats, implement next(n): consume the next n elements of the decoded sequence and return the last one consumed, or -1 if fewer than n elements remain (the sequence is then exhausted). |
| 377 | Sequentially Ordinal Rank Tracker | Implement SORTracker: add(name, score) records a scenic location, and get() returns the name of the i-th best location added so far, where i counts the get calls including this one; higher scores rank first and equal scores rank by the lexicographically smaller name. |
| 378 | Snapshot Array | Implement SnapshotArray(length), an array of length zeros with set(index, val), snap() — which takes a snapshot and returns its id (the number of earlier snap calls) — and get(index, snapId), which returns the value index held when snapshot snapId was taken. |
| 379 | Stock Price Fluctuation | Given a stream of update(timestamp, price) records in which a repeated timestamp corrects its earlier price, implement current() — the price at the latest timestamp — and maximum() and minimum() — the highest and lowest current prices over all timestamps. |
| 380 | Tiny URL | Design a URL shortener built on a host: encode(longUrl) returns a short link `host/<code>` — the same link again if longUrl was already encoded — and decode(shortUrl) returns the original URL for a link that encode issued (nothing otherwise). |
| 381 | Version control snapshot | Implement VersionControl over a key-value map whose version 0 is empty: set(key, value) creates the next version (the latest map with key set to value), get(key, version) returns (value, true) if key has a value in that version and (0, false) if it does not or the version does not exist, and currentVersion() returns the latest version number. |
