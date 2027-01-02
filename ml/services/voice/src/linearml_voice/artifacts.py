from __future__ import annotations

import hashlib
import hmac
import json
import uuid
from pathlib import Path
from typing import Any

from linearml_voice.errors import BackendError, InvalidRequestError

MANIFEST_NAME = "voice-artifact.json"
SCHEMA_VERSION = 1
SERVICE_NAME = "linearml-voice"


def manifest_path_for(artifact_path: Path) -> Path:
    return artifact_path.parent / MANIFEST_NAME


def _digest(path: Path) -> str:
    try:
        with path.open("rb") as handle:
            return hashlib.file_digest(handle, "sha256").hexdigest()
    except OSError as exc:
        raise InvalidRequestError("voice artifact could not be read") from exc


def write_artifact_manifest(
    *,
    artifact_path: Path,
    reference_path: Path,
    profile_id: str,
    mode: str,
    model_id: str,
) -> Path:
    if artifact_path.parent != reference_path.parent:
        raise BackendError("voice artifact files must share one directory")
    try:
        artifact_digest = _digest(artifact_path)
        reference_digest = _digest(reference_path)
    except InvalidRequestError as exc:
        raise BackendError("voice artifact manifest inputs could not be read") from exc
    payload = {
        "schema_version": SCHEMA_VERSION,
        "service": SERVICE_NAME,
        "mode": mode,
        "model_id": model_id,
        "profile_id": profile_id,
        "artifact": artifact_path.name,
        "artifact_sha256": artifact_digest,
        "reference": reference_path.name,
        "reference_sha256": reference_digest,
    }
    manifest_path = manifest_path_for(artifact_path)
    temporary = manifest_path.with_name(f".{manifest_path.name}.{uuid.uuid4().hex}.tmp")
    try:
        temporary.write_text(
            json.dumps(payload, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        temporary.replace(manifest_path)
    except OSError as exc:
        raise BackendError("voice artifact manifest could not be written") from exc
    finally:
        temporary.unlink(missing_ok=True)
    return manifest_path


def verify_artifact_manifest(
    artifact_path: Path,
    *,
    root: Path,
    mode: str,
    model_id: str,
) -> tuple[Path, Path]:
    manifest_path = manifest_path_for(artifact_path)
    reference_path = artifact_path.parent / "reference.wav"
    try:
        if manifest_path.is_symlink() or reference_path.is_symlink():
            raise InvalidRequestError("voice artifact provenance must not use symlinks")
        manifest_path.resolve(strict=True).relative_to(root)
        reference_path.resolve(strict=True).relative_to(root)
    except (FileNotFoundError, OSError, ValueError) as exc:
        raise InvalidRequestError("voice artifact provenance is missing or invalid") from exc
    try:
        payload: Any = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise InvalidRequestError("voice artifact provenance is missing or invalid") from exc
    if not isinstance(payload, dict):
        raise InvalidRequestError("voice artifact provenance is missing or invalid")

    expected = {
        "schema_version": SCHEMA_VERSION,
        "service": SERVICE_NAME,
        "mode": mode,
        "model_id": model_id,
        "artifact": artifact_path.name,
        "reference": reference_path.name,
    }
    if any(payload.get(key) != value for key, value in expected.items()):
        raise InvalidRequestError("voice artifact provenance does not match this service")
    if not reference_path.is_file():
        raise InvalidRequestError("voice artifact reference is missing")

    artifact_digest = payload.get("artifact_sha256")
    reference_digest = payload.get("reference_sha256")
    if not isinstance(artifact_digest, str) or not hmac.compare_digest(
        artifact_digest.encode("utf-8", errors="surrogateescape"),
        _digest(artifact_path).encode("utf-8"),
    ):
        raise InvalidRequestError("voice artifact failed its integrity check")
    if not isinstance(reference_digest, str) or not hmac.compare_digest(
        reference_digest.encode("utf-8", errors="surrogateescape"),
        _digest(reference_path).encode("utf-8"),
    ):
        raise InvalidRequestError("voice artifact reference failed its integrity check")
    return manifest_path, reference_path
