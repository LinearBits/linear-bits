from __future__ import annotations

import ipaddress
import json
import socket
import stat
import threading
import time
from pathlib import Path
from typing import Any
from urllib.request import Request

import pytest

from linearml_resume.parsers import llm as llm_module
from linearml_resume.parsers.llm import (
    LLMConfig,
    LLMConfigStore,
    LLMProviderError,
    LLMResponseError,
    LLMResumeParser,
    validate_base_url,
    validate_config,
)


def _resume(name: str = "Jordan Lee") -> dict[str, Any]:
    return {
        "name": name,
        "headline": "Engineer",
        "email": "jordan@example.com",
        "phone": "",
        "location": "Chicago",
        "links": [],
        "summary": "Builds systems.",
        "skills": ["Python"],
        "experience": [],
        "education": [],
        "projects": [],
        "awards": ["Engineering Excellence Award"],
        "publications": ["Streaming at Scale"],
        "certifications": [],
        "languages": [],
    }


def _config(provider: str, **changes: Any) -> LLMConfig:
    values: dict[str, Any] = {
        "slug": provider.replace("-compatible", ""),
        "name": provider.title(),
        "provider": provider,
        "enabled": True,
        "base_url": {
            # Public IP literals avoid DNS flakiness while still exercising SSRF IP checks.
            "openai-compatible": "https://1.1.1.1/v1",
            "anthropic": "https://1.1.1.1",
            "gemini": "https://1.1.1.1/v1beta",
        }[provider],
        "model": "resume-model",
        "api_key": "secret-token",
        "options": {"temperature": 0.2, "max_tokens": 1200},
    }
    values.update(changes)
    return validate_config(LLMConfig(**values))


def _provider_response(provider: str) -> dict[str, Any]:
    content = json.dumps(_resume())
    if provider == "openai-compatible":
        return {"choices": [{"message": {"content": content}}]}
    if provider == "anthropic":
        return {"content": [{"type": "text", "text": content}]}
    if provider == "gemini":
        return {"candidates": [{"content": {"parts": [{"text": content}]}}]}
    raise ValueError(f"unsupported provider: {provider}")


@pytest.mark.parametrize(
    ("provider", "path", "credential_header"),
    [
        ("openai-compatible", "/v1/chat/completions", "Authorization"),
        ("anthropic", "/v1/messages", "X-api-key"),
        ("gemini", "/v1beta/models/resume-model:generateContent", "X-goog-api-key"),
    ],
)
def test_provider_wire_contracts(
    provider: str,
    path: str,
    credential_header: str | None,
) -> None:
    captured: list[tuple[Request, float]] = []

    def transport(request: Request, timeout: float) -> dict[str, Any]:
        captured.append((request, timeout))
        return _provider_response(provider)

    result = LLMResumeParser(_config(provider), 7.5, transport).parse("Jordan resume")

    request, timeout = captured[0]
    payload = json.loads(request.data or b"")
    assert request.full_url.endswith(path)
    assert request.method == "POST"
    assert timeout == 7.5
    assert result["resume"]["name"] == "Jordan Lee"
    assert result["resume"]["awards"] == ["Engineering Excellence Award"]
    assert result["resume"]["publications"] == ["Streaming at Scale"]
    assert "Jordan resume" in json.dumps(payload)
    assert "Return JSON only" in json.dumps(payload)
    if credential_header:
        assert request.get_header(credential_header)
    else:
        assert not any("secret-token" in value for value in request.headers.values())
    if provider == "openai-compatible":
        assert payload["response_format"] == {"type": "json_object"}
    elif provider == "anthropic":
        assert request.get_header("Anthropic-version") == "2023-06-01"
    elif provider == "gemini":
        assert payload["generationConfig"]["responseMimeType"] == "application/json"


def test_store_persists_secret_with_restrictive_permissions_and_redacts(tmp_path: Path) -> None:
    path = tmp_path / "runtime" / "llm-configs.json"
    store = LLMConfigStore(path, allow_plaintext_keys=True)
    saved = store.upsert(_config("openai-compatible", slug="work"))

    assert saved.sanitized()["hasCredential"] is True
    assert "apiKey" not in saved.sanitized()
    assert stat.S_IMODE(path.stat().st_mode) == 0o600
    assert stat.S_IMODE(path.parent.stat().st_mode) == 0o700
    assert "secret-token" in path.read_text(encoding="utf-8")
    reloaded = LLMConfigStore(path, allow_plaintext_keys=True).get("work")
    assert reloaded is not None and reloaded.api_key == "secret-token"
    path.chmod(0o644)
    LLMConfigStore(path, allow_plaintext_keys=True)
    assert stat.S_IMODE(path.stat().st_mode) == 0o600


