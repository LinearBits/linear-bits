"""Contract tests for the news serving app.

Everything runs on the deterministic hash engines (network-free, no
``embeddings``/``nlp`` extras) — the engine and API key are injected as
explicit settings kwargs, which outrank any ambient env/.env values.
"""

import math
import threading
import time
from importlib import import_module

import pytest
from fastapi.testclient import TestClient

from linearml_news import embed, sentiment
from linearml_news.cli import main
from linearml_news.config import NewsSettings
from linearml_news.serving.app import create_app


def _client(api_key: str | None = None) -> TestClient:
    settings = NewsSettings(news_engine="hash", api={"api_key": api_key})
    return TestClient(create_app(settings))


def test_embed_contract_shape_and_normalization():
    client = _client()
    texts = ["Markets rallied today.", "Une panne massive en France.", "short"]
    body = client.post("/predict/embed", json={"texts": texts}).json()

    # Hash output must never carry the real model's identity: version 0 and a
    # suffixed name so the Go sweeps refuse to stamp hash vectors as v1.
    assert body["model"] == "paraphrase-multilingual-MiniLM-L12-v2+hash"
    assert body["model_version"] == 0
    assert body["dim"] == 384
    assert len(body["embeddings"]) == 3
    for vector in body["embeddings"]:
        assert len(vector) == 384
        assert math.isclose(sum(v * v for v in vector), 1.0, rel_tol=1e-4)


def test_embed_is_deterministic():
    client = _client()
    payload = {"texts": ["The exact same headline."]}
    first = client.post("/predict/embed", json=payload).json()["embeddings"]
    second = client.post("/predict/embed", json=payload).json()["embeddings"]
    assert first == second


def test_sentiment_contract():
    client = _client()
    texts = ["Great earnings beat expectations.", "Catastrophic flooding hit the coast."]
    response = client.post("/predict/sentiment", json={"texts": texts})

    assert response.status_code == 200
    body = response.json()
    assert body["model"] == ("lxyuan/distilbert-base-multilingual-cased-sentiments-student+hash")
    assert body["model_version"] == 0
    assert len(body["results"]) == 2
    for result in body["results"]:
        assert result["label"] in {"negative", "neutral", "positive"}
        assert -1.0 <= result["score"] <= 1.0
        assert 0.0 <= result["confidence"] <= 1.0


def test_invalid_payloads_are_422():
    client = _client()
    for endpoint in ("/predict/embed", "/predict/sentiment"):
        assert client.post(endpoint, json={}).status_code == 422
        assert client.post(endpoint, json={"texts": []}).status_code == 422
        assert client.post(endpoint, json={"texts": ["x"] * 257}).status_code == 422
        assert client.post(endpoint, json={"texts": ["y" * 2001]}).status_code == 422
        assert client.post(endpoint, json={"texts": [7]}).status_code == 422
    # Boundary values still serve.
    ok = client.post("/predict/embed", json={"texts": ["y" * 2000]})
    assert ok.status_code == 200


def test_timed_out_embedding_keeps_shared_prediction_capacity(monkeypatch):
    serving = import_module("linearml_news.serving.app")
    monkeypatch.setattr(serving, "PREDICT_CONCURRENCY", 1)
    monkeypatch.setattr(serving, "PREDICT_TIMEOUT_S", 0.15)
    started = threading.Event()
    release = threading.Event()
    finished = threading.Event()
    original = embed.embed_texts

    def blocked(*args, **kwargs):
        started.set()
        try:
            assert release.wait(timeout=5)
            return original(*args, **kwargs)
        finally:
            finished.set()

    monkeypatch.setattr(embed, "embed_texts", blocked)
    with _client() as client:
        try:
            assert client.post("/predict/embed", json={"texts": ["hello"]}).status_code == 504
            assert started.is_set()
            assert client.post("/predict/sentiment", json={"texts": ["hello"]}).status_code == 504
            assert not finished.is_set()
        finally:
            release.set()
        assert finished.wait(timeout=5)
        assert client.post("/predict/sentiment", json={"texts": ["hello"]}).status_code == 200


