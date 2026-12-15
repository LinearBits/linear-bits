"""SENTRY_DSN wiring for the shared serving app.

The whole point is that it is inert without a DSN, so these cover the "did
nothing" paths as carefully as the "started it" one.
"""

import sys
import types

import pytest

from linearml_core import serving


@pytest.fixture(autouse=True)
def _reset_latch():
    serving.reset_error_monitoring_for_tests()
    yield
    serving.reset_error_monitoring_for_tests()


def test_no_dsn_is_a_no_op(monkeypatch):
    monkeypatch.delenv("SENTRY_DSN", raising=False)
    assert serving.configure_error_monitoring(service="pad", environment="dev") is False


def test_blank_dsn_is_a_no_op(monkeypatch):
    monkeypatch.setenv("SENTRY_DSN", "   ")
    assert serving.configure_error_monitoring(service="pad", environment="dev") is False


def _fake_sentry(monkeypatch, calls):
    module = types.ModuleType("sentry_sdk")
    module.init = lambda **kwargs: calls.append(("init", kwargs))  # type: ignore[attr-defined]
    module.set_tag = lambda key, value: calls.append(("tag", (key, value)))  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "sentry_sdk", module)
    return module


def test_dsn_starts_sentry_with_pii_and_bodies_off(monkeypatch):
    calls: list[tuple[str, object]] = []
    _fake_sentry(monkeypatch, calls)
    monkeypatch.setenv("SENTRY_DSN", "https://key@sentry.example/1")
    monkeypatch.setenv("SENTRY_RELEASE", "abc123")
    monkeypatch.delenv("SENTRY_ENVIRONMENT", raising=False)

    assert serving.configure_error_monitoring(service="pad", environment="staging") is True

    kwargs = dict(calls[0][1])  # type: ignore[arg-type]
    assert kwargs["dsn"] == "https://key@sentry.example/1"
    assert kwargs["release"] == "abc123"
    # Falls back to the app's own environment when SENTRY_ENVIRONMENT is unset.
    assert kwargs["environment"] == "staging"
    assert kwargs["send_default_pii"] is False
    assert kwargs["max_request_body_size"] == "never"
    assert kwargs["traces_sample_rate"] == 0.0
    assert ("tag", ("service", "pad")) in calls


def test_second_call_does_not_reinitialise(monkeypatch):
    calls: list[tuple[str, object]] = []
    _fake_sentry(monkeypatch, calls)
    monkeypatch.setenv("SENTRY_DSN", "https://key@sentry.example/1")

    assert serving.configure_error_monitoring(service="pad", environment="dev") is True
    assert serving.configure_error_monitoring(service="pad", environment="dev") is True
    assert len([call for call in calls if call[0] == "init"]) == 1


def test_missing_sentry_sdk_leaves_the_app_running(monkeypatch):
    monkeypatch.setenv("SENTRY_DSN", "https://key@sentry.example/1")
    monkeypatch.setitem(sys.modules, "sentry_sdk", None)
    # `import sentry_sdk` raises ImportError when sys.modules holds None.
    assert serving.configure_error_monitoring(service="pad", environment="dev") is False


def test_failed_init_leaves_the_app_running(monkeypatch):
    module = types.ModuleType("sentry_sdk")

    def _boom(**_kwargs):
        raise RuntimeError("bad dsn")

    module.init = _boom  # type: ignore[attr-defined]
    monkeypatch.setitem(sys.modules, "sentry_sdk", module)
    monkeypatch.setenv("SENTRY_DSN", "https://key@sentry.example/1")

    assert serving.configure_error_monitoring(service="pad", environment="dev") is False
