"""Snapshot-style checks that ServiceManifest stays compatible with serving-contract.md."""

from linearml_core.contracts import ServiceEndpoint, ServiceManifest

REQUIRED_META = {
    ("manifest", "GET", "/manifest"),
    ("healthz", "GET", "/healthz"),
    ("readyz", "GET", "/readyz"),
}


def _manifest(*, service: str, application: str, capabilities: tuple[str, ...], extra_endpoints=()):
    endpoints = (
        ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
        ServiceEndpoint(name="healthz", method="GET", path="/healthz"),
        ServiceEndpoint(name="readyz", method="GET", path="/readyz"),
        *extra_endpoints,
    )
    return ServiceManifest(
        service=service,
        version="0.1.0",
        application=application,
        description=f"{service} contract fixture",
        owner="LinearBits",
        capabilities=capabilities,
        endpoints=endpoints,
    )


def test_contract_fixtures_for_all_services():
    fixtures = [
        _manifest(
            service="linearml-hub",
            application="hub",
            capabilities=("fleet", "catalog", "metrics"),
            extra_endpoints=(
                ServiceEndpoint(name="overview", method="GET", path="/api/v1/overview"),
                ServiceEndpoint(name="metrics", method="GET", path="/metrics"),
            ),
        ),
        _manifest(
            service="linearml-pad",
            application="pad",
            capabilities=("ghostjobs", "roles"),
            extra_endpoints=(
                ServiceEndpoint(name="predict", method="POST", path="/predict/{module}"),
            ),
        ),
        _manifest(
            service="linearml-erp",
            application="erp",
            capabilities=("customer.churn",),
            extra_endpoints=(
                ServiceEndpoint(name="predict", method="POST", path="/predict/{task}"),
            ),
        ),
        _manifest(
            service="linearml-resume",
            application="resume",
            capabilities=("parse", "extract"),
            extra_endpoints=(ServiceEndpoint(name="parse", method="POST", path="/api/parse"),),
        ),
        _manifest(
            service="linearml-news",
            application="news",
            capabilities=("embed", "sentiment", "rank"),
            extra_endpoints=(ServiceEndpoint(name="rank", method="POST", path="/predict/rank"),),
        ),
        _manifest(
            service="linearml-voice",
            application="voice",
            capabilities=("clone", "dub"),
            extra_endpoints=(ServiceEndpoint(name="clone", method="POST", path="/clone"),),
        ),
    ]

    for manifest in fixtures:
        payload = manifest.model_dump()
        assert payload["schema_version"] == "1.0"
        names = {(e["name"], e["method"], e["path"]) for e in payload["endpoints"]}
        assert names >= REQUIRED_META
        # Round-trip through the strict schema (forbids extras / bad methods).
        assert ServiceManifest.model_validate(payload) == manifest
