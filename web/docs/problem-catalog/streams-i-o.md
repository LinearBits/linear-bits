# Streams & I/O — Problems

Merge streams, iterators, and sequential data.

12 problems.

| # | Problem | Difficulty | Description |
|---|---------|------------|-------------|
| 1 | File line iterator | Medium | Given the path of a text file, build an iterator over its lines: hasNext() reports whether another line remains (asking twice must not skip one) and next() returns that line without its newline. Draining it returns every line in file order. |
| 2 | Add Spaces Around Parentheses in a String | Easy | Given a string s, return it with every '(' and ')' set apart from its neighbours by exactly one ordinary space, every run of ordinary spaces reduced to one, and no ordinary space at either end; preserve other whitespace characters unchanged. |
| 3 | Binary tree in-order iterator | Medium | Given the root of a binary tree, build an iterator whose next() returns the tree's values in in-order (left subtree, node, right subtree), one per call, and whose hasNext() reports whether any value remains. |
| 4 | Check palindrome in stream | Easy | Given a stream of ASCII characters delivered one at a time through letter(c), return whether the complete stream reads the same forwards and backwards, comparing characters exactly. |
| 5 | Clean directories recursively | Medium | Walk the directory tree depth-first, removing empty or targeted directories. |
| 6 | Count words in file | Easy | Given the path of a text file, return the number of words in it, where a word is a maximal run of non-whitespace characters. |
| 7 | Find files size larger than 5M | Medium | Walk the filesystem depth-first to find every file larger than five megabytes. |
| 8 | Find Kth largest in stream | Easy | Given an integer k ≥ 1 and an initial list of integers nums, build a stream object whose add(val) appends val and returns the kth largest value seen so far (duplicates count separately); at least k values are guaranteed to have been seen whenever add returns. |
| 9 | Find median in stream | Hard | Given a stream of integers that arrive one at a time, return after each arrival the median of all values seen so far: the middle value when the count is odd, the mean of the two middle values when it is even. |
| 10 | Merge K sorted streams in one | Hard | Given k streams (lists) of integers, each sorted in ascending order and possibly empty, return a single ascending list containing every value from all the streams, duplicates included. |
| 11 | Rate limiter iterator | Medium | Given a list of values, a positive refill rate r (tokens per second) and a burst capacity b ≥ 1, implement an iterator: hasNext() reports whether values remain, and next() returns the next value in order, first waiting as long as needed so that a token bucket is never overdrawn. The bucket starts full with b tokens, gains r tokens per elapsed second up to b, and each returned value spends one token. |
| 12 | Reverse content of file in place | Easy | Given the path of a file, reverse the order of its bytes and write the result back to that same file (a file holding "hello" ends up holding "olleh"); an empty file stays empty. |
