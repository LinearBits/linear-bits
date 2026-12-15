"""MinHash signatures over word 3-shingles + LSH banding, numpy only.

- Normalisation: Unicode NFKC, casefold, tokens = runs of letters/digits.
- Shingles: word 3-grams; a text with 1-2 tokens is a single shingle of all its tokens;
  a text with no tokens has no shingles (and never matches anything).
- Hash: CRC-32 of the UTF-8 shingle (deterministic across processes, unlike ``hash()``).
- Permutations: ``h_i(x) = (a_i * x + b_i) mod (2^61 - 1)`` with ``a_i in [1, 2^32)``,
  ``b_i in [0, 2^32)`` drawn from a seeded generator, so ``a_i * x + b_i < 2^64`` never
  overflows uint64.
- LSH: ``bands x rows = num_perm``; each band's ``rows`` values are mixed into one uint64
  bucket key. Two signatures become candidates when any band key matches; candidates are
  then verified by the estimated Jaccard similarity (fraction of agreeing minima).
"""

from __future__ import annotations

import re
import unicodedata
import zlib
from dataclasses import dataclass

import numpy as np

MERSENNE_61 = np.uint64((1 << 61) - 1)
EMPTY = np.uint64(np.iinfo(np.uint64).max)
_TOKEN = re.compile(r"[^\W_]+", re.UNICODE)
_BAND_MIX = np.uint64(0x9E3779B97F4A7C15)


def tokens(text: str) -> list[str]:
    return _TOKEN.findall(unicodedata.normalize("NFKC", text).casefold())


def normalized(text: str) -> str:
    """Canonical text for the exact-match baseline."""
    return " ".join(tokens(text))


def shingles(toks: list[str], k: int = 3) -> set[str]:
    if not toks:
        return set()
    if len(toks) < k:
        return {" ".join(toks)}
    return {" ".join(toks[i : i + k]) for i in range(len(toks) - k + 1)}


@dataclass(frozen=True)
class MinHasher:
    num_perm: int = 128
    bands: int = 32
    shingle_k: int = 3
    seed: int = 1

    def __post_init__(self) -> None:
        if self.num_perm % self.bands:
            raise ValueError("bands must divide num_perm")

    @property
    def rows(self) -> int:
        return self.num_perm // self.bands

    def permutations(self) -> tuple[np.ndarray, np.ndarray]:
        rng = np.random.default_rng(self.seed)
        a = rng.integers(1, 1 << 32, self.num_perm, dtype=np.uint64)
        b = rng.integers(0, 1 << 32, self.num_perm, dtype=np.uint64)
        return a, b

    def signature(self, text: str, perms: tuple[np.ndarray, np.ndarray]) -> np.ndarray:
        grams = shingles(tokens(text), self.shingle_k)
        if not grams:
            return np.full(self.num_perm, EMPTY, dtype=np.uint64)
        hashes = np.fromiter(
            (zlib.crc32(g.encode("utf-8")) for g in grams), dtype=np.uint64, count=len(grams)
        )
        a, b = perms
        values = (a[:, None] * hashes[None, :] + b[:, None]) % MERSENNE_61
        return values.min(axis=1)

    def signatures(self, texts: list[str], perms: tuple[np.ndarray, np.ndarray]) -> np.ndarray:
        out = np.empty((len(texts), self.num_perm), dtype=np.uint64)
        for i, text in enumerate(texts):
            out[i] = self.signature(text, perms)
        return out

    def band_keys(self, sigs: np.ndarray) -> np.ndarray:
        """uint64 bucket key per (row, band): shape (n, bands)."""
        n = sigs.shape[0]
        blocks = sigs.reshape(n, self.bands, self.rows)
        keys = np.zeros((n, self.bands), dtype=np.uint64)
        with np.errstate(over="ignore"):
            for j in range(self.rows):
                keys = (keys ^ blocks[:, :, j]) * _BAND_MIX
                keys ^= keys >> np.uint64(29)
        return keys


