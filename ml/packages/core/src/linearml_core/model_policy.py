"""Commercial-use policy for downloaded model assets.

Code-library licenses and model-weight licenses are different concerns.  This
module keeps the remote assets used by LinearBits explicit, revision-pinned,
and reject-by-default.  Services may register another asset, but they must
provide an SPDX license and an immutable revision first.
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass
from threading import RLock
from typing import Any


class ModelPolicyError(ValueError):
    """Raised when a remote model does not satisfy the commercial-use policy."""


PERMISSIVE_COMMERCIAL_LICENSES = frozenset(
    {
        "apache-2.0",
        "bsd-2-clause",
        "bsd-3-clause",
        "isc",
        "mit",
    }
)
SAFE_WEIGHT_FORMATS = frozenset({"safetensors"})
_REVISION_SHA = re.compile(r"[0-9a-f]{40,64}")


@dataclass(frozen=True, slots=True)
class OpenModelAsset:
    """Immutable provenance required before downloading model weights."""

    model_id: str
    revision: str
    license_spdx: str
    purpose: str
    parameter_count: int | None = None
    preferred_format: str = "safetensors"
    trust_remote_code: bool = False

    @property
    def commercial_use_allowed(self) -> bool:
        return self.license_spdx.casefold() in PERMISSIVE_COMMERCIAL_LICENSES

    def metadata(self) -> dict[str, Any]:
        return {**asdict(self), "commercial_use_allowed": self.commercial_use_allowed}


class ModelPolicy:
    """Thread-safe, reject-by-default registry of approved remote assets."""

    def __init__(self, assets: tuple[OpenModelAsset, ...] = ()) -> None:
        self._assets: dict[str, OpenModelAsset] = {}
        self._lock = RLock()
        for asset in assets:
            self.register(asset)

    def register(self, asset: OpenModelAsset, *, replace: bool = False) -> None:
        if not asset.model_id.strip() or "/" not in asset.model_id:
            raise ModelPolicyError("model_id must be a namespaced repository id")
        if _REVISION_SHA.fullmatch(asset.revision) is None:
            raise ModelPolicyError(f"{asset.model_id}: an immutable revision SHA is required")
        if not asset.purpose.strip():
            raise ModelPolicyError(f"{asset.model_id}: purpose is required")
        if asset.parameter_count is not None and asset.parameter_count < 1:
            raise ModelPolicyError(f"{asset.model_id}: parameter_count must be positive")
        if asset.preferred_format.casefold() not in SAFE_WEIGHT_FORMATS:
            raise ModelPolicyError(
                f"{asset.model_id}: weight format {asset.preferred_format!r} is not approved"
            )
        if not asset.commercial_use_allowed:
            raise ModelPolicyError(
                f"{asset.model_id}: license {asset.license_spdx!r} is not on the "
                "commercial-use allowlist"
            )
        if asset.trust_remote_code:
            raise ModelPolicyError(f"{asset.model_id}: trust_remote_code must remain disabled")
        with self._lock:
            if asset.model_id in self._assets and not replace:
                raise ModelPolicyError(f"model already registered: {asset.model_id}")
            self._assets[asset.model_id] = asset

    def require(self, model_id: str, *, revision: str | None = None) -> OpenModelAsset:
        with self._lock:
            asset = self._assets.get(model_id)
        if asset is None:
            raise ModelPolicyError(
                f"unapproved remote model {model_id!r}; register its immutable revision, "
                "SPDX license, purpose, and safe weight format before use"
            )
        if not asset.commercial_use_allowed:
            raise ModelPolicyError(
                f"{model_id}: license {asset.license_spdx!r} is not approved for commercial use"
            )
        if revision is not None and revision != asset.revision:
            raise ModelPolicyError(
                f"{model_id}: revision {revision!r} is not approved; expected {asset.revision!r}"
            )
        return asset

    def list(self) -> tuple[OpenModelAsset, ...]:
        with self._lock:
            return tuple(self._assets[key] for key in sorted(self._assets))


DEFAULT_MODEL_POLICY = ModelPolicy(
    (
        OpenModelAsset(
            model_id="sentence-transformers/all-MiniLM-L6-v2",
            revision="1110a243fdf4706b3f48f1d95db1a4f5529b4d41",
            license_spdx="apache-2.0",
            purpose="English semantic search, clustering, and matching",
            parameter_count=22_713_728,
        ),
        OpenModelAsset(
            model_id="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
            revision="e8f8c211226b894fcb81acc59f3b34ba3efd5f42",
            license_spdx="apache-2.0",
            purpose="Multilingual semantic search, clustering, and matching",
            parameter_count=117_654_272,
        ),
        OpenModelAsset(
            model_id="lxyuan/distilbert-base-multilingual-cased-sentiments-student",
            revision="cf991100d706c13c0a080c097134c05b7f436c45",
            license_spdx="apache-2.0",
            purpose="Three-class multilingual sentiment baseline",
            parameter_count=134_000_000,
        ),
    )
)


def require_commercial_model(model_id: str, *, revision: str | None = None) -> OpenModelAsset:
    """Resolve an approved asset or fail before any network/model-code access."""
    return DEFAULT_MODEL_POLICY.require(model_id, revision=revision)


def approved_model_metadata(model_id: str) -> dict[str, Any]:
    """Artifact-ready provenance for an approved remote model."""
    return require_commercial_model(model_id).metadata()
