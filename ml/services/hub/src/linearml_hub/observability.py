"""Small dependency-free Prometheus metrics and request context middleware."""

from __future__ import annotations

import secrets
import threading
import time
from collections import Counter, defaultdict
from collections.abc import Iterable
from typing import Any

from linearml_core.metrics import normalize_http_method
from starlette.types import ASGIApp, Message, Receive, Scope, Send


class Metrics:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.requests: Counter[tuple[str, str, int]] = Counter()
        self.duration_seconds: dict[tuple[str, str], float] = defaultdict(float)
        self.duration_counts: Counter[tuple[str, str]] = Counter()
        self.service_health: dict[str, tuple[bool, bool, float | None, int]] = {}

    def observe(self, method: str, path: str, status: int, duration: float) -> None:
        normalized_method = normalize_http_method(method)
        with self._lock:
            self.requests[(normalized_method, path, status)] += 1
            self.duration_seconds[(normalized_method, path)] += duration
            self.duration_counts[(normalized_method, path)] += 1

    def update_fleet(self, services: Iterable[Any]) -> None:
        with self._lock:
            self.service_health = {
                str(service.id): (
                    bool(service.ready),
                    bool(service.reachable),
                    service.latency_ms,
                    int(service.catalog_count),
                )
                for service in services
            }

    def render(self) -> str:
        with self._lock:
            requests_snapshot = sorted(self.requests.items())
            duration_snapshot = sorted(self.duration_seconds.items())
            duration_counts = dict(self.duration_counts)
            health_snapshot = sorted(self.service_health.items())

        lines = [
            "# HELP linearml_hub_http_requests_total HTTP requests handled by the hub.",
            "# TYPE linearml_hub_http_requests_total counter",
        ]
        for (method, path, status), count in requests_snapshot:
            lines.append(
                "linearml_hub_http_requests_total"
                f'{{method="{_label(method)}",path="{_label(path)}",status="{status}"}} '
                f"{count}"
            )
        lines.extend(
            [
                "# HELP linearml_hub_http_request_duration_seconds_sum Cumulative request latency.",
                "# TYPE linearml_hub_http_request_duration_seconds_sum counter",
                "# HELP linearml_hub_http_request_duration_seconds_count "
                "Requests included in cumulative latency.",
                "# TYPE linearml_hub_http_request_duration_seconds_count counter",
            ]
        )
        for (method, path), duration in duration_snapshot:
            escaped_method = _label(method)
            escaped_path = _label(path)
            lines.append(
                "linearml_hub_http_request_duration_seconds_sum"
                f'{{method="{escaped_method}",path="{escaped_path}"}} {duration:.6f}'
            )
            lines.append(
                "linearml_hub_http_request_duration_seconds_count"
                f'{{method="{escaped_method}",path="{escaped_path}"}} '
                f"{duration_counts.get((method, path), 0)}"
            )
        lines.extend(
            [
                "# HELP linearml_hub_service_ready Whether a registered service is ready.",
                "# TYPE linearml_hub_service_ready gauge",
                "# HELP linearml_hub_service_reachable Whether a registered service is reachable.",
                "# TYPE linearml_hub_service_reachable gauge",
                "# HELP linearml_hub_service_probe_latency_seconds Last service probe latency.",
                "# TYPE linearml_hub_service_probe_latency_seconds gauge",
                "# HELP linearml_hub_service_catalog_items Discovered catalog items per service.",
                "# TYPE linearml_hub_service_catalog_items gauge",
            ]
        )
        for service, (ready, reachable, latency_ms, catalog_count) in health_snapshot:
            label = _label(service)
            lines.append(f'linearml_hub_service_ready{{service="{label}"}} {int(ready)}')
            lines.append(f'linearml_hub_service_reachable{{service="{label}"}} {int(reachable)}')
            if latency_ms is not None:
                lines.append(
                    "linearml_hub_service_probe_latency_seconds"
                    f'{{service="{label}"}} {latency_ms / 1000:.6f}'
                )
            lines.append(f'linearml_hub_service_catalog_items{{service="{label}"}} {catalog_count}')
        return "\n".join(lines) + "\n"


def _label(value: str) -> str:
    return value.replace("\\", "\\\\").replace("\r", "\\r").replace("\n", "\\n").replace('"', '\\"')


class ObservabilityMiddleware:
    def __init__(self, app: ASGIApp, metrics: Metrics) -> None:
        self.app = app
        self.metrics = metrics

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = time.perf_counter()
        status_code = 500
        state = scope.setdefault("state", {})
        existing_request_id = state.get("request_id")
        if isinstance(existing_request_id, str) and existing_request_id:
            request_id = existing_request_id
        else:
            request_id = f"hub_{secrets.token_hex(10)}"
            state["request_id"] = request_id
        content_security_policy = (
            b"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'"
        )

        async def send_with_headers(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
                headers = list(message.get("headers", []))
                if not any(name.lower() == b"x-request-id" for name, _ in headers):
                    headers.append((b"x-request-id", request_id.encode("latin-1")))
                headers.extend(
                    [
                        (b"x-content-type-options", b"nosniff"),
                        (b"referrer-policy", b"no-referrer"),
                        (b"x-frame-options", b"DENY"),
                        (
                            b"content-security-policy",
                            content_security_policy,
                        ),
                    ]
                )
                message["headers"] = headers
            await send(message)

        try:
            await self.app(scope, receive, send_with_headers)
        finally:
            route = scope.get("route")
            path = route.path if route is not None else "<unmatched>"
            method = scope.get("method") or "UNKNOWN"
            self.metrics.observe(
                str(method),
                str(path),
                status_code,
                time.perf_counter() - started,
            )
