"""Versioned model-artifact store.

Layout: ``<artifact_root>/<module>/<version>/`` where version is a UTC
timestamp tag. Every artifact directory contains a ``metadata.json`` written by
:func:`save_artifact`; a directory without one is ignored (treated as a failed
or in-progress save).
"""

from __future__ import annotations

import hashlib
import json
import logging
import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any

METADATA_FILE = "metadata.json"
# Self-digest of everything else in ``metadata.json``. That file is the one the
# checksum manifest cannot cover (it carries the manifest), yet it also carries
# the promotion decision — so on its own it is an unguarded door in front of a
# pickle. Recorded inside the metadata rather than as a sibling file because
# consumers (the resume artifact gate) require the manifest to name every file
# in an artifact directory, and a self-digest file can never be in its own
# manifest.
METADATA_DIGEST_KEY = "metadata_sha256"
ARTIFACT_SCHEMA_VERSION = 1

logger = logging.getLogger(__name__)


class ArtifactIntegrityError(ValueError):
    """Raised when metadata checksums do not match on-disk files."""


@dataclass(frozen=True)
class ArtifactInfo:
    module: str
    version: str
    path: Path
    metadata: dict[str, Any]


def _files_sha256_under(path: Path) -> dict[str, str]:
    """SHA-256 digests for every file under ``path`` except ``metadata.json``."""
    checksums: dict[str, str] = {}
    for file_path in sorted(path.rglob("*")):
        if not file_path.is_file() or file_path.name == METADATA_FILE:
            continue
        checksums[str(file_path.relative_to(path))] = file_sha256(file_path)
    return checksums


def _has_payload_files(path: Path) -> bool:
    """Whether the directory holds anything the manifest would have to cover."""
    return any(
        file_path.is_file() and file_path.name != METADATA_FILE for file_path in path.rglob("*")
    )


def is_registry_managed(metadata: Mapping[str, Any]) -> bool:
    """True for artifacts stamped by :func:`save_artifact` (module/version/schema)."""
    return bool(
        metadata.get("artifact_schema_version")
        and metadata.get("module")
        and metadata.get("version")
    )


def metadata_self_digest(metadata: Mapping[str, Any]) -> str:
    """SHA-256 over the metadata document excluding the digest entry itself."""
    body = {key: value for key, value in metadata.items() if key != METADATA_DIGEST_KEY}
    return hashlib.sha256(json.dumps(body, sort_keys=True, default=str).encode("utf-8")).hexdigest()


def attest_metadata(metadata: dict[str, Any]) -> dict[str, Any]:
    """Stamp ``metadata`` with its self-digest; use before writing it to disk.

    Exposed so any writer of registry-managed metadata (migration tooling in
    other services) records one too — an artifact whose metadata carries no
    digest cannot be checked for edits to its own promotion decision.
    """
    metadata[METADATA_DIGEST_KEY] = metadata_self_digest(metadata)
    return metadata


def write_metadata_digest(artifact_dir: Path) -> str:
    """Backfill the self-digest of an artifact whose metadata is already on disk."""
    artifact_dir = Path(artifact_dir)
    metadata = attest_metadata(load_metadata(artifact_dir))
    (artifact_dir / METADATA_FILE).write_text(json.dumps(metadata, indent=2, default=str))
    return str(metadata[METADATA_DIGEST_KEY])


def verify_metadata_digest(artifact_dir: Path, metadata: Mapping[str, Any]) -> None:
    """Fail closed when ``metadata.json`` does not match its recorded self-digest.

    ``metadata.json`` is the one file excluded from the checksum manifest it
    carries, so a partial edit of it flips both the promotion gate and the
    manifest guarding the pickle beside it. This catches that.

    SCOPE, precisely: the digest is an UNKEYED SHA-256 stored inside the very
    file it covers, so anyone who can write the artifact directory can also
    recompute it. It detects truncation, partial writes, and edits by tooling
    that does not know about the digest — it is NOT a defence against an
    attacker with write access. Real tamper-evidence needs the digest recorded
    out of band (a signed manifest, or the registry DB) and is tracked as
    follow-up work.
    """
    recorded = metadata.get(METADATA_DIGEST_KEY)
    if not isinstance(recorded, str) or not recorded:
        # Artifacts written before the self-digest existed (and by writers that
        # do not call attest_metadata yet) still load on their manifest alone.
        logger.error(
            "artifact %s has no %s — its promotion decision and checksum manifest are unattested",
            artifact_dir,
            METADATA_DIGEST_KEY,
        )
        return
    actual = metadata_self_digest(metadata)
    if actual.casefold() != recorded.casefold():
        raise ArtifactIntegrityError(
            f"metadata self-digest mismatch for {artifact_dir}: expected {recorded}, got {actual}"
        )


