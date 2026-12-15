# Linked Lists — Problems

Rewiring nodes, fast & slow pointers, and list tricks.

19 problems.

| # | Problem | Difficulty | Description |
|---|---------|------------|-------------|
| 1 | Reverse linked list | Easy | Walk the list once, flipping each node’s next pointer to its predecessor; the old tail becomes the new head. |
| 2 | Linked list cycle | Easy | Run two pointers — a slow tortoise (1 step) and a fast hare (2 steps). |
| 3 | Add two numbers | Medium | Given two non-empty linked lists l1 and l2 whose nodes hold the digits (0–9) of two non-negative integers in reverse order (ones digit first), return their sum as a linked list in the same reverse-digit format. |
| 4 | Copy List with Random Pointer | Medium | Given the head of a linked list whose nodes each have a next pointer and a random pointer (to any node of the list or null), return a deep copy: new nodes with the same values whose next and random pointers mirror the original's and never point into the original list. In the samples, random[i] is the 0-based index of node i's random target (∅ = null). |
| 5 | Deep copy random pointers | Medium | Given the head of a linked list whose nodes each have a next pointer and a random pointer (to any node of the list or null), return a deep copy in which every node is new and every next and random pointer leads to the matching new node. In the samples, next and random are 0-based node indexes (null = no node). |
| 6 | Delete every Kth node in DLL | Medium | Given the head of a doubly linked list and an integer k, delete every k-th node (positions k, 2k, 3k and so on, counted from the head in the original list), keep every surviving prev and next link consistent, and return the new head; the list is returned unchanged when k ≤ 0 or k exceeds its length. |
| 7 | Delete node | Easy | Given only a reference to a node of a singly linked list that is not the tail (in the samples, the node at 0-based index target), delete it in place without access to the head; afterwards the list must read as before with exactly that node's value removed. |
| 8 | Detect loop | Medium | Given the head of a singly linked list, return the node where its cycle begins (the first node that following next pointers reaches twice), or null if the list has no cycle. In the samples, loopAt is the 0-based index the tail links back to, or −1 when the tail ends in null. |
| 9 | Find intersection of two lists | Medium | Given the heads of two singly linked lists, return the node where they merge (the first node reachable from both heads), or null if they share no node. In the samples, list A is prefixA followed by shared and list B is prefixB followed by the same physical shared tail. |
| 10 | Find node | Easy | Given the head of a singly linked list and a value val, return the first node whose value equals val (the node itself, so the list reads on from it), or null if no node matches. |
| 11 | Flatten doubly linked list | Medium | Given a multilevel doubly linked list as a node table (nodes[i] = {val, next, child}, with indices and −1 for none; node 0 is the head), where any node may point to the head of a child list, flatten it in place into one doubly linked level in which every child list appears right after its parent and before the parent's original next node; set every child pointer to null and return the head. |
| 12 | Insert into a Sorted Circular Linked List | Medium | Given a node of a circular linked list whose values are sorted in non-descending order (the given node need not be the smallest; the input lists values starting from it) and a value insertVal, insert a new node holding insertVal so the circle stays sorted and return the given node; if the list is empty, return the new node linked to itself. |
| 13 | Last men standing | Medium | Given n ≥ 1 people standing in a circle, numbered 1 to n, and an integer k ≥ 1, start counting at person 1, remove the person counted k, and continue counting from the next person, repeating until one person remains; return that person's number. |
| 14 | Merge K sorted lists | Hard | Given an array of k linked lists, each sorted in ascending order, merge all of their nodes into one ascending linked list and return its head (null when there are no nodes). |
| 15 | Merge two sorted lists | Easy | Given the heads of two linked lists l1 and l2, each sorted in non-decreasing order, splice their nodes together into one sorted linked list and return its head. |
| 16 | Print from end | Easy | Given the head of a singly linked list, return its node values in reverse order, from the tail to the head, without modifying the list. |
| 17 | Reverse linked list | Easy | Given the head of a singly linked list, reverse the list in place and return its new head (the old tail). |
| 18 | Reverse Nodes in k-Group | Hard | Given the head of a linked list and an integer k ≥ 1, reverse the nodes of each complete group of k consecutive nodes by relinking them (node values stay unchanged), leave a final group of fewer than k nodes in its original order, and return the new head. |
| 19 | Sort linked list | Medium | Given the head of a singly linked list, sort its nodes in ascending order and return the head of the sorted list. |
