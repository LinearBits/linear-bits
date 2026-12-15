/**
 * The concise "ask" shown on a problem's intro (gist) card in Mobile Mode — one
 * plain-language statement of what the problem wants, before the animation kicks
 * in. Resolution order:
 *   1. curated `PROBLEM_GISTS` by item id, then plugin id (hand-tuned for the
 *      priority categories: backtracking, graphs, binary search, DP);
 *   2. the first sentence of the problem summary, when it reads like a request;
 *   3. a per-shape template so every problem still says something useful.
 */
import { hasOwn } from '@/lib/runtime/hasOwn';
import type { Item } from './types';
import { shapeFor, type ShapeKey } from './problemShape';

/** Curated one-line asks, keyed by item id or plugin id. */
export const PROBLEM_GISTS: Readonly<Record<string, string>> = {
  // arrays
  'two-sum-sorted':
    'Given an integer array numbers sorted in non-decreasing order and an integer target, return the 1-based positions [i, j] (i < j) of the two numbers that add up to target, or null if no such pair exists. At most one such pair exists.',
  'max-subarray-sum-k':
    'Given an integer array values and an integer k with 1 ≤ k ≤ values.length, return the maximum sum of any k consecutive elements.',
  'longest-substring':
    'Given a string s, return the length of the longest substring of s (a contiguous run of characters) that contains no repeated character.',
  'bubble-sort':
    'Given an integer array nums, sort it in place into non-decreasing order with bubble sort (repeatedly swapping adjacent out-of-order elements); the function returns nothing.',
  'selection-sort':
    'Given an integer array nums, sort it in place into non-decreasing order with selection sort (repeatedly swapping the minimum of the unsorted suffix into the next position); the function returns nothing.',
  'insertion-sort':
    'Given an integer array nums, sort it in place into non-decreasing order with insertion sort (insert each element into the sorted prefix before it); the function returns nothing.',
  'merge-sort':
    'Given an integer array nums, sort it in place into non-decreasing order with merge sort (repeatedly merging adjacent sorted runs); the function returns nothing.',
  'quick-sort':
    'Given an integer array nums, sort it in place into non-decreasing order with quicksort (partition around a pivot, then sort each side); the function returns nothing.',
  'heap-sort':
    'Given an integer array nums, sort it in place into non-decreasing order with heap sort (build a max-heap, then repeatedly move its root to the end of the shrinking heap); the function returns nothing.',
  'prep-arrays-find-duplicate-and-missing':
    'Given an array nums of n integers whose values should be exactly 1..n, where one value appears twice and one value is missing, return [duplicate, missing].',
  'prep-arrays-find-duplicate-number':
    'Given an array nums of n + 1 integers, each in the range 1..n, in which exactly one value repeats (possibly more than twice), return that repeated value without modifying the array.',
  'prep-arrays-find-intersection-of-two-sorted':
    'Given two integer arrays a and b, each sorted in non-decreasing order, return the values common to both in ascending order, repeating a value as many times as it appears in both arrays (the smaller of its two counts).',
  'prep-arrays-find-majority-element':
    'Given an integer array nums of length n in which one value occurs more than n/2 times, return that value.',
  'prep-arrays-jump-game':
    'Given an array nums where nums[i] is the maximum jump length from index i, start at index 0 and return true if you can reach the last index, or false otherwise.',
  'prep-arrays-max-product-of-subarray':
    'Given a non-empty integer array nums, return the largest product of any non-empty contiguous subarray.',
  'prep-arrays-max-profit-selling-stocks':
    "Given an array prices where prices[i] is a stock's price on day i, return the maximum profit from buying on one day and selling on a later day, or 0 if no trade makes a profit.",
  'prep-arrays-max-rectangle-in-histogram':
    'Given an array heights of non-negative bar heights, each bar 1 unit wide, return the area of the largest rectangle that fits inside the histogram.',
  'prep-arrays-max-sum-of-subarray-size-k':
    'Given an integer array nums and an integer k with 1 ≤ k ≤ nums.length, return the largest sum of any k consecutive elements.',
  'prep-arrays-merge-two-sorted-arrays':
    'Given a sorted array a of length m + n whose first m entries are values (the last n are placeholders) and a sorted array b of n values, merge b into a in place so that a holds all m + n values in non-decreasing order; return nothing.',
  'prep-arrays-move-all-zeros-to-end':
    'Given an integer array nums, move every 0 to the end in place so that the non-zero values keep their original relative order; return nothing.',
  'prep-arrays-next-permutation':
    'Given an integer array nums, rearrange it in place into the next lexicographically greater permutation; if nums is already the largest arrangement (non-increasing), rearrange it into ascending order. Nothing is returned: nums itself is the result.',
  'prep-arrays-remove-duplicates-in-place':
    'Given an integer array nums sorted in non-decreasing order, remove the duplicates in place so the first k slots hold each distinct value exactly once, in their original order, and return k (whatever is left after slot k does not matter).',
  'prep-arrays-reverse-array':
    'Given an integer array nums, reverse the order of its elements in place using O(1) extra space. Nothing is returned: nums itself is the result.',
  'prep-arrays-rotate-array':
    'Given an integer array nums and an integer k ≥ 0, rotate nums to the right by k steps in place, so the last k % n values move to the front in their original order. Nothing is returned: nums itself is the result.',
  'prep-arrays-self-exclude-product':
    'Given an integer array nums of length n ≥ 2, return an array out of the same length where out[i] is the product of every element of nums except nums[i], computed in O(n) time without using division.',
  'prep-arrays-task-scheduler':
    'Given an array of task letters (A–Z) and a cooldown n, return the minimum number of CPU intervals, idle ones included, needed to run every task (one task per interval) when two runs of the same letter must have at least n intervals between them.',
  'prep-arrays-trap-most-water':
    'Given an array height of n ≥ 2 non-negative integers, where height[i] is a vertical line at position i, return the most water a container formed by two of the lines and the x-axis can hold, i.e. the maximum over i < j of (j − i) × min(height[i], height[j]).',
  'prep-arrays-trap-rain-water':
    'Given an array height of non-negative integers describing an elevation map in which every bar has width 1, return the total units of rain water trapped between the bars after it rains.',
  'prep-arrays-two-sum':
    'Given an integer array nums (not necessarily sorted) and an integer target, return the indices of the two different elements whose values add up to target, in any order; exactly one such pair exists.',
  // strings
  'valid-palindrome-core':
    'Given a string s, return true if it reads the same forward and backward after every non-alphanumeric character is removed and every uppercase letter is lowercased, and false otherwise.',
  'prep-strings-is-palindrome':
    'Given a string s, return true if it reads the same forward and backward after every non-alphanumeric character is removed and every uppercase letter is lowercased, and false otherwise.',
  'prep-strings-count-words-obtained-after-adding-a-letter':
    'Given two arrays of lowercase words, startWords and targetWords, where no word repeats a letter, return how many target words can be formed by appending to some start word one letter it does not already contain and then rearranging the letters in any order.',
  'prep-strings-custom-sort-string':
    'Given order, a string of distinct lowercase letters, and a lowercase string s, return any permutation of s in which, whenever x comes before y in order, every x appears before every y; letters that order does not contain may be placed anywhere.',
  'prep-strings-find-all-subset-words':
    "Given an ASCII-letter string text and a list of ASCII-letter words, return (in any order) every word that can be spelled from text's letters, using each letter at most as many times as it occurs in text; each word is checked on its own against all of text.",
  'prep-strings-find-anagram-substring-indices':
    'Given strings s and p of lowercase letters, return, in increasing order, every index i such that the substring of s of length |p| starting at i is an anagram of p (the same letters with the same counts); return an empty list if there is none.',
  'prep-strings-find-and-replace-in-string':
    'Given an ASCII string s and k operations (indices[i], sources[i], targets[i]) containing ASCII text, replace sources[i] with targets[i] wherever sources[i] occurs in the original s starting at indices[i], applying all such replacements simultaneously, and return the resulting string; indices may be unsorted or repeated, and the replacements that apply never overlap.',
  'prep-strings-find-first-unique-character':
    'Given a string s of lowercase letters, return the index of the first character that appears exactly once in s, or −1 if every character repeats.',
  'prep-strings-find-repeated-substrings-size-k':
    'Given an ASCII string s and a positive integer k, return, in any order, every distinct substring of length k that occurs at least twice in s (occurrences may overlap); return an empty list if there is none.',
  'prep-strings-group-anagrams':
    'Given an array of lowercase words strs, return the words grouped so that each group holds exactly the words that are anagrams of one another; the groups, and the words inside each group, may be in any order.',
  'prep-strings-group-shifted-strings':
    'Given an array of non-empty lowercase words strings, group the words that are shifts of one another (every letter moved forward by the same number of steps, with z wrapping around to a) and return the groups in any order.',
  'prep-strings-is-anagram':
    'Given two strings s and t of lowercase English letters, return true if t is an anagram of s (it uses exactly the same letters, each the same number of times) and false otherwise.',
  'prep-strings-is-isomorphic':
    'Given two ASCII strings s and t of the same length, return true if the characters of s can be replaced to produce t, with every occurrence of a character replaced by the same character and no two characters replaced by the same one (a character may map to itself), and false otherwise.',
  'prep-strings-longest-common-prefix':
    'Given an array of ASCII strings strs, return the longest string that is a prefix of every string in strs, or the empty string if they share no common prefix.',
  'prep-strings-longest-happy-string':
    "Given three non-negative integers a, b and c, return the longest string made of the letters 'a', 'b' and 'c' that uses at most a 'a's, b 'b's and c 'c's and never has three equal letters in a row; if several strings are longest, return any one of them.",
  'prep-strings-longest-palindromic-substring':
    'Given an ASCII string s, return the longest substring of s that is a palindrome (reads the same forwards and backwards); if several substrings share the maximum length, any one of them is accepted.',
  'prep-strings-longest-substring-with-unique':
    'Given an ASCII string s, return the length of its longest substring (a contiguous run of characters) that contains no repeated character.',
  'prep-strings-min-window-substring':
    'Given ASCII strings s and t, return the shortest substring of s that contains every character of t, counting repeats (the leftmost one if several are equally short), or "" if no substring does.',
  'prep-strings-minimum-add-to-make-parentheses-valid':
    "Given a string s of only '(' and ')', return the minimum number of parentheses that must be inserted (at any positions) to make s a valid parentheses string.",
  'prep-strings-min-insertions-to-form-palin':
    'Given an ASCII string s, return the minimum number of characters that must be inserted (at any positions) to make s a palindrome.',
  'prep-strings-minimum-remove-to-make-valid-parentheses':
    "Given a string s of lowercase letters, '(' and ')', remove the minimum number of parentheses so that the result is a valid parentheses string, and return any such result.",
  'prep-strings-minimum-time-difference':
    'Given a list of at least two 24-hour times in "HH:MM" format, return the minimum difference in minutes between any two of them, measured the shorter way around the clock (23:59 and 00:00 are 1 minute apart).',
  'prep-strings-minimum-time-to-make-rope-colorful':
    'Given an ASCII color string colors and an array neededTime of the same length, where balloon i has color colors[i] and takes neededTime[i] to remove, return the minimum total time to remove balloons so that no two adjacent remaining balloons share a color.',
  'prep-strings-number-of-matching-subsequences':
    'Given an ASCII string s and an array of non-empty ASCII words, return how many of the words are subsequences of s, counting duplicate words separately.',
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation':
    'Given the binary representation s of a positive integer (no leading zeros), return the number of steps needed to reduce it to 1, where each step halves the number if it is even and adds 1 to it if it is odd.',
  'prep-strings-ransom-note':
    'Given ASCII-letter strings note and magazine, return true if note can be spelled from the letters of magazine with each magazine letter used at most once; otherwise return false.',
  'prep-strings-reverse-words':
    'Given a string s of words separated by spaces, return s with its words in reverse order and its leading and trailing spaces removed; each gap between two words keeps its width ("a  good   day" → "day   good  a").',
  'prep-strings-reverse-words-in-a-string':
    'Given a string s of words separated by one or more spaces (possibly with leading or trailing spaces), return its words in reverse order joined by single spaces, with no spaces at either end.',
  'prep-strings-rotate-string':
    'Given two ASCII strings s and goal, return true if goal can be obtained from s by some number of rotations (each moves the first character of s to the end), otherwise false.',
  'prep-strings-run-length-encoding':
    'Given an ASCII string s, return its run-length encoding: each maximal run of equal adjacent characters becomes that character followed by the run\'s length in decimal ("aaabbc" → "a3b2c1"); an empty s returns "".',
  'prep-strings-shortest-subarray-contains-all':
    'Given an array of positive integers nums and a positive integer target, return the length of the shortest contiguous subarray whose sum is at least target, or 0 if no such subarray exists.',
  'prep-strings-shortest-way-to-form-string':
    'Given ASCII strings source and target, return the minimum number of subsequences of source whose concatenation equals target, or -1 if target cannot be formed.',
  'prep-strings-strings-differ-by-one-character':
    'Given a list dict of distinct ASCII strings that all have the same length, return true if some two of them differ in exactly one position (the same index in both), otherwise false.',
  'prep-strings-sum-of-prefix-scores-of-strings':
    'Given an array words of n non-empty lowercase strings, return an array answer of length n where answer[i] is the sum, over every non-empty prefix p of words[i], of the number of words that start with p (a word counts as a prefix of itself).',
  'prep-strings-swap-adjacent-in-lr-string':
    'Given two equal-length strings start and target made of \'L\', \'R\' and \'X\', where one move replaces an occurrence of "XL" with "LX" or of "RX" with "XR", return true if some sequence of moves turns start into target, otherwise false.',
  'prep-strings-swap-even-odd':
    'Given an ASCII string s, swap the characters at indices 0 and 1, 2 and 3, and so on (each even index with the index after it), leave a final unpaired character in place, and return the resulting string.',
  'prep-strings-text-justification':
    "Given an array of ASCII words, each no longer than maxWidth, return the text as lines of exactly maxWidth characters: put as many words on each line as fit with at least one space between them, spread each line's spaces as evenly as possible with the extra spaces in the leftmost gaps, and left-justify the last line and any one-word line by padding spaces on the right.",
  'prep-strings-valid-number':
    'Given a string s, return true if it is a valid number — an optionally signed integer or decimal (such as "7", "7.", ".5" or "-3.25"), optionally followed by \'e\' or \'E\' and an optionally signed integer — and false otherwise; no spaces or other characters are allowed.',
  'prep-strings-word-break':
    'Given a string s and a list of dictionary words wordDict, return true if s can be split into a sequence of dictionary words (a word may be used more than once), otherwise false; the empty string needs no words and returns true.',
  'prep-strings-word-wrap':
    'Given an array of ASCII words and a width maxWidth, split the words, in order, into lines (words on a line joined by single spaces, each line at most maxWidth long) that minimize the sum of (maxWidth − line length)² over every line except the last, and return the lines; return [] for no words or null if any word is longer than maxWidth.',
  // hash-maps
  'frequency-counts-core':
    'Given an integer array a, return a map from each distinct value in a to the number of times it appears.',
  'prep-hash-maps-get-all-element-counts':
    'Given an integer array a, return a map from each distinct value in a to the number of times it appears.',
  'prep-hash-maps-find-k-closest-to-center':
    'Given a list of integer points and an integer k, return the k points closest to the origin (0, 0) by Euclidean distance, in any order.',
  'prep-hash-maps-find-kth-largest':
    'Given a non-empty integer array a and an integer k with 1 ≤ k ≤ length(a), return the k-th largest element of a, counting duplicates separately (the k-th value when a is sorted in descending order).',
  'prep-hash-maps-find-most-popular-cost-books':
    'Given a list of books, each with an id and a cost, where one cost occurs more often than every other cost, return the ids of all books with that cost, in any order; an empty list of books returns an empty list.',
  'prep-hash-maps-find-top-k-frequent-elements':
    'Given a non-empty integer array a and an integer k between 1 and its number of distinct values, return the k values that occur most often in a, in any order. The set of top k values is unique, with no tie at the cutoff.',
  'prep-hash-maps-find-top-k-tweet-words-in-last':
    'Given tweets that each carry one word and a timestamp, the current time now, a window length and k, return the k most frequent words among tweets with now − window ≤ timestamp ≤ now, ordered by count (highest first) with ties in alphabetical order — or every such word if there are fewer than k.',
  'prep-hash-maps-find-x-to-make-array-sum-to-k':
    'Given a non-empty array a of positive integers and a target with 1 ≤ target ≤ sum(a), return the smallest integer x with min(a) ≤ x ≤ max(a) such that replacing every element larger than x by x leaves an array sum of at least target.',
  'prep-hash-maps-find-year-with-most-population':
    'Given a non-empty list of people as [birth, death] year pairs, where each person counts as alive in every year from birth through death inclusive, return the earliest year in which the largest number of people were alive.',
  'prep-hash-maps-object-as-key':
    'Given a list of students, each an {ID, Name} record, and a list of grade rows {Student: {ID, Name}, Grade}, return a {Student, Grade} row for every entry in the students list that has a grade row with the same ID and the same Name, in the order of the students list. If several grade rows match a student, use the last one; a student listed twice gets a row each time; return an empty list if nothing matches.',
  'prep-hash-maps-remove-duplicate-contacts':
    "Given a list of contacts, each with a unique ID and a list of emails, where two contacts are the same person if they share an email directly or through a chain of shared emails, return one contact per person: for each group, in the order of its first contact, return the group's last contact in input order, unchanged.",
  'prep-hash-maps-sort-pairs':
    'Given a map of origin → destination pairs that together form a single chain (no branches or cycles), return the pairs as "origin-destination" strings in the order the chain is traveled, starting from the origin that is never a destination.',
  // linked-lists
  'reverse-linked-list':
    'Given the head of a singly linked list, reverse the list in place and return its new head (null when the list is empty).',
  'linked-list-cycle':
    'Given the head of a singly linked list, return true if following next pointers ever reaches the same node twice (the list has a cycle) and false if the walk ends at null. In the samples, loopAt is the 0-based index the tail links back to, or −1 when the tail ends in null.',
  'prep-linked-lists-add-two-numbers':
    'Given two non-empty linked lists l1 and l2 whose nodes hold the digits (0–9) of two non-negative integers in reverse order (ones digit first), return their sum as a linked list in the same reverse-digit format.',
  'prep-linked-lists-copy-list-with-random-pointer':
    "Given the head of a linked list whose nodes each have a next pointer and a random pointer (to any node of the list or null), return a deep copy: new nodes with the same values whose next and random pointers mirror the original's and never point into the original list. In the samples, random[i] is the 0-based index of node i's random target (∅ = null).",
  'prep-linked-lists-deep-copy-random-pointers':
    'Given the head of a linked list whose nodes each have a next pointer and a random pointer (to any node of the list or null), return a deep copy in which every node is new and every next and random pointer leads to the matching new node. In the samples, next and random are 0-based node indexes (null = no node).',
  'prep-linked-lists-delete-every-kth-node-in-dll':
    'Given the head of a doubly linked list and an integer k, delete every k-th node (positions k, 2k, 3k and so on, counted from the head in the original list), keep every surviving prev and next link consistent, and return the new head; the list is returned unchanged when k ≤ 0 or k exceeds its length.',
  'prep-linked-lists-delete-node':
    "Given only a reference to a node of a singly linked list that is not the tail (in the samples, the node at 0-based index target), delete it in place without access to the head; afterwards the list must read as before with exactly that node's value removed.",
  'prep-linked-lists-detect-loop':
    'Given the head of a singly linked list, return the node where its cycle begins (the first node that following next pointers reaches twice), or null if the list has no cycle. In the samples, loopAt is the 0-based index the tail links back to, or −1 when the tail ends in null.',
  'prep-linked-lists-find-intersection-of-two-lists':
    'Given the heads of two singly linked lists, return the node where they merge (the first node reachable from both heads), or null if they share no node. In the samples, list A is prefixA followed by shared and list B is prefixB followed by the same physical shared tail.',
  'prep-linked-lists-find-node':
    'Given the head of a singly linked list and a value val, return the first node whose value equals val (the node itself, so the list reads on from it), or null if no node matches.',
  'prep-linked-lists-flatten-doubly-linked-list':
    "Given a multilevel doubly linked list as a node table (nodes[i] = {val, next, child}, with indices and −1 for none; node 0 is the head), where any node may point to the head of a child list, flatten it in place into one doubly linked level in which every child list appears right after its parent and before the parent's original next node; set every child pointer to null and return the head.",
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list':
    'Given a node of a circular linked list whose values are sorted in non-descending order (the given node need not be the smallest; the input lists values starting from it) and a value insertVal, insert a new node holding insertVal so the circle stays sorted and return the given node; if the list is empty, return the new node linked to itself.',
  'prep-linked-lists-last-men-standing':
    "Given n ≥ 1 people standing in a circle, numbered 1 to n, and an integer k ≥ 1, start counting at person 1, remove the person counted k, and continue counting from the next person, repeating until one person remains; return that person's number.",
  'prep-linked-lists-merge-k-sorted-lists':
    'Given an array of k linked lists, each sorted in ascending order, merge all of their nodes into one ascending linked list and return its head (null when there are no nodes).',
  'prep-linked-lists-merge-two-sorted-lists':
    'Given the heads of two linked lists l1 and l2, each sorted in non-decreasing order, splice their nodes together into one sorted linked list and return its head.',
  'prep-linked-lists-print-from-end':
    'Given the head of a singly linked list, return its node values in reverse order, from the tail to the head, without modifying the list.',
  'prep-linked-lists-reverse-linked-list':
    'Given the head of a singly linked list, reverse the list in place and return its new head (the old tail).',
  'prep-linked-lists-reverse-nodes-in-k-group':
    'Given the head of a linked list and an integer k ≥ 1, reverse the nodes of each complete group of k consecutive nodes by relinking them (node values stay unchanged), leave a final group of fewer than k nodes in its original order, and return the new head.',
  'prep-linked-lists-sort-linked-list':
    'Given the head of a singly linked list, sort its nodes in ascending order and return the head of the sorted list.',
  // stacks-queues
  'validate-parentheses-core':
    "Given a string s made only of the characters '(', ')', '[', ']', '{' and '}', return true if every closing bracket closes the most recent unclosed opening bracket of the same type and no opening bracket is left unclosed; otherwise return false.",
  'prep-stacks-queues-validate-parentheses':
    "Given a string s made only of the characters '(', ')', '[', ']', '{' and '}', return true if every closing bracket closes the most recent unclosed opening bracket of the same type and no opening bracket is left unclosed; otherwise return false.",
  'prep-stacks-queues-basic-calculator':
    "Given a string s holding a valid expression of non-negative integers, '+', '-', parentheses and spaces, where '-' may also be unary (\"-2\", \"-(2 + 3)\"), return the value of the expression without using a built-in evaluator.",
  'prep-stacks-queues-buildings-with-an-ocean-view':
    'Given an array heights of positive building heights in a row, with the ocean to the right of the last building, return the 0-based indices, in increasing order, of the buildings whose every building to the right is strictly shorter.',
  'prep-stacks-queues-calculate-infix':
    'Given a string exp holding a valid infix expression of non-negative integers, the binary operators +, -, * and /, and optional spaces (no parentheses), return its value: * and / bind tighter than + and -, equal-precedence operators apply left to right, and / is integer division.',
  'prep-stacks-queues-calculate-postfix':
    'Given an array tokens that forms a valid postfix (Reverse Polish) expression, where each token is an integer (possibly negative) or one of the operators +, -, * and /, return the value of the expression, with division truncating toward zero.',
  'prep-stacks-queues-decode-string':
    'Given a valid encoded string s of lowercase letters, digits and square brackets, where k[text] stands for text repeated k times (k ≥ 1, groups may nest), return the decoded string.',
  'prep-stacks-queues-find-max-in-sliding-window':
    'Given an integer array nums and a window size k with 1 ≤ k ≤ nums.length, return the maximum of every contiguous window of k elements, in order from left to right.',
  'prep-stacks-queues-find-moving-average-in-sliding':
    'Given a window size k ≥ 1 and a stream of integers passed one at a time to next(val), return the result of every call: the average of the last k values seen, or of all values seen while fewer than k have arrived.',
  'prep-stacks-queues-implement-queue-with-max':
    'Given a sequence of enqueue(val), dequeue() and max() operations on an initially empty queue, return in order the value returned by every dequeue() and max() call, using 0 when the queue is empty.',
  'prep-stacks-queues-implement-stack-with-min':
    'Given a sequence of push(val), pop() and min() operations on an initially empty stack, return in order the value returned by every pop() and min() call, using 0 when the stack is empty.',
  'prep-stacks-queues-infix-to-postfix':
    'Given a string exp holding a valid infix expression of single-digit operands and the operators +, -, * and / (no parentheses; spaces may appear), return its postfix form without spaces, where * and / bind tighter than + and - and operators of equal precedence group left to right.',
  'prep-stacks-queues-prefix-to-postfix':
    'Given a string exp holding a valid prefix expression whose operands are single characters and whose operators are the binary +, -, * and / (spaces may appear and are ignored), return the same expression in postfix form without spaces.',
  'prep-stacks-queues-simplify-path':
    'Given an absolute Unix-style path, return its simplified canonical path: a single leading slash followed by the remaining directory names separated by single slashes, where empty parts and "." are ignored and each ".." removes the previous name (doing nothing at the root).',
  'prep-stacks-queues-trapping-rain-water':
    'Given an array height of non-negative integers, where each bar has width 1, return the total units of rain water trapped between the bars.',
  // trees
  'tree-traversals':
    'Given a binary tree (a level-order array with null for missing children) and an order name — "preorder", "inorder", "postorder" or "levelorder" — return the list of node values in that visiting order; an empty tree returns [].',
  trie: 'Given a list of lowercase words to insert into a trie and a query word, return true if the query was inserted as a complete word and false otherwise — a word that is only a prefix of an inserted word does not count.',
  'prep-trees-binary-search-tree-iterator':
    'Given the root of a binary search tree, implement BSTIterator with next(), which returns the next smallest value, and hasNext(), which reports whether any value remains; the tests call next() while hasNext() is true and return the values produced, in order.',
  'prep-trees-binary-tree-maximum-path-sum':
    'Given the root of a non-empty binary tree, return the maximum path sum, where a path is a sequence of nodes joined by parent–child edges that uses each node at most once, contains at least one node, and need not pass through the root.',
  'prep-trees-binary-tree-right-side-view':
    'Given the root of a binary tree, return the values of the nodes visible from its right side — the rightmost node at each depth — ordered from top to bottom (an empty tree gives []).',
  'prep-trees-binary-tree-traversal-iteratively':
    'Given the root of a binary tree, return its in-order traversal (left subtree, node, right subtree) as a list of values, computed without recursion; an empty tree returns [].',
  'prep-trees-binary-tree-vertical-order-traversal':
    'Given the root of a binary tree, return its node values grouped by vertical column (root at column 0, a left child one column left, a right child one column right), columns ordered left to right; within a column, values go top to bottom, and nodes sharing a row and column appear left to right. An empty tree returns [].',
  'prep-trees-binary-tree-zigzag-level-order-traversal':
    'Given the root of a binary tree, return its zigzag level order traversal: one row per level, with level 0 read left to right, level 1 right to left, and alternating after that; an empty tree returns [].',
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list':
    'Given the root of a binary search tree with distinct values, rearrange its nodes in place into a sorted circular doubly linked list (left points to the previous node, right to the next, and the largest and smallest nodes point to each other) and return the smallest node, or null for an empty tree.',
  'prep-trees-convert-binary-tree-to-doubly':
    "Given the root of a binary tree, return the head of a new non-circular doubly linked list that holds the tree's values in in-order sequence (left subtree, node, right subtree). Each list node's Prev and Next point to its neighbours, both ends are nil, and an empty tree returns null.",
  'prep-trees-convert-sorted-array-to-bst':
    "Given an integer array nums sorted in strictly increasing order, return the root of a height-balanced binary search tree that contains exactly the values of nums. In a height-balanced tree, every node's two subtrees differ in height by at most 1. Any such tree is accepted, and an empty array returns null.",
  'prep-trees-convert-sorted-linked-list-to-bst':
    "Given the head of a singly linked list whose values are sorted in strictly increasing order, return the root of a height-balanced binary search tree that contains exactly those values. In a height-balanced tree, every node's two subtrees differ in height by at most 1. Any such tree is accepted, and an empty list returns null.",
  'prep-trees-count-good-nodes-in-binary-tree':
    'Given the root of a non-empty binary tree, return the number of good nodes. A node is good if no node on the path from the root to it has a value greater than its own.',
  'prep-trees-find-distance-of-two-nodes':
    'Given the root of a binary tree with unique values and two nodes p and q in it, identified by their values, return the number of edges on the path between p and q.',
  'prep-trees-nary-tree-distance-of-two-nodes':
    'Given the root of an n-ary tree whose node labels are unique, and two nodes a and b in it identified by their labels, return the number of edges on the path between a and b.',
  'prep-trees-find-kth-largest-in-bst':
    'Given the root of a binary search tree with distinct values and an integer k with 1 ≤ k ≤ the number of nodes, return the kth largest value in the tree.',
  'prep-trees-find-leaves-of-binary-tree':
    'Given the root of a binary tree, repeatedly remove all of its current leaves until the tree is empty, and return the values removed in each round as a list of lists, first round first; values within a round may be in any order, and an empty tree returns [].',
  'prep-trees-nary-tree-lowest-common-ancestor':
    'Given the root of an N-ary tree and two nodes a and b that are both in it, return their lowest common ancestor: the deepest node that has both a and b as descendants, where a node counts as a descendant of itself.',
  'prep-trees-flip-tree':
    'Given the root of a binary tree, mirror it in place by swapping the left and right children of every node, and return its root.',
  'prep-trees-get-diameter':
    'Given the root of a binary tree, return its diameter: the number of edges on the longest path between any two nodes (0 for an empty or single-node tree).',
  'prep-trees-nary-tree-diameter':
    'Given the root of an N-ary tree, return its diameter: the number of edges on the longest path between any two nodes (0 for an empty or single-node tree).',
  'prep-trees-get-height':
    'Given the root of a binary tree, return its height: the number of nodes on the longest path from the root down to a leaf (0 for an empty tree).',
  'prep-trees-nary-tree-height':
    'Given the root of an N-ary tree, return its height: the number of nodes on the longest path from the root down to a leaf (0 for an empty tree).',
  'prep-trees-inorder-successor-in-bst':
    "Given the root of a binary search tree with distinct values and a node p in it, return the node with the smallest value greater than p.val (p's in-order successor), or null if p holds the largest value.",
  'prep-trees-is-balanced':
    'Given the root of a binary tree, return true if it is height-balanced (at every node, the heights of the left and right subtrees differ by at most 1) and false otherwise. An empty tree is balanced.',
  'prep-trees-is-bst':
    "Given the root of a binary tree, return true if it is a valid binary search tree (every node's value is strictly greater than all values in its left subtree and strictly less than all values in its right subtree) and false otherwise. An empty tree is valid.",
  'prep-trees-is-complete':
    "Given the root of a binary tree, return true if it is complete (every level except possibly the last is completely filled, and the last level's nodes are as far left as possible) and false otherwise. An empty tree is complete.",
  'prep-trees-is-subtree':
    'Given the roots of two binary trees, root and sub, return true if some node of root has a subtree (the node and all its descendants) identical to sub in shape and values, and false otherwise. An empty sub is contained in every tree.',
  'prep-trees-is-symmetric':
    'Given the root of a binary tree, return true if the tree is a mirror image of itself around its center (its left subtree mirrors its right subtree in shape and values) and false otherwise. An empty tree is symmetric.',
  'prep-trees-level-order':
    "Given the root of a binary tree, return its level-order traversal: a list of levels from top to bottom, each holding that level's node values from left to right. An empty tree has no levels (the reference returns null).",
  'prep-trees-nary-tree-level-order':
    "Given an n-ary tree as a list of nodes (node 0 is the root; each node has a value and an ordered list of child indices), return its level-order traversal: a list of levels from top to bottom, each holding that level's values from left to right. An empty tree has no levels (the reference returns null).",
  'prep-trees-longest-path-with-different-adjacent-characters':
    'Given a tree of n nodes rooted at node 0 (parent[i] is the parent of node i, and parent[0] = −1) and a string s of n lowercase English letters where s[i] labels node i, return the number of nodes on the longest path in which no two adjacent nodes have the same letter.',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree':
    'Given a binary tree as a level-order array tree (null marks a missing node) and two indices p and q of distinct nodes in that array, return the lowest common ancestor of those two nodes: the deepest node whose subtree contains both (a node is in its own subtree).',
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii':
    'Given two distinct nodes p and q of a binary tree whose nodes also carry parent pointers (the root is not passed in), return their lowest common ancestor: the deepest node that has both p and q in its subtree (a node is in its own subtree). The tests list the tree in level order and name p and q by their unique values.',
  'prep-trees-nary-tree-monarchy-succession':
    "Given lines where each line is a parent's name followed by their children's names in birth order (the first line starts with the monarch, and every other person is listed as a child exactly once), return the order of succession: the monarch, then each child's entire line of descent in birth order — a preorder walk of the family tree.",
  'prep-trees-nary-tree-traversal-iteratively':
    "Given the root of an n-ary tree (the tests list nodes as {val, children} with child indices, node 0 being the root), return its preorder traversal — each node's value before the values of its subtrees, children taken left to right — computed iteratively rather than recursively.",
  'prep-trees-path-sum-to-k':
    'Given the root of a binary tree and an integer k, return the number of downward paths whose node values sum to k. A path may start and end at any nodes, including a single node, but must run from parent to child.',
  'prep-trees-populate-next-pointers-to-right':
    "Given the root of a perfect binary tree (every internal node has two children and all leaves are on the same level), set each node's next pointer to the node immediately to its right on the same level, or to null for the last node of each level, and return the root.",
  'prep-trees-print-all-root-to-leaf-paths':
    'Given the root of a binary tree, return every root-to-leaf path as a list of node values, with the paths ordered by their leaves from left to right (a leaf is a node with no children; an empty tree has no paths).',
  'prep-trees-print-leaves':
    'Given the root of a binary tree, return the values of its leaves (nodes with no children) in left-to-right order; an empty tree has no leaves.',
  'prep-trees-print-side-view':
    'Given the root of a binary tree, return the values of the nodes you can see standing on its right side, ordered from top to bottom (the rightmost node of each level).',
  'prep-trees-print-vertical':
    'Given the root of a binary tree, return its node values grouped by vertical column, from the leftmost column to the rightmost. The root is in column 0, and a left or right child is one column to the left or right of its parent. Within a column, list values from top to bottom, and list values in the same row from left to right.',
  'prep-trees-recover-binary-search-tree':
    'Given the root of a binary search tree with distinct values in which the values of exactly two nodes were swapped by mistake, restore the tree in place so that it is a valid binary search tree again, without changing its structure.',
  'prep-trees-serialize-and-deserialize':
    'Given the root of a binary tree, encode the tree as a string and decode that string back into a tree. Return both the string and the rebuilt tree, which must have exactly the same shape and values as the original. The reference writes the tree in level order, with # for every missing child and commas between tokens; an empty tree becomes the empty string.',
  'prep-trees-serialize-and-deserialize-binary-tree':
    'Design a Codec for binary trees. serialize(root) turns a tree into a string, and deserialize(data) rebuilds a tree from such a string, so that deserialize(serialize(root)) has exactly the same shape and values as root. Any string format is allowed; the reference writes a preorder walk with "null" for every missing child.',
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another':
    "Given the root of a binary tree whose n nodes have the distinct values 1 to n, and two different values startValue and destValue, return the shortest route from the start node to the destination node. Write the route as a string of 'L' (move to the left child), 'R' (move to the right child) and 'U' (move to the parent).",
  'prep-trees-sum-of-nodes':
    'Given the root of a binary tree, return the sum of all its node values, or 0 if the tree is empty.',
  'prep-trees-vertical-order-traversal-of-a-binary-tree':
    'Given the root of a binary tree, return its vertical order traversal. The root is at row 0, column 0; a left child is at (row + 1, column − 1) and a right child at (row + 1, column + 1). List the columns from leftmost to rightmost. Within a column, order the values by row from top to bottom, and put the smaller value first when two nodes share the same row and column.',
  // tries
  'trie-methods-core':
    'Given a sequence of insert(word), search(word) and startsWith(prefix) calls on an initially empty trie of lowercase words, return the answers of the search and startsWith calls in order: search is true only if that exact word was inserted, startsWith is true if some inserted word begins with the prefix.',
  'prep-tries-implement-trie-methods':
    'Given a sequence of insert(word), search(word) and startsWith(prefix) calls on an initially empty trie of lowercase words, return the answers of the search and startsWith calls in order: search is true only if that exact word was inserted, startsWith is true if some inserted word begins with the prefix.',
  'prep-tries-find-distinct-palindromic-sub':
    'Given a string s of lowercase letters, return the number of distinct non-empty substrings of s that are palindromes; each different string counts once, however often it occurs.',
  'prep-tries-longest-repeated-substring':
    'Given a string str, return its longest substring that occurs at least twice (the two occurrences may overlap), or "" if no substring repeats; when several repeated substrings share the maximum length, any one of them is accepted.',
  // heaps
  'heap-operations':
    'Given a script of insert(value) and extract operations on an initially empty binary min-heap, return the values returned by the extract operations in order, where each extract removes and returns the current minimum; extract is only called on a non-empty heap.',
  // matrices
  'sorted-matrix-search-core':
    'Given an m × n matrix of distinct integers whose rows are sorted ascending left to right and whose columns are sorted ascending top to bottom, and an integer key, return the 0-based [row, column] of the cell holding key, or [-1, -1] if key is not in the matrix.',
  'prep-matrices-search-in-sorted-matrix':
    'Given an m × n matrix of distinct integers whose rows are sorted ascending left to right and whose columns are sorted ascending top to bottom, and an integer key, return the 0-based [row, column] of the cell holding key, or [-1, -1] if key is not in the matrix.',
  'prep-matrices-battleships-in-a-board':
    "Given an m × n board whose cells are 'X' (ship) or '.' (water), where every battleship is a straight 1 × k or k × 1 line of X cells and no two ships touch horizontally or vertically, return the number of battleships.",
  'prep-matrices-check-if-word-can-be-placed-in-crossword':
    "Given an m × n crossword board whose cells are ' ' (empty), '#' (blocked) or a lowercase letter, and a lowercase word, return true if the word can be written left-to-right, right-to-left, top-to-bottom or bottom-to-top so that no letter lands on '#', every letter lands on an empty cell or the same letter, and the cells directly before and after the word are '#' or off the board; otherwise return false.",
  'prep-matrices-diagonal-traverse':
    'Given an m × n matrix, return all of its elements in zigzag diagonal order: take the anti-diagonals i + j = 0, 1, 2 and onward in turn, reading even-numbered ones from bottom-left to top-right and odd-numbered ones from top-right to bottom-left.',
  'prep-matrices-fill-rows-and-columns-with-1s':
    'Given an m × n matrix of 0s and 1s, modify it in place so that every row and every column that contains a 1 in the original matrix becomes all 1s; the function returns nothing.',
  'prep-matrices-find-path-between-cells':
    'Given an m × n grid of 0s (open) and 1s (walls), a start cell (sx, sy) and a destination cell (dx, dy) given as (row, column), return any path of 4-adjacent open cells from the start to the destination as a list of [row, column] pairs including both ends, or null if no such path exists.',
  'prep-matrices-longest-increasing-path':
    'Given an m × n integer matrix mat, return the length of the longest path whose values strictly increase, where each step moves to the cell directly above, below, left or right (no diagonal moves, no wrap-around).',
  'prep-matrices-longest-increasing-path-in-a-matrix':
    'Given an m × n integer matrix, return the length of the longest strictly increasing path in it, where each step moves to an adjacent cell up, down, left or right (diagonal moves and wrapping around the border are not allowed).',
  'prep-matrices-longest-line-of-consecutive-one-in-matrix':
    'Given an m × n binary matrix mat, return the length of the longest line of consecutive 1s, where a line may run horizontally, vertically, diagonally or anti-diagonally; return 0 if the matrix has no 1.',
  'prep-matrices-max-region':
    'Given an m × n binary matrix mat, return the number of cells in its largest region of 1s, where two 1s are in the same region if they touch horizontally, vertically or diagonally; return 0 if there is no 1.',
  'prep-matrices-min-distance-of-meeting-point':
    'Given an m × n binary grid where each 1 marks a person’s home, return the minimum total Manhattan distance for all of them to walk to a single meeting cell, which may be any cell of the grid.',
  'prep-matrices-nearest-bikes':
    "Given a grid of row strings where 'Y' marks a worker, 'X' marks a bike and '.' is an empty cell (with at least one worker and one bike), return the smallest Manhattan distance |Δrow| + |Δcolumn| between any worker and any bike.",
  'prep-matrices-print-matrix-in-spiral-order':
    'Given an m × n integer matrix mat, return all of its elements in clockwise spiral order, starting at the top-left cell and heading right.',
  'prep-matrices-remove-all-ones-with-row-and-column-flips':
    'Given an m × n binary matrix grid, where one operation flips every bit in a chosen row or a chosen column, return true if some sequence of operations can make every cell 0, otherwise false.',
  'prep-matrices-rotate-matrix-by-90-degrees':
    'Given an n × n integer matrix mat, rotate it 90 degrees clockwise in place; the modified mat is the answer.',
  'prep-matrices-search-a-2d-matrix-ii':
    'Given an m × n integer matrix whose rows are sorted ascending left to right and whose columns are sorted ascending top to bottom, and an integer target, return true if target occurs in the matrix, otherwise false.',
  'prep-matrices-spiral-matrix':
    'Given an m × n integer matrix, return all of its elements in clockwise spiral order, starting at the top-left cell and heading right.',
  'prep-matrices-word-search-on-board':
    'Given an m × n grid of letters board and a string word, return true if word can be spelled along a path of horizontally or vertically adjacent cells that uses each cell at most once, otherwise false.',
  // database
  'department-salaries-core':
    'Given an Employee table (id, name, salary, departmentId) and a Department table (id, name), return (Department, Employee, Salary) for every employee whose salary is one of the three highest distinct salaries in their department, in any order.',
  'prep-database-department-top-three-salaries':
    'Given an Employee table (id, name, salary, departmentId) and a Department table (id, name), return (Department, Employee, Salary) for every employee whose salary is one of the three highest distinct salaries in their department, in any order.',
  'prep-database-customer-order-counts':
    'Given Customer(id, name) and Orders(id, customerId), return Customer and OrderCount for every customer, including customers with zero orders. Count orders, not joined rows with a missing order; row order does not matter.',
  'prep-database-customers-above-average-spend':
    'Given Customer(id, name) and Orders(id, customerId, amount), total each customer’s orders, including zero for a customer with none. Return Customer and Total for customers whose total is strictly above the average customer total; row order does not matter.',
  'prep-database-customers-without-orders':
    'Given Customer(id, name) and Orders(id, customerId), return the Customer name for every customer with no order. Keep distinct customer rows even if names repeat; row order does not matter.',
  'prep-database-duplicate-active-emails':
    'Given Users(id, email, isActive), return Email and Count for every non-empty email used by at least two active users. Compare email strings exactly, ignore inactive users and empty emails, and return rows in any order.',
  'prep-database-employee-department-roster':
    'Given Employee(id, name, departmentId) and Department(id, name), return Employee and Department for each employee with a matching department. Return no row for an unmatched employee or an empty department; row order does not matter.',
  'prep-database-latest-order-per-customer':
    'Given Orders(id, customerId, placedAt), return CustomerId, OrderId, and PlacedAt for each customer’s latest order. Dates are ISO YYYY-MM-DD strings; break same-day ties by larger order ID. Row order does not matter.',
  'prep-database-managers-with-two-reports':
    'Given Employee(id, name, managerId), return Manager and ReportCount for managers with at least two direct reports. A managerId of 0 means no manager. Count only direct reports, not the entire reporting tree; row order does not matter.',
  'prep-database-monthly-payment-totals':
    'Given Payments(id, month, status, amount), return Month, PaidTotal, and RefundedTotal for every month present. The month is YYYY-MM; status is paid, refunded, or pending. Pending payments contribute zero; row order does not matter.',
  'prep-database-reporting-hierarchy-depth':
    'Given an acyclic Employee(id, name, managerId) forest where managerId=0 marks a root, return Employee and Depth for every employee reachable from a root. A root has depth zero and a direct report has depth one; row order does not matter.',
  'prep-database-second-highest-distinct-salary':
    'Given Employee(id, salary), return one Salary row containing the second highest distinct salary. Return no rows when fewer than two distinct salaries exist.',
  // backtracking
  'n-queens':
    'Given an integer n, place n queens on an n×n board so that no two share a row, column or diagonal, and return the lexicographically smallest such placement as the 0-based queen column of each row together with true, or null and false when no placement exists (n = 2 or 3).',
  subsets:
    'Given an array nums of distinct integers, return all of its subsets (the power set, including the empty set) in any order.',
  'imp-26-subsets':
    'Given an array nums of distinct integers, return all of its subsets (the power set, including the empty set) in any order.',
  'imp-27-combinations':
    'Given integers n and k, return all combinations of k distinct numbers chosen from 1 to n, each combination once, in any order.',
  'imp-28-combination-of-subset-strings':
    'Given a string chars of distinct characters and an integer k, return every string of length k made from those characters, with repetition allowed, in any order.',
  'imp-29-combination-sum-ii':
    'Given an array candidates of positive integers (values may repeat) and a positive integer target, return every distinct combination of candidates that sums to target, using each array element at most once and listing each combination once, in any order.',
  'imp-30-decode-numbers':
    'Given a string of digits, return every way to decode it into lowercase letters with the keys "1"→a through "26"→z (each key is one or two digits and none starts with 0), in any order — an empty list when no decoding exists.',
  'imp-31-expression-add-operators':
    "Given a string num of digits and an integer target, return every expression made by putting '+', '-' or '*' (or nothing, which joins digits into one operand) between the digits that evaluates to target with the usual precedence; no operand may have a leading zero. Return them in any order.",
  'imp-32-generate-binary-strings':
    "Given an integer n, return all 2^n strings of length n that use only the characters '0' and '1', in any order.",
  'imp-33-strobogrammatic-number-ii':
    'Given an integer n ≥ 1, return every strobogrammatic number of length n (it reads the same after a 180° turn), as strings in any order. A number may start with 0 only when n = 1.',
  'imp-34-generate-parentheses':
    "Given an integer n, return every string of n '(' and n ')' characters that is a well-formed (balanced) parentheses sequence, in any order.",
  'imp-36-letter-combinations-of-a-phone-number':
    "Given a string digits made of the characters '2'–'9', return every letter string it could spell on a phone keypad (2 → abc, 3 → def, 4 → ghi, 5 → jkl, 6 → mno, 7 → pqrs, 8 → tuv, 9 → wxyz), in any order; if digits is empty, return an empty list.",
  'imp-37-maximum-length-of-a-concatenated-string-with-uni':
    'Given an array arr of lowercase strings, return the maximum length of a string formed by concatenating some of them (kept in their original order) whose characters are all distinct; return 0 if no string can be used.',
  'imp-38-nested-list-weight-sum':
    'Given a nested list whose elements are integers or further nested lists, return the sum of each integer multiplied by its depth, where integers in the outermost list have depth 1.',
  'imp-39-different-ways-to-add-parentheses':
    "Given a string expression made of non-negative integers and the operators '+', '-' and '*', return the value of the expression under every way of fully parenthesizing it (one value per grouping, duplicates included), in any order.",
  'imp-40-restore-ip-addresses':
    'Given a string digits made only of decimal digits, return every valid IPv4 address that can be formed by inserting exactly three dots into it without reordering or removing digits, in any order; a valid address is four integers 0–255 with no leading zeros (a lone 0 is fine).',
  'imp-41-permutations':
    'Given an array nums of distinct integers, return all of its permutations (every ordering of its elements, n! arrays), in any order.',
  'imp-42-cartesian-product-of-multiple-arrays':
    'Given lists, an array of string arrays, return every distinct tuple that takes exactly one element from each list, in list order. Return the tuples in any order; a tuple that can be built more than once, because a list repeats an element, appears only once.',
  'imp-43-permutations':
    'Given a string s of distinct lowercase letters, return all of its permutations, i.e. every string that uses each character of s exactly once (s! strings), in any order.',
  'imp-44-word-search':
    'Given an m × n grid of letters board and a string word, return true if word can be spelled by a path of horizontally or vertically adjacent cells that uses each cell at most once, and false otherwise.',
  'imp-45-word-search-ii':
    'Given an m × n grid of lowercase letters board and a list of distinct words, return, in any order, every word that can be spelled by a path of horizontally or vertically adjacent cells that uses each cell at most once.',
  // graphs
  'is-bipartite':
    'Given an undirected graph as adjacency lists adj (adj[v] lists the neighbors of node v, nodes 0..n−1), return true if its nodes can be split into two groups so that every edge joins nodes from different groups, otherwise false.',
  'imp-7-is-graph-bipartite':
    'Given an undirected graph as adjacency lists adj (adj[v] lists the neighbors of node v, nodes 0..n−1), return true if its nodes can be split into two groups so that every edge joins nodes from different groups, otherwise false.',
  'number-of-islands':
    "Given an R × C grid of '1' (land) and '0' (water) characters, return the number of islands: maximal groups of land cells connected horizontally or vertically.",
  'imp-24-number-of-islands':
    "Given an R × C grid of '1' (land) and '0' (water) characters, return the number of islands: maximal groups of land cells connected horizontally or vertically.",
  'topological-sort':
    "Given a directed acyclic graph as adjacency lists adj (nodes 0..n−1; an edge u → v means u must come before v), return an ordering of all n nodes in which every edge's source appears before its target; any valid order is accepted.",
  'imp-0-08-topological-sort-with-dfs':
    "Given a directed acyclic graph as adjacency lists adj (nodes 0..n−1; an edge u → v means u must come before v), return an ordering of all n nodes in which every edge's source appears before its target; any valid order is accepted.",
  'course-schedule':
    'Given numCourses courses and prerequisite pairs [course, pre] (pre must be taken before course; the examples list them as adjacency lists pre → course), return an order that takes every course after all of its prerequisites (any valid order is accepted), or null if a prerequisite cycle makes that impossible.',
  'imp-20-course-schedule':
    'Given numCourses courses and prerequisite pairs [course, pre] (pre must be taken before course; the examples list them as adjacency lists pre → course), return an order that takes every course after all of its prerequisites (any valid order is accepted), or null if a prerequisite cycle makes that impossible.',
  dijkstra:
    "Given an undirected graph with n nodes and weighted edges [u, v, w] (w ≥ 0), passed to the solution as adjacency lists of (next, weight) pairs, and a source node src, return dist where dist[i] is the length of the shortest path from src to node i (2⁶³ − 1 for unreachable nodes); an example's target only picks the route the animation traces.",
  'imp-6-find-shortest-path-with-dijkstra-s':
    "Given an undirected graph with n nodes and weighted edges [u, v, w] (w ≥ 0), passed to the solution as adjacency lists of (next, weight) pairs, and a source node src, return dist where dist[i] is the length of the shortest path from src to node i (2⁶³ − 1 for unreachable nodes); an example's target only picks the route the animation traces.",
  'union-find':
    'Given n nodes and undirected weighted edges [u, v, w], return the edges of a minimum spanning tree (a minimum spanning forest if the graph is disconnected) in the order Kruskal accepts them — by weight, equal weights in input order — together with their total weight.',
  'imp-0-01-bfs-shortest-reach':
    'Given n nodes numbered 1..n, undirected edges [u, v] and a start node, return the shortest distance from start to every other node in node order — each edge counts 6, −1 if unreachable — leaving start itself out (all −1 if start is not in 1..n). The examples show the graph as 0-indexed adjacency lists with a 0-indexed start; the judge passes n = len(adj), 1-indexed edge pairs and start + 1.',
  'imp-0-02-clone-graph':
    'Given node 0 of an undirected graph built from adjacency lists adj (node i has label i and neighbors adj[i] in that order), return a deep copy of every node reachable from it with the same labels and neighbor order, sharing no node with the original; return null when the graph is empty.',
  'imp-0-03-find-shortest-path-with-bfs':
    'Given an unweighted, undirected graph as adjacency lists adj and two nodes src and dst, return the nodes of a shortest path from src to dst in order (src first, dst last), or null if dst cannot be reached.',
  'imp-0-04-graph-traversal':
    'Given node 0 of an undirected graph built from adjacency lists adj, return the labels of all nodes reachable from it in visit order: graphTraversalDFS in recursive depth-first order and graphTraversalBFS in breadth-first order, each taking neighbors in list order.',
  'imp-0-05-has-path-from-source-to-destination':
    'Given a graph as adjacency lists adj and two nodes src and dst, return true if dst can be reached from src by following edges (always true when src equals dst), otherwise false.',
  'imp-0-06-print-all-paths-from-source-to-destination':
    'Given a directed graph as adjacency lists adj and two nodes src and dest, return every path from src to dest that visits no node twice, each as the list of its nodes, in any order ([[src]] when src equals dest).',
  'imp-0-07-shortest-distance-from-all-buildings':
    'Given an m × n grid where 0 is empty land, 1 is a building and 2 is an obstacle, return the smallest total number of 4-directional steps through empty land from one empty cell to every building, or −1 if no empty cell can reach all buildings.',
  'imp-1-subset-component':
    'Given an array d of n non-negative 64-bit integers, consider, for each of its 2ⁿ subsets, the graph on the 64 bit positions in which every chosen number connects all of its own set bits; return the sum of the connected-component counts of all these graphs.',
  'imp-2-alien-dictionary':
    'Given a list of words claimed to be sorted in an alien alphabet\'s lexicographic order, return a string of the distinct letters that appear in the words, ordered so that the list is sorted under that order (any valid order is accepted), or "" if no letter order sorts the list.',
  'imp-3-remove-invalid-parentheses':
    'Given a string s of parentheses and lowercase letters, return every distinct valid string that can be made by deleting the minimum number of parentheses from s, in any order.',
  'imp-4-floyd-city-of-blinding-lights':
    'Given n cities numbered 0 to n − 1, a list of one-way roads [u, v, w] with w ≥ 1, and a list of queries [x, y], return for each query the length of the shortest route from x to y, or −1 if y cannot be reached from x. A city is 0 away from itself, and when a pair has several roads the cheapest one counts.',
  'imp-5-swim-in-rising-water':
    'Given an n × n grid whose cells hold the distinct elevations 0 through n² − 1, return the least time t at which you can swim from the top-left cell to the bottom-right cell, moving only between 4-directionally adjacent cells whose elevations are at most t.',
  'imp-8-merging-communities':
    'Given n people numbered 1 to n, each starting in their own community, and q operations read as text — "M i j" merges the communities of i and j, "Q i" asks for the size of i\'s community — print the answer to each Q on its own line.',
  'imp-9-similar-string-groups':
    'Given a list of equal-length strings that are all anagrams of one another, return the number of groups they form. Two strings are directly linked when they are equal or swapping two letters in one gives the other, and a group is every string connected through a chain of such links.',
  'imp-10-word-ladder':
    'Given beginWord, endWord and a list of words of the same length, return the number of words in the shortest sequence from beginWord to endWord in which consecutive words differ in exactly one letter and every word after beginWord is in the list, or 0 if no such sequence exists.',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati':
    'Given an m × n grid where 0 is an empty cell and 1 is an obstacle, and an integer k, return the minimum number of up/down/left/right moves from the top-left cell to the bottom-right cell when you may eliminate at most k obstacles, or −1 if no such walk exists.',
  'imp-12-shortest-path-in-binary-matrix':
    'Given an n × n binary matrix grid, return the length of the shortest clear path from the top-left cell to the bottom-right cell, counted in cells, where a clear path uses only 0-cells and moves between cells that share an edge or a corner. Return −1 if no clear path exists.',
  'imp-13-robot-room-cleaner':
    'Given a robot that faces up on an open cell of a hidden room grid (1 = open, 0 = wall) and can be controlled only through move(), turnLeft(), turnRight() and clean(), clean every open cell reachable from its start. move() returns false and leaves the robot in place when a wall or the room edge is ahead. The function returns nothing; the judge prints the room with each cleaned cell set to 2.',
  'imp-14-the-earliest-moment-when-everyone-become-friends':
    'Given n people labeled 0 to n − 1 and logs where logs[i] = [timestamp, x, y] means x and y became friends at that time (friendship is mutual, and a friend of a friend counts as acquainted), return the earliest timestamp at which every person is acquainted with every other person, or −1 if that never happens.',
  'imp-15-find-all-possible-recipes-from-given-supplies':
    "Given n recipe names, where ingredients[i] lists everything recipes[i] needs, and a list of supplies available in unlimited amounts, return every recipe you can create, in any order. A recipe's ingredients may include other recipes, which become available once you have made them.",
  'imp-16-detonate-the-maximum-bombs':
    'Given bombs where bombs[i] = [xi, yi, ri] is a bomb centered at (xi, yi) with blast radius ri, return the maximum number of bombs you can detonate by setting off exactly one of them. Detonating a bomb also detonates every bomb whose center lies within its radius, and those bombs detonate others in turn.',
  'imp-17-maximal-network-rank':
    'Given n cities labeled 0 to n − 1 and roads where roads[i] = [ai, bi] is a two-way road between ai and bi, return the maximal network rank: over all pairs of different cities, the largest number of roads connected to either city, where a road joining the two cities is counted once.',
  'imp-18-number-of-good-paths':
    'Given a tree of n nodes with values vals[i] and its n − 1 undirected edges, return the number of distinct good paths: simple paths whose two endpoints hold the same value and that contain no node with a larger value. Each single node counts, and a path and its reverse count once.',
  'imp-19-maximum-score-of-a-node-sequence':
    'Given an undirected graph with node scores scores[i] and an edge list, return the maximum total score of a sequence of four distinct nodes in which every two consecutive nodes are joined by an edge, or −1 if no such sequence exists.',
  'imp-22-find-degree-of-vertex':
    "Given an undirected graph as adjacency lists adj (each edge appears in both endpoints' rows) and a vertex v, return the degree of v, the number of edges touching it. For a directed graph given as in- and out-adjacency lists, return in-degree + out-degree.",
  'imp-23-detect-cycle':
    "Given a directed graph as adjacency lists adj (adj[u] lists every v with an edge u → v), return true if it contains a directed cycle and false otherwise. The undirected version, where each edge is listed in both endpoints' rows, asks the same about an undirected cycle.",
  'imp-25-critical-connections-in-a-network':
    'Given n servers numbered 0 to n − 1 and a list of undirected connections that form a connected network, return every critical connection in any order. A connection is critical when removing it leaves some server unable to reach another.',
  // binary-search
  'binary-search':
    'Given an array of distinct integers sorted in ascending order and a target value, return the index of the target, or -1 if it is not in the array.',
  'binary-search-recursive':
    'Given an array of distinct integers sorted in ascending order and a target value, return the index of the target using a recursive search, or -1 if it is not in the array.',
  'imp-46-search-in-rotated-sorted-array':
    'Given an array of distinct integers that was sorted in ascending order and then rotated at an unknown pivot, and a target value, return the index of the target, or -1 if it is not in the array.',
  'imp-47-maximum-length-of-ribbon-cut':
    'Given an array ribbons of positive integer lengths and an integer k, return the maximum integer length L such that cutting the ribbons into pieces of length L (leftovers are discarded) yields at least k pieces, or 0 if no positive length does.',
  'imp-48-find-smallest-letter-greater-than-target':
    'Given a list of lowercase letters sorted in non-decreasing order and a target letter, return the smallest letter in the list that is strictly greater than the target; if there is no such letter, return the first letter of the list.',
  'imp-49-kth-largest-element-in-an-array':
    'Given an integer array nums and an integer k, return the kth largest element: the element at position k when the array is sorted in descending order, with duplicates counted separately.',
  'imp-50-find-right-interval':
    'Given an array intervals where intervals[i] = [start_i, end_i] and all starts are distinct, return an array whose i-th entry is the index j of the interval with the smallest start_j such that start_j ≥ end_i (j may equal i), or -1 if no such interval exists.',
  'imp-51-missing-number-in-arithmetic-progression':
    'Given an array a of n numbers that formed an arithmetic progression of n + 1 terms before one term, neither the first nor the last, was removed, return the removed term.',
  'imp-52-missing-number':
    'Given an array nums of n distinct numbers taken from the range 0 to n, return the only number in that range that is missing from the array.',
  'imp-53-find-first-and-last-position-of-element-in-sorte':
    'Given an array nums sorted in non-decreasing order and a target, return [first, last], the first and last index at which target appears, or [−1, −1] if it does not appear.',
  'imp-54-find-peak-element':
    'Given an integer array nums in which adjacent values differ, return the index of any peak: an element strictly greater than its neighbors, where positions outside the array count as −∞.',
  'imp-55-leftmost-column-with-at-least-a-one':
    'Given a binary matrix whose rows are each sorted in non-decreasing order (all 0s before 1s), read through BinaryMatrix.get(row, col) and dimensions(), return the index of the leftmost column that contains a 1, or −1 if the matrix has no 1.',
  'imp-56-squares-of-a-sorted-array':
    'Given an integer array nums sorted in non-decreasing order, return an array of the squares of its values, also sorted in non-decreasing order.',
  // dynamic-programming
  'climbing-stairs':
    'Given an integer n (the number of stairs), where each move climbs either 1 or 2 steps, return the number of distinct move sequences that reach the top.',
  'imp-58-climbing-stairs':
    'Given an integer n (the number of stairs), where each move climbs either 1 or 2 steps, return the number of distinct move sequences that reach the top.',
  'edit-distance':
    'Given two strings word1 and word2 of lowercase letters, return the minimum number of single-character insertions, deletions, and replacements needed to turn word1 into word2.',
  'imp-61-edit-distance':
    'Given two strings word1 and word2 of lowercase letters, return the minimum number of single-character insertions, deletions, and replacements needed to turn word1 into word2.',
  'imp-57-check-if-an-original-string-exists-given-two-enc':
    'A lowercase original string is encoded by splitting it into non-empty pieces and replacing any of those pieces with their lengths written in decimal. Given two encoded strings s1 and s2 (lowercase letters and digits 1–9), return true if some original string could be encoded as both, otherwise false.',
  'imp-59-coin-change':
    'Given an array coins of positive denominations, each usable any number of times, and an integer amount, return the fewest coins that add up to exactly amount, or −1 if no combination does (amount 0 needs 0 coins).',
  'imp-60-coin-change-ii':
    'Given an integer amount and an array coins of distinct positive denominations, each usable any number of times, return the number of distinct combinations of coins (order ignored) that add up to exactly amount; amount 0 has exactly one combination, the empty one.',
  'imp-62-filling-bookcase-shelves':
    'Given books[i] = [thicknessᵢ, heightᵢ] and an integer shelfWidth, place the books on shelves in their given order, each shelf holding books of total thickness at most shelfWidth and standing as tall as its tallest book; return the minimum possible total height of the bookcase.',
  'imp-63-0-1-knapsack':
    'Given arrays weights and values describing n items and an integer capacity, return the maximum total value of a subset of the items whose total weight is at most capacity, using each item at most once.',
  'imp-64-perfect-squares':
    'Given an integer n, return the least number of perfect squares (1, 4, 9, 16 and so on, each usable any number of times) that sum to n.',
  'imp-65-longest-common-subsequence':
    'Given two strings text1 and text2, return the length of their longest common subsequence: the longest sequence of characters that appears in both strings in the same relative order, not necessarily contiguously (0 if they share no character).',
  'imp-66-longest-increasing-subsequence':
    'Given an integer array nums, return the length of its longest strictly increasing subsequence — elements taken in their original order, not necessarily adjacent.',
  'imp-67-longest-palindromic-subsequence':
    'Given a string s, return the length of its longest palindromic subsequence: the longest sequence of its characters, kept in their original order but not necessarily adjacent, that reads the same forwards and backwards.',
  'imp-68-longest-string-chain':
    'Given an array of words, return the length of the longest word chain, in which each word is the previous word with exactly one letter inserted anywhere, the other letters keeping their order. A single word is a chain of length 1.',
  'imp-69-longest-valid-parentheses':
    "Given a string s made only of '(' and ')', return the length of its longest contiguous substring that is a well-formed parentheses string, or 0 if there is none.",
  'imp-70-maximal-rectangle':
    "Given a rows × cols binary matrix filled with the characters '0' and '1', return the area of the largest axis-aligned rectangle that contains only '1's.",
  'imp-71-maximal-square':
    "Given an m × n binary matrix filled with the characters '0' and '1', return the area of the largest square that contains only '1's.",
  'imp-72-maximum-and-sum-of-array':
    'Given an integer array nums and an integer numSlots with 2 · numSlots ≥ nums.length, place every number into one of the slots numbered 1 to numSlots so that no slot holds more than two numbers, and return the maximum possible sum of (number AND its slot number).',
  'imp-73-maximum-number-of-points-with-cost':
    'Given an m × n integer matrix points, pick exactly one cell in every row. You gain the values of the picked cells and lose |c1 − c2| for each pair of consecutive rows picked at columns c1 and c2. Return the maximum total you can reach.',
  'imp-74-minimum-path-sum':
    'Given an m × n grid of non-negative integers, return the minimum sum of the values along a path from the top-left cell to the bottom-right cell that moves only right or down.',
  'imp-75-minimum-deletions-to-make-string-balanced':
    "Given a string s made only of 'a' and 'b', return the minimum number of characters to delete so that no 'b' comes before an 'a' in what remains.",
  'imp-76-distinct-subsequences':
    'Given two strings s and t, return the number of distinct subsequences of s that equal t. Two subsequences are different when they use different index positions of s.',
  'imp-77-unique-paths':
    'Given the number of rows m and columns n of a grid, return how many distinct paths lead from the top-left cell to the bottom-right cell when every move goes one cell right or one cell down.',
  'imp-78-decode-ways':
    "Given a string s of digits, return the number of ways to split it into codes 1–26 and read each code as a letter (1 → A through 26 → Z); a code never starts with 0, so '06' is invalid, and the answer is 0 when s cannot be decoded.",
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-':
    'Given an integer array nums of length 2n, split it into two arrays of exactly n elements each and return the minimum possible absolute difference between their sums.',
  'imp-80-race-car':
    'A car starts at position 0 with speed +1; instruction A does position += speed then speed *= 2, and R leaves the position and sets speed to −1 if it was positive, else +1. Given target, return the length of the shortest instruction string that ends with the car at position target.',
  'imp-81-range-sum-query-2d-immutable':
    'Given an m × n integer matrix that never changes and a query (row1, col1, row2, col2) with row1 ≤ row2 and col1 ≤ col2, return the sum of the cells in the inclusive rectangle from (row1, col1) to (row2, col2); preprocessing should make each such query O(1).',
  'imp-82-regular-expression-matching':
    "Given a string s and a pattern p in which '.' matches any single character and '*' matches zero or more copies of the element just before it, return true if p matches the entire string s (not just a prefix), else false.",
  'imp-83-sentence-screen-fitting':
    'Given a sentence as a list of words and a screen of rows × cols, return how many times the whole sentence can be written on the screen. Words keep their order, a word is never split across lines, consecutive words on a line are separated by one space, and a new copy continues right after the previous one.',
  'imp-84-student-attendance-record-ii':
    "Given n, return how many attendance records of length n over the letters 'A' (absent), 'L' (late) and 'P' (present) are eligible for an award, meaning fewer than 2 'A' in total and never 3 or more consecutive 'L'. Return the count modulo 10⁹ + 7.",
  'imp-85-valid-palindrome-iii':
    'Given a string s and an integer k, return true if s is a k-palindrome, meaning it can become a palindrome by deleting at most k of its characters, and false otherwise.',
  // greedy
  'interval-scheduling':
    'Given a list of intervals [start, end] with start ≤ end, return a largest set of pairwise non-overlapping intervals (sharing an endpoint is allowed), sorted by end then start; if several largest sets exist, return the one whose (end, start) list is lexicographically smallest.',
  // sliding-window
  'minimum-window-substring-core':
    'Given strings s and t, return the shortest substring of s that contains every character of t, counting repeats (the leftmost one if several are equally short), or "" if no substring does.',
  'prep-sliding-window-minimum-window-substring':
    'Given strings s and t, return the shortest substring of s that contains every character of t, counting repeats (the leftmost one if several are equally short), or "" if no substring does.',
  // sorting
  'three-sum-core':
    'Given an integer array nums, return every distinct triplet [a, b, c] of values taken from three different positions with a + b + c = 0, in any order (an empty list when there is none).',
  'prep-sorting-3sum':
    'Given an integer array nums, return every distinct triplet [a, b, c] of values taken from three different positions with a + b + c = 0, in any order (an empty list when there is none).',
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations':
    'Given two arrays nums1 and nums2 of dice values 1–6, where one operation changes any single value in either array to any value from 1 to 6, return the minimum number of operations that makes the two sums equal, or -1 if that is impossible.',
  'prep-sorting-max-chunks-to-make-sorted-ii':
    'Given an integer array arr, split it into the largest number of contiguous chunks such that sorting each chunk on its own and concatenating the chunks gives arr in sorted order; return that number of chunks.',
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique':
    'Given a string s of lowercase English letters, return the minimum number of characters to delete so that no two different letters remaining in s occur the same number of times.',
  'prep-sorting-sort-integers-by-the-power-value':
    'Given integers 1 ≤ lo ≤ hi ≤ 1000 and 1 ≤ k ≤ hi − lo + 1, where the power of x is the number of steps to reach 1 by replacing x with x / 2 when x is even and with 3x + 1 when x is odd, sort the integers in [lo, hi] by power ascending (ties by the smaller value) and return the k-th one (1-based).',
  'prep-sorting-the-number-of-weak-characters-in-the-game':
    'Given an array properties where properties[i] = [attack, defense] describes a game character, return the number of weak characters — characters for which some other character has both strictly greater attack and strictly greater defense.',
  'prep-sorting-top-k-frequent-elements':
    'Given a non-empty integer array nums and an integer k between 1 and the number of distinct values in nums, return the k values that occur most often in nums, in any order; the answer is guaranteed to be unique.',
  // intervals
  'merge-intervals-core':
    'Given an array of closed intervals [start, end] in any order, merge every group of overlapping intervals (intervals that merely touch, like [1,4] and [4,5], overlap) and return the resulting disjoint intervals sorted by start.',
  'prep-intervals-merge-intervals':
    'Given an array of closed intervals [start, end] in any order, merge every group of overlapping intervals (intervals that merely touch, like [1,4] and [4,5], overlap) and return the resulting disjoint intervals sorted by start.',
  'prep-intervals-count-intervals-range':
    'Given a list of inclusive integer intervals [start, end] in any order, return the number of distinct integers covered by at least one interval.',
  'prep-intervals-distance-of-nearest-stores':
    'Given a non-empty list of store points and a list of customer points (x, y), return an array whose i-th entry is the squared Euclidean distance from customer i to its nearest store.',
  'prep-intervals-draw-skyline':
    "Given buildings as [left, right, height] triples (left < right, height > 0), return the skyline's key points [x, height] in increasing x: each point is where the outline's height changes, consecutive points have different heights, and the last one drops to 0.",
  'prep-intervals-insert-interval':
    'Given a list of closed intervals sorted by start and pairwise non-overlapping, and a new interval x, insert x and merge it with every interval it overlaps (touching endpoints count), returning the list still sorted and non-overlapping.',
  'prep-intervals-is-overlapped':
    'Given two axis-aligned rectangles with positive width and height, A with bottom-left corner p1 and top-right corner p2 and B with bottom-left corner q1 and top-right corner q2, return true if they share a region of positive area and false otherwise; rectangles that only touch along an edge or at a corner do not overlap.',
  'prep-intervals-is-square':
    'Given an array points of exactly four points with integer coordinates, listed in any order, return true if they are the four corners of a square with positive side length (the square may be rotated) and false otherwise.',
  'prep-intervals-meeting-rooms-ii':
    'Given an array intervals of meetings [start, end] (start < end) in any order, where a meeting occupies its room during [start, end) so a room freed at time t can host a meeting starting at t, return the minimum number of rooms needed to hold all the meetings.',
  'prep-intervals-schedule-meetings':
    'Given an array intervals of meetings {start, end} (start < end) in any order, return true if one person can attend all of them, meaning no two meetings overlap (a meeting may start exactly when another ends), and false otherwise.',
  'prep-intervals-weighted-job-scheduler':
    'Given an array jobs of {start, end, profit} (start < end) in any order, return the maximum total profit of a set of jobs no two of which overlap in time, where a job may start exactly when another ends.',
  // prefix-sum
  'subarray-sum-k-core':
    'Given an integer array nums and an integer k, return the number of non-empty contiguous subarrays whose elements sum to exactly k.',
  'prep-prefix-sum-subarray-sum-equals-k':
    'Given an integer array nums and an integer k, return the number of non-empty contiguous subarrays whose elements sum to exactly k.',
  'prep-prefix-sum-array-manipulation':
    'Given n (an array of n zeros, indexed 1..n) and m queries [a, b, k] that each add k to every position from a to b inclusive, return the largest value in the array after all queries are applied.',
  'prep-prefix-sum-continuous-subarray-sum':
    'Given an integer array nums and an integer k ≥ 1, return true if some contiguous subarray of length at least 2 has a sum that is a multiple of k (0 counts as a multiple), and false otherwise.',
  // math
  'powx-n-core':
    'Given a real number x and an integer n (−2³¹ ≤ n ≤ 2³¹−1, possibly negative), return x raised to the power n.',
  'prep-math-powx-n':
    'Given a real number x and an integer n (−2³¹ ≤ n ≤ 2³¹−1, possibly negative), return x raised to the power n.',
  'prep-math-add-binary':
    "Given two binary strings a and b (only '0' and '1', no leading zeros except \"0\" itself), return their sum as a binary string.",
  'prep-math-add-two-big-string-numbers':
    'Given two non-negative integers a and b as decimal digit strings (no leading zeros except "0" itself), return their sum as a decimal string without converting the whole strings to built-in integers.',
  'prep-math-base-26-encoding':
    'Given a positive integer n, return its Excel column title (1 → "A", 26 → "Z", 27 → "AA", 28 → "AB").',
  'prep-math-basic-calculator-ii':
    "Given a string s holding a valid expression of non-negative integers, '+', '-', '*', '/' and spaces (no parentheses), return its value; integer division truncates toward zero.",
  'prep-math-cinema-seat-allocation':
    'A cinema has n rows of ten seats numbered 1–10, with aisles after seats 3 and 7. Given n and the reserved seats as [row, seat] pairs, return the maximum number of four-person families that can be seated in four free adjacent seats of one row, where an aisle may only split a family two and two (so the usable blocks are 2–5, 4–7 and 6–9).',
  'prep-math-convert-decimal-to-base-n':
    'Given an integer n and a base between 2 and 16, return n written in that base using the digits 0–9 and A–F, with a leading \'-\' when n is negative and "0" when n is 0.',
  'prep-math-convert-integer-to-roman-numeral':
    'Given an integer num between 1 and 3999, return its standard Roman numeral (symbols I, V, X, L, C, D, M, with the subtractive forms IV, IX, XL, XC, CD and CM).',
  'prep-math-convert-string-to-integer':
    "Given a string s, return the 32-bit signed integer it begins with: skip leading spaces, read at most one '+' or '-', read digits up to the first non-digit, and clamp the value to [−2³¹, 2³¹ − 1]; return 0 if no digit is read.",
  'prep-math-count-set-bits-in-number':
    "Given an integer n, return the number of 1 bits in its binary representation; a negative n is counted in its 64-bit two's-complement form (so -1 has 64).",
  'prep-math-factorial-number':
    'Given an integer n ≤ 20, return n!, the product of the integers 1 through n (with 0! = 1), or 0 when n is negative.',
  'prep-math-fibonacci-number':
    'Given an integer n with 0 ≤ n ≤ 92, return the Fibonacci number F(n), where F(0) = 0, F(1) = 1 and F(n) = F(n−1) + F(n−2).',
  'prep-math-find-missing-number':
    'Given an array nums of n distinct integers taken from the range 0..n, return the one number in that range that does not appear in nums.',
  'prep-math-find-single-number':
    'Given a non-empty integer array nums in which every value appears exactly twice except for one value that appears once, return that single value.',
  'prep-math-fizzbuzz':
    'Given a positive integer n, return a list of n strings whose i-th entry (for i = 1..n) is "FizzBuzz" if i is divisible by both 3 and 5, "Fizz" if it is divisible only by 3, "Buzz" if it is divisible only by 5, and otherwise i written in decimal.',
  'prep-math-hamming-distance':
    'Given two non-negative integers x and y, return their Hamming distance: the number of bit positions at which the binary representations of x and y differ.',
  'prep-math-integer-to-english-words':
    'Given a non-negative integer num (at most 2³¹ − 1), return its English words representation with capitalized words separated by single spaces, for example 1234567 → "One Million Two Hundred Thirty Four Thousand Five Hundred Sixty Seven" and 0 → "Zero".',
  'prep-math-is-binary':
    'Given an integer n, return true if n is a power of two (n = 2^k for some integer k ≥ 0), and false otherwise; 0 and negative numbers are never powers of two.',
  'prep-math-is-odd-number':
    'Given an integer n, which may be negative, return true if n is odd and false if it is even.',
  'prep-math-is-palindromic-number':
    'Given an integer n, return true if its decimal digits read the same forwards and backwards (for example 121 or 1221), and false otherwise; negative numbers are never palindromes.',
  'prep-math-is-strobogrammatic-number':
    'Given a string s of digits, return true if s reads the same after a 180° rotation (0, 1 and 8 rotate to themselves, 6 and 9 rotate into each other, and 2, 3, 4, 5, 7 cannot be rotated), otherwise false.',
  'prep-math-k-closest-points-to-origin':
    'Given an array of points [x, y] and an integer k (1 ≤ k ≤ n), return the k points closest to the origin (0, 0) by Euclidean distance, in any order; the input guarantees that this set is unique.',
  'prep-math-log-two':
    'Given an integer n, return floor(log₂ n), the number of times n can be halved (rounding down) before it reaches 1, or −1 if n ≤ 0.',
  'prep-math-maximum-number-of-visible-points':
    'Given integer points, an integer angle (0 ≤ angle < 360) and your location, return the maximum number of points you can see at once through a field of view angle degrees wide that you may turn to face any direction; points on its edges count, and points at your location are always visible.',
  'prep-math-maximum-split-of-positive-even-integers':
    'Given an integer finalSum in [0, 10¹⁰], split it into the largest possible number of distinct positive even integers that add up to finalSum and return them in any order, or return an empty list if no such split exists.',
  'prep-math-maximum-swap':
    'Given an integer num in [0, 10⁸], return the largest number you can get by swapping two of its digits at most once.',
  'prep-math-minimum-cost-to-set-cooking-time':
    'Given startAt in [0, 9], moveCost and pushCost in [0, 10⁵], and targetSeconds in [0, 6039], return the minimum cost to set a microwave to targetSeconds. Up to four typed digits are read as mm:ss (minutes and seconds each 0–99).',
  'prep-math-minimum-moves-to-equal-array-elements':
    'Given a nonempty integer array nums of at most 10⁵ values in [−10⁹, 10⁹], return the minimum number of moves needed to make all elements equal, where one move adds 1 to n − 1 of the elements.',
  'prep-math-multiply-string-numbers':
    'Given two non-negative integers num1 and num2 as decimal strings (no leading zeros except "0" itself), return their product as a decimal string without converting the whole inputs to built-in integers.',
  'prep-math-multiply-strings':
    'Given two non-negative integers num1 and num2 as decimal strings (no leading zeros except "0" itself), return their product as a decimal string without converting the whole inputs to built-in integers.',
  'prep-math-next-greater-element-iii':
    'Given a positive integer n (1 ≤ n ≤ 2³¹ − 1), return the smallest integer greater than n that uses exactly the same digits, or −1 if no such integer exists or it does not fit in a signed 32-bit integer.',
  'prep-math-power-two':
    'Given an integer n, return true if n is a power of two (n = 2^k for some integer k ≥ 0), and false otherwise.',
  'prep-math-power-x-of-y':
    'Given a signed 64-bit base and integer exp ≤ 100, return base raised to the power exp: 1 when exp is 0 (0^0 included) and 0 when exp is negative. For nonnegative exp, the result is guaranteed to fit in a signed 64-bit integer.',
  'prep-math-prime-number':
    'Given an integer n, return true if n is a prime number (an integer greater than 1 whose only positive divisors are 1 and itself), and false otherwise.',
  'prep-math-random-number':
    'Given integers minVal and maxVal in [−10⁹, 10⁹] (in either order) and a signed 64-bit seed, return an integer chosen uniformly at random from their inclusive range using a generator seeded with seed, so the same inputs always give the same result.',
  'prep-math-random-number-not-in-array':
    'Given maxVal in [0, 10⁹], an integer array blocked and a signed 64-bit seed, return an integer chosen uniformly at random from [0, maxVal] that is not in blocked. Repeated values and values outside that range block nothing. The same inputs always give the same result; return −1 if every value is blocked.',
  'prep-math-reverse-number':
    'Given a signed 64-bit integer n, reverse its decimal digits while keeping its sign. Leading zeros of the reversal disappear (1200 → 21 and −507 → −705). Return 0 if the reversed value does not fit in a signed 64-bit integer.',
  'prep-math-square-root':
    'Given a non-negative integer x, return its integer square root: the largest integer r with r² ≤ x (√x rounded down), without using a built-in square-root or power function.',
  'prep-math-sum-of-digits':
    'Given an integer n, return the sum of its decimal digits, ignoring the sign (for example 12345 → 15 and −908 → 9 + 0 + 8 = 17).',
  // streams-io
  'file-line-iterator-core':
    'Given the path of a text file, build an iterator over its lines: hasNext() reports whether another line remains (asking twice must not skip one) and next() returns that line without its newline. Draining it returns every line in file order.',
  'prep-streams-io-file-line-iterator':
    'Given the path of a text file, build an iterator over its lines: hasNext() reports whether another line remains (asking twice must not skip one) and next() returns that line without its newline. Draining it returns every line in file order.',
  'prep-streams-io-add-spaces-around-parentheses-in':
    "Given a string s, return it with every '(' and ')' set apart from its neighbours by exactly one ordinary space, every run of ordinary spaces reduced to one, and no ordinary space at either end; preserve other whitespace characters unchanged.",
  'prep-streams-io-binary-tree-in-order-iterator':
    "Given the root of a binary tree, build an iterator whose next() returns the tree's values in in-order (left subtree, node, right subtree), one per call, and whose hasNext() reports whether any value remains.",
  'prep-streams-io-check-palindrome-in-stream':
    'Given a stream of ASCII characters delivered one at a time through letter(c), return whether the complete stream reads the same forwards and backwards, comparing characters exactly.',
  'prep-streams-io-clean-directories-recursively':
    'Given the path of a root directory, delete every directory in its tree, the root included, that is empty or becomes empty once its empty subdirectories are deleted; files are never deleted, and the answer is the tree left on disk.',
  'prep-streams-io-count-words-in-file':
    'Given the path of a text file, return the number of words in it, where a word is a maximal run of non-whitespace characters.',
  'prep-streams-io-find-files-size-larger-than-5m':
    'Given the path of a root directory, walk its tree and return the sorted paths of every regular file strictly larger than 5 MiB (5 × 1024 × 1024 = 5,242,880 bytes); directories and symbolic links are never counted. Examples model the filesystem as path/size/isDir entries for visualization; the solution receives the root path.',
  'prep-streams-io-find-kth-largest-in-stream':
    'Given an integer k ≥ 1 and an initial list of integers nums, build a stream object whose add(val) appends val and returns the kth largest value seen so far (duplicates count separately); at least k values are guaranteed to have been seen whenever add returns.',
  'prep-streams-io-find-median-in-stream':
    'Given a stream of integers that arrive one at a time, return after each arrival the median of all values seen so far: the middle value when the count is odd, the mean of the two middle values when it is even.',
  'prep-streams-io-merge-k-sorted-streams-in-one':
    'Given k streams (lists) of integers, each sorted in ascending order and possibly empty, return a single ascending list containing every value from all the streams, duplicates included.',
  'prep-streams-io-rate-limiter-iterator':
    'Given a list of values, a positive refill rate r (tokens per second) and a burst capacity b ≥ 1, implement an iterator: hasNext() reports whether values remain, and next() returns the next value in order, first waiting as long as needed so that a token bucket is never overdrawn. The bucket starts full with b tokens, gains r tokens per elapsed second up to b, and each returned value spends one token.',
  'prep-streams-io-reverse-content-of-file-in-place':
    'Given the path of a file, reverse the order of its bytes and write the result back to that same file (a file holding "hello" ends up holding "olleh"); an empty file stays empty.',
  // design
  'lru-cache-core':
    "Given a positive capacity and a sequence of get(key) and put(key, value) calls on an LRU cache, return the result of every get call: the key's current value, or -1 if it is not cached. A get hit or any put makes that key the most recently used, and putting a new key into a full cache first evicts the least recently used key.",
  'prep-design-lru-cache':
    "Given a positive capacity and a sequence of get(key) and put(key, value) calls on an LRU cache, return the result of every get call: the key's current value, or -1 if it is not cached. A get hit or any put makes that key the most recently used, and putting a new key into a full cache first evicts the least recently used key.",
  'prep-design-amount-of-new-area-painted-each-day':
    "Given paint, where paint[i] = [start_i, end_i) is the half-open stretch painted on day i, return an array whose i-th value is how much of day i's stretch had not been painted on any earlier day.",
  'prep-design-design-in-memory-file-system':
    "Design a FileSystem over absolute paths with ls(path), which returns [name] for a file path or the directory's entry names in lexicographic order, mkdir(path), which creates the directory and any missing parents, addContentToFile(filePath, content), which creates the file or appends to it, and readContentFromFile(filePath), which returns its content. Given a sequence of calls, return the results of the ls and read calls in order.",
  'prep-design-design-parking-system':
    'Given the numbers of big, medium and small parking spaces and a sequence of addCar(carType) calls (1 = big, 2 = medium, 3 = small), return for each call whether that car can park, that is, whether a space of its own size is still free; parking uses up that space.',
  'prep-design-design-tic-tac-toe':
    "Given n and a sequence of valid moves (row, col, player) on an n × n Tic-Tac-Toe board, where player is 1 or 2 and each move takes an empty cell, return for each move the player's number if that move completes a full row, column or diagonal of that player's marks, and 0 otherwise.",
  'prep-design-detect-squares':
    'Given a sequence of add(point) and count(point) calls on 2D integer points, where repeated additions count as separate points, return for each count call the number of ways to choose three added points that form an axis-aligned square of positive area together with the query point.',
  'prep-design-dictionary-and-spell':
    'Given an initial list of lowercase words and a sequence of addWord(word), search(word) and suggest(prefix, limit) calls, return in order the result of every search (whether that exact word has been added) and every suggest (the lexicographically smallest limit added words that start with prefix, in lexicographic order, or all of them if there are fewer).',
  'prep-design-dot-product-of-two-sparse-vectors':
    'Given two integer arrays nums1 and nums2 of the same length, build a SparseVector from each that stores the vector compactly, and return the dot product of the two vectors, the sum of nums1[i] · nums2[i] over all i.',
  'prep-design-exclusive-time-of-functions':
    "Given n functions and a time-ordered list of logs 'id:start:t' and 'id:end:t' from a single-threaded CPU, where a start begins at the start of tick t and an end finishes at the end of tick t, return an array whose i-th value is the exclusive time of function i: the ticks it spent running, not counting the ticks of the calls it made.",
  'prep-design-design-an-expression-tree-with-evaluate-function':
    "Given a valid postfix expression as a list of tokens (non-negative integers and the operators +, -, *, /), build the corresponding binary expression tree and return the integer its root's evaluate() returns, where / truncates toward zero.",
  'prep-design-find-median-from-data-stream':
    "Given a stream of integers nums, implement MedianFinder with addNum(num) and findMedian(); call findMedian after each addNum and return the list of medians, where an even count's median is the mean of its two middle values.",
  'prep-design-find-servers-that-handled-most-number-of-requests':
    'Given k servers numbered 0 to k-1 and requests with strictly increasing arrival times, where request i keeps its server busy from arrival[i] until arrival[i] + load[i] (the server is free again at that moment), send request i to the first free server at or after i mod k (wrapping around), or drop it if every server is busy; return the ids of all servers that handled the most requests, in any order.',
  'prep-design-guess-the-word':
    'Given a list of distinct six-letter words that contains a hidden secret, and a master whose guess(word) returns how many positions word shares with the secret, call guess at most 10 times so that one call guesses the secret. No strategy that guesses from the list can always do this (26 words that differ in every position may need 26 guesses), so the list is chosen so that a careful strategy finds the secret within 10 guesses.',
  'prep-design-insert-delete-getrandom-o1':
    "Given a sequence of operations on a RandomizedSet, where insert(val) and remove(val) return whether the set changed and getRandom() returns a uniformly random current element, return each call's result, with every operation running in O(1) average time.",
  'prep-design-load-balancer':
    'Given an initial list of unique server names and a sequence of next/add/remove calls, implement a round-robin load balancer that walks the list with a cursor: nextServer() returns the server at the cursor and advances the cursor cyclically (nothing for an empty pool), addServer(name) appends a name that is not already in the list, and removeServer(name) deletes it without making any other server skip a turn. Return the servers handed out by the nextServer calls.',
  'prep-design-log-analyzer':
    "Given log lines fed one at a time to ingest(line), return report(): a map holding TOTAL, the number of lines ingested, plus the number of lines at each level seen. A line's level is its first whitespace-separated token, upper-cased, with one trailing colon removed; blank lines have no level.",
  'prep-design-logger-rate-limiter':
    'Given shouldPrintMessage(timestamp, message) calls in non-decreasing timestamp order, return for each call whether the message prints. It prints unless the same message last printed at a time t with timestamp < t + 10, and only printed calls update that time.',
  'prep-design-meeting-rooms-iii':
    'Given n rooms numbered 0 to n−1 and meetings [start, end) with distinct start times, book the meetings in start order. Each goes to the lowest-numbered free room; if none is free, it is delayed, keeping its duration, into the room that frees first (lowest number on ties). Return the room that held the most meetings, lowest number on ties.',
  'prep-design-my-calendar-i':
    'Given a sequence of book(start, end) calls for half-open intervals [start, end), return for each call whether the interval can be added without overlapping any previously accepted booking (touching endpoints is allowed); accepted bookings are kept.',
  'prep-design-phone-directory':
    'Design a phone directory with three calls: addContact(number, name) stores a contact under a digit-string number not previously added; lookup(number) returns its name, or nothing; suggest(prefix) returns the names of all contacts whose number starts with prefix, in the order they were added. Return the results of the lookup and suggest calls.',
  'prep-design-random-pick-index':
    'Given an integer array nums that may contain duplicates, answer repeated pick(target) calls: return an index i with nums[i] == target, chosen uniformly at random among all such indices. The target always occurs in nums.',
  'prep-design-random-pick-with-weight':
    'Given an array w of positive integers, implement pickIndex(), which returns a random index i in [0, w.length) with probability w[i] / sum(w).',
  'prep-design-range-module':
    'Implement RangeModule: addRange(left, right) starts tracking every real number in [left, right), queryRange(left, right) returns whether every number in [left, right) is currently tracked, and removeRange(left, right) stops tracking [left, right).',
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times':
    'Given read4(buf4), which reads up to 4 characters from a file into buf4 and returns how many it read (0 at the end of the file), implement read(buf, n) that copies up to n characters into buf and returns how many it copied; read may be called multiple times on the same file.',
  'prep-design-rle-iterator':
    'Given a run-length encoded array encoding, where encoding[2i] says how many times encoding[2i+1] repeats, implement next(n): consume the next n elements of the decoded sequence and return the last one consumed, or -1 if fewer than n elements remain (the sequence is then exhausted).',
  'prep-design-sequentially-ordinal-rank-tracker':
    'Implement SORTracker: add(name, score) records a scenic location, and get() returns the name of the i-th best location added so far, where i counts the get calls including this one; higher scores rank first and equal scores rank by the lexicographically smaller name.',
  'prep-design-snapshot-array':
    'Implement SnapshotArray(length), an array of length zeros with set(index, val), snap() — which takes a snapshot and returns its id (the number of earlier snap calls) — and get(index, snapId), which returns the value index held when snapshot snapId was taken.',
  'prep-design-stock-price-fluctuation':
    'Given a stream of update(timestamp, price) records in which a repeated timestamp corrects its earlier price, implement current() — the price at the latest timestamp — and maximum() and minimum() — the highest and lowest current prices over all timestamps.',
  'prep-design-tiny-url':
    'Design a URL shortener built on a host: encode(longUrl) returns a short link host/<code> — the same link again if longUrl was already encoded — and decode(shortUrl) returns the original URL for a link that encode issued (nothing otherwise).',
  'prep-design-version-control-snapshot':
    'Implement VersionControl over a key-value map whose version 0 is empty: set(key, value) creates the next version (the latest map with key set to value), get(key, version) returns (value, true) if key has a value in that version and (0, false) if it does not or the version does not exist, and currentVersion() returns the latest version number.',
};

