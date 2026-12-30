"""Contract tests for linearml_core canonical JSON logging and redaction."""

from __future__ import annotations

import io
import json
import logging

from linearml_core.logging import (
    JsonFormatter,
    bind_request_id,
    configure_json_logging,
    redact_text,
    reset_request_id,
    should_scrub_key,
)


def test_json_formatter_emits_canonical_fields_and_redacts() -> None:
    formatter = JsonFormatter(service="linearml-test", env="test")
    record = logging.LogRecord(
        name="linearml_test.api",
        level=logging.ERROR,
        pathname=__file__,
        lineno=1,
        msg="failed for alice@example.com token=secret123 https://api.test/x?api_key=abc999",
        args=(),
        exc_info=None,
    )
    record.error_code = "validation_error"
    record.api_key = "sk_live_1234567890"
    record.authorization = "Bearer topsecret"
    record.user_email = "alice@example.com"
    record.nested = {"safe": "ok", "passwordHash": "hashed", "note": "postgres://u:pw@host/db"}

    token = bind_request_id("req-abc-123")
    try:
        payload = json.loads(formatter.format(record))
    finally:
        reset_request_id(token)

    assert payload["level"] == "error"
    assert payload["service"] == "linearml-test"
    assert payload["env"] == "test"
    assert payload["request_id"] == "req-abc-123"
    assert payload["error_code"] == "validation_error"
    assert "alice@example.com" not in payload["msg"]
    assert "abc999" not in payload["msg"]
    assert "api_key" not in payload
    assert "authorization" not in payload
    assert "user_email" not in payload
    assert payload["nested"] == {"safe": "ok", "note": "postgres://u:[redacted]@host/db"}


def test_should_scrub_key_and_redact_text() -> None:
    assert should_scrub_key("x-api-key")
    assert should_scrub_key("accessToken")
    assert should_scrub_key("auth.client_secret")
    assert not should_scrub_key("request_id")
    assert redact_text("Bearer abc.def.ghi") == "[redacted]"


def test_configure_json_logging_defaults_to_stdout(monkeypatch) -> None:
    root = logging.getLogger()
    saved_handlers = list(root.handlers)
    saved_level = root.level
    fake_stdout = io.StringIO()
    monkeypatch.setattr("sys.stdout", fake_stdout)
    try:
        root.handlers.clear()
        configure_json_logging("info", service="svc-demo", env="production")
        assert len(root.handlers) == 1
        handler = root.handlers[0]
        assert isinstance(handler, logging.StreamHandler)
        assert handler.stream is fake_stdout
        assert isinstance(handler.formatter, JsonFormatter)
    finally:
        root.handlers[:] = saved_handlers
        root.setLevel(saved_level)
