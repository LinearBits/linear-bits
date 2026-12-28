from __future__ import annotations

from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from linearml_core.config import Settings

from linearml_pad.serving.app import create_app
from linearml_pad.serving.deterministic import PREDICTORS

API_KEY = {"X-API-Key": "test-pad-predictors"}


@pytest.fixture(scope="module")
def client() -> TestClient:
    app = create_app(Settings(environment="production", api_key=API_KEY["X-API-Key"]))
    with TestClient(app) as test_client:
        yield test_client


def _daily_series(values: list[float], start: date = date(2026, 1, 1)) -> list[dict[str, object]]:
    return [
        {"date": (start + timedelta(days=i)).isoformat(), "value": val}
        for i, val in enumerate(values)
    ]


def test_registry_lists_all_twelve_predictors() -> None:
    assert sorted(PREDICTORS) == [
        "anomaly",
        "codelang",
        "education",
        "feedback_triage",
        "fsrs",
        "jobdigest",
        "neardup",
        "plan_pacing",
        "roles",
        "sentiment",
        "skills",
        "study_time",
    ]


def test_anomaly_detects_spike_and_validates(client: TestClient) -> None:
    series = _daily_series([10.0] * 20 + [500.0])
    resp = client.post(
        "/predict/anomaly",
        headers=API_KEY,
        json={"series": series, "metric": "solve_count", "sensitivity": "high"},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert "anomalies" in body and "trend" in body
    assert body["anomalies"]

    bad_short = client.post(
        "/predict/anomaly", headers=API_KEY, json={"series": _daily_series([1.0] * 5)}
    )
    assert bad_short.status_code == 422
    bad_sens = client.post(
        "/predict/anomaly",
        headers=API_KEY,
        json={"series": _daily_series([1.0] * 14), "sensitivity": "extreme"},
    )
    assert bad_sens.status_code == 422
    bad_missing = client.post("/predict/anomaly", headers=API_KEY, json={})
    assert bad_missing.status_code == 422


def test_codelang_single_and_batch(client: TestClient) -> None:
    single = client.post(
        "/predict/codelang",
        headers=API_KEY,
        json={"code": "def add(a, b):\n    return a + b\n"},
    )
    assert single.status_code == 200, single.text
    assert single.json()["lang"] == "python"
    assert single.json()["engine"] == "rules"

    batch = client.post(
        "/predict/codelang",
        headers=API_KEY,
        json={"snippets": ["package main\nfunc main() {}", "SELECT 1 FROM users;"]},
    )
    assert batch.status_code == 200, batch.text
    assert [row["lang"] for row in batch.json()["results"]] == ["go", "sql"]

    empty = client.post("/predict/codelang", headers=API_KEY, json={"snippets": []})
    assert empty.status_code == 200
    assert empty.json() == {"results": []}

    assert (
        client.post(
            "/predict/codelang",
            headers=API_KEY,
            json={"code": "x", "snippets": ["y"]},
        ).status_code
        == 422
    )
    assert client.post("/predict/codelang", headers=API_KEY, json={}).status_code == 422


def test_education_extracts_degrees_and_handles_empty(client: TestClient) -> None:
    resp = client.post(
        "/predict/education",
        headers=API_KEY,
        json={"text": "PhD in Machine Learning, Bachelor of Science in CS."},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["engine"] == "lexicon"
    assert len(body["education"]) >= 2

    empty = client.post("/predict/education", headers=API_KEY, json={"text": ""})
    assert empty.status_code == 200
    assert empty.json()["education"] == []

    bad = client.post("/predict/education", headers=API_KEY, json={"text": 123})
    assert bad.status_code == 422


def test_feedback_triage_single_and_batch(client: TestClient) -> None:
    single = client.post(
        "/predict/feedback_triage",
        headers=API_KEY,
        json={"text": "Checkout crashed and charged my card twice!"},
    )
    assert single.status_code == 200, single.text
    assert single.json()["engine"] == "rules"
    assert "category" in single.json() and "priority" in single.json()

    batch = client.post(
        "/predict/feedback_triage",
        headers=API_KEY,
        json={
            "items": [
                {"id": "f1", "text": "Great debugger, love it!"},
                {"id": "f2", "text": "Please add dark mode export."},
            ]
        },
    )
    assert batch.status_code == 200, batch.text
    ids = [row["id"] for row in batch.json()["results"]]
    assert ids == ["f1", "f2"]

    assert (
        client.post(
            "/predict/feedback_triage",
            headers=API_KEY,
            json={"text": "hi", "items": []},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/predict/feedback_triage",
            headers=API_KEY,
            json={"items": [{"id": "", "text": "bad"}]},
        ).status_code
        == 422
    )


def test_fsrs_counts_card_transitions_and_validates(client: TestClient) -> None:
    resp = client.post(
        "/predict/fsrs",
        headers=API_KEY,
        json={
            "reviews": [
                {"problem_id": "p1", "rating": 3, "elapsed_days": 0},
                {"problem_id": "p1", "rating": 4, "elapsed_days": 2.5},
                {"problem_id": "p2", "rating": 2, "elapsed_days": 1},
                {"problem_id": "p2", "rating": 3, "elapsed_days": 3},
            ]
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["scope"] == "default"
    assert body["requested_review_count"] == 2
    assert isinstance(body["w"], list) and body["w"]

    empty = client.post("/predict/fsrs", headers=API_KEY, json={})
    assert empty.status_code == 200
    assert empty.json()["requested_review_count"] == 0

    bad_rating = client.post(
        "/predict/fsrs",
        headers=API_KEY,
        json={"reviews": [{"problem_id": "p1", "rating": 5}]},
    )
    assert bad_rating.status_code == 422
    bad_elapsed = client.post(
        "/predict/fsrs",
        headers=API_KEY,
        json={"reviews": [{"problem_id": "p1", "rating": 3, "elapsed_days": -1}]},
    )
    assert bad_elapsed.status_code == 422


def test_jobdigest_structured_and_sparse(client: TestClient) -> None:
    jd = (
        "About the role: We build reliable payment APIs.\n\n"
        "Responsibilities:\n"
        "- Design and ship backend services in Go and Python.\n"
        "- Partner with product and security teams on architecture.\n\n"
        "Requirements:\n"
        "- 5 years of experience with PostgreSQL and Kubernetes.\n"
        "- Bachelor of Science in Computer Science.\n\n"
        "Nice to have:\n"
        "- Experience with Terraform and Redis.\n"
        "Additional context ensures this posting clears the structured length threshold."
    )
    resp = client.post("/predict/jobdigest", headers=API_KEY, json={"text": jd, "maxSentences": 2})
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["engine"] == "cascade"
    assert body["sparse"] is False
    assert "PostgreSQL" in body["skills"]
    assert body["requirements"]

    sparse = client.post("/predict/jobdigest", headers=API_KEY, json={"text": "Hiring Python dev."})
    assert sparse.status_code == 200
    assert sparse.json()["sparse"] is True

    assert (
        client.post("/predict/jobdigest", headers=API_KEY, json={"text": "   "}).status_code == 422
    )
    assert (
        client.post(
            "/predict/jobdigest", headers=API_KEY, json={"text": "Hi", "maxSentences": 0}
        ).status_code
        == 422
    )


def test_neardup_groups_retired_mode_and_validation(client: TestClient) -> None:
    text_a = "Distributed consensus with Raft and replicated state machines"
    text_b = "Completely unrelated sourdough bread baking recipe and starter tips"
    resp = client.post(
        "/predict/neardup",
        headers=API_KEY,
        json={"texts": [text_a, text_a, text_b], "threshold": 0.8},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["groups"] == [[0, 1]]
    assert body["pairs"]

    retired = client.post("/predict/neardup", headers=API_KEY, json={"text": text_a})
    assert retired.status_code == 410
    assert retired.json()["detail"]["code"] == "capability_retired"

    both = client.post(
        "/predict/neardup", headers=API_KEY, json={"text": text_a, "texts": [text_a]}
    )
    assert both.status_code == 422
    bad_thresh = client.post(
        "/predict/neardup", headers=API_KEY, json={"texts": [text_a], "threshold": 1.5}
    )
    assert bad_thresh.status_code == 422


def test_plan_pacing_statuses_and_validation(client: TestClient) -> None:
    done = client.post(
        "/predict/plan_pacing",
        headers=API_KEY,
        json={
            "total_items": 2,
            "completed_at": ["2026-01-02T10:00:00Z", "2026-01-03T10:00:00Z"],
            "started_at": "2026-01-01T00:00:00Z",
            "target_date": "2026-01-10",
            "today": "2026-01-04",
        },
    )
    assert done.status_code == 200, done.text
    assert done.json()["status"] == "done"
    assert done.json()["remaining"] == 0
    assert done.json()["p_on_track"] == 1.0

    in_progress = client.post(
        "/predict/plan_pacing",
        headers=API_KEY,
        json={
            "total_items": 100,
            "completed_at": ["2026-01-02T10:00:00Z"],
            "started_at": "2026-01-01T00:00:00Z",
            "target_date": "2026-01-08",
            "today": "2026-01-07",
        },
    )
    assert in_progress.status_code == 200
    assert in_progress.json()["status"] == "behind"

    assert (
        client.post(
            "/predict/plan_pacing",
            headers=API_KEY,
            json={"total_items": 0, "started_at": "2026-01-01T00:00:00Z"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/predict/plan_pacing",
            headers=API_KEY,
            json={
                "total_items": 1,
                "completed_at": ["2026-01-01T00:00:00Z", "2026-01-02T00:00:00Z"],
                "started_at": "2026-01-01T00:00:00Z",
            },
        ).status_code
        == 422
    )


@pytest.mark.parametrize(
    ("payload", "expected_role"),
    [
        ({"title": "Solutions Architect"}, "architect"),
        ({"title": "Sales Engineer"}, "other"),
        ({"title": "Machine Learning Engineer"}, "ai"),
        ({"title": "Staff Software Engineer", "department": "Data Platform"}, "data"),
        ({"title": ""}, "other"),
    ],
)
def test_roles_classification(
    client: TestClient, payload: dict[str, str], expected_role: str
) -> None:
    resp = client.post("/predict/roles", headers=API_KEY, json=payload)
    assert resp.status_code == 200, resp.text
    assert resp.json()["role"] == expected_role
    assert resp.json()["engine"] == "rules"


def test_sentiment_single_batch_and_validation(client: TestClient) -> None:
    pos = client.post(
        "/predict/sentiment",
        headers=API_KEY,
        json={"text": "This lesson is awesome and very clear"},
    )
    assert pos.status_code == 200, pos.text
    assert pos.json()["results"][0]["label"] == "positive"

    batch = client.post(
        "/predict/sentiment",
        headers=API_KEY,
        json={"texts": ["terrible awful broken experience", "table chair window"]},
    )
    assert batch.status_code == 200, batch.text
    labels = [r["label"] for r in batch.json()["results"]]
    assert labels == ["negative", "neutral"]

    assert (
        client.post(
            "/predict/sentiment", headers=API_KEY, json={"text": "hi", "texts": ["hi"]}
        ).status_code
        == 422
    )
    assert client.post("/predict/sentiment", headers=API_KEY, json={}).status_code == 422


def test_skills_extracts_multiple_spans_and_validates(client: TestClient) -> None:
    resp = client.post(
        "/predict/skills",
        headers=API_KEY,
        json={"text": "Built APIs with Python, Go, PostgreSQL, and Docker."},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["engine"] == "lexicon"
    names = {s["name"] for s in body["skills"]}
    assert {"Python", "Go", "PostgreSQL", "Docker"} <= names

    empty = client.post("/predict/skills", headers=API_KEY, json={"text": ""})
    assert empty.status_code == 200
    assert empty.json()["skills"] == []

    assert client.post("/predict/skills", headers=API_KEY, json={"text": 42}).status_code == 422


def test_study_time_merges_sessions_respects_tz_and_validates(client: TestClient) -> None:
    resp = client.post(
        "/predict/study_time",
        headers=API_KEY,
        json={
            "timestamps": [
                "2026-01-05T13:00:00Z",
                "2026-01-05T13:15:00Z",  # merges into same session
                "2026-01-12T13:00:00Z",
            ],
            "tz_offset_minutes": -300,
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["reminder_hour_local"] == 8
    assert body["confidence"] > 0

    empty = client.post("/predict/study_time", headers=API_KEY, json={"timestamps": []})
    assert empty.status_code == 200
    assert empty.json() == {"top_slots": [], "reminder_hour_local": None, "confidence": 0.0}

    assert client.post("/predict/study_time", headers=API_KEY, json={}).status_code == 422
    assert (
        client.post(
            "/predict/study_time",
            headers=API_KEY,
            json={"timestamps": ["2026-01-05T13:00:00Z"], "tz_offset_minutes": 9999},
        ).status_code
        == 422
    )
