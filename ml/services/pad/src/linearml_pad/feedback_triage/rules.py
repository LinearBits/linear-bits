"""Category vocabulary, label derivation, keyword baseline and priority rules.

Shared by training (labels + baseline) and serving (priority + keywords).
"""

from __future__ import annotations

import re
from collections.abc import Iterable

CATEGORIES: tuple[str, ...] = (
    "bug",
    "feature_request",
    "billing",
    "refund",
    "content_error",
    "account",
    "performance",
    "praise",
    "question",
    "other",
)

HIGH_IMPACT: frozenset[str] = frozenset(
    {"bug", "billing", "refund", "account", "performance", "content_error"}
)

# Operator tags (mig 302, free lowercase slugs) that pin a category.
_TAGS: tuple[tuple[str, frozenset[str]], ...] = (
    ("refund", frozenset({"refund", "refunds", "chargeback"})),
    (
        "billing",
        frozenset(
            {"billing", "payment", "payments", "invoice", "subscription", "pricing", "checkout"}
        ),
    ),
    ("account", frozenset({"account", "login", "auth", "signin", "sign-in", "password", "sso"})),
    ("performance", frozenset({"performance", "perf", "slow", "latency", "speed", "lag"})),
    ("content_error", frozenset({"content", "content-error", "typo", "copy", "wrong-answer"})),
)
# target_type values (mig 302) that make a bug report a content error.
CONTENT_TARGETS: frozenset[str] = frozenset(
    {"problem", "lesson", "article", "course", "topic", "scene", "memory_room", "quiz"}
)


def derive_category(kind: str | None, tags: Iterable[str] | None, target_type: str | None) -> str:
    """Training label from product_feedback kind (103/290), tags + target_type (302)."""
    kind = (kind or "").strip().lower()
    tagset = {str(t).strip().lower() for t in (tags or [])}
    if kind == "refund":
        return "refund"
    for category, needles in _TAGS:
        if tagset & needles:
            return category
    if kind == "bug":
        return "content_error" if (target_type or "") in CONTENT_TARGETS else "bug"
    if kind in ("idea", "improvement"):
        return "feature_request"
    if kind in ("praise", "question"):
        return kind
    return "other"


def derive_priority(priority: str | None, severity: str | None) -> str | None:
    """Operator priority (103) as p1/p3 when it was set away from the defaults, else None."""
    priority = (priority or "").lower()
    severity = (severity or "").lower()
    if priority in ("urgent", "high") or severity in ("critical", "high"):
        return "p1"
    if priority == "low":
        return "p3"
    return None


# First matching rule wins (refund before billing, specific before generic).
_BASELINE_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("refund", ("refund", "money back", "chargeback")),
    (
        "billing",
        ("charged", "charge", "invoice", "billing", "subscription", "payment", "card", "pricing"),
    ),
    ("account", ("log in", "login", "password", "sign in", "account", "locked out")),
    ("performance", ("slow", "lag", "takes forever", "freezes", "loading")),
    ("content_error", ("typo", "wrong answer", "incorrect", "test case", "mistake in")),
    ("bug", ("bug", "error", "crash", "broken", "not working", "doesn't work", "fails", "blank")),
    (
        "feature_request",
        ("feature", "please add", "could you add", "would be nice", "wish", "suggest"),
    ),
    ("question", ("how do i", "how can i", "is there a way", "where can i", "?")),
    ("praise", ("love", "great", "awesome", "thank", "amazing", "excellent")),
)


# Needles match from the start of a word, so "card" is not found in "flashcard",
# nor "lag" in "flag"; endings stay open for plurals and verb forms.
_BASELINE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (
        category,
        re.compile("|".join((r"\b" if n[0].isalpha() else "") + re.escape(n) for n in needles)),
    )
    for category, needles in _BASELINE_RULES
)

_CURLY_APOSTROPHE = chr(0x2019)


def keyword_baseline(text: str) -> str:
    lowered = text.lower().replace(_CURLY_APOSTROPHE, "'")
    for category, pattern in _BASELINE_PATTERNS:
        if pattern.search(lowered):
            return category
    return "other"


URGENT_TERMS: tuple[str, ...] = (
    "urgent",
    "asap",
    "immediately",
    "right now",
    "emergency",
    "critical",
    "blocker",
    "locked out",
    "can't log in",
    "cannot log in",
    "can't access",
    "cannot access",
    "charged twice",
    "double charged",
    "data loss",
    "lost all",
    "lost my",
    "deleted my",
    "outage",
    "interview tomorrow",
    "interview today",
    "deadline",
)


def urgent_terms(text: str) -> list[str]:
    lowered = text.lower().replace(_CURLY_APOSTROPHE, "'")
    return [t for t in URGENT_TERMS if t in lowered]


def priority(category: str, text: str) -> str:
    """p1: high-impact category + urgency; p2: high-impact or urgent; p3: everything else."""
    urgent = bool(urgent_terms(text))
    if category in HIGH_IMPACT and urgent:
        return "p1"
    if category in HIGH_IMPACT or urgent:
        return "p2"
    return "p3"


_EMAIL = re.compile(r"\S+@\S+\.\S+")
_URL = re.compile(r"https?://\S+|www\.\S+")
_DIGITS = re.compile(r"\d+")


def preprocess(text: str) -> str:
    """Lowercase, mask emails/URLs/digits (keeps PII and ids out of the vocabulary)."""
    text = _EMAIL.sub(" emailaddr ", text.lower())
    text = _URL.sub(" urladdr ", text)
    return _DIGITS.sub("0", text)
