from __future__ import annotations

import time

from linearml_resume.extractors.common import ExtractionContext
from linearml_resume.extractors.textual import RTFExtractor
from linearml_resume.extractors.types import ExtractInput
from linearml_resume.parsers.common import _project_blocks
from linearml_resume.parsers.education import _parse_education
from linearml_resume.parsers.patterns import Entity, NLPAnnotations


def test_parse_education_deduplicates_entities_and_caps_blocks() -> None:
    lines = ["MBA"] * 2000
    annotations = NLPAnnotations(
        engine_id="test",
        entities=tuple(Entity(text="MBA", label="DEGREE") for _ in range(2000)),
    )
    started = time.monotonic()
    entries, _ = _parse_education(lines, annotations)
    elapsed = time.monotonic() - started
    assert len(entries) <= 200
    assert elapsed < 0.5


def test_project_blocks_is_linear_on_large_non_bullet_sections() -> None:
    lines = ["Project title line"] * 3000
    started = time.monotonic()
    blocks = _project_blocks(lines)
    elapsed = time.monotonic() - started
    assert len(blocks) == 1
    assert elapsed < 0.25


def test_rtf_extractor_deduplicates_many_hyperlinks_linearly() -> None:
    link = r'{\field{\*\fldinst{HYPERLINK "https://example.com/a"}}{\fldrslt{a}}}'
    raw = (r"{\rtf1\ansi Hello " + (link * 5000) + "}").encode("latin-1")
    extractor = RTFExtractor()
    context = ExtractionContext.from_timeout(5.0)
    source = ExtractInput(name="resume.rtf", media_type="application/rtf", data=raw)
    started = time.monotonic()
    result = extractor.extract(source, context)
    elapsed = time.monotonic() - started
    assert "https://example.com/a" in result.text
    assert result.metrics["links"] == 1
    assert elapsed < 1.0