def test_store_refuses_plaintext_api_key_without_allow_flag(tmp_path: Path) -> None:
    path = tmp_path / "runtime" / "llm-configs.json"
    store = LLMConfigStore(path, allow_plaintext_keys=False)
    with pytest.raises(PermissionError, match="ALLOW_PLAINTEXT_LLM_KEYS"):
        store.upsert(_config("openai-compatible", slug="work"))


@pytest.mark.parametrize(
    "base_url",
    [
        "file:///tmp/provider",
        "https://user:password@example.com",
        "https://example.com?key=secret",
        "https://example.com/#fragment",
        "https://example.com:99999",
        "http://example.com/v1",
    ],
)
def test_invalid_provider_urls_are_rejected(base_url: str) -> None:
    with pytest.raises(ValueError, match="baseUrl"):
        validate_config(_config("openai-compatible", base_url=base_url))


def test_loopback_http_is_allowed_for_local_openai_compatible_servers() -> None:
    config = validate_config(_config("openai-compatible", base_url="http://127.0.0.1:18191/v1"))
    assert config.base_url == "http://127.0.0.1:18191/v1"


@pytest.mark.parametrize(
    "base_url",
    [
        "http://10.0.0.1/v1",
        "https://10.0.0.1/v1",
        "http://192.168.1.10/v1",
        "https://192.168.1.10/v1",
        "http://172.16.5.5/v1",
        "https://169.254.169.254/latest/meta-data",
        "http://169.254.169.254/latest/meta-data",
        "https://100.64.0.1/v1",
        "http://100.127.255.254/v1",
        "https://192.0.2.1/v1",
        "https://198.51.100.1/v1",
        "https://203.0.113.1/v1",
        "https://224.0.0.1/v1",
        "https://[2001:db8::1]/v1",
        "https://[::1]/v1",
        "https://127.0.0.1/v1",
    ],
)
def test_private_and_metadata_urls_are_rejected(base_url: str) -> None:
    with pytest.raises(ValueError, match="baseUrl"):
        validate_base_url(base_url, "openai-compatible")


def test_hostname_resolving_to_private_ip_is_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        "linearml_resume.parsers.llm._resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [ipaddress.ip_address("10.1.2.3")],
    )
    with pytest.raises(ValueError, match=r"private|link-local|metadata"):
        validate_base_url("https://internal.corp.example/v1", "openai-compatible")


def test_http_rejects_mixed_loopback_and_public_dns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [
            ipaddress.ip_address("127.0.0.1"),
            ipaddress.ip_address("93.184.216.34"),
        ],
    )

    with pytest.raises(ValueError, match="https"):
        validate_base_url("http://mixed.example/v1", "openai-compatible")


