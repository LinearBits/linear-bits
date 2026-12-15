"""Near-duplicate detection: MinHash (128 perms, word 3-shingles) + LSH banding.

The trained artifact is a signature index over feedback messages and problem
titles/summaries; the threshold is tuned on time-ordered duplicate queries.
"""