def is_empty(sigs: np.ndarray) -> np.ndarray:
    return (sigs == EMPTY).all(axis=-1)


def similarity(query: np.ndarray, sigs: np.ndarray) -> np.ndarray:
    """Estimated Jaccard of ``query`` (num_perm,) against each row of ``sigs``."""
    if is_empty(query[None, :])[0]:
        return np.zeros(len(sigs), dtype=float)
    return (sigs == query[None, :]).mean(axis=1)


class LSHIndex:
    """Sorted band keys for fast candidate lookup against a fixed signature matrix."""

    def __init__(self, hasher: MinHasher, sigs: np.ndarray) -> None:
        self.hasher = hasher
        self.sigs = sigs
        self.empty = is_empty(sigs) if len(sigs) else np.zeros(0, dtype=bool)
        keys = hasher.band_keys(sigs) if len(sigs) else np.zeros((0, hasher.bands), np.uint64)
        self._order = np.argsort(keys, axis=0, kind="stable").T
        self._sorted = np.take_along_axis(keys, self._order.T, axis=0).T

    def __len__(self) -> int:
        return len(self.sigs)

    def candidates(self, query_keys: np.ndarray) -> np.ndarray:
        """Indices sharing at least one band key with ``query_keys`` (bands,)."""
        if not len(self.sigs):
            return np.zeros(0, dtype=np.int64)
        found = []
        for band in range(self.hasher.bands):
            row = self._sorted[band]
            lo = np.searchsorted(row, query_keys[band], side="left")
            hi = np.searchsorted(row, query_keys[band], side="right")
            if hi > lo:
                found.append(self._order[band, lo:hi])
        if not found:
            return np.zeros(0, dtype=np.int64)
        cand = np.unique(np.concatenate(found))
        return cand[~self.empty[cand]]

    def query(self, query_sig: np.ndarray, threshold: float) -> tuple[np.ndarray, np.ndarray]:
        """(indices, similarities) of verified matches with similarity >= threshold."""
        if is_empty(query_sig[None, :])[0]:
            return np.zeros(0, dtype=np.int64), np.zeros(0, dtype=float)
        cand = self.candidates(self.hasher.band_keys(query_sig[None, :])[0])
        if not len(cand):
            return cand, np.zeros(0, dtype=float)
        sims = similarity(query_sig, self.sigs[cand])
        keep = sims >= threshold
        return cand[keep], sims[keep]


def candidate_pairs(hasher: MinHasher, sigs: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """All (i < j) pairs sharing a band key within one batch of signatures."""
    n = len(sigs)
    if n < 2:
        return np.zeros(0, dtype=np.int64), np.zeros(0, dtype=np.int64)
    keys = hasher.band_keys(sigs)
    empty = is_empty(sigs)
    non_empty = [idx for idx in range(n) if not empty[idx]]
    if len(non_empty) < 2:
        return np.zeros(0, dtype=np.int64), np.zeros(0, dtype=np.int64)
    pairs: set[tuple[int, int]] = set()
    for band in range(hasher.bands):
        col = keys[:, band]
        buckets: dict[int, list[int]] = {}
        for idx in non_empty:
            k = int(col[idx])
            bucket = buckets.get(k)
            if bucket is None:
                buckets[k] = [idx]
            else:
                bucket.append(idx)
        for bucket in buckets.values():
            m = len(bucket)
            if m < 2:
                continue
            for a_pos in range(m - 1):
                i = bucket[a_pos]
                for b_pos in range(a_pos + 1, m):
                    pairs.add((i, bucket[b_pos]))
    if not pairs:
        return np.zeros(0, dtype=np.int64), np.zeros(0, dtype=np.int64)
    ordered = sorted(pairs)
    ii = np.fromiter((p[0] for p in ordered), dtype=np.int64, count=len(ordered))
    jj = np.fromiter((p[1] for p in ordered), dtype=np.int64, count=len(ordered))
    return ii, jj
