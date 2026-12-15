"""Hub unit-test fixtures."""

from __future__ import annotations

import pytest


@pytest.fixture(autouse=True)
def _closed_prefect_probe(monkeypatch: pytest.MonkeyPatch) -> None:
    # Point Prefect at a closed port so a probe fails under its 2s timeout
    # instead of waiting on a half-open localhost:4200.
    monkeypatch.setenv("LINEAR_ML_HUB__PREFECT_URL", "http://127.0.0.1:9")