def test_bearer_auth_guards_predict_only():
    client = _client(api_key="secret-token")
    payload = {"texts": ["hello"]}

    assert client.post("/predict/embed", json=payload).status_code == 401
    denied = client.post(
        "/predict/sentiment", json=payload, headers={"Authorization": "Bearer wrong"}
    )
    assert denied.status_code == 401

    granted = client.post(
        "/predict/embed", json=payload, headers={"Authorization": "Bearer secret-token"}
    )
    assert granted.status_code == 200

    # Health stays open for probes; /models is gated when an API key is set.
    assert client.get("/healthz").status_code == 200
    assert client.get("/readyz").status_code == 200
    assert client.get("/models").status_code == 401
    assert (
        client.get("/models", headers={"Authorization": "Bearer secret-token"}).status_code == 200
    )


def test_non_ascii_credentials_401_not_500():
    # Header bytes >= 0x80 reach the dependency latin-1-decoded; a str
    # compare_digest would raise TypeError and 500 the auth path.
    client = _client(api_key="secret-token")
    payload = {"texts": ["hello"]}

    for headers in (
        {b"authorization": "Bearer caf\xe9".encode("latin-1")},
        {b"x-api-key": b"caf\xe9"},
    ):
        response = client.post("/predict/embed", json=payload, headers=headers)
        assert response.status_code == 401


def test_deterministic_engine_construction_is_single_flight(monkeypatch):
    cases = (
        (embed, "hash_embedder", embed.get_embedder),
        (sentiment, "neutral_scorer", sentiment.get_scorer),
    )
    for module, factory_name, getter in cases:
        constructions = []
        release = threading.Event()

        def slow_factory(constructions=constructions, release=release):
            constructions.append(1)
            release.wait(timeout=5)  # hold construction open so all threads race it
            return lambda texts: [None for _ in texts]

        monkeypatch.setattr(module, factory_name, slow_factory)
        monkeypatch.setattr(module, "_ENGINES", {})

        threads = [threading.Thread(target=getter, args=("hash",)) for _ in range(8)]
        for t in threads:
            t.start()
        time.sleep(0.1)  # let every thread reach the check-then-construct window
        release.set()
        for t in threads:
            t.join(timeout=10)

        assert len(constructions) == 1


def test_health_models_and_manifest():
    client = _client()

    live = client.get("/healthz").json()
    assert live["ok"] is True and live["engine"] == "hash"

    ready = client.get("/readyz").json()
    assert ready["ready"] is True
    assert ready["engine"] == "hash"
    assert ready["embedding_engine"] == embed.model_name("hash")
    assert ready["degraded"] is False
    assert ready["modules"] == {"embed": True, "sentiment": True, "rank": True}
    assert live["embedding_engine"] == embed.model_name("hash")
    assert live["degraded"] is False

    models = {m["module"]: m for m in client.get("/models").json()}
    assert models["embed"]["model"] == embed.model_name("hash")
    assert models["embed"]["dim"] == embed.DIM
    assert models["embed"]["model_version"] == 0
    assert models["sentiment"]["model"] == sentiment.model_name("hash")
    assert models["sentiment"]["model_version"] == 0

    manifest = client.get("/manifest").json()
    assert manifest["service"] == "linearml-news"
    assert manifest["capabilities"] == ["embed", "sentiment", "rank"]


def test_retired_engine_has_a_distinct_historical_identity():
    assert embed.MODEL_VERSION == 1
    assert sentiment.MODEL_VERSION == 3
    assert embed.model_name("hash") != embed.MODEL_NAME
    assert sentiment.model_name("hash") != sentiment.MODEL_NAME


def test_cli_smoke_runs_offline(capsys):
    assert main(["smoke"]) == 0
    out = capsys.readouterr().out
    assert '"dim": 384' in out and '"neutral"' in out


def test_cli_modules(capsys):
    assert main(["modules"]) == 0
    assert capsys.readouterr().out.split() == ["embed", "sentiment"]


def test_retired_news_engines_cannot_load():
    with pytest.raises(RuntimeError, match="retired"):
        embed.real_embedder()
    with pytest.raises(RuntimeError, match="retired"):
        sentiment.real_scorer()


def test_lone_surrogates_are_422_not_500():
    client = _client()
    for path, body in (
        ("/predict/embed", b'{"texts": ["\\ud800"]}'),
        ("/predict/sentiment", b'{"texts": ["\\ud800"]}'),
        ("/predict/rank", b'{"candidates": [{"story_id": "\\ud800"}]}'),
        ("/predict/rank", b'{"request_id": "\\ud800", "candidates": []}'),
    ):
        response = client.post(path, content=body, headers={"Content-Type": "application/json"})
        assert response.status_code == 422, path
        assert response.json()["detail"]