def test_dns_timeout_does_not_wait_for_resolver_shutdown(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    started = threading.Event()
    release = threading.Event()
    finished = threading.Event()

    def blocked_getaddrinfo(*_args: Any, **_kwargs: Any) -> list[Any]:
        started.set()
        release.wait(1)
        finished.set()
        return [
            (
                socket.AF_INET,
                socket.SOCK_STREAM,
                socket.IPPROTO_TCP,
                "",
                ("93.184.216.34", 0),
            )
        ]

    monkeypatch.setattr(socket, "getaddrinfo", blocked_getaddrinfo)
    before = time.perf_counter()
    try:
        with pytest.raises(ValueError, match="timed out"):
            llm_module._resolve_host_ips("slow-resolver.example", timeout_seconds=0.01)
        assert time.perf_counter() - before < 0.2
        assert started.is_set()
    finally:
        release.set()
        assert finished.wait(1)


def test_default_transport_pins_dns_and_tls_hostname(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, Any] = {}

    class FakeResponse:
        status = 200

        def read(self, _limit: int) -> bytes:
            return b'{"ok":true}'

    class FakePinnedConnection:
        def __init__(
            self,
            hostname: str,
            connect_ip: str,
            port: int,
            timeout: float,
        ) -> None:
            captured.update(
                hostname=hostname,
                connect_ip=connect_ip,
                port=port,
                timeout=timeout,
            )

        def request(
            self,
            method: str,
            path: str,
            *,
            body: bytes | None,
            headers: dict[str, str],
        ) -> None:
            captured.update(method=method, path=path, body=body, headers=headers)

        def getresponse(self) -> FakeResponse:
            return FakeResponse()

        def close(self) -> None:
            captured["closed"] = True

    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [ipaddress.ip_address("93.184.216.34")],
    )
    monkeypatch.setattr(llm_module, "_PinnedHTTPSConnection", FakePinnedConnection)
    request = Request(
        "https://provider.example/v1/chat/completions",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    assert llm_module._default_transport(request, 2) == {"ok": True}
    assert captured["hostname"] == "provider.example"
    assert captured["connect_ip"] == "93.184.216.34"
    assert captured["path"] == "/v1/chat/completions"
    assert captured["headers"]["Host"] == "provider.example"
    assert captured["closed"] is True


def test_default_transport_preserves_local_development_http(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, Any] = {}

    class FakeResponse:
        status = 200

        def read(self, _limit: int) -> bytes:
            return b'{"ok":true}'

    class FakeHTTPConnection:
        def __init__(self, host: str, *, port: int, timeout: float) -> None:
            captured.update(host=host, port=port, timeout=timeout)

        def request(
            self,
            method: str,
            path: str,
            *,
            body: bytes | None,
            headers: dict[str, str],
        ) -> None:
            captured.update(method=method, path=path, body=body, headers=headers)

        def getresponse(self) -> FakeResponse:
            return FakeResponse()

        def close(self) -> None:
            captured["closed"] = True

    monkeypatch.setenv("RESUME_PARSER_ENVIRONMENT", "development")
    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [ipaddress.ip_address("127.0.0.1")],
    )
    monkeypatch.setattr(llm_module.http.client, "HTTPConnection", FakeHTTPConnection)
    request = Request(
        "http://localhost:18191/v1/chat/completions",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    assert llm_module._default_transport(request, 2) == {"ok": True}
    assert captured["host"] == "127.0.0.1"
    assert captured["port"] == 18191
    assert captured["path"] == "/v1/chat/completions"
    assert captured["headers"]["Host"] == "localhost:18191"
    assert captured["closed"] is True


@pytest.mark.parametrize(
    "address",
    ["10.1.2.3", "100.64.0.1", "192.0.2.1", "224.0.0.1", "2001:db8::1"],
)
def test_default_transport_rejects_rebound_non_global_destination(
    monkeypatch: pytest.MonkeyPatch, address: str
) -> None:
    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [ipaddress.ip_address(address)],
    )
    request = Request("https://provider.example/v1", data=b"{}", method="POST")

    with pytest.raises(LLMProviderError, match="not allowed"):
        llm_module._default_transport(request, 2)


def test_default_transport_rejects_mixed_loopback_and_public_rebinding(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("RESUME_PARSER_ENVIRONMENT", "development")
    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [
            ipaddress.ip_address("127.0.0.1"),
            ipaddress.ip_address("93.184.216.34"),
        ],
    )
    request = Request("http://mixed.example/v1", data=b"{}", method="POST")

    with pytest.raises(LLMProviderError, match="not allowed"):
        llm_module._default_transport(request, 2)


def test_default_transport_rejects_redirects(monkeypatch: pytest.MonkeyPatch) -> None:
    class RedirectResponse:
        status = 302

    class RedirectConnection:
        def __init__(self, *_args: Any, **_kwargs: Any) -> None:
            pass

        def request(self, *_args: Any, **_kwargs: Any) -> None:
            pass

        def getresponse(self) -> RedirectResponse:
            return RedirectResponse()

        def close(self) -> None:
            pass

    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [ipaddress.ip_address("93.184.216.34")],
    )
    monkeypatch.setattr(llm_module, "_PinnedHTTPSConnection", RedirectConnection)
    request = Request("https://provider.example/v1", data=b"{}", method="POST")

    with pytest.raises(LLMProviderError, match="redirects are not allowed"):
        llm_module._default_transport(request, 2)


