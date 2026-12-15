"""In-house sentiment lexicon, negation-aware tokenisation and the lexicon baseline.

Negation: a negator (``not``, ``no``, ``never``, ``without``, ``hardly``, any ``*n't`` /
``dont``-style contraction, ...) flips the polarity of the next ``NEGATION_SCOPE`` word
tokens; the scope ends early at punctuation or a contrast word. The same scope rule marks
tokens ``neg_<word>`` for the model's word features, so "not good" and "good" are
different features.

Contrast: words after "but"/"however"/"though" weigh ``CONTRAST_WEIGHT``x (the clause after
a contrast usually carries the verdict). Intensifiers ("very", "really", ...) scale the
next sentiment word by ``INTENSIFIER_WEIGHT``.
"""

from __future__ import annotations

import math
import re
from collections.abc import Iterable
from itertools import pairwise

import numpy as np

POSITIVE: frozenset[str] = frozenset(
    {
        "love",
        "loved",
        "loving",
        "great",
        "excellent",
        "awesome",
        "amazing",
        "helpful",
        "clear",
        "easy",
        "fantastic",
        "perfect",
        "good",
        "nice",
        "thanks",
        "thank",
        "enjoy",
        "enjoyed",
        "enjoying",
        "recommend",
        "useful",
        "smooth",
        "fast",
        "intuitive",
        "brilliant",
        "wonderful",
        "happy",
        "best",
        "improved",
        "fun",
        "beautiful",
        "solid",
        "superb",
        "glad",
        "impressed",
        "favourite",
        "favorite",
        "motivating",
        "elegant",
        "works",
        "fixed",
        "appreciate",
        "cool",
        "wow",
    }
)
NEGATIVE: frozenset[str] = frozenset(
    {
        "bad",
        "terrible",
        "awful",
        "hate",
        "hated",
        "broken",
        "bug",
        "buggy",
        "crash",
        "crashes",
        "crashing",
        "slow",
        "confusing",
        "confused",
        "frustrating",
        "frustrated",
        "annoying",
        "annoyed",
        "useless",
        "worst",
        "poor",
        "disappointed",
        "disappointing",
        "wrong",
        "error",
        "errors",
        "fails",
        "failed",
        "failing",
        "stuck",
        "lost",
        "waste",
        "expensive",
        "refund",
        "laggy",
        "unusable",
        "ugly",
        "difficult",
        "impossible",
        "horrible",
        "angry",
        "upset",
        "problem",
        "problems",
        "issue",
        "issues",
        "sucks",
        "scam",
        "overpriced",
        "missing",
        "unclear",
        "freezes",
        "glitch",
    }
)
NEGATORS: frozenset[str] = frozenset(
    {
        "not",
        "no",
        "never",
        "none",
        "nobody",
        "nothing",
        "neither",
        "nor",
        "without",
        "hardly",
        "barely",
        "cannot",
        "cant",
        "dont",
        "doesnt",
        "didnt",
        "isnt",
        "wasnt",
        "wont",
        "wouldnt",
        "shouldnt",
        "couldnt",
        "arent",
        "werent",
        "havent",
        "hasnt",
    }
)
CONTRAST: frozenset[str] = frozenset({"but", "however", "though", "although", "yet"})
INTENSIFIERS: frozenset[str] = frozenset(
    {"very", "really", "so", "extremely", "super", "incredibly", "totally", "absolutely"}
)
NEGATION_SCOPE = 3
CONTRAST_WEIGHT = 1.5
INTENSIFIER_WEIGHT = 1.5
NEGATED_WEIGHT = 0.8
LABEL_MARGIN = 0.2

_CURLY_APOSTROPHE = chr(0x2019)
_TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?|[.!?,;:]")
_PUNCT = frozenset(".!?,;:")


def _is_negator(tok: str) -> bool:
    return tok in NEGATORS or tok.endswith("n't")


def marked_tokens(text: str) -> list[tuple[str, bool, float]]:
    """(token, negated, weight) for every word token, in order."""
    out: list[tuple[str, bool, float]] = []
    scope = 0
    contrast = 1.0
    boost = 1.0
    for tok in _TOKEN.findall(text.lower().replace(_CURLY_APOSTROPHE, "'")):
        if tok in _PUNCT:
            scope = 0
            continue
        if tok in CONTRAST:
            scope = 0
            contrast = CONTRAST_WEIGHT
            out.append((tok, False, contrast))
            continue
        if _is_negator(tok):
            scope = NEGATION_SCOPE
            out.append((tok, False, contrast))
            continue
        weight = contrast * boost
        boost = INTENSIFIER_WEIGHT if tok in INTENSIFIERS else 1.0
        out.append((tok, scope > 0, weight))
        if scope > 0:
            scope -= 1
    return out


def analyzer(text: str) -> list[str]:
    """Word unigrams + bigrams over negation-marked tokens (``neg_good``)."""
    toks = [f"neg_{t}" if neg else t for t, neg, _ in marked_tokens(text)]
    return toks + [f"{a} {b}" for a, b in pairwise(toks)]


def lexicon_counts(text: str) -> tuple[float, float]:
    """(positive mass, negative mass) after negation flips, contrast and intensifiers."""
    pos = neg = 0.0
    for tok, negated, weight in marked_tokens(text):
        polarity = 1.0 if tok in POSITIVE else (-1.0 if tok in NEGATIVE else 0.0)
        if not polarity:
            continue
        if negated:
            polarity = -polarity * NEGATED_WEIGHT
        if polarity > 0:
            pos += polarity * weight
        else:
            neg -= polarity * weight
    return pos, neg


def lexicon_score(text: str) -> float:
    """Signed score squashed into (-1, 1)."""
    pos, neg = lexicon_counts(text)
    total = pos - neg
    return total / math.sqrt(total * total + 4.0)


def lexicon_label(text: str) -> str:
    score = lexicon_score(text)
    if score >= LABEL_MARGIN:
        return "positive"
    if score <= -LABEL_MARGIN:
        return "negative"
    return "neutral"


def lexicon_matrix(texts: Iterable[str]) -> np.ndarray:
    """Dense lexicon features for the model: [pos, neg, score, has_question]."""
    rows = []
    for text in texts:
        pos, neg = lexicon_counts(text)
        rows.append([math.log1p(pos), math.log1p(neg), lexicon_score(text), float("?" in text)])
    return np.asarray(rows, dtype=float).reshape(-1, 4)
