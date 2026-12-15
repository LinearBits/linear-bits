from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient
from linearml_core.config import Settings

from linearml_pad.education.lexicon import education_spans
from linearml_pad.jobdigest.runtime import predict as jobdigest_predict
from linearml_pad.serving.app import create_app


def test_education_spans_is_near_linear_on_dense_years() -> None:
    text = "2020 " * 4000
    started = time.monotonic()
    spans = education_spans(text)
    elapsed = time.monotonic() - started
    assert len(spans) == 4000
    assert elapsed < 1.0


@pytest.mark.parametrize("bad_max", [True, False, float("inf"), 0, 21, -1])
def test_jobdigest_rejects_invalid_or_unbounded_max_sentences(bad_max: object) -> None:
    with pytest.raises(ValueError, match="maxSentences"):
        jobdigest_predict({"text": "Build distributed systems.", "maxSentences": bad_max})


def test_pad_413_includes_request_id() -> None:
    app = create_app(Settings(environment="development", api_key=None))
    with TestClient(app) as client:
        response = client.post(
            "/predict/education",
            content=b"x" * (1_048_576 + 16),
            headers={"Content-Type": "application/json"},
        )
    assert response.status_code == 413
    assert response.headers.get("X-Request-Id")
