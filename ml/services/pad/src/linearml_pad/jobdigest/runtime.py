"""Artifact-free extraction of job requirements, skills, and summaries."""

import re
from collections.abc import Callable
from typing import Any

from linearml_pad.jobdigest.summarize import DEFAULT_SENTENCES, candidate_sentences, summarize
from linearml_pad.jobdigest.weak_labels import cascade_labels
from linearml_pad.skills.lexicon import LEXICON, lexicon_spans

VALID_KINDS = frozenset(
    {
        "skill",
        "experience",
        "education",
        "certification",
        "domain",
        "leadership",
        "clearance",
        "other",
    }
)

_MIN_STRUCTURED_CHARS = 400
# "master" and "degree" alone also match mastery, scrum master, and "high degree of".
_EDUCATION_RE = re.compile(
    r"\bbachelor|\bmaster(?:['\u2019]s|s\b|\s+(?:of|degree|in)\b)|\bph\.?d\b"
    r"|\bdegrees?\b(?!\s+of\b)|\bb\.s\.|\bm\.s\."
)


def _kind_for(label: str, aliases: list[str]) -> str:
    lowered = label.lower()
    if _EDUCATION_RE.search(lowered):
        return "education"
    if any(term in lowered for term in ("certifi", "licence", "license", "pmp", "cissp")):
        return "certification"
    if any(
        term in lowered for term in ("clearance", "work authorization", "right to work", "visa")
    ):
        return "clearance"
    if "year" in lowered and any(ch.isdigit() for ch in lowered):
        return "experience"
    if aliases:
        return "skill"
    if any(term in lowered for term in ("lead", "mentor", "manage", "stakeholder")):
        return "leadership"
    return "other"


def build_digest(
    payload: dict[str, Any],
    label_lines: Callable[[str], list[tuple[str, str]]],
    default_sentences: int,
    engine: str,
) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValueError("payload must be a JSON object")
    raw_text = payload.get("text")
    if raw_text is not None and not isinstance(raw_text, str):
        raise ValueError("text must be a string")
    text = raw_text or ""
    if not text.strip():
        raise ValueError("text is required")
    # Lines are echoed back; a lone surrogate would fail the response encode (500).
    try:
        text.encode("utf-8")
    except UnicodeEncodeError:
        raise ValueError("text must be valid Unicode") from None
    if len(text.encode("utf-8")) > 256 * 1024:
        raise ValueError(f"text exceeds {256 * 1024} bytes")
    max_sentences = payload.get("maxSentences")
    if max_sentences is None:
        max_sentences = default_sentences
    if isinstance(max_sentences, bool):
        raise ValueError("maxSentences must be an integer")
    try:
        max_sentences = int(max_sentences)
    except (OverflowError, TypeError, ValueError) as exc:
        raise ValueError("maxSentences must be an integer") from exc
    if max_sentences < 1 or max_sentences > 20:
        raise ValueError("maxSentences must be between 1 and 20")

    labelled = label_lines(text)

    responsibilities = [line for line, label in labelled if label == "responsibility"]
    requirement_lines = [line for line, label in labelled if label == "requirement"]
    nice_to_have = [line for line, label in labelled if label == "nice_to_have"]
    prose = [line for line, label in labelled if label in ("summary", "other")]

    sentences = candidate_sentences(prose) or candidate_sentences([text])
    summary_sentences = summarize(sentences, k=max_sentences)

    requirements: list[dict[str, Any]] = []
    seen: set[str] = set()
    for label, required in [(r, True) for r in requirement_lines] + [
        (r, False) for r in nice_to_have
    ]:
        key = label.lower()
        if key in seen:
            continue
        seen.add(key)
        aliases = [name for _s, _e, name in lexicon_spans(label, LEXICON)]
        kind = _kind_for(label, aliases)
        requirements.append(
            {
                "label": label,
                # Guard the contract at the boundary rather than trusting the
                # classifier: an unexpected kind is dropped silently by Go.
                "kind": kind if kind in VALID_KINDS else "other",
                "required": required,
                "aliases": aliases,
            }
        )

    sparse = len(text) < _MIN_STRUCTURED_CHARS or not (
        responsibilities or requirement_lines or nice_to_have
    )

    return {
        "summary": " ".join(summary_sentences),
        "sections": {
            "responsibilities": responsibilities,
            "requirements": requirement_lines,
            "niceToHave": nice_to_have,
        },
        "requirements": requirements,
        # Spans, not a set: a skill named three times yields three hits.
        # Consumers want the distinct stack, in first-mention order.
        "skills": list(dict.fromkeys(name for _s, _e, name in lexicon_spans(text, LEXICON))),
        "engine": engine,
        "sparse": sparse,
    }


def predict(payload: dict[str, Any]) -> dict[str, Any]:
    return build_digest(payload, cascade_labels, DEFAULT_SENTENCES, "cascade")
