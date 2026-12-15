"""Rule cascade for job-description structure.

A port of linear-job-oss's ``src/shell/jobs/data/jobDigest.ts`` — the same ordered
heading rules, bullet regex, and "does this read like a requirement" test —
following the precedent set by ``roles/weak_labels.py`` porting
``roleTaxonomy.ts``.

It serves three purposes, and it is important they stay distinct:

1. It is the **weak-label source** for training the line classifier.
2. It is the **baseline** the trained model must beat before its output is
   allowed to render (see ``train.py``).
3. It is the **permanent fallback**, mirrored again in Go
   (``internal/jobs/jobsections.go``) so requirement extraction works with no
   Python service running at all.

Because (1) and (2) share a source, a naive holdout would score the model
against the very labels the baseline produced — the trap this repo already fell
into with ``skills`` and ``roles`` (f1 1.0, ``beats_baseline: null``). The
ablation in ``train.py`` is what escapes it: headings are stripped from the
evaluation input so the cascade loses the cue it depends on, and the model has
to have learned something else to win.
"""

from __future__ import annotations

import re

# Ordered exactly as HEADING_RULES in jobDigest.ts. Order is load-bearing:
# nice-to-have is tested before requirements ("preferred qualifications"
# contains "qualification"), and ignored sections are matched so their bullets
# do not spill into whichever bucket preceded them.
HEADING_RULES: list[tuple[str, re.Pattern[str]]] = [
    (
        "benefit",
        re.compile(
            r"\b(benefits?|perks|what we offer|why (join|you'?ll love)|compensation|our offer"
            r"|about (us|the company|the team|company|our)|who we are|our mission"
            r"|equal opportunity|eeo)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "nice_to_have",
        re.compile(
            r"\b(nice[- ]to[- ]haves?|bonus(es)?|preferred|pluses|great to have|good to have"
            r"|even better|it'?s a plus|extra credit)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "requirement",
        re.compile(
            r"\b(requirements?|qualifications?|what we'?re looking for|what we look for"
            r"|who you are|about you|you('?ll| will) (have|need|bring)|you have|you bring"
            r"|what you bring|must[- ]haves?|minimum|basic qualifications?"
            r"|the ideal candidate|skills? (and|&) experience|experience (required|we'?d)"
            r"|we'?d love)\b",
            re.IGNORECASE,
        ),
    ),
    (
        "responsibility",
        re.compile(
            r"\b(responsibilit|what you'?ll do|what you will do|the role|role overview"
            r"|day[- ]to[- ]day|in this role|your impact|what you'?ll be doing"
            r"|about the role|key duties|the opportunity|what you'?ll own)\b",
            re.IGNORECASE,
        ),
    ),
]

SECTION_LABELS: tuple[str, ...] = (
    "summary",
    "responsibility",
    "requirement",
    "nice_to_have",
    "benefit",
    "other",
)

# The dashes really are distinct glyphs: postings paste in en/em dashes as bullet
# markers, and the class must match the ones jobDigest.ts matches.
BULLET_RE = re.compile(r"^\s*([-–—•‣◦*·▪]|\d+[.)])\s+")  # noqa: RUF001
_ENDS_WITH_COLON = re.compile(r":\s*$")

# Mirrors looksLikeRequirement in jobDigest.ts.
REQUIREMENT_CUE_RE = re.compile(
    r"\b(\d+\+?\s*years|experience (with|in|of)|proficien|strong (background|understanding"
    r"|knowledge)|degree|bs/ms|b\.s\.|m\.s\.|bachelor|master|familiar(ity)? with|expertise"
    r"|track record|ability to|solid understanding|deep (knowledge|understanding))\b",
    re.IGNORECASE,
)

MAX_HEADING_CHARS = 80


def heading_bucket(line: str) -> str | None:
    """Return the section a heading line opens, or None if it is not a heading."""
    if len(line) > MAX_HEADING_CHARS:
        return None
    for bucket, pattern in HEADING_RULES:
        if pattern.search(line):
            return bucket
    # A short colon-terminated line opens a section we do not recognize. Bucket
    # it as "other" so its bullets are not misfiled under the previous heading.
    if _ENDS_WITH_COLON.search(line) and len(line.split()) <= 8:
        return "other"
    return None


def is_bullet(line: str) -> bool:
    return bool(BULLET_RE.match(line))


def strip_bullet(line: str) -> str:
    return BULLET_RE.sub("", line).strip()


def cascade_labels(description: str) -> list[tuple[str, str]]:
    """Label every non-empty line of a posting: ``[(line, label), ...]``.

    Heading lines are dropped rather than labelled — they are the cue, not the
    content, and keeping them would let the classifier memorize the very tokens
    the ablation removes.
    """
    out: list[tuple[str, str]] = []
    current: str | None = None
    seen_heading = False
    summary_lines = 0

    for raw in description.replace("\r\n", "\n").split("\n"):
        line = raw.strip()
        if not line:
            continue

        if is_bullet(line):
            body = strip_bullet(line)
            if not body:
                continue
            bucket = current
            if bucket is None:
                bucket = "requirement" if REQUIREMENT_CUE_RE.search(body) else "responsibility"
            out.append((body, bucket))
            continue

        bucket = heading_bucket(line)
        if bucket is not None:
            seen_heading = True
            current = bucket
            continue

        # Leading prose, before any heading, is the posting's own summary.
        if not seen_heading and current is None and summary_lines < 4 and len(line) > 40:
            out.append((line, "summary"))
            summary_lines += 1
        else:
            out.append((line, current or "other"))

    return out


def strip_headings(description: str) -> str:
    """Remove heading lines from a posting.

    This is the ablation: without headings the cascade has to fall back to
    REQUIREMENT_CUE_RE and bullet position alone. A trained model that cannot
    beat the cascade under this handicap has not learned anything the regex did
    not already encode, and must not ship.
    """
    kept: list[str] = []
    for raw in description.replace("\r\n", "\n").split("\n"):
        line = raw.strip()
        if line and not is_bullet(line) and heading_bucket(line) is not None:
            continue
        kept.append(raw)
    return "\n".join(kept)
