import pytest
from fastapi.testclient import TestClient

from linearml_news.config import NewsSettings
from linearml_news.serving.app import create_app


@pytest.mark.parametrize("environment", ["development", "production"])
def test_flat_api_key_protects_predictions(monkeypatch, environment):
    monkeypatch.delenv("LINEAR_ML_API", raising=False)
    monkeypatch.delenv("LINEAR_ML_API__API_KEY", raising=False)
    monkeypatch.setenv("LINEAR_ML_API_KEY", "  flat-test-secret  ")
    settings = NewsSettings(news_engine="hash", environment=environment, _env_file=None)
    with TestClient(create_app(settings)) as client:
        payload = {"texts": ["An authenticated headline"]}
        assert client.get("/healthz").status_code == 200
        assert client.post("/predict/embed", json=payload).status_code == 401
        assert (
            client.post(
                "/predict/sentiment", json=payload, headers={"Authorization": "Bearer wrong"}
            ).status_code
            == 401
        )
        assert (
            client.post(
                "/predict/embed",
                json=payload,
                headers={"Authorization": "Bearer flat-test-secret"},
            ).status_code
            == 200
        )


def test_nested_key_takes_precedence_over_flat_key(monkeypatch):
    monkeypatch.delenv("LINEAR_ML_API", raising=False)
    monkeypatch.setenv("LINEAR_ML_API_KEY", "flat-test-secret")
    monkeypatch.setenv("LINEAR_ML_API__API_KEY", "nested-test-secret")
    settings = NewsSettings(news_engine="hash", _env_file=None)
    with TestClient(create_app(settings)) as client:
        payload = {"texts": ["An authenticated headline"]}
        assert (
            client.post(
                "/predict/embed", json=payload, headers={"Authorization": "Bearer flat-test-secret"}
            ).status_code
            == 401
        )
        assert (
            client.post(
                "/predict/embed",
                json=payload,
                headers={"Authorization": "Bearer nested-test-secret"},
            ).status_code
            == 200
        )


def test_flat_key_does_not_leak_between_settings_instances(monkeypatch):
    monkeypatch.delenv("LINEAR_ML_API", raising=False)
    monkeypatch.delenv("LINEAR_ML_API__API_KEY", raising=False)
    monkeypatch.setenv("LINEAR_ML_API_KEY", "flat-test-secret")
    configured = NewsSettings(_env_file=None)
    monkeypatch.delenv("LINEAR_ML_API_KEY")
    unconfigured = NewsSettings(_env_file=None)
    assert configured.api.api_key == "flat-test-secret"
    assert unconfigured.api.api_key is None
