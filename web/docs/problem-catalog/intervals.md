# Intervals — Problems

Merge, insert, and schedule interval problems.

10 problems.

| # | Problem | Difficulty | Description |
|---|---------|------------|-------------|
| 1 | Merge intervals | Medium | Given an array of closed intervals [start, end] in any order, merge every group of overlapping intervals (intervals that merely touch, like [1,4] and [4,5], overlap) and return the resulting disjoint intervals sorted by start. |
| 2 | Count intervals range | Medium | Given a list of inclusive integer intervals [start, end] in any order, return the number of distinct integers covered by at least one interval. |
| 3 | Distance of nearest stores | Easy | Binary-search the sorted store positions to find the nearest store for each query. |
| 4 | Draw skyline | Hard | Given buildings as [left, right, height] triples (left < right, height > 0), return the skyline's key points [x, height] in increasing x: each point is where the outline's height changes, consecutive points have different heights, and the last one drops to 0. |
| 5 | Insert interval | Medium | Given a list of closed intervals sorted by start and pairwise non-overlapping, and a new interval x, insert x and merge it with every interval it overlaps (touching endpoints count), returning the list still sorted and non-overlapping. |
| 6 | Is overlapped | Easy | Given two axis-aligned rectangles with positive width and height, A with bottom-left corner p1 and top-right corner p2 and B with bottom-left corner q1 and top-right corner q2, return true if they share a region of positive area and false otherwise; rectangles that only touch along an edge or at a corner do not overlap. |
| 7 | Is square | Medium | Given an array points of exactly four points with integer coordinates, listed in any order, return true if they are the four corners of a square with positive side length (the square may be rotated) and false otherwise. |
| 8 | Meeting Rooms II | Medium | Given an array intervals of meetings [start, end] (start < end) in any order, where a meeting occupies its room during [start, end) so a room freed at time t can host a meeting starting at t, return the minimum number of rooms needed to hold all the meetings. |
| 9 | Schedule meetings | Easy | Given an array intervals of meetings {start, end} (start < end) in any order, return true if one person can attend all of them, meaning no two meetings overlap (a meeting may start exactly when another ends), and false otherwise. |
| 10 | Weighted job scheduler | Hard | Sort jobs by end time, then DP with binary search to maximize total weight. |
