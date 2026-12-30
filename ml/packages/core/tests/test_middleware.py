from __future__ import annotations

import asyncio

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from linearml_core.middleware import BodySizeLimitMiddleware, RequestIdMiddleware
from linearml_core.serving import add_readiness_route


def test_request_id_middleware_sanitizes_untrusted_values() -> None:
    app = FastAPI()
    app.add_middleware(RequestIdMiddleware)

    @app.get("/echo")
    async def echo(request: Request) -> dict[str, str]:
        return {"request_id": request.state.request_id}

    with TestClient(app) as client:
        valid = client.get("/echo", headers={"X-Request-Id": "req-123.abc_9"})
        assert valid.status_code == 200
        assert valid.headers["X-Request-Id"] == "req-123.abc_9"
        assert valid.json()["request_id"] == "req-123.abc_9"

        for bad in ["bad value with spaces", "x" * 129, "../evil"]:
            resp = client.get("/echo", headers={"X-Request-Id": bad})
            assert resp.status_code == 200
            assigned = resp.headers["X-Request-Id"]
            assert assigned != bad
            assert len(assigned) == 32


def test_body_size_limit_streams_and_rejects_chunked_overflow_as_413() -> None:
    app = FastAPI()
    app.add_middleware(BodySizeLimitMiddleware, max_bytes=16)

    @app.exception_handler(Exception)
    async def catch_all(_: Request, __: Exception) -> JSONResponse:
        return JSONResponse(status_code=500, content={"error": "swallowed"})

    @app.post("/ingest")
    async def ingest(request: Request) -> dict[str, int]:
        body = await request.body()
        return {"size": len(body)}

    async def call_chunked(chunks: list[bytes]) -> tuple[int, bytes]:
        sent: list[dict[str, object]] = []
        idx = 0

        async def receive() -> dict[str, object]:
            nonlocal idx
            if idx >= len(chunks):
                return {"type": "http.request", "body": b"", "more_body": False}
            chunk = chunks[idx]
            idx += 1
            return {"type": "http.request", "body": chunk, "more_body": idx < len(chunks)}

        async def send(msg: dict[str, object]) -> None:
            sent.append(msg)

        scope = {
            "type": "http",
            "asgi": {"version": "3.0"},
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/ingest",
            "raw_path": b"/ingest",
            "query_string": b"",
            "headers": [],
        }
        await app(scope, receive, send)
        status = int(next(m["status"] for m in sent if m["type"] == "http.response.start"))
        body = b"".join(
            bytes(m.get("body") or b"") for m in sent if m["type"] == "http.response.body"
        )
        return status, body

    ok_status, _ = asyncio.run(call_chunked([b"12345678", b"12345678"]))
    assert ok_status == 200

    big_status, big_body = asyncio.run(call_chunked([b"12345678", b"123456789"]))
    assert big_status == 413
    assert b"request_too_large" in big_body


def test_readiness_route_does_not_leak_exception_text() -> None:
    app = FastAPI()

    def broken() -> bool:
        raise RuntimeError("postgres://secret:pass@internal:5432/db failed")

    add_readiness_route(app, service="svc", ready=broken)
    with TestClient(app) as client:
        resp = client.get("/readyz")
    assert resp.status_code == 503
    assert "secret" not in resp.text
    assert resp.json()["detail"] == {"service": "svc", "error": "service readiness check failed"}
