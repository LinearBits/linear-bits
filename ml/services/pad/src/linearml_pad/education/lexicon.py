"""Education lexicon: a degree taxonomy plus field and institution matchers.

Unlike the resume service's regex parser, this gives every degree a canonical
name and a level (``bachelor`` / ``master`` / ``doctorate`` / ...), which is the
distant-supervision signal for the education NER model and the normalization
layer for its predictions. Extending the taxonomy teaches the labeler.
"""

import bisect
import re

DegreeEntry = tuple[str, str, re.Pattern[str]]  # canonical, level, alias pattern
Span = tuple[int, int, str, str]  # start, end, label, canonical

LABELS: tuple[str, ...] = ("DEGREE", "FIELD", "INSTITUTION", "GRAD_YEAR")


def _degree(canonical: str, level: str, alias: str) -> DegreeEntry:
    # Guard both edges: no leading word char or dot (so "MBA" not "aMBA", and
    # not the "S." of an unrelated abbreviation), no trailing word char.
    return canonical, level, re.compile(rf"(?<![\w.])(?:{alias})(?![\w])", re.IGNORECASE)


# Ordered most-specific first so "Bachelor of Science" wins over "Bachelor" and
# "MBA" wins over "Master"; overlap resolution then keeps the longest span.
DEGREE_TAXONOMY: list[DegreeEntry] = [
    _degree("Doctor of Philosophy", "doctorate", r"ph\.?\s?d\.?|doctor of philosophy|doctorate"),
    _degree(
        "Master of Business Administration",
        "master",
        r"m\.?b\.?a\.?|master of business administration",
    ),
    _degree("Master of Science", "master", r"m\.?\s?sc?\.?|master of science|master'?s of science"),
    _degree("Master of Engineering", "master", r"m\.?\s?eng\.?|master of engineering"),
    _degree("Master of Arts", "master", r"m\.?\s?a\.?|master of arts"),
    _degree("Master of Laws", "master", r"ll\.?\s?m\.?|master of laws"),
    _degree(
        "Bachelor of Business Administration",
        "bachelor",
        r"b\.?b\.?a\.?|bachelor of business administration",
    ),
    _degree(
        "Bachelor of Science",
        "bachelor",
        r"b\.?\s?sc?\.?|\bbs\b|bachelor of science|bachelor'?s of science",
    ),
    _degree("Bachelor of Engineering", "bachelor", r"b\.?\s?eng\.?|bachelor of engineering"),
    _degree("Bachelor of Technology", "bachelor", r"b\.?\s?tech\.?|bachelor of technology"),
    _degree("Bachelor of Arts", "bachelor", r"b\.?\s?a\.?|bachelor of arts"),
    _degree("Bachelor of Laws", "bachelor", r"ll\.?\s?b\.?|bachelor of laws"),
    _degree("Associate Degree", "associate", r"associate(?:'s)?(?: of (?:arts|science))?"),
    _degree("Higher Diploma", "diploma", r"higher diploma|postgraduate diploma|graduate diploma"),
    _degree("Nanodegree", "certificate", r"nanodegree"),
    _degree("Diploma", "diploma", r"diploma"),
    _degree("Master", "master", r"master(?:'s)?(?: degree)?"),
    _degree("Bachelor", "bachelor", r"bachelor(?:'s)?(?: degree)?"),
]

FIELD_TERMS: tuple[str, ...] = (
    "Computer Science",
    "Computer Engineering",
    "Software Engineering",
    "Information Technology",
    "Information Systems",
    "Data Science",
    "Electrical Engineering",
    "Mechanical Engineering",
    "Civil Engineering",
    "Telecommunications",
    "Telecom Applications Development",
    "Business Administration",
    "Mathematics",
    "Statistics",
    "Physics",
    "Economics",
    "Finance",
    "Accounting",
    "Marketing",
    "Management",
)

_FIELD_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (term, re.compile(rf"(?<![\w]){re.escape(term)}(?![\w])", re.IGNORECASE))
    for term in FIELD_TERMS
)

INSTITUTION_KEYWORDS: tuple[str, ...] = (
    "University",
    "College",
    "Institute",
    "Academy",
    "School",
    "Conservatory",
    "Polytechnic",
)

_INSTITUTION_GROUP = "|".join(INSTITUTION_KEYWORDS)
# Horizontal whitespace only ([ \t]) so an institution never bleeds across a
# line break into the next entry's degree.
_INSTITUTION_PATTERN = re.compile(
    rf"\b(?:[A-Z][\w&.'-]+[ \t]+){{0,4}}(?:{_INSTITUTION_GROUP})\b"
    rf"(?:[ \t]+(?:of|for)[ \t]+(?:[A-Z][\w&.'-]+[ \t]*){{1,4}})?"
)

_YEAR_PATTERN = re.compile(r"\b(?:19|20)\d{2}\b")


def normalize_degree(surface: str) -> tuple[str, str]:
    """Map a raw degree surface form to ``(canonical_name, level)``."""
    for canonical, level, pattern in DEGREE_TAXONOMY:
        if pattern.search(surface):
            return canonical, level
    return surface.strip(), ""


def degree_level(surface: str) -> str:
    return normalize_degree(surface)[1]


def education_spans(text: str) -> list[Span]:
    """All education matches as ``(start, end, label, canonical)``.

    Longest span wins on overlap (stable, so ties fall back to declaration
    order); ``canonical`` carries the normalized degree name for ``DEGREE`` and
    the matched surface for the other labels.
    """
    if not text:
        return []
    candidates: list[Span] = []
    for canonical, _level, pattern in DEGREE_TAXONOMY:
        candidates.extend(
            (match.start(), match.end(), "DEGREE", canonical) for match in pattern.finditer(text)
        )
    for term, pattern in _FIELD_PATTERNS:
        candidates.extend(
            (match.start(), match.end(), "FIELD", term) for match in pattern.finditer(text)
        )
    for match in _INSTITUTION_PATTERN.finditer(text):
        span = match.group(0).rstrip()
        candidates.append((match.start(), match.start() + len(span), "INSTITUTION", span))
    for match in _YEAR_PATTERN.finditer(text):
        candidates.append((match.start(), match.end(), "GRAD_YEAR", match.group(0)))

    chosen: list[Span] = []
    starts: list[int] = []
    for start, end, label, canonical in sorted(candidates, key=lambda c: (c[0] - c[1], c[0])):
        pos = bisect.bisect_left(starts, start)
        if pos > 0 and chosen[pos - 1][1] > start:
            continue
        if pos < len(chosen) and chosen[pos][0] < end:
            continue
        starts.insert(pos, start)
        chosen.insert(pos, (start, end, label, canonical))
    return chosen