def test_production_blocks_loopback_http(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RESUME_PARSER_ENVIRONMENT", "production")
    with pytest.raises(ValueError, match="baseUrl"):
        validate_base_url("http://127.0.0.1:18191/v1", "openai-compatible")


def test_llm_confidence_is_content_weighted() -> None:
    content = json.dumps(
        {
            "name": "Jordan Lee",
            "email": "jordan@example.com",
            "skills": ["Python"],
            "experience": [{"role": "Eng", "company": "Acme"}],
            "education": [],
            "summary": "",
        }
    )
    result = LLMResumeParser(
        _config("openai-compatible"),
        2,
        lambda _request, _timeout: {"choices": [{"message": {"content": content}}]},
    ).parse("resume")
    # Field-fill ratio would be ~4/13≈0.31; content weights should score higher.
    assert result["diagnostics"]["confidence"] >= 0.45


def test_disabled_or_incomplete_configs_are_not_ready() -> None:
    assert not _config("openai-compatible", enabled=False).ready
    assert not _config("openai-compatible", api_key=None).ready
    assert _config("openai-compatible").ready


def test_invalid_llm_json_is_a_typed_failure() -> None:
    parser = LLMResumeParser(
        _config("openai-compatible"),
        2,
        lambda _request, _timeout: {"choices": [{"message": {"content": "not-json"}}]},
    )
    with pytest.raises(LLMResponseError) as error:
        parser.parse("resume")
    assert error.value.code == "llm_response_invalid"


def test_response_normalization_safely_ignores_wrong_field_types() -> None:
    content = json.dumps(
        {
            "name": 123,
            "skills": "Python",
            "experience": None,
            "education": {"degree": "BS"},
            "projects": [None, {"name": "Valid", "technologies": ["Python", 2]}],
        }
    )
    parser = LLMResumeParser(
        _config("openai-compatible"),
        2,
        lambda _request, _timeout: {"choices": [{"message": {"content": content}}]},
    )
    resume = parser.parse("resume")["resume"]
    assert resume["name"] == ""
    assert resume["skills"] == []
    assert resume["experience"] == []
    assert resume["education"] == []
    assert resume["projects"][0]["technologies"] == ["Python"]


def test_response_normalization_preserves_education_location() -> None:
    content = json.dumps(
        {
            "education": [
                {
                    "institution": "University of Chicago",
                    "degree": "M.S.",
                    "field": "Computer Science",
                    "location": "Chicago, IL",
                    "startDate": "2020",
                    "endDate": "2022",
                }
            ]
        }
    )
    parser = LLMResumeParser(
        _config("openai-compatible"),
        2,
        lambda _request, _timeout: {"choices": [{"message": {"content": content}}]},
    )

    assert parser.parse("resume")["resume"]["education"][0]["location"] == "Chicago, IL"


def test_nat64_embedded_private_ipv4_is_blocked(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        llm_module,
        "_resolve_host_ips",
        lambda _hostname, timeout_seconds=2.0: [ipaddress.ip_address("64:ff9b::169.254.169.254")],
    )
    with pytest.raises(ValueError, match=r"private|link-local|metadata"):
        validate_base_url("https://nat64.example.com/v1", "openai-compatible")


def test_pinned_https_connection_reuses_cached_ssl_context(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from linearml_resume.parsers import llm_support

    llm_support._default_ssl_context.cache_clear()
    created = 0
    real_create = llm_support.ssl.create_default_context

    def counted_context() -> Any:
        nonlocal created
        created += 1
        return real_create()

    monkeypatch.setattr(llm_support.ssl, "create_default_context", counted_context)
    try:
        c1 = llm_support._PinnedHTTPSConnection("provider.example", "93.184.216.34", 443, 2.0)
        c2 = llm_support._PinnedHTTPSConnection("provider.example", "93.184.216.34", 443, 2.0)
        assert created == 1
        assert c1._context is c2._context
    finally:
        llm_support._default_ssl_context.cache_clear()


@pytest.mark.parametrize(
    ("provider", "response"),
    [
        (
            "openai-compatible",
            {"choices": [{"message": {"content": '{"name": "Jo'}, "finish_reason": "length"}]},
        ),
        (
            "anthropic",
            {"content": [{"type": "text", "text": '{"name": "Jo'}], "stop_reason": "max_tokens"},
        ),
        (
            "gemini",
            {
                "candidates": [
                    {"content": {"parts": [{"text": '{"name": "Jo'}]}, "finishReason": "MAX_TOKENS"}
                ]
            },
        ),
    ],
)
def test_truncated_llm_response_names_max_tokens(provider: str, response: dict[str, Any]) -> None:
    parser = LLMResumeParser(_config(provider), 1, transport=lambda *_: response)
    with pytest.raises(LLMResponseError, match="max_tokens"):
        parser.parse("Jordan Lee")


def test_saved_providers_load_while_dns_is_down_but_new_ones_are_refused(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = tmp_path / "llm.json"
    entry = {
        "slug": "work",
        "name": "Work",
        "provider": "openai-compatible",
        "enabled": True,
        "baseUrl": "https://api.example.com/v1",
        "model": "m",
        "options": {},
    }
    path.write_text(json.dumps([entry]), encoding="utf-8")

    def no_dns(*_args: Any, **_kwargs: Any) -> list[Any]:
        raise ValueError("baseUrl hostname could not be resolved")

    monkeypatch.setattr(llm_module, "_resolve_host_ips", no_dns)
    store = LLMConfigStore(path)
    saved = store.get("work")
    assert saved is not None
    with pytest.raises(ValueError, match="could not be resolved"):
        store.upsert(saved)

    entry["baseUrl"] = "https://169.254.169.254/latest"
    path.write_text(json.dumps([entry]), encoding="utf-8")
    monkeypatch.undo()
    with pytest.raises(ValueError, match="private, link-local"):
        LLMConfigStore(path)