def json_safe_metadata(metadata: Mapping[str, Any]) -> dict[str, Any]:
    def clean(value: Any) -> Any:
        if isinstance(value, float) and not math.isfinite(value):
            return None
        if isinstance(value, Mapping):
            return {key: clean(item) for key, item in value.items()}
        if isinstance(value, (tuple, list)):
            return [clean(item) for item in value]
        return value

    return {key: clean(value) for key, value in metadata.items()}


def save_artifact(
    module: str,
    save_fn: Callable[[Path], object],
    metadata: dict[str, Any],
    artifact_root: Path,
) -> Path:
    version = datetime.now(UTC).strftime("v%Y%m%d-%H%M%S-%f")
    module_root = artifact_root / module
    module_root.mkdir(parents=True, exist_ok=True)
    published = module_root / version
    full = {
        **json_safe_metadata(metadata),
        "artifact_schema_version": ARTIFACT_SCHEMA_VERSION,
        "module": module,
        "version": version,
        "created_at": datetime.now(UTC).isoformat(),
    }
    with TemporaryDirectory(prefix=".staging-", dir=module_root) as staging:
        path = Path(staging) / version
        path.mkdir()
        save_fn(path)
        if not _checksum_map(full):
            digests = _files_sha256_under(path)
            if digests:
                full["files_sha256"] = digests
        attest_metadata(full)
        (path / METADATA_FILE).write_text(json.dumps(full, indent=2, default=str))
        path.rename(published)
    return published


def load_metadata(path: Path) -> dict[str, Any]:
    metadata_path = path / METADATA_FILE
    try:
        metadata = json.loads(metadata_path.read_text())
    except (UnicodeError, json.JSONDecodeError) as exc:
        raise ArtifactIntegrityError(f"invalid artifact metadata at {metadata_path}") from exc
    if not isinstance(metadata, dict):
        raise ArtifactIntegrityError(f"artifact metadata at {metadata_path} must be an object")
    return metadata


def _checksum_map(metadata: Mapping[str, Any]) -> dict[str, str] | None:
    for key in ("files_sha256", "checksums"):
        raw = metadata.get(key)
        if isinstance(raw, Mapping) and raw:
            return {str(name): str(digest) for name, digest in raw.items()}
    return None


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_artifact_checksums(
    artifact_dir: Path,
    metadata: Mapping[str, Any] | None = None,
    *,
    warn_if_missing: bool = True,
) -> None:
    """Verify ``files_sha256`` / ``checksums`` before untrusted loads.

    Registry-managed artifacts (written by :func:`save_artifact`) fail closed:
    their metadata digest and their manifest must both be present and match,
    because the payload behind them is a pickle. Foreign/legacy directories
    without checksum metadata keep working; a warning is logged so operators
    know integrity is not enforced for that directory.
    """
    artifact_dir = Path(artifact_dir)
    meta = dict(metadata) if metadata is not None else load_metadata(artifact_dir)
    managed = is_registry_managed(meta)
    if managed:
        verify_metadata_digest(artifact_dir, meta)
    checksums = _checksum_map(meta)
    if not checksums:
        if managed and _has_payload_files(artifact_dir):
            # save_artifact always writes a manifest for an artifact that has
            # files, so a managed artifact carrying payload without one has had
            # its manifest dropped — the loading module is about to unpickle it.
            raise ArtifactIntegrityError(
                f"registry-managed artifact {artifact_dir} has no files_sha256/checksums "
                "manifest — refusing to load it"
            )
        if warn_if_missing:
            logger.warning(
                "artifact %s has no files_sha256/checksums in metadata — skipping integrity check",
                artifact_dir,
            )
        return
    for relative, expected in checksums.items():
        relative_path = Path(relative)
        if relative_path.is_absolute() or ".." in relative_path.parts:
            raise ArtifactIntegrityError(
                f"artifact checksum path escapes artifact directory: {relative}"
            )
        path = (artifact_dir / relative_path).resolve()
        try:
            path.relative_to(artifact_dir.resolve())
        except ValueError as exc:
            raise ArtifactIntegrityError(
                f"artifact checksum path escapes artifact directory: {relative}"
            ) from exc
        if not path.is_file():
            raise ArtifactIntegrityError(
                f"artifact file missing for checksum: {relative} under {artifact_dir}"
            )
        actual = file_sha256(path)
        if actual.casefold() != expected.casefold():
            raise ArtifactIntegrityError(
                f"checksum mismatch for {relative}: expected {expected}, got {actual}"
            )


