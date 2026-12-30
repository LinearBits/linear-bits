#!/usr/bin/env python
"""Report per-field education extraction precision/recall against gold fixtures.

Usage:
    python scripts/eval_education.py [--parser unified-v1|layout-v1]
                                     [--fixtures tests/fixtures/education_gold.json]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from linearml_resume.evaluation import load_fixtures, score_fixtures
from linearml_resume.parsers import default_parsers

_DEFAULT_FIXTURES = (
    Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "education_gold.json"
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--parser", choices=("unified-v1", "layout-v1"), default="unified-v1")
    parser.add_argument("--fixtures", type=Path, default=_DEFAULT_FIXTURES)
    args = parser.parse_args(argv)

    registry = default_parsers()
    engine = registry.get(args.parser)
    report = score_fixtures(engine, load_fixtures(args.fixtures))
    sys.stdout.write(json.dumps(report, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
