from __future__ import annotations

import pytest

from linearml_core.model_policy import (
    DEFAULT_MODEL_POLICY,
    ModelPolicy,
    ModelPolicyError,
    OpenModelAsset,
    require_commercial_model,
)


def test_default_assets_are_pinned_and_commercially_allowed() -> None:
    assets = DEFAULT_MODEL_POLICY.list()
    assert len(assets) == 3
    assert all(len(asset.revision) == 40 for asset in assets)
    assert all(asset.commercial_use_allowed for asset in assets)
    assert all(asset.preferred_format == "safetensors" for asset in assets)


def test_unknown_remote_model_is_rejected() -> None:
    with pytest.raises(ModelPolicyError, match="unapproved remote model"):
        require_commercial_model("someone/unknown-checkpoint")


def test_policy_rejects_noncommercial_and_moving_revisions() -> None:
    policy = ModelPolicy()
    with pytest.raises(ModelPolicyError, match="immutable revision"):
        policy.register(OpenModelAsset("vendor/model", "main", "apache-2.0", "test"))
    with pytest.raises(ModelPolicyError, match="commercial-use allowlist"):
        policy.register(OpenModelAsset("vendor/model", "a" * 40, "cc-by-nc-4.0", "test"))


def test_policy_rejects_unsafe_or_incomplete_asset_metadata() -> None:
    policy = ModelPolicy()
    with pytest.raises(ModelPolicyError, match="namespaced"):
        policy.register(OpenModelAsset("model", "a" * 40, "mit", "test"))
    with pytest.raises(ModelPolicyError, match="purpose"):
        policy.register(OpenModelAsset("vendor/model", "a" * 40, "mit", ""))
    with pytest.raises(ModelPolicyError, match="weight format"):
        policy.register(
            OpenModelAsset(
                "vendor/model",
                "a" * 40,
                "mit",
                "test",
                preferred_format="pytorch-bin",
            )
        )


def test_policy_requires_exact_approved_revision() -> None:
    asset = OpenModelAsset("vendor/model", "a" * 40, "mit", "test")
    policy = ModelPolicy()
    policy.register(asset)
    assert policy.require(asset.model_id) == asset
    with pytest.raises(ModelPolicyError, match="not approved"):
        policy.require(asset.model_id, revision="b" * 40)
