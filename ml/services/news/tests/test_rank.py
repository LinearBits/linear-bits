"""Contract tests for the news learn-to-rank endpoint (deterministic heuristic ranker).

No model artifact is present in test, so the heuristic fallback (news_reco.go blend mirror) serves —
these assert the contract shape, the ordering, and the input guards.
"""

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from linearml_news.config import NewsSettings
from linearml_news.rank import RankPredictor, candidate_features
from linearml_news.rank.features import FEATURE_NAMES
from linearml_news.rank.impressions import ImpressionFeatureConflictError
from linearml_news.serving.app import create_app


class _RecordingStore:
    def __init__(self, *, result: int | None = None, error: Exception | None = None) -> None:
        self.records = []
        self.result = result
        self.error = error

    def persist(self, records):
        self.records.extend(records)
        if self.error is not None:
            raise self.error
        return len(records) if self.result is None else self.result


def _client(api_key: str | None = None, *, store=None) -> TestClient:
    settings = NewsSettings(news_engine="hash", api={"api_key": api_key}, database_url=None)
    return TestClient(create_app(settings, impression_store=store))


def _features(**overrides: float) -> dict[str, float]:
    values = {name: 0.25 for name in FEATURE_NAMES}
    values.update(overrides)
    return values


def _impression(**overrides):
    row = {
        "request_id": "request-1",
        "owner_id": "owner-1",
        "story_id": "story-1",
        "features": _features(),
        "occurred_at": datetime(2026, 8, 1, 12, tzinfo=UTC).isoformat(),
        "surface": "foryou",
    }
    row.update(overrides)
    return row


def test_rank_orders_by_blended_signal():
    client = _client()
    body = {
        "request_id": "slate-123",
        "owner_id": "u1",
        "candidates": [
            {"story_id": "weak", "affinity": 0.1, "recency": 0.1},
            {"story_id": "strong", "affinity": 0.9, "embedding_sim": 0.9, "importance": 0.8},
            {"story_id": "mid", "popularity": 0.6, "recency": 0.6},
        ],
    }
    res = client.post("/predict/rank", json=body)
    assert res.status_code == 200
    payload = res.json()
    assert payload["request_id"] == "slate-123"
    assert payload["owner_id"] == "u1"
    assert payload["policy"] == "news-rank-heuristic-v1"
    order = [r["story_id"] for r in payload["ranked"]]
    assert order[0] == "strong"  # highest affinity + embedding + importance
    assert order[-1] == "weak"
    # Scores are monotonically non-increasing.
    scores = [r["score"] for r in payload["ranked"]]
    assert scores == sorted(scores, reverse=True)


def test_rank_empty_and_malformed():
    client = _client()
    assert client.post("/predict/rank", json={"candidates": []}).json()["ranked"] == []
    # A non-object candidate is a 422 (ValueError -> 422 in the serving layer).
    assert client.post("/predict/rank", json={"candidates": [42]}).status_code == 422
    # Over the candidate cap is rejected by pydantic (422) before the predictor runs.
    assert client.post("/predict/rank", json={"candidates": [{}] * 513}).status_code == 422


def test_rank_auth_guarded():
    client = _client(api_key="secret-token")
    body = {"candidates": [{"story_id": "s", "affinity": 0.5}]}
    assert client.post("/predict/rank", json=body).status_code == 401
    ok = client.post("/predict/rank", json=body, headers={"Authorization": "Bearer secret-token"})
    assert ok.status_code == 200


def test_feature_vector_is_clamped_and_ordered():
    feats = candidate_features({"affinity": 2.0, "embedding_sim": -1.0, "popularity": "x"})
    assert len(feats) == len(FEATURE_NAMES)
    assert feats[FEATURE_NAMES.index("affinity")] == 1.0  # clamped high
    assert feats[FEATURE_NAMES.index("embedding_sim")] == 0.0  # clamped low
    assert feats[FEATURE_NAMES.index("popularity")] == 0.0  # unparseable -> 0


def test_predictor_reports_the_deterministic_policy():
    assert RankPredictor().policy == "news-rank-heuristic-v1"


def test_fallback_weights_normalized():
    from linearml_news.rank.predict import _FALLBACK_WEIGHTS

    assert sum(_FALLBACK_WEIGHTS.values()) == pytest.approx(1.0)


def test_impression_feature_sink_is_explicitly_unavailable():
    client = _client()
    body = {"impressions": [_impression()]}
    res = client.post("/log/impression-features", json=body)
    assert res.status_code == 503
    detail = res.json()["detail"]
    assert detail["code"] == "impression_feature_sink_unavailable"
    assert detail["accepted"] == 0
    assert detail["persisted"] is False
    assert "affinity" in detail["feature_names"]


def test_impression_features_acknowledged_only_after_full_persistence():
    store = _RecordingStore()
    client = _client(store=store)
    response = client.post(
        "/log/impression-features",
        json={"impressions": [_impression()]},
    )
    assert response.status_code == 201
    assert response.json() == {
        "accepted": 1,
        "persisted": True,
        "feature_schema_version": 1,
        "feature_names": list(FEATURE_NAMES),
    }
    assert len(store.records) == 1
    assert store.records[0].request_id == "request-1"
    assert tuple(store.records[0].features) == FEATURE_NAMES


@pytest.mark.parametrize(
    ("store", "expected_status", "expected_code"),
    [
        (_RecordingStore(result=0), 503, "impression_feature_persist_incomplete"),
        (
            _RecordingStore(error=RuntimeError("database unavailable")),
            503,
            "impression_feature_persist_failed",
        ),
        (
            _RecordingStore(error=ImpressionFeatureConflictError("different retry")),
            409,
            "impression_feature_conflict",
        ),
    ],
)
def test_impression_features_never_false_acknowledge(store, expected_status, expected_code):
    response = _client(store=store).post(
        "/log/impression-features",
        json={"impressions": [_impression()]},
    )
    assert response.status_code == expected_status
    assert response.json()["detail"] == {
        "code": expected_code,
        "accepted": 0,
        "persisted": False,
    }


@pytest.mark.parametrize(
    "impressions",
    [
        [],
        [_impression(features={name: 0.2 for name in FEATURE_NAMES if name != "social"})],
        [_impression(features={**_features(), "unknown": 0.2})],
        [_impression(features=_features(affinity=1.1))],
        [_impression(), _impression()],
    ],
)
def test_impression_features_reject_non_exact_schema(impressions):
    store = _RecordingStore()
    response = _client(store=store).post(
        "/log/impression-features",
        json={"impressions": impressions},
    )
    assert response.status_code == 422
    assert store.records == []


def test_oversized_integer_feature_does_not_fail_the_slate():
    response = _client().post(
        "/predict/rank",
        content=b'{"candidates": [{"story_id": "a", "affinity": 1' + b"0" * 400 + b"}]}",
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 200
    assert response.json()["ranked"][0]["story_id"] == "a"
