from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from linearml_hub.app import create_app
from linearml_hub.config import HubSettings


def test_hub_settings_ignores_ambient_environment_when_prefixed_env_set(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("LINEAR_ML_ENVIRONMENT", "production")
    monkeypatch.delenv("LINEAR_ML_HUB__ENVIRONMENT", raising=False)
    assert HubSettings().environment == "production"

    monkeypatch.setenv("LINEAR_ML_HUB__ENVIRONMENT", "staging")
    assert HubSettings().environment == "staging"


def test_hub_rejects_placeholder_api_key_in_staging() -> None:
    with pytest.raises(RuntimeError, match="change-me"):
        create_app(HubSettings(environment="staging", api_key="change-me-local"))


def test_hub_413_carries_security_headers_and_request_id() -> None:
    app = create_app(HubSettings(environment="development", api_key=None))
    with TestClient(app) as client:
        response = client.post(
            "/readyz",
            content=b"x" * (1_048_576 + 16),
            headers={"Content-Type": "application/octet-stream"},
        )
    assert response.status_code == 413
    assert response.headers.get("X-Request-Id")
    assert response.headers.get("X-Content-Type-Options") == "nosniff"
    assert response.headers.get("X-Frame-Options") == "DENY"
