from __future__ import annotations

import time

import pytest
from fastapi.testclient import TestClient
from linearml_core.config import Settings

from linearml_pad.education.lexicon import education_spans
from linearml_pad.feedback_triage.rules import keyword_baseline
from linearml_pad.jobdigest.runtime import predict as jobdigest_predict
from linearml_pad.serving.app import create_app
from linearml_pad.serving.deterministic import PREDICTORS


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


def test_jobdigest_rejects_text_that_cannot_be_echoed() -> None:
    with TestClient(create_app(Settings(environment="development", api_key=None))) as client:
        response = client.post(
            "/predict/jobdigest",
            content=b'{"text": "Senior engineer \\ud800 with five years of Python experience."}',
            headers={"Content-Type": "application/json"},
        )
    assert response.status_code == 422
    assert "valid Unicode" in response.json()["detail"]["message"]


@pytest.mark.parametrize(
    ("line", "kind"),
    [
        ("Mastery of distributed systems", "other"),
        ("Scrum master experience a plus", "other"),
        ("High degree of autonomy", "other"),
        ("Master's or PhD in a related field", "education"),
        ("Master of Science", "education"),
        ("Bachelor's degree in CS", "education"),
        ("BA or master degree", "education"),
    ],
)
def test_jobdigest_reads_education_from_degrees_only(line: str, kind: str) -> None:
    digest = jobdigest_predict({"text": f"Requirements:\n- {line}\n"})
    assert digest["requirements"][0]["kind"] == kind


@pytest.mark.parametrize(
    ("text", "category"),
    [
        ("The flashcard deck will not flip", "other"),
        ("Please add a way to flag a question", "feature_request"),
        ("The debugger is great", "praise"),
        ("My card was declined", "billing"),
        ("Pages are lagging", "performance"),
        ("The editor doesn\u2019t work", "bug"),
    ],
)
def test_feedback_keywords_match_whole_word_starts(text: str, category: str) -> None:
    assert keyword_baseline(text) == category


@pytest.mark.parametrize(
    ("offset", "weekday", "hour"),
    [(330, 0, 16), (-210, 0, 7), (120, 0, 12), (0, 0, 10), (840, 1, 0)],
)
def test_study_time_uses_the_local_hour_in_half_hour_zones(
    offset: int, weekday: int, hour: int
) -> None:
    result = PREDICTORS["study_time"](
        {"timestamps": ["2026-01-05T10:45:00Z"], "tz_offset_minutes": offset}
    )
    assert (result["top_slots"][0]["weekday"], result["top_slots"][0]["hour"]) == (weekday, hour)
