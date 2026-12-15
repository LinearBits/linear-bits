# Hash Maps — Problems

Key–value lookups, counting, and frequency maps.

11 problems.

| # | Problem | Difficulty | Description |
|---|---------|------------|-------------|
| 1 | Build a frequency table | Easy | Given an integer array a, return a map from each distinct value in a to the number of times it appears. |
| 2 | Find K closest to center | Easy | Given a list of integer points and an integer k, return the k points closest to the origin (0, 0) by Euclidean distance, in any order. |
| 3 | Find Kth largest | Medium | Given a non-empty integer array a and an integer k with 1 ≤ k ≤ length(a), return the k-th largest element of a, counting duplicates separately (the k-th value when a is sorted in descending order). |
| 4 | Find most popular cost books | Easy | Given a list of books, each with an id and a cost, where one cost occurs more often than every other cost, return the ids of all books with that cost, in any order; an empty list of books returns an empty list. |
| 5 | Find top K frequent elements | Medium | Given a non-empty integer array a and an integer k between 1 and its number of distinct values, return k values that occur most often in a, in any order; if values tie at the cutoff, any of those tied values may be chosen. |
| 6 | Find top K tweet words in a recent window | Medium | Given tweets that each carry one word and a timestamp, the current time now, a window length and k, return the k most frequent words among tweets with now − window ≤ timestamp ≤ now, ordered by count (highest first) with ties in alphabetical order — or every such word if there are fewer than k. |
| 7 | Find X to make array sum to K | Medium | Binary-search x so capping every value at x makes the array sum equal k. |
| 8 | Find year with most population | Medium | Given a non-empty list of people as [birth, death] year pairs, where each person counts as alive in every year from birth through death inclusive, return the earliest year in which the largest number of people were alive. |
| 9 | Object as key | Easy | Given a list of students, each an {ID, Name} record, and a list of grade rows {Student: {ID, Name}, Grade}, return a {Student, Grade} row for every entry in the students list that has a grade row with the same ID and the same Name, in the order of the students list. If several grade rows match a student, use the last one; a student listed twice gets a row each time; return an empty list if nothing matches. |
| 10 | Remove duplicate contacts | Medium | Union-find contacts sharing an email to merge duplicate accounts. |
| 11 | Sort pairs | Medium | Given a map of origin → destination pairs that together form a single chain (no branches or cycles), return the pairs as "origin-destination" strings in the order the chain is traveled, starting from the origin that is never a destination. |