/** Last-resort ask when a problem carries no usable summary. */
const SHAPE_GIST: Readonly<Record<ShapeKey, string>> = {
  backtracking: 'Explore every choice; undo the ones that fail and keep what works.',
  graph: 'Walk the network node by node to answer a reachability or distance question.',
  binarySearch: 'Halve a sorted range each step to zero in on the answer.',
  dp: 'Split it into overlapping subproblems and build the answer up from small cases.',
  grid: 'Sweep the grid cell by cell, tracking what each position depends on.',
  tree: 'Recurse down the tree, combining answers from the children.',
  array: 'Scan the sequence, keeping just enough state to solve it in one pass.',
  heap: 'Keep the best candidate on top so each step pulls the min or max in log time.',
  linkedList: 'Re-thread the pointers as you walk the list once.',
  generic: 'Read the setup, then spot the pattern that cracks it.',
};

const MAX_GIST = 120;

function normalizedId(id: string | undefined): string | undefined {
  const trimmed = id?.trim().toLowerCase();
  return trimmed || undefined;
}

function firstSentence(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^.*?[.!?](\s|$)/);
  return (match ? match[0] : trimmed).trim().replace(/[.!?]+$/, '');
}

/** Reads like a problem statement, not a bare pattern tag ("DFS subset sum"). */
function looksLikeAsk(sentence: string): boolean {
  const words = sentence.split(/\s+/).filter(Boolean);
  return words.length >= 5 && sentence.length <= MAX_GIST;
}

