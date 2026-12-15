import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError

from linearml_core.contracts import ServiceEndpoint, ServiceManifest, add_manifest_route


def test_manifest_schema_forbids_extra_fields():
    with pytest.raises(ValidationError):
        ServiceManifest(
            service="demo",
            version="0.1.0",
            application="demo",
            description="d",
            owner="LinearBits",
            capabilities=("x",),
            endpoints=(ServiceEndpoint(name="m", method="GET", path="/manifest"),),
            unexpected=True,  # type: ignore[call-arg]
        )


def test_manifest_requires_rooted_paths():
    with pytest.raises(ValidationError):
        ServiceEndpoint(name="bad", method="GET", path="manifest")


def test_add_manifest_route_is_read_only_and_deterministic():
    app = FastAPI()
    manifest = ServiceManifest(
        service="linearml-demo",
        version="1.0.0",
        application="demo",
        description="Demo service",
        owner="LinearBits",
        capabilities=("ping",),
        endpoints=(
            ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
            ServiceEndpoint(name="healthz", method="GET", path="/healthz"),
        ),
    )
    add_manifest_route(app, manifest)
    client = TestClient(app)

    first = client.get("/manifest")
    second = client.get("/manifest")
    assert first.status_code == 200
    assert first.json() == second.json()
    assert first.json()["schema_version"] == "1.0"
    assert first.json()["service"] == "linearml-demo"
    assert client.post("/manifest").status_code == 405
