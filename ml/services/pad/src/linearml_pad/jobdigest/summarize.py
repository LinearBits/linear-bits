"""Extractive summarization for job postings.

Extractive, not abstractive, and deliberately so: a generated sentence can state
a salary, a location, or a requirement the posting never contained, and this
output is shown to job seekers deciding where to spend an application. Every
sentence returned here appears verbatim in the source.

The ranker is centroid similarity with a position prior and an MMR redundancy
penalty:

* **Centroid** — sentences close to the posting's TF-IDF centroid carry its
  central content.
* **Position prior** — job postings front-load the pitch, so early sentences get
  a mild boost. This is why ``lead_baseline`` is a genuinely strong baseline and
  the honest thing to measure against.
* **MMR** — without it the top-3 are near-duplicates, because the sentences
  closest to the centroid are also closest to each other.

Boilerplate (EEO statements, benefits blurbs, "about us") is masked before
ranking; it is high-frequency across postings and would otherwise dominate.
"""

from __future__ import annotations

import math
import re

_SENTENCE_END = re.compile(r"(?<=[.!?])\s+")
# Abbreviations that must not end a sentence.
_ABBREV = re.compile(r"\b(e\.g|i\.e|etc|vs|inc|ltd|co|corp|dr|mr|ms|jr|sr|u\.s|ph\.d)\.$", re.I)

_BOILERPLATE = re.compile(
    r"\b(equal opportunity|eeo|without regard to race|reasonable accommodation"
    r"|background check|e-verify|drug screen|we are committed to diversity"
    r"|protected veteran|applicants? will receive consideration)\b",
    re.IGNORECASE,
)

MIN_SENTENCE_CHARS = 40
MAX_SENTENCE_CHARS = 320
DEFAULT_SENTENCES = 3
# Weight on centroid similarity vs. redundancy penalty in the MMR objective.
MMR_LAMBDA = 0.72


_WHITESPACE_RE = re.compile(r"\s+")
_TOKEN_RE = re.compile(r"[a-z0-9+#.]+")


def split_sentences(text: str) -> list[str]:
    """Split prose into sentences, keeping abbreviations intact."""
    flat = _WHITESPACE_RE.sub(" ", text or "").strip()
    if not flat:
        return []
    out: list[str] = []
    buffer = ""
    for candidate in _SENTENCE_END.split(flat):
        buffer = f"{buffer} {candidate}".strip() if buffer else candidate
        if _ABBREV.search(buffer):
            continue
        out.append(buffer)
        buffer = ""
    if buffer:
        out.append(buffer)
    return out


def candidate_sentences(prose_lines: list[str]) -> list[str]:
    """Sentences eligible for the summary, in document order."""
    out: list[str] = []
    seen: set[str] = set()
    for line in prose_lines:
        for sentence in split_sentences(line):
            if len(sentence) < MIN_SENTENCE_CHARS or len(sentence) > MAX_SENTENCE_CHARS:
                continue
            if _BOILERPLATE.search(sentence):
                continue
            key = sentence.lower()
            if key in seen:
                continue
            seen.add(key)
            out.append(sentence)
    return out


def lead_baseline(sentences: list[str], k: int = DEFAULT_SENTENCES) -> list[str]:
    """The first k sentences — the baseline any ranker has to beat."""
    return sentences[:k]


def _tokenize(text: str) -> list[str]:
    return _TOKEN_RE.findall(text.lower())


def _tf_idf_vectors(sentences: list[str]) -> tuple[list[dict[str, float]], dict[str, float]]:
    docs = [_tokenize(s) for s in sentences]
    df: dict[str, int] = {}
    for tokens in docs:
        for token in set(tokens):
            df[token] = df.get(token, 0) + 1
    n = len(docs) or 1
    idf = {token: math.log((n + 1) / (count + 1)) + 1.0 for token, count in df.items()}

    vectors: list[dict[str, float]] = []
    for tokens in docs:
        tf: dict[str, float] = {}
        for token in tokens:
            tf[token] = tf.get(token, 0.0) + 1.0
        vector = {token: (count / len(tokens)) * idf.get(token, 1.0) for token, count in tf.items()}
        norm = math.sqrt(sum(v * v for v in vector.values())) or 1.0
        vectors.append({token: v / norm for token, v in vector.items()})
    return vectors, idf


def _cosine(a: dict[str, float], b: dict[str, float]) -> float:
    if len(a) > len(b):
        a, b = b, a
    return sum(value * b.get(token, 0.0) for token, value in a.items())


def summarize(sentences: list[str], k: int = DEFAULT_SENTENCES) -> list[str]:
    """Pick k sentences by centroid relevance, position prior, and MMR novelty.

    Returned in document order, not score order: a summary reads as prose only if
    its sentences appear in the sequence the posting used.
    """
    sentences = sentences[:500]
    if len(sentences) <= k:
        return list(sentences)

    vectors, _ = _tf_idf_vectors(sentences)
    centroid: dict[str, float] = {}
    for vector in vectors:
        for token, value in vector.items():
            centroid[token] = centroid.get(token, 0.0) + value
    norm = math.sqrt(sum(v * v for v in centroid.values())) or 1.0
    centroid = {token: value / norm for token, value in centroid.items()}

    total = len(sentences)
    relevance = [
        _cosine(vector, centroid) + 0.15 * (1.0 - index / total)
        for index, vector in enumerate(vectors)
    ]

    selected: list[int] = []
    selected_set: set[int] = set()
    max_sim = [0.0] * total
    while len(selected) < k:
        best_index, best_score = -1, -math.inf
        for index in range(total):
            if index in selected_set:
                continue
            score = MMR_LAMBDA * relevance[index] - (1.0 - MMR_LAMBDA) * max_sim[index]
            if score > best_score:
                best_index, best_score = index, score
        if best_index < 0:
            break
        selected.append(best_index)
        selected_set.add(best_index)
        if len(selected) < k:
            chosen_vec = vectors[best_index]
            for index in range(total):
                if index in selected_set:
                    continue
                sim = _cosine(vectors[index], chosen_vec)
                if sim > max_sim[index]:
                    max_sim[index] = sim

    return [sentences[index] for index in sorted(selected)]


def summary_metrics(sentences: list[str], picked: list[str]) -> dict[str, float]:
    """Reference-free quality signals.

    There is no gold summary to score against, so these measure properties a
    good extractive summary has: it covers the document's vocabulary, it does not
    repeat itself, and it is meaningfully shorter than the source.
    """
    if not sentences or not picked:
        return {"coverage": 0.0, "redundancy": 0.0, "compression_ratio": 0.0}

    doc_tokens = {token for sentence in sentences for token in _tokenize(sentence)}
    picked_tokens = {token for sentence in picked for token in _tokenize(sentence)}
    coverage = len(picked_tokens & doc_tokens) / (len(doc_tokens) or 1)

    vectors, _ = _tf_idf_vectors(picked)
    pairs = [
        _cosine(vectors[i], vectors[j])
        for i in range(len(vectors))
        for j in range(i + 1, len(vectors))
    ]
    redundancy = sum(pairs) / len(pairs) if pairs else 0.0

    source_chars = sum(len(s) for s in sentences) or 1
    compression = sum(len(s) for s in picked) / source_chars

    return {
        "coverage": round(coverage, 4),
        "redundancy": round(redundancy, 4),
        "compression_ratio": round(compression, 4),
    }
