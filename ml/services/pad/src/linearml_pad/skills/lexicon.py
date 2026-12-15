"""Canonical skill lexicon, ported from linear-job-oss's jobDigest.ts ``SKILL_LEXICON``.

Kept in the source order of the TypeScript table (roughly: how strongly a hit
signals the tech stack). Alias regexes are translated verbatim; each entry is
``(canonical_name, compiled_alias_pattern)``.
"""

import bisect
import re

LexiconEntry = tuple[str, re.Pattern[str]]
Span = tuple[int, int, str]


def _entry(name: str, pattern: str) -> LexiconEntry:
    return name, re.compile(pattern, re.IGNORECASE)


LEXICON: list[LexiconEntry] = [
    # languages
    _entry("TypeScript", r"\btypescript\b"),
    _entry("JavaScript", r"\bjavascript\b|\bes6\b"),
    _entry("Python", r"\bpython\b"),
    _entry("Go", r"\b(?:golang|(?<!on the )\bgo\b(?! to| live| public|-to-market))\b"),
    _entry("Rust", r"\brust\b"),
    _entry("Java", r"\bjava\b(?!script)"),
    _entry("Kotlin", r"\bkotlin\b"),
    _entry("Swift", r"\bswift\b"),
    _entry("C++", r"\bc\+\+"),
    _entry("C#", r"(?<![\w#])c#|(?<![@\w/.])\.net\b|\basp\.net\b"),
    _entry("Ruby", r"\bruby\b(?:\s+on\s+rails)?"),
    _entry("PHP", r"\bphp\b"),
    _entry("Scala", r"\bscala\b"),
    _entry("Elixir", r"\belixir\b"),
    _entry("SQL", r"\bsql\b"),
    # frontend
    _entry("React", r"\breact(?:\.js)?\b"),
    _entry("Next.js", r"\bnext\.?js\b"),
    _entry("Vue", r"\bvue(?:\.js)?\b"),
    _entry("Angular", r"\bangular\b"),
    _entry("Svelte", r"\bsvelte\b"),
    _entry("GraphQL", r"\bgraphql\b"),
    _entry("Tailwind", r"\btailwind\b"),
    # backend / data
    _entry("Node.js", r"\bnode(?:\.js)?\b"),
    _entry("Django", r"\bdjango\b"),
    _entry("Rails", r"\brails\b"),
    _entry("Spring", r"\bspring boot\b|\bspring\b"),
    _entry("PostgreSQL", r"\bpostgres(?:ql)?\b"),
    _entry("MySQL", r"\bmysql\b"),
    _entry("MongoDB", r"\bmongodb\b"),
    _entry("Redis", r"\bredis\b"),
    _entry("Kafka", r"\bkafka\b"),
    _entry("Elasticsearch", r"\belasticsearch\b"),
    _entry("Spark", r"\b(?:apache )?spark\b"),
    _entry("Airflow", r"\bairflow\b"),
    _entry("dbt", r"\bdbt\b"),
    _entry("Snowflake", r"\bsnowflake\b"),
    # cloud / infra
    _entry("AWS", r"\baws\b|amazon web services"),
    _entry("GCP", r"\bgcp\b|google cloud"),
    _entry("Azure", r"\bazure\b"),
    _entry("Kubernetes", r"\bkubernetes\b|\bk8s\b"),
    _entry("Docker", r"\bdocker\b"),
    _entry("Terraform", r"\bterraform\b"),
    _entry("CI/CD", r"\bci/?cd\b"),
    # ai / ml
    _entry("Machine Learning", r"\bmachine learning\b|\bml\b"),
    _entry("PyTorch", r"\bpytorch\b"),
    _entry("TensorFlow", r"\btensorflow\b"),
    _entry("LLMs", r"\bllms?\b|large language model"),
    _entry("NLP", r"\bnlp\b|natural language processing"),
    _entry("Computer Vision", r"\bcomputer vision\b"),
]


def lexicon_spans(text: str, lexicon: list[LexiconEntry] | None = None) -> list[Span]:
    """All lexicon matches as ``(start, end, canonical)``; longest match wins on overlap."""
    if not text:
        return []
    entries = LEXICON if lexicon is None else lexicon
    candidates: list[Span] = []
    for name, pattern in entries:
        candidates.extend((m.start(), m.end(), name) for m in pattern.finditer(text))
    chosen: list[Span] = []
    starts: list[int] = []
    # Longest span first (stable sort, so ties fall back to lexicon order);
    # maintain chosen sorted by start so overlap checks are O(log M).
    for start, end, name in sorted(candidates, key=lambda c: (c[0] - c[1], c[0])):
        pos = bisect.bisect_left(starts, start)
        if pos > 0 and chosen[pos - 1][1] > start:
            continue
        if pos < len(chosen) and end > chosen[pos][0]:
            continue
        starts.insert(pos, start)
        chosen.insert(pos, (start, end, name))
    return chosen
