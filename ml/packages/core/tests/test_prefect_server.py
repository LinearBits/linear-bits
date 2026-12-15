from __future__ import annotations

import os
import sys
from types import SimpleNamespace

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from linearml_core.prefect_server import create_app


@pytest.fixture(autouse=True)
def isolated_settings(monkeypatch):
    for name in os.environ:
        if name.startswith(("PREFECT_", "LINEAR_ML_PREFECT_")):
            monkeypatch.delenv(name)
    monkeypatch.setenv("PREFECT_API_AUTH_STRING", "test-user:test-password")
    monkeypatch.setitem(
        sys.modules, "prefect.server.api.server", SimpleNamespace(create_app=FastAPI)
    )


@pytest.mark.parametrize("credential", ["", "password-only", ":password", "user:"])
def test_missing_or_incomplete_credentials_fail_closed(monkeypatch, credential):
    monkeypatch.setenv("PREFECT_API_AUTH_STRING", credential)
    with pytest.raises(RuntimeError, match="user:password"):
        create_app()


@pytest.mark.parametrize(
    "origin", ["*", "https://*.example.com", "https://ui.example.com/path", "null", " , "]
)
def test_unsafe_browser_origins_are_rejected(monkeypatch, origin):
    monkeypatch.setenv("PREFECT_SERVER_API_CORS_ALLOWED_ORIGINS", origin)
    with pytest.raises(RuntimeError, match="origins"):
        create_app()


@pytest.mark.parametrize("hosts", ["*", "*.example.com", "https://prefect.example.com", " , "])
def test_unsafe_host_allowlist_is_rejected(monkeypatch, hosts):
    monkeypatch.setenv("LINEAR_ML_PREFECT_ALLOWED_HOSTS", hosts)
    with pytest.raises(RuntimeError, match="hostnames"):
        create_app()


def test_csrf_cannot_be_disabled_and_untrusted_host_is_rejected(monkeypatch):
    monkeypatch.setenv("PREFECT_SERVER_API_CSRF_PROTECTION_ENABLED", "false")
    monkeypatch.setenv("PREFECT_SERVER_CSRF_PROTECTION_ENABLED", "false")
    client = TestClient(create_app())
    assert os.environ["PREFECT_SERVER_API_CSRF_PROTECTION_ENABLED"] == "true"
    assert os.environ["PREFECT_SERVER_API_AUTH_STRING"] == "test-user:test-password"
    assert client.get("/", headers={"host": "attacker.invalid"}).status_code == 400
    for host in ["localhost:4200", "127.0.0.1:4200", "prefect:4200"]:
        assert client.get("/", headers={"host": host}).status_code == 404


def test_explicit_proxy_origin_and_host_are_supported(monkeypatch):
    monkeypatch.setenv("LINEAR_ML_PREFECT_ALLOWED_HOSTS", "localhost,prefect,prefect.example.com")
    monkeypatch.setenv("PREFECT_SERVER_API_CORS_ALLOWED_ORIGINS", "https://prefect.example.com")
    client = TestClient(create_app())
    assert client.get("/", headers={"host": "prefect.example.com"}).status_code == 404
    assert os.environ["PREFECT_SERVER_API_CORS_ALLOWED_ORIGINS"] == "https://prefect.example.com"
