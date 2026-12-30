"""Data-drift monitoring via Evidently, with a dependency-free numpy fallback.

Evidently is optional (``linearml-core[monitoring]``). When it is installed,
:func:`drift_report` also writes an interactive HTML report; otherwise it
returns a lightweight numeric summary so callers work either way.

CLI (after ``uv sync --package linearml-core --extra monitoring``)::

    uv run linear-ml-monitor --sample --out .local/reports/sample-drift.html
"""

from __future__ import annotations

import argparse
import html
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd


def drift_report(reference: pd.DataFrame, current: pd.DataFrame, out_html: Path) -> dict[str, Any]:
    """Return a drift summary; write an Evidently HTML report when available."""
    out_html = Path(out_html)
    out_html.parent.mkdir(parents=True, exist_ok=True)
    try:
        report, preset_cls = _evidently_report_api()
        built = report(metrics=[preset_cls()])
        built.run(reference_data=reference, current_data=current)
        built.save_html(str(out_html))
        drift = built.as_dict().get("metrics", [{}])[0].get("result", {})
        return {
            "engine": "evidently",
            "n_drifted": drift.get("number_of_drifted_columns"),
            "share_drifted": drift.get("share_of_drifted_columns"),
            "html": str(out_html),
        }
    except Exception:
        summary = _numeric_drift(reference, current)
        _write_fallback_html(out_html, summary)
        summary["html"] = str(out_html)
        return summary


def _evidently_report_api() -> tuple[Any, Any]:
    """Return ``(Report, DataDriftPreset)`` for Evidently 0.4+ or 0.7 legacy."""
    try:
        from evidently.metric_preset import DataDriftPreset
        from evidently.report import Report

        return Report, DataDriftPreset
    except ImportError:
        from evidently.legacy.metric_preset import DataDriftPreset
        from evidently.legacy.report import Report

        return Report, DataDriftPreset


def sample_frames(*, n: int = 500, seed: int = 7) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Synthetic reference/current frames with intentional numeric drift."""
    rng = np.random.default_rng(seed)
    reference = pd.DataFrame(
        {
            "feature_a": rng.normal(0.0, 1.0, n),
            "feature_b": rng.normal(10.0, 2.0, n),
            "feature_c": rng.integers(0, 5, n),
        }
    )
    current = pd.DataFrame(
        {
            "feature_a": rng.normal(0.6, 1.1, n),
            "feature_b": rng.normal(11.5, 2.4, n),
            "feature_c": rng.integers(0, 6, n),
        }
    )
    return reference, current


def write_sample_report(out_html: Path, *, n: int = 500) -> dict[str, Any]:
    """Generate a sample drift report under ``out_html`` and return the summary."""
    reference, current = sample_frames(n=n)
    return drift_report(reference, current, Path(out_html))


def _numeric_drift(reference: pd.DataFrame, current: pd.DataFrame) -> dict[str, Any]:
    """Population-stability-style drift over shared numeric columns (no deps)."""
    shared = [
        c
        for c in reference.columns
        if c in current.columns
        and pd.api.types.is_numeric_dtype(reference[c])
        and pd.api.types.is_numeric_dtype(current[c])
    ]
    per_column: dict[str, float] = {}
    unavailable_columns = []
    for col in shared:
        ref = reference[col].to_numpy(dtype=float, na_value=np.nan)
        cur = current[col].to_numpy(dtype=float, na_value=np.nan)
        ref = ref[np.isfinite(ref)]
        cur = cur[np.isfinite(cur)]
        if not len(ref) or not len(cur):
            unavailable_columns.append(col)
            continue
        score = float(abs(cur.mean() - ref.mean()) / (ref.std() or 1.0))
        if np.isfinite(score):
            per_column[col] = score
        else:
            unavailable_columns.append(col)
    drifted = {c: v for c, v in per_column.items() if v > 0.2}
    return {
        "engine": "numeric_fallback",
        "n_columns": len(per_column),
        "n_drifted": len(drifted),
        "share_drifted": len(drifted) / len(per_column) if per_column else None,
        "per_column_zscore": per_column,
        "unavailable_columns": unavailable_columns,
    }


def _write_fallback_html(out_html: Path, summary: dict[str, Any]) -> None:
    """Minimal HTML so ``--out`` always produces a browsable file."""
    body = html.escape(json.dumps(summary, indent=2, allow_nan=False))
    out_html.write_text(
        "<!doctype html><html><head><meta charset='utf-8'>"
        "<title>LinearML drift (numeric fallback)</title></head>"
        f"<body><h1>Drift report (numeric fallback)</h1>"
        f"<pre>{body}</pre></body></html>\n",
        encoding="utf-8",
    )


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint for ``linear-ml-monitor`` / ``python -m linearml_core.monitoring``."""
    parser = argparse.ArgumentParser(description="LinearML drift monitoring")
    parser.add_argument(
        "--sample",
        action="store_true",
        help="Generate a synthetic reference/current pair and write a drift report",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(".local/reports/sample-drift.html"),
        help="HTML report output path (default: .local/reports/sample-drift.html)",
    )
    parser.add_argument("--n", type=int, default=500, help="Rows per sample frame")
    parser.add_argument(
        "--reference",
        type=Path,
        help="CSV path for reference data (requires --current)",
    )
    parser.add_argument(
        "--current",
        type=Path,
        help="CSV path for current data (requires --reference)",
    )
    args = parser.parse_args(argv)

    if args.sample:
        summary = write_sample_report(args.out, n=args.n)
    elif args.reference and args.current:
        summary = drift_report(
            pd.read_csv(args.reference),
            pd.read_csv(args.current),
            args.out,
        )
    else:
        parser.error("pass --sample, or both --reference and --current")
        return 2

    sys.stdout.write(json.dumps(summary, indent=2) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
