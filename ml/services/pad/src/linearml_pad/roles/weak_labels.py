"""Weak role labels — Python port of the linear-job-oss title cascade.

Faithful mirror of ``linear-job-oss/src/shell/jobs/data/roleTaxonomy.ts``
(``classifyRole``): same 11 bucket ids, same rule ordering, same regex
semantics. Title is authoritative; department only refines an already
software-generic title and never promotes a non-engineering title.

JS -> Python notes: the TS regexes carry no ``i`` flag (input is lowercased by
``normalize`` first), so none is used here either. Patterns compile with
``re.ASCII`` because JavaScript's ``\\b``/``\\w`` are ASCII-only while Python's
default is Unicode; normalization collapses all (Unicode) whitespace to single
ASCII spaces first, so the ASCII ``\\s`` inside patterns is equivalent. JS
``.test()`` is an unanchored search, hence ``.search()`` here.
"""

import re

BUCKETS: tuple[str, ...] = (
    "ai",
    "architect",
    "frontend",
    "backend",
    "fullstack",
    "mobile",
    "devops",
    "data",
    "security",
    "software",
    "other",
)

_F = re.ASCII

# Architect first — "Solutions Architect" would otherwise be swallowed by the
# non-software rule.
ARCHITECT = re.compile(r"\barchitect(?:ure|s)?\b", _F)

# Engineering-worded titles that are not software development (pre-sales,
# support, advocacy) plus clearly non-engineering functions. Checked before the
# discipline rules.
NON_SOFTWARE = re.compile(
    r"\b(?:sales|solutions?|pre-?sales|support|customer|field|partner|implementation"
    r"|deployment|onboarding)\s+engineer(?:s|ing)?\b"
    r"|\bdeveloper\s+(?:advocat|relations|marketing)"
    r"|\bdev\s?rel\b|\brecruit|\btalent\b|\bsourcer\b|\bhuman resources\b"
    r"|\bpeople\s+(?:ops|operations|partner)\b|\boffice manager\b|\bexecutive assistant\b"
    r"|\baccount\s+(?:executive|manager|director)\b|\bbusiness development\b|\b[bs]dr\b"
    r"|\b(?:product|program|project)\s+manager\b|\bproduct owner\b|\bscrum master\b"
    r"|\bmarketing\b|\bgrowth marketer\b|\bcopywriter\b"
    r"|\bcontent\s+(?:strategist|writer|marketer|designer)\b|\bseo\b|\bsocial media\b"
    r"|\b(?:product|ux|ui/ux|graphic|brand|visual|motion|content)\s+design",
    _F,
)

AI = re.compile(
    r"\b(?:a\.?i(?:\.(?!\w)|\b)|artificial intelligence|machine learning|\bml\b|mlops|deep learning"
    r"|\bnlp\b|computer vision|\bllms?\b|generative|gen\s?ai|data scientist"
    r"|research scientist|applied scientist|research engineer)\b",
    _F,
)

SECURITY = re.compile(
    r"\b(?:security|appsec|infosec|application security|product security|cryptograph"
    r"|penetration|pen[- ]test|red team|offensive security|iam)\b",
    _F,
)

DEVOPS = re.compile(
    r"\b(?:devops|dev[- ]?ops|sre|site reliability|reliability engineer|platform engineer"
    r"|platform engineering|infrastructure|infra engineer|cloud engineer|cloud infrastructure"
    r"|systems engineer|kubernetes|observability|build (?:and release|&|engineer)"
    r"|release engineer)\b",
    _F,
)

DATA = re.compile(
    r"\b(?:data engineer|data engineering|data platform|data infrastructure"
    r"|analytics engineer|etl|data pipeline|big data|data warehouse|bi engineer)\b",
    _F,
)

MOBILE = re.compile(r"\b(?:mobile|ios|android|react native|flutter|swift|kotlin)\b", _F)

FULLSTACK = re.compile(r"\bfull[\s-]?stack\b", _F)

FRONTEND = re.compile(
    r"\b(?:front[\s-]?end|frontend|ui engineer|web engineer|javascript engineer"
    r"|typescript engineer|react engineer|angular|vue)\b",
    _F,
)

BACKEND = re.compile(
    r"\b(?:back[\s-]?end|backend|server[\s-]?side|api engineer|distributed systems"
    r"|golang engineer)\b",
    _F,
)

# Generic engineering fallback — any remaining developer-flavoured title.
SOFTWARE_GENERIC = re.compile(
    r"\b(?:software|engineer|engineering|developer|swe|sdet?|programmer|coder"
    r"|technical lead|tech lead|staff engineer|principal engineer)\b",
    _F,
)

# Discipline matchers reused to refine a generic software title from its
# department. Order mirrors the title rules (data before devops).
DEPARTMENT_DISCIPLINES: tuple[tuple[re.Pattern[str], str], ...] = (
    (AI, "ai"),
    (SECURITY, "security"),
    (DATA, "data"),
    (DEVOPS, "devops"),
    (MOBILE, "mobile"),
    (FRONTEND, "frontend"),
    (BACKEND, "backend"),
)

_WS = re.compile(r"\s+")


def _normalize(value: str) -> str:
    return _WS.sub(" ", value.lower()).strip()


def classify_role(title: str, department: str | None = None) -> str:
    """Classify a job title (optional department hint) into one of ``BUCKETS``."""
    t = _normalize(title)
    if not t:
        return "other"

    if ARCHITECT.search(t):
        return "architect"
    if NON_SOFTWARE.search(t):
        return "other"
    if AI.search(t):
        return "ai"
    if SECURITY.search(t):
        return "security"
    if DATA.search(t):
        return "data"
    if DEVOPS.search(t):
        return "devops"
    if MOBILE.search(t):
        return "mobile"
    if FULLSTACK.search(t):
        return "fullstack"
    if FRONTEND.search(t):
        return "frontend"
    if BACKEND.search(t):
        return "backend"

    if SOFTWARE_GENERIC.search(t):
        if department:
            d = _normalize(department)
            for pattern, bucket in DEPARTMENT_DISCIPLINES:
                if pattern.search(d):
                    return bucket
        return "software"
    return "other"
