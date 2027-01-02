from __future__ import annotations

import json
import logging
import shutil
import tempfile
import threading
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from linearml_core.auth import is_production, make_api_key_dependency
from linearml_core.contracts import ServiceEndpoint, ServiceManifest
from linearml_core.errors import error_body
from linearml_core.predict_workers import PredictWorkers
from linearml_core.serving import create_service_app
from starlette.exceptions import HTTPException as StarletteHTTPException

from linearml_voice import __version__
from linearml_voice.artifacts import (
    MANIFEST_NAME,
    verify_artifact_manifest,
    write_artifact_manifest,
)
from linearml_voice.audio import FFmpegAudio, split_text
from linearml_voice.backends import StubBackend, VoiceBackend
from linearml_voice.config import VoiceSettings
from linearml_voice.errors import BackendError, InvalidRequestError, VoiceServiceError
from linearml_voice.models import CloneRequest, CloneResponse, DubRequest, DubResponse

log = logging.getLogger("linearml_voice.api")


def _sweep_stale_temp_dirs(root: Path, *, max_age_seconds: int) -> None:
    cutoff = time.time() - max_age_seconds
    try:
        candidates = root.rglob(".voice-*")
        for candidate in candidates:
            try:
                if candidate.is_symlink() or not candidate.is_dir():
                    continue
                resolved = candidate.resolve(strict=True)
                resolved.relative_to(root)
                if resolved.stat().st_mtime > cutoff:
                    continue
                shutil.rmtree(resolved)
            except FileNotFoundError:
                continue
            except (OSError, ValueError):
                log.warning("could not remove stale voice temporary directory", exc_info=True)
    except OSError:
        log.warning("could not scan for stale voice temporary directories", exc_info=True)


def _inside_root(raw: str, root: Path, *, must_exist: bool, file: bool = False) -> Path:
    candidate = Path(raw)
    if not candidate.is_absolute():
        raise InvalidRequestError("paths must be absolute")
    try:
        resolved = candidate.resolve(strict=must_exist)
        resolved.relative_to(root)
    except (FileNotFoundError, OSError, ValueError) as exc:
        raise InvalidRequestError("path is outside VOICE_ML_DATA_DIR or does not exist") from exc
    if must_exist and file and not resolved.is_file():
        raise InvalidRequestError("input path must be a file")
    return resolved


def _is_inside_artifact_dir(path: Path, root: Path) -> bool:
    current = path.parent
    while True:
        if (current / MANIFEST_NAME).exists():
            return True
        if current == root or current == current.parent:
            return False
        current = current.parent


def _check_size(path: Path, maximum: int, label: str) -> None:
    try:
        size = path.stat().st_size
    except OSError as exc:
        raise InvalidRequestError(f"{label} could not be read") from exc
    if size <= 0:
        raise InvalidRequestError(f"{label} must not be empty")
    if size > maximum:
        raise InvalidRequestError(f"{label} exceeds the size limit")


def _validation_message(error: RequestValidationError) -> str:
    errors = error.errors()
    if not errors:
        return "invalid request"
    first = errors[0]
    location = ".".join(str(value) for value in first.get("loc", ()) if value != "body")
    message = first.get("msg", "invalid request")
    return f"{location}: {message}" if location else str(message)