def verify_artifact_dir(artifact_dir: Path) -> None:
    """Integrity-check an artifact directory before loading anything from it.

    Wraps the metadata lookup every predictor was open-coding, so a module cannot
    accidentally skip the check just by not reading ``metadata.json`` itself. A
    directory without metadata still loads, with the usual warning.
    """
    artifact_dir = Path(artifact_dir)
    if (artifact_dir / METADATA_FILE).is_file():
        verify_artifact_checksums(artifact_dir, load_metadata(artifact_dir))
    else:
        verify_artifact_checksums(artifact_dir, {}, warn_if_missing=True)


def list_module_versions(module: str, artifact_root: Path) -> list[Path]:
    """Return version dirs for ``module`` newest-last (metadata.json required)."""
    if not module or "/" in module or "\\" in module or module in {".", ".."}:
        return []
    root = artifact_root.resolve()
    base = artifact_root / module
    resolved_base = base.resolve()
    if resolved_base == root or not resolved_base.is_relative_to(root):
        return []
    if not base.is_dir():
        return []
    return sorted(
        (d for d in base.iterdir() if d.is_dir() and (d / METADATA_FILE).is_file()),
        key=lambda d: d.name,
    )


def latest_artifact(module: str, artifact_root: Path) -> Path | None:
    versions = list_module_versions(module, artifact_root)
    return versions[-1] if versions else None


def previous_artifact(module: str, artifact_root: Path) -> Path | None:
    """Second-newest version, for metric/drift compare against the latest."""
    versions = list_module_versions(module, artifact_root)
    return versions[-2] if len(versions) >= 2 else None


def list_artifacts(artifact_root: Path) -> list[ArtifactInfo]:
    out: list[ArtifactInfo] = []
    if not artifact_root.is_dir():
        return out
    for module_dir in sorted(d for d in artifact_root.iterdir() if d.is_dir()):
        for version_dir in sorted(d for d in module_dir.iterdir() if d.is_dir()):
            if not (version_dir / METADATA_FILE).is_file():
                continue
            try:
                metadata = load_metadata(version_dir)
            except (ArtifactIntegrityError, OSError) as exc:
                logger.warning("Skipping unreadable artifact %s: %s", version_dir, exc)
                continue
            out.append(
                ArtifactInfo(
                    module=module_dir.name,
                    version=version_dir.name,
                    path=version_dir,
                    metadata=metadata,
                )
            )
    return out


def prune_old_versions(module: str, artifact_root: Path, *, keep: int = 5) -> list[Path]:
    """Delete oldest version dirs for ``module``, keeping the newest ``keep``.

    Returns the paths that were removed. Never deletes the newest version even
    when ``keep < 1`` (clamped to 1). Safe no-op when fewer versions exist.
    """
    import shutil

    keep = max(1, keep)
    versions = list_module_versions(module, artifact_root)
    if len(versions) <= keep:
        return []
    removed: list[Path] = []
    for path in versions[:-keep]:
        shutil.rmtree(path)
        removed.append(path)
    return removed
