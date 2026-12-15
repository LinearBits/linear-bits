"""Light structured logging setup for services that do not use ERP structlog."""

from __future__ import annotations

import contextvars
import json
import logging
import sys
from datetime import UTC, datetime
from typing import Any

request_id_var: contextvars.ContextVar[str | None] = contextvars.ContextVar(
    "request_id", default=None
)


def bind_request_id(request_id: str) -> contextvars.Token[str | None]:
    """Bind ``request_id`` into the logging context for the current task."""
    return request_id_var.set(request_id)


def reset_request_id(token: contextvars.Token[str | None]) -> None:
    """Reset the request-id context after a request completes."""
    request_id_var.reset(token)


class RequestIdFilter(logging.Filter):
    """Copy the contextvar request id onto every log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.__dict__["request_id"] = request_id_var.get() or "-"
        return True


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "msg": record.getMessage(),
        }
        request_id = getattr(record, "request_id", None) or request_id_var.get()
        if request_id and request_id != "-":
            payload["request_id"] = request_id
        if record.exc_info:
            payload["exc_info"] = self.formatException(record.exc_info)
        return json.dumps(payload, default=str)


def configure_json_logging(level: str = "INFO") -> None:
    """Install a JSON formatter on the root logger (idempotent-ish)."""
    root = logging.getLogger()
    root.setLevel(level.upper())
    # Replace plain StreamHandlers so native stacks get JSON; leave custom ones.
    for handler in list(root.handlers):
        if isinstance(handler, logging.StreamHandler) and not isinstance(
            handler.formatter, JsonFormatter
        ):
            root.removeHandler(handler)
    if not any(isinstance(h.formatter, JsonFormatter) for h in root.handlers if h.formatter):
        handler = logging.StreamHandler(sys.stderr)
        handler.setFormatter(JsonFormatter())
        handler.addFilter(RequestIdFilter())
        root.addHandler(handler)
    else:
        for handler in root.handlers:
            if isinstance(handler.formatter, JsonFormatter) and not any(
                isinstance(f, RequestIdFilter) for f in handler.filters
            ):
                handler.addFilter(RequestIdFilter())