def create_app(
    settings: VoiceSettings | None = None,
    *,
    backend: VoiceBackend | None = None,
    audio: FFmpegAudio | None = None,
) -> FastAPI:
    resolved = settings or VoiceSettings.from_env()
    require_api_key = make_api_key_dependency(resolved.api_key)
    audio = audio or FFmpegAudio(
        ffmpeg_bin=resolved.ffmpeg_bin,
        ffprobe_bin=resolved.ffprobe_bin,
        sample_rate=resolved.sample_rate,
        max_duration_seconds=max(resolved.sample_max_seconds, resolved.source_max_seconds),
        temp_root=resolved.data_root,
    )
    fixture_enabled = not is_production(resolved.environment) and (
        resolved.stub or backend is not None
    )
    backend = backend or StubBackend(audio)
    inference_workers = PredictWorkers(2)
    mode = backend.mode if fixture_enabled else "retired"

    def live() -> dict[str, Any]:
        return {"ok": True, "service": "linearml-voice", "mode": mode}

    def ready() -> dict[str, Any]:
        if not fixture_enabled:
            return {"ready": True, "mode": mode}
        tools = audio.availability()
        body: dict[str, Any] = {
            "ready": backend.ready and all(tools.values()),
            "mode": backend.mode,
            "model": backend.model_id,
            "model_status": backend.status,
            **tools,
        }
        if backend.error:
            body["error"] = backend.error
        return body

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        resolved.data_root.mkdir(parents=True, exist_ok=True)
        sweeper = threading.Thread(
            target=_sweep_stale_temp_dirs,
            args=(resolved.data_root,),
            kwargs={"max_age_seconds": resolved.temp_max_age_seconds},
            name="voice-temp-sweep",
            daemon=True,
        )
        sweeper.start()
        if fixture_enabled and backend.mode == "stub":
            backend.load()
        try:
            yield
        finally:
            inference_workers.close()

    metrics_deps = [Depends(require_api_key)] if (resolved.api_key or "").strip() else None
    app = create_service_app(
        service="linearml-voice",
        title="LinearBits Voice Clone API",
        version=__version__,
        environment=resolved.environment,
        api_key=resolved.api_key,
        api_key_env_name="VOICE_ML_API_KEY",
        lifespan=lifespan,
        max_request_bytes=64 << 10,
        include_validation_handler=False,
        metrics_dependencies=metrics_deps,
        live=live,
        ready=ready,
        manifest=ServiceManifest(
            service="linearml-voice",
            version=__version__,
            application="voice-clone",
            description="Voice API compatibility and deterministic audio fixtures.",
            owner="Linear Tools",
            capabilities=("voice.dev-fixture",) if fixture_enabled else (),
            endpoints=(
                ServiceEndpoint(name="manifest", method="GET", path="/manifest"),
                ServiceEndpoint(name="liveness", method="GET", path="/healthz"),
                ServiceEndpoint(name="readiness", method="GET", path="/readyz"),
                ServiceEndpoint(name="models", method="GET", path="/models"),
                ServiceEndpoint(name="clone", method="POST", path="/clone"),
                ServiceEndpoint(name="dub", method="POST", path="/dub"),
            ),
        ),
    )
    if not resolved.api_key:
        log.warning("VOICE_ML_API_KEY unset — /clone and /dub are UNAUTHENTICATED (dev only)")
    app.state.settings = resolved
    app.state.backend = backend
    app.state.audio = audio

    @app.exception_handler(VoiceServiceError)
    async def voice_error_handler(_: Request, error: VoiceServiceError) -> JSONResponse:
        code = (
            "model_not_ready"
            if error.status_code == 503
            else "request_timeout"
            if error.status_code == 504
            else "service_error"
            if error.status_code >= 500
            else "validation_error"
            if error.status_code == 422
            else "gone"
            if error.status_code == 410
            else "request_error"
        )
        return JSONResponse(
            status_code=error.status_code,
            content=error_body(code, error.message),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(_: Request, error: RequestValidationError) -> Response:
        return Response(
            content=json.dumps(error_body("validation_error", _validation_message(error))),
            status_code=422,
            media_type="application/json",
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error_handler(_: Request, error: StarletteHTTPException) -> JSONResponse:
        message = error.detail if isinstance(error.detail, str) else "request failed"
        code = {
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            405: "method_not_allowed",
            413: "request_too_large",
            422: "validation_error",
            503: "service_unavailable",
        }.get(error.status_code, "http_error")
        return JSONResponse(
            status_code=error.status_code,
            content=error_body(code, message),
            headers=error.headers,
        )

    @app.exception_handler(Exception)
    async def unexpected_error_handler(_: Request, error: Exception) -> JSONResponse:
        log.error(
            "unhandled voice service error",
            exc_info=(type(error), error, error.__traceback__),
        )
        return JSONResponse(
            status_code=500,
            content=error_body("internal_error", "internal server error"),
        )

    @app.get("/models", dependencies=[Depends(require_api_key)])
    def models() -> list[dict[str, Any]]:
        if not fixture_enabled:
            return []
        return [
            {
                "id": backend.model_id,
                "name": backend.display_name,
                "version": backend.version,
                "kind": "voice-clone",
                "status": "available" if backend.ready and audio.ready else backend.status,
                "metrics": {"sample_rate": resolved.sample_rate},
            }
        ]

    def require_ready() -> None:
        if not fixture_enabled:
            raise VoiceServiceError("Local voice models have been retired", 410)
        if not backend.ready:
            from linearml_voice.errors import ModelNotReadyError

            raise ModelNotReadyError
        if not audio.ready:
            raise BackendError("ffmpeg audio tools are unavailable", 503)

    def clone_sync(request: CloneRequest) -> CloneResponse:
        require_ready()
        try:
            sample = _inside_root(
                request.sample_path,
                resolved.data_root,
                must_exist=True,
                file=True,
            )
            artifact_dir = _inside_root(
                request.artifact_dir,
                resolved.data_root,
                must_exist=False,
            )
            if artifact_dir.exists() and not artifact_dir.is_dir():
                raise InvalidRequestError("artifact_dir must be a directory")
            _check_size(sample, resolved.sample_max_bytes, "voice sample")
            duration = audio.probe_seconds(sample)
            if not resolved.sample_min_seconds <= duration <= resolved.sample_max_seconds:
                raise InvalidRequestError(
                    f"voice sample must be {resolved.sample_min_seconds:g}-"
                    f"{resolved.sample_max_seconds:g} seconds"
                )
            artifact_dir.mkdir(parents=True, exist_ok=True)
            published = artifact_dir / f"artifact-{uuid.uuid4().hex}"
            with tempfile.TemporaryDirectory(prefix=".voice-clone-", dir=artifact_dir) as work:
                stage = Path(work) / published.name
                stage.mkdir()
                reference = stage / "reference.wav"
                audio.normalize(sample, reference)
                normalized_duration = audio.probe_seconds(reference)
                artifact_path, embedding_dim = backend.clone(
                    reference, stage, str(request.profile_id)
                )
                write_artifact_manifest(
                    artifact_path=artifact_path,
                    reference_path=reference,
                    profile_id=str(request.profile_id),
                    mode=backend.mode,
                    model_id=backend.model_id,
                )
                stage.rename(published)
            artifact_path = published / artifact_path.name
        except VoiceServiceError:
            raise
        except Exception as exc:
            log.exception("voice clone failed")
            raise BackendError("voice clone failed") from exc
        return CloneResponse(
            artifact_path=str(artifact_path),
            duration_ms=max(1, round(normalized_duration * 1_000)),
            embedding_dim=embedding_dim,
        )

    @app.post("/clone", response_model=CloneResponse, dependencies=[Depends(require_api_key)])
    async def clone(request: CloneRequest) -> CloneResponse:
        try:
            return await inference_workers.run(
                lambda: clone_sync(request),
                timeout=resolved.inference_timeout_seconds,
            )
        except TimeoutError as exc:
            raise VoiceServiceError("voice clone timed out", 504) from exc

    def dub_sync(request: DubRequest) -> DubResponse:
        require_ready()
        try:
            artifact = _inside_root(
                request.artifact_path,
                resolved.data_root,
                must_exist=True,
                file=True,
            )
            manifest, reference = verify_artifact_manifest(
                artifact,
                root=resolved.data_root,
                mode=backend.mode,
                model_id=backend.model_id,
            )
            raw_output = Path(request.output_path)
            try:
                is_symlink = raw_output.is_symlink()
            except (OSError, ValueError) as exc:
                raise InvalidRequestError("output_path is invalid") from exc
            if is_symlink:
                raise InvalidRequestError("output_path must not overwrite an existing file")
            allowed_output_root = resolved.output_root or resolved.data_root
            output = _inside_root(request.output_path, allowed_output_root, must_exist=False)
            protected_paths = {artifact, manifest, reference}
            if output in protected_paths:
                raise InvalidRequestError(
                    "output_path must not overwrite a voice artifact or source audio"
                )
            if output.suffix.lower() != ".wav":
                raise InvalidRequestError("output_path must end in .wav")
            if _is_inside_artifact_dir(output, resolved.data_root):
                raise InvalidRequestError(
                    "output_path must not write inside a voice artifact directory"
                )
            if output.parent.exists() and not output.parent.is_dir():
                raise InvalidRequestError("output_path parent must be a directory")
            if len(request.text) > resolved.max_text_characters:
                raise InvalidRequestError(
                    f"text exceeds the {resolved.max_text_characters} character limit"
                )

            target_seconds: float | None = None
            source: Path | None = None
            if request.mode == "audio":
                source = _inside_root(
                    request.source_audio_path or "",
                    resolved.data_root,
                    must_exist=True,
                    file=True,
                )
                _check_size(source, resolved.source_max_bytes, "source audio")
            if source is not None and output == source:
                raise InvalidRequestError(
                    "output_path must not overwrite a voice artifact or source audio"
                )
            if output.exists() or output.is_symlink():
                raise InvalidRequestError("output_path must not overwrite an existing file")
            if source is not None:
                source_duration = audio.probe_seconds(source)
                if source_duration > resolved.source_max_seconds:
                    raise InvalidRequestError(
                        f"source audio must be at most {resolved.source_max_seconds:g} seconds"
                    )

            chunks = split_text(request.text, resolved.chunk_characters)
            output.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(
                prefix=f".voice-{request.job_id}-",
                dir=output.parent,
            ) as temporary_dir:
                temporary_root = Path(temporary_dir)
                if source is not None:
                    normalized_source = temporary_root / "source.wav"
                    audio.normalize(source, normalized_source)
                    target_seconds = audio.probe_seconds(normalized_source)
                    if target_seconds > resolved.source_max_seconds:
                        raise InvalidRequestError(
                            f"source audio must be at most {resolved.source_max_seconds:g} seconds"
                        )

                normalized_chunks: list[Path] = []
                for index, chunk in enumerate(chunks):
                    raw_chunk = temporary_root / f"raw-{index}.wav"
                    normalized_chunk = temporary_root / f"chunk-{index}.wav"
                    backend.synthesize(
                        chunk,
                        artifact,
                        request.language,
                        raw_chunk,
                    )
                    audio.normalize(raw_chunk, normalized_chunk)
                    normalized_chunks.append(normalized_chunk)

                duration_ms = audio.combine(
                    normalized_chunks,
                    output,
                    crossfade_ms=resolved.crossfade_ms,
                    target_seconds=target_seconds,
                    exclusive=True,
                )
        except VoiceServiceError:
            raise
        except Exception as exc:
            log.exception("voice dub failed")
            raise BackendError("voice dub failed") from exc
        return DubResponse(output_path=str(output), duration_ms=duration_ms)

    @app.post("/dub", response_model=DubResponse, dependencies=[Depends(require_api_key)])
    async def dub(request: DubRequest) -> DubResponse:
        try:
            return await inference_workers.run(
                lambda: dub_sync(request),
                timeout=resolved.inference_timeout_seconds,
            )
        except TimeoutError as exc:
            raise VoiceServiceError("voice dub timed out", 504) from exc

    return app
