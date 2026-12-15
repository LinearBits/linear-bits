"""Keyword-heuristic language guesser: the honest baseline for codelang.

A first-match cascade of hallmark tokens (shebangs, ``#include``, ``fn``/
``let mut``, ``func``/``:=``, ``fun``/``val``, ``using System``, ...), the kind
of rules a hand-written detector ships. Order matters: the more specific
markers run first so C++ wins over C, TypeScript over JavaScript, and so on.
"""

import re

_RULES: tuple[tuple[str, str], ...] = (
    ("php", r"<\?php|\$this->|\becho\s+\$|\$\w+\s*=\s*\$\w+->"),
    ("bash", r"^#!.*\b(ba)?sh\b|\b(fi|esac|done)\s*$|\$\{\w+:-|\[\s+-[zfden]\s"),
    (
        "sql",
        r"(?is)^\s*(select\b.*\bfrom\b|insert\s+into\b|update\s+\w+\s+set\b|create\s+(table|index)\b"
        r"|with\s+\w+\s+as\s*\()",
    ),
    (
        "cpp",
        r"#include\s*<(iostream|vector|string|bits/stdc\+\+\.h|map|algorithm)>|\bstd::|\bcout\s*<<"
        r"|\bvector<|\btemplate\s*<",
    ),
    ("c", r"#include\s*<\w+\.h>|\bprintf\s*\(|\bmalloc\s*\(|\btypedef\s+struct\b|->\w+"),
    ("rust", r"\bfn\s+\w+\s*(<[^>]*>)?\s*\(|\blet\s+mut\b|\bimpl\b|\w+!\s*\(|\bpub\s+struct\b"),
    ("go", r"\bfunc\s+(\(\w+\s+\*?\w+\)\s*)?\w+\s*\(|:=|\bpackage\s+\w+|\bfmt\.\w+"),
    ("kotlin", r"\bfun\s+\w+|\bval\s+\w+\s*[:=]|\bdata\s+class\b|\bcompanion\s+object\b"),
    (
        "swift",
        r"\bfunc\s+\w+\s*\(.*\)\s*->|\bguard\s+let\b|\blet\s+\w+\s*=\s*\[|\bmutating\s+func\b",
    ),
    (
        "csharp",
        r"\busing\s+System\b|\bConsole\.Write|\bnamespace\s+\w+\s*$|\{\s*get;|\basync\s+Task\b"
        r"|IEnumerable<",
    ),
    (
        "java",
        r"\bpublic\s+(static\s+)?(final\s+)?(class|void|int|String)\b|System\.out\.print|\bString\[\]"
        r"|@Override|\bnew\s+\w+<>\(",
    ),
    (
        "typescript",
        r":\s*(number|string|boolean|void|Promise<)|\binterface\s+\w+\s*\{|\btype\s+\w+\s*(<[^>]*>)?\s*="
        r"|\bimport\s+type\b|\bprivate\s+readonly\b",
    ),
    ("ruby", r"\bputs\b|\.each\s+do\b|\battr_accessor\b|\bend\s*$|\bdo\s*\|"),
    ("python", r"\bdef\s+\w+\s*\(.*\)\s*:|^\s*(import|from)\s+\w+|\bprint\(|\belif\b|\bself\."),
    ("javascript", r"\b(const|let|var)\s+\w+\s*=|\bfunction\b|=>|console\.log|\bdocument\."),
)
_COMPILED = tuple((lang, re.compile(rx, re.M)) for lang, rx in _RULES)


def keyword_baseline(code: str) -> str:
    for lang, rx in _COMPILED:
        if rx.search(code):
            return lang
    return "plaintext"
