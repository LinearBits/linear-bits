from __future__ import annotations

from pathlib import Path

import pandas as pd

from linearml_core.monitoring import (
    _numeric_drift,
    _write_fallback_html,
    sample_frames,
    write_sample_report,
)


def test_sample_frames_have_matching_columns() -> None:
    reference, current = sample_frames(n=50)
    assert list(reference.columns) == list(current.columns)
    assert len(reference) == 50
    assert len(current) == 50


def test_write_sample_report_creates_html(tmp_path: Path) -> None:
    out = tmp_path / "drift.html"
    summary = write_sample_report(out, n=80)
    assert out.is_file()
    assert summary["html"] == str(out)
    assert summary["engine"] in {"evidently", "numeric_fallback"}
    assert summary["n_drifted"] is not None


def test_numeric_fallback_writes_html(tmp_path: Path) -> None:
    reference, current = sample_frames(n=40)
    summary = _numeric_drift(reference, current)
    assert summary["engine"] == "numeric_fallback"
    assert summary["n_columns"] == 3
    out = tmp_path / "fallback.html"
    _write_fallback_html(out, summary)
    assert out.is_file()
    assert "numeric fallback" in out.read_text(encoding="utf-8").lower()


def test_numeric_fallback_marks_columns_with_no_measurements_unavailable(tmp_path: Path) -> None:
    reference = pd.DataFrame({"missing <metric>": [float("nan")], "value": [0.0]})
    current = pd.DataFrame({"missing <metric>": [float("inf")], "value": [5.0]})
    summary = _numeric_drift(reference, current)
    assert summary["unavailable_columns"] == ["missing <metric>"]
    assert summary["n_columns"] == summary["n_drifted"] == 1
    assert summary["share_drifted"] == 1.0
    assert _numeric_drift(reference[["missing <metric>"]], current)["share_drifted"] is None

    out = tmp_path / "drift.html"
    _write_fallback_html(out, summary)
    assert "missing &lt;metric&gt;" in out.read_text(encoding="utf-8")