export function curatedGistFor(item: Item): string | undefined {
  const fromDb = item.gist?.trim();
  if (fromDb) return fromDb;
  const itemId = normalizedId(item.id);
  const pluginId = normalizedId(item.pluginId);
  return (
    (itemId && hasOwn(PROBLEM_GISTS, itemId) ? PROBLEM_GISTS[itemId] : undefined) ??
    (pluginId && hasOwn(PROBLEM_GISTS, pluginId) ? PROBLEM_GISTS[pluginId] : undefined)
  );
}

export function gistFor(item: Item): string {
  const curated = curatedGistFor(item);
  if (curated) return curated;

  const sentence = firstSentence(item.summary ?? '');
  if (looksLikeAsk(sentence)) return sentence + '.';

  return SHAPE_GIST[shapeFor(item)] ?? SHAPE_GIST.generic;
}

const SHAPE_COMPLEXITY_CUE: Readonly<Record<ShapeKey, string>> = {
  backtracking: 'Target: pruned search tree · restore state on backtrack',
  graph: 'Target: O(V + E) traversal · mark visited on frontier entry',
  binarySearch: 'Target: O(log n) halving · preserve monotonic boundary invariant',
  dp: 'Target: O(|states| × |transitions|) · memoize or tabulate in dependency order',
  grid: 'Target: O(R · C) cell sweep · guard row/column bounds',
  tree: 'Target: O(n) visit ·O(h) stack or O(w) level queue',
  array: 'Target: O(n) single or two-pointer pass · O(1) extra space when sorted',
  heap: 'Target: O(n log k) priority maintenance · O(k) heap capacity',
  linkedList: 'Target: O(n) single pass · save next pointer before rewiring',
  generic: 'Target: identify the core invariant before writing code',
};

/** Concise complexity and invariant cue paired with a problem's intro gist card. */
export function gistComplexityCueFor(item: Item): string {
  return SHAPE_COMPLEXITY_CUE[shapeFor(item)] ?? SHAPE_COMPLEXITY_CUE.generic;
}
