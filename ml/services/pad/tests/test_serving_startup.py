import builtins
from datetime import date, timedelta

import pytest
from fastapi.testclient import TestClient
from linearml_core import registry
from linearml_core.config import Settings

from linearml_pad.cli import main
from linearml_pad.serving.app import create_app

API_KEY = {"X-API-Key": "test-pad-key"}
CAPABILITIES = [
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


@pytest.fixture
def client(tmp_path, monkeypatch):
    def unexpected(*_args, **_kwargs):
        raise AssertionError("the Pad service must not read model artifacts")

    for name in (
        "latest_artifact",
        "list_artifacts",
        "verify_artifact_checksums",
        "verify_artifact_dir",
    ):
        monkeypatch.setattr(registry, name, unexpected)

    real_import = builtins.__import__

    def no_model_import(name, *args, **kwargs):
        package = name.split(".", 1)[0]
        if package in {
            "joblib",
            "sklearn",
            "spacy",
            "tensorflow",
            "torch",
            "transformers",
            "xgboost",
        } or (package == "linearml_pad" and name.endswith((".dataset", ".train"))):
            raise AssertionError(f"unexpected import of {name}")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", no_model_import)
    (tmp_path / "text_embed").mkdir()
    with TestClient(
        create_app(
            Settings(environment="production", artifact_root=tmp_path, api_key=API_KEY["X-API-Key"])
        )
    ) as test_client:
        yield test_client


def test_ready_without_artifacts_and_only_advertises_deterministic_capabilities(client):
    health, ready, manifest = (client.get(path) for path in ("/healthz", "/readyz", "/manifest"))
    for response in (health, ready, manifest):
        assert response.status_code == 200
    assert health.json()["trained"] == []
    assert ready.json()["ready"]
    assert ready.json()["mode"] == "deterministic"
    assert manifest.json()["capabilities"] == CAPABILITIES
    assert client.get("/models").status_code == 401
    assert client.get("/models", headers=API_KEY).json() == []
    detail = client.get("/models/skills", headers=API_KEY)
    assert detail.status_code == 404
    assert detail.json()["detail"]["code"] == "no_artifact"


def test_retired_models_and_indexed_near_duplicates_return_explicit_status(client):
    for module, payload in (
        ("text_embed", {"texts": ["test"]}),
        ("neardup", {"text": "test"}),
        ("spellfix", {"query": "pyhton"}),
        ("prereq_graph", {"skills": []}),
    ):
        response = client.post(f"/predict/{module}", headers=API_KEY, json=payload)
        assert response.status_code == 410
        assert response.json()["detail"]["code"] == "capability_retired"
    assert client.post("/predict/skills", json={"text": "Python"}).status_code == 401
    assert client.post("/predict/missing", headers=API_KEY, json={}).status_code == 404
    assert client.post("/predict/neardup", headers=API_KEY, json={}).status_code == 422


def test_cli_does_not_offer_model_training(capsys):
    assert main(["modules"]) == 0
    assert capsys.readouterr().out.splitlines() == CAPABILITIES
    for command in ("train", "train-all", "serve-pipelines", "register-models"):
        with pytest.raises(SystemExit, match="2"):
            main([command])


def test_jobdigest_rules_ignore_legacy_model_override(monkeypatch):
    from linearml_pad.jobdigest.runtime import predict

    monkeypatch.setenv("LINEAR_ML_JOBDIGEST_FORCE_MODEL", "1")
    monkeypatch.setenv("LINEAR_ML_JOBDIGEST_FORCE_MODEL_ACK", "1")
    result = predict({"text": "Requirements:\n- Python and PostgreSQL experience."})

    assert result["engine"] == "cascade"
    assert result["skills"] == ["Python", "PostgreSQL"]
    assert result["requirements"][0]["aliases"] == ["Python", "PostgreSQL"]


def test_batch_duplicates_use_only_current_request_data():
    from linearml_pad.neardup.runtime import predict

    text = "A reproducible example using Python queues"
    assert predict({"texts": [text, text], "threshold": 1})["groups"] == [[0, 1]]
    assert predict({"texts": [text], "threshold": 1})["groups"] == []


@pytest.mark.parametrize(
    ("module", "payload", "expected"),
    [
        (
            "anomaly",
            {
                "series": [
                    {"date": (date(2026, 1, 1) + timedelta(days=i)).isoformat(), "value": 25}
                    for i in range(21)
                ]
            },
            {"trend": "flat"},
        ),
        ("codelang", {"code": "package main\nfunc main() { }"}, {"lang": "go", "engine": "rules"}),
        ("education", {"text": "Bachelor of Science in Computer Science"}, {"engine": "lexicon"}),
        ("feedback_triage", {"text": "The program crashes on every launch."}, {"engine": "rules"}),
        (
            "fsrs",
            {"reviews": [{"problem_id": "test", "rating": 3} for _ in range(42)]},
            {"scope": "default", "requested_review_count": 41},
        ),
        ("jobdigest", {"text": "Requirements:\n- Python experience"}, {"engine": "cascade"}),
        (
            "neardup",
            {
                "texts": [
                    "A reproducible example using Python queues",
                    "A reproducible example using Python queues",
                ]
            },
            {"groups": [[0, 1]]},
        ),
        (
            "plan_pacing",
            {
                "total_items": 10,
                "completed_at": [],
                "started_at": "2026-01-01T00:00:00Z",
                "today": "2026-01-07",
            },
            {"remaining": 10},
        ),
        ("roles", {"title": "Backend Software Engineer"}, {"engine": "rules"}),
        (
            "sentiment",
            {"text": "Thank you, the explanation is excellent"},
            {
                "results": [
                    {"label": "positive", "score": 0.707107, "engine": "lexicon", "p": {}},
                ]
            },
        ),
        ("skills", {"text": "Python and PostgreSQL"}, {"engine": "lexicon"}),
        (
            "study_time",
            {"timestamps": ["2026-01-05T13:00:00Z", "2026-01-12T13:00:00Z"]},
            {"reminder_hour_local": 13},
        ),
        (
            "study_time",
            {"timestamps": []},
            {"top_slots": [], "reminder_hour_local": None, "confidence": 0.0},
        ),
    ],
)
def test_model_free_http_capabilities(client, module, payload, expected):
    response = client.post(f"/predict/{module}", headers=API_KEY, json=payload)
    assert response.status_code == 200, response.text
    body = response.json()
    assert {key: body[key] for key in expected} == expected
