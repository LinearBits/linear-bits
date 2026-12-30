from __future__ import annotations

import shutil
import threading
import wave
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any
from uuid import uuid4

import numpy as np
import pytest
from anyio.to_thread import current_default_thread_limiter
from fastapi.testclient import TestClient

from linearml_voice.api import create_app
from linearml_voice.artifacts import manifest_path_for
from linearml_voice.audio import FFmpegAudio
from linearml_voice.backends import StubBackend
from linearml_voice.config import VoiceSettings
from linearml_voice.errors import BackendError


class LocalWavAudio(FFmpegAudio):
    def availability(self) -> dict[str, bool]:
        return {"ffmpeg": True, "ffprobe": True}

    def probe_seconds(self, source: Path) -> float:
        with wave.open(str(source), "rb") as handle:
            return handle.getnframes() / handle.getframerate()

    def normalize(self, source: Path, destination: Path) -> None:
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)

    def retime(self, samples: np.ndarray, *, tempo: float, directory: Path) -> np.ndarray:
        size = max(1, round(len(samples) / tempo))
        positions = np.linspace(0, len(samples) - 1, size)
        return np.interp(positions, np.arange(len(samples)), samples).astype(np.int16)


class UnreadyBackend:
    mode = "openvoice"
    model_id = "openvoice-v1-vits"
    display_name = "OpenVoice (VITS)"
    version = "test"
    ready = False
    status = "loading"
    error = None

    def load(self) -> None:
        return

    def clone(self, *_: Any) -> tuple[Path, int]:
        raise AssertionError("clone should not run")

    def synthesize(self, *_: Any) -> None:
        raise AssertionError("synthesize should not run")


class FailingProbeAudio(LocalWavAudio):
    def probe_seconds(self, source: Path) -> float:
        raise OSError(f"could not read {source}")


def _settings(root: Path) -> VoiceSettings:
    return VoiceSettings(data_root=root, stub=True)


def _sample(audio: FFmpegAudio, path: Path, seconds: float = 8) -> Path:
    audio.write_tone(path, seconds)
    return path


def _clone(client: TestClient, root: Path, sample: Path) -> dict[str, Any]:
    response = client.post(
        "/clone",
        json={
            "profile_id": str(uuid4()),
            "sample_path": str(sample),
            "artifact_dir": str(root / "profiles" / "profile-one"),
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_stub_health_manifest_clone_and_text_dub(tmp_path: Path) -> None:
    audio = LocalWavAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    app = create_app(_settings(tmp_path), audio=audio)

    with TestClient(app) as client:
        assert client.get("/healthz").json() == {
            "ok": True,
            "service": "linearml-voice",
            "mode": "stub",
        }
        ready = client.get("/readyz")
        assert ready.status_code == 200
        assert ready.json()["ready"] is True
        assert ready.json()["mode"] == "stub"

        first = client.get("/manifest")
        second = client.get("/manifest")
        assert first.json() == second.json()
        assert first.json()["service"] == "linearml-voice"
        assert {item["path"] for item in first.json()["endpoints"]} == {
            "/manifest",
            "/healthz",
            "/readyz",
            "/models",
            "/clone",
            "/dub",
        }
        method_error = client.post("/manifest")
        assert method_error.status_code == 405
        assert method_error.json() == {
            "error": {"code": "method_not_allowed", "message": "Method Not Allowed"}
        }
        assert method_error.headers["allow"] == "GET"
        missing = client.get("/missing")
        assert missing.status_code == 404
        assert missing.json() == {"error": {"code": "not_found", "message": "Not Found"}}
        assert client.get("/models").json()[0]["id"] == "voice-stub"

        clone = _clone(client, tmp_path, sample)
        assert clone["ok"] is True
        assert clone["duration_ms"] == 8_000
        assert clone["embedding_dim"] == 0
        assert Path(clone["artifact_path"]).is_file()
        assert manifest_path_for(Path(clone["artifact_path"])).is_file()

        output = tmp_path / "jobs" / "dub.wav"
        response = client.post(
            "/dub",
            json={
                "job_id": str(uuid4()),
                "mode": "text",
                "artifact_path": clone["artifact_path"],
                "text": "This is a stub voice. It is still a valid WAV.",
                "source_audio_path": None,
                "output_path": str(output),
                "language": "en",
            },
        )
        assert response.status_code == 200, response.text
        assert response.json()["mime"] == "audio/wav"
        assert output.is_file()
        assert audio.probe_seconds(output) > 0


def test_audio_mode_requires_text_and_matches_source_duration(tmp_path: Path) -> None:
    audio = LocalWavAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    source = _sample(audio, tmp_path / "source.wav", 1.25)
    app = create_app(_settings(tmp_path), audio=audio)

    with TestClient(app) as client:
        clone = _clone(client, tmp_path, sample)
        invalid = client.post(
            "/dub",
            json={
                "job_id": str(uuid4()),
                "mode": "audio",
                "artifact_path": clone["artifact_path"],
                "source_audio_path": str(source),
                "output_path": str(tmp_path / "jobs" / "invalid.wav"),
                "language": "en",
            },
        )
        assert invalid.status_code == 422
        assert invalid.json()["error"]["code"] == "validation_error"
        assert "text" in invalid.json()["error"]["message"]

        output = tmp_path / "jobs" / "audio-dub.wav"
        response = client.post(
            "/dub",
            json={
                "job_id": str(uuid4()),
                "mode": "audio",
                "artifact_path": clone["artifact_path"],
                "text": "Replacement speech.",
                "source_audio_path": str(source),
                "output_path": str(output),
                "language": "en",
            },
        )
        assert response.status_code == 200, response.text
        assert response.json()["duration_ms"] == 1_250
        assert audio.probe_seconds(output) == pytest.approx(1.25, abs=0.01)


def test_dub_validates_output_limits_collisions_and_provenance(tmp_path: Path) -> None:
    audio = LocalWavAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    source = _sample(audio, tmp_path / "source.wav", 1.25)
    app = create_app(
        VoiceSettings(data_root=tmp_path, stub=True, max_text_characters=12),
        audio=audio,
    )

    with TestClient(app) as client:
        clone = _clone(client, tmp_path, sample)
        base = {
            "job_id": str(uuid4()),
            "mode": "text",
            "artifact_path": clone["artifact_path"],
            "text": "Short text.",
            "output_path": str(tmp_path / "jobs" / "valid.wav"),
            "language": "en",
        }

        wrong_suffix = client.post("/dub", json={**base, "output_path": str(tmp_path / "x.mp3")})
        assert wrong_suffix.status_code == 422
        assert wrong_suffix.json()["error"]["message"] == "output_path must end in .wav"

        artifact_collision = client.post(
            "/dub",
            json={**base, "output_path": clone["artifact_path"]},
        )
        assert artifact_collision.status_code == 422
        assert "must not overwrite" in artifact_collision.json()["error"]["message"]

        source_collision = client.post(
            "/dub",
            json={
                **base,
                "mode": "audio",
                "source_audio_path": str(source),
                "output_path": str(source),
            },
        )
        assert source_collision.status_code == 422
        assert "must not overwrite" in source_collision.json()["error"]["message"]

        too_long = client.post("/dub", json={**base, "text": "x" * 13})
        assert too_long.status_code == 422
        assert "12 character limit" in too_long.json()["error"]["message"]

        Path(clone["artifact_path"]).write_text("tampered", encoding="utf-8")
        tampered = client.post("/dub", json=base)
        assert tampered.status_code == 422
        assert tampered.json()["error"]["message"] == "voice artifact failed its integrity check"


def test_clone_io_failure_uses_error_envelope(tmp_path: Path) -> None:
    audio = FailingProbeAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    app = create_app(_settings(tmp_path), audio=audio)

    with TestClient(app) as client:
        response = client.post(
            "/clone",
            json={
                "profile_id": str(uuid4()),
                "sample_path": str(sample),
                "artifact_dir": str(tmp_path / "profiles" / "io-error"),
            },
        )

    assert response.status_code == 500
    assert response.json() == {"error": {"code": "service_error", "message": "voice clone failed"}}


def test_failed_voice_profile_refresh_preserves_published_artifact(tmp_path: Path) -> None:
    class Backend(StubBackend):
        fail = False

        def clone(self, reference: Path, artifact_dir: Path, profile_id: str) -> tuple[Path, int]:
            if self.fail:
                raise BackendError("cannot refresh the model")
            return super().clone(reference, artifact_dir, profile_id)

    audio = LocalWavAudio(sample_rate=1_000)
    backend = Backend(audio)
    sample = _sample(audio, tmp_path / "first.wav")
    replacement = _sample(audio, tmp_path / "second.wav", seconds=9)
    artifact_dir = tmp_path / "profiles" / "one"
    payload = {
        "profile_id": str(uuid4()),
        "artifact_dir": str(artifact_dir),
        "sample_path": str(sample),
    }
    with TestClient(create_app(_settings(tmp_path), audio=audio, backend=backend)) as client:
        first = client.post("/clone", json=payload)
        assert first.status_code == 200
        published = Path(first.json()["artifact_path"])
        reference = published.parent / "reference.wav"
        first_reference = reference.read_bytes()

        backend.fail = True
        failure = client.post("/clone", json={**payload, "sample_path": str(replacement)})
        assert failure.status_code == 500
        assert reference.read_bytes() == first_reference
        assert list(artifact_dir.iterdir()) == [published.parent]

        response = client.post(
            "/dub",
            json={
                "job_id": str(uuid4()),
                "mode": "text",
                "artifact_path": str(published),
                "text": "A synthetic test tone",
                "output_path": str(tmp_path / "verified.wav"),
                "language": "en",
            },
        )
        assert response.status_code == 200, response.text


def test_live_probe_can_run_while_voice_synthesis_uses_the_worker_pool(tmp_path: Path) -> None:
    started = threading.Event()
    release = threading.Event()

    class Backend(StubBackend):
        def synthesize(self, *args: Any) -> None:
            started.set()
            assert release.wait(timeout=5)
            super().synthesize(*args)

    audio = LocalWavAudio()
    app = create_app(_settings(tmp_path), audio=audio, backend=Backend(audio))
    lifespan = app.router.lifespan_context

    @asynccontextmanager
    async def with_one_shared_thread(application):
        async with lifespan(application):
            limiter = current_default_thread_limiter()
            saved = limiter.total_tokens
            limiter.total_tokens = 1
            try:
                yield
            finally:
                limiter.total_tokens = saved

    app.router.lifespan_context = with_one_shared_thread
    with TestClient(app) as client, ThreadPoolExecutor(max_workers=2) as callers:
        clone = _clone(client, tmp_path, _sample(audio, tmp_path / "sample.wav"))
        dubbing = callers.submit(
            client.post,
            "/dub",
            json={
                "job_id": str(uuid4()),
                "mode": "text",
                "artifact_path": clone["artifact_path"],
                "text": "Synthetic voice test",
                "output_path": str(tmp_path / "output.wav"),
                "language": "en",
            },
        )
        try:
            assert started.wait(timeout=2)
            assert callers.submit(client.get, "/healthz").result(timeout=2).status_code == 200
        finally:
            release.set()
        assert dubbing.result(timeout=2).status_code == 200


def test_clone_validates_duration_and_root_containment(tmp_path: Path) -> None:
    audio = LocalWavAudio()
    too_short = _sample(audio, tmp_path / "short.wav", 2)
    outside = _sample(audio, tmp_path.parent / f"{tmp_path.name}-outside.wav")
    app = create_app(_settings(tmp_path), audio=audio)

    with TestClient(app) as client:
        short_response = client.post(
            "/clone",
            json={
                "profile_id": str(uuid4()),
                "sample_path": str(too_short),
                "artifact_dir": str(tmp_path / "profiles" / "short"),
            },
        )
        assert short_response.status_code == 422
        assert "6-30 seconds" in short_response.json()["error"]["message"]

        outside_response = client.post(
            "/clone",
            json={
                "profile_id": str(uuid4()),
                "sample_path": str(outside),
                "artifact_dir": str(tmp_path / "profiles" / "outside"),
            },
        )
        assert outside_response.status_code == 422
        assert "outside VOICE_ML_DATA_DIR" in outside_response.json()["error"]["message"]
    outside.unlink()


def test_unready_model_returns_503_without_running_operation(tmp_path: Path) -> None:
    audio = LocalWavAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    app = create_app(
        VoiceSettings(data_root=tmp_path),
        backend=UnreadyBackend(),
        audio=audio,
    )

    with TestClient(app) as client:
        assert client.get("/healthz").status_code == 200
        assert client.get("/readyz").status_code == 503
        response = client.post(
            "/clone",
            json={
                "profile_id": str(uuid4()),
                "sample_path": str(sample),
                "artifact_dir": str(tmp_path / "profiles" / "unready"),
            },
        )
        assert response.status_code == 503
        assert response.json() == {
            "error": {"code": "model_not_ready", "message": "model not ready"}
        }


@pytest.mark.skipif(
    shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None,
    reason="ffmpeg tools are not installed",
)
def test_stub_clone_and_dub_with_real_ffmpeg_tools(tmp_path: Path) -> None:
    audio = FFmpegAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    app = create_app(_settings(tmp_path), audio=audio)

    with TestClient(app) as client:
        clone = _clone(client, tmp_path, sample)
        output = tmp_path / "jobs" / "ffmpeg-dub.wav"
        response = client.post(
            "/dub",
            json={
                "job_id": str(uuid4()),
                "mode": "text",
                "artifact_path": clone["artifact_path"],
                "text": "End-to-end stub synthesis through FFmpeg.",
                "output_path": str(output),
                "language": "en",
            },
        )

    assert response.status_code == 200, response.text
    assert audio.probe_seconds(output) > 0


def test_production_voice_does_not_use_the_development_fixture(tmp_path):
    settings = VoiceSettings(
        data_root=tmp_path, environment="production", api_key="voice-test-key", stub=True
    )
    with TestClient(create_app(settings)) as client:
        assert client.get("/readyz").json()["mode"] == "retired"
        response = client.post(
            "/clone",
            headers={"Authorization": "Bearer voice-test-key"},
            json={
                "profile_id": "00000000-0000-4000-8000-000000000001",
                "sample_path": str(tmp_path / "unused.wav"),
                "artifact_dir": str(tmp_path / "unused"),
            },
        )
        assert response.status_code == 410
        assert not (tmp_path / "unused").exists()


def test_dub_rejects_existing_file_artifact_dir_output_escape_and_long_source(
    tmp_path: Path,
) -> None:
    audio = LocalWavAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    long_source = _sample(audio, tmp_path / "long-source.wav", seconds=5.0)
    allowed_out = tmp_path / "jobs"
    allowed_out.mkdir()
    existing_out = allowed_out / "existing.wav"
    existing_out.write_bytes(b"keep-me")

    settings = VoiceSettings(
        data_root=tmp_path,
        output_root=allowed_out,
        source_max_seconds=2.0,
        stub=True,
    )
    app = create_app(settings, audio=audio)

    with TestClient(app) as client:
        clone = _clone(client, tmp_path, sample)
        artifact_path = Path(clone["artifact_path"])
        base = {
            "job_id": str(uuid4()),
            "mode": "text",
            "artifact_path": str(artifact_path),
            "text": "Short line.",
            "language": "en",
        }

        # Existing file must not be overwritten.
        overwrite = client.post("/dub", json={**base, "output_path": str(existing_out)})
        assert overwrite.status_code == 422
        assert "must not overwrite" in overwrite.json()["error"]["message"]
        assert existing_out.read_bytes() == b"keep-me"

        # Writing outside configured output_root must be rejected.
        escaped = client.post("/dub", json={**base, "output_path": str(tmp_path / "escape.wav")})
        assert escaped.status_code == 422

        # Writing a new .wav inside an artifact directory must be rejected even without output_root.
        unrestricted_app = create_app(
            VoiceSettings(data_root=tmp_path, source_max_seconds=2.0, stub=True),
            audio=audio,
        )
        with TestClient(unrestricted_app) as open_client:
            in_artifact = open_client.post(
                "/dub",
                json={**base, "output_path": str(artifact_path.parent / "injected.wav")},
            )
            assert in_artifact.status_code == 422
            assert "artifact directory" in in_artifact.json()["error"]["message"]

            too_long_source = open_client.post(
                "/dub",
                json={
                    **base,
                    "mode": "audio",
                    "source_audio_path": str(long_source),
                    "output_path": str(allowed_out / "fresh.wav"),
                },
            )
            assert too_long_source.status_code == 422
            assert "at most 2 seconds" in too_long_source.json()["error"]["message"]


def test_clone_and_dub_return_504_on_inference_timeout(tmp_path: Path) -> None:
    started = threading.Event()
    release = threading.Event()

    class SlowBackend(StubBackend):
        def synthesize(self, *args: Any) -> None:
            started.set()
            release.wait(timeout=5)
            super().synthesize(*args)

    audio = LocalWavAudio()
    sample = _sample(audio, tmp_path / "sample.wav")
    app = create_app(
        VoiceSettings(data_root=tmp_path, stub=True, inference_timeout_seconds=0.05),
        audio=audio,
        backend=SlowBackend(audio),
    )
    with TestClient(app) as client:
        clone = _clone(client, tmp_path, sample)
        try:
            response = client.post(
                "/dub",
                json={
                    "job_id": str(uuid4()),
                    "mode": "text",
                    "artifact_path": clone["artifact_path"],
                    "text": "Slow synthesis.",
                    "output_path": str(tmp_path / "jobs" / "slow.wav"),
                    "language": "en",
                },
            )
            assert started.wait(timeout=2)
            assert response.status_code == 504
            assert response.json() == {
                "error": {"code": "request_timeout", "message": "voice dub timed out"}
            }
        finally:
            release.set()


def test_voice_staging_environment_resolves_and_fails_closed(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    for var in (
        "VOICE_ML_ENVIRONMENT",
        "LINEAR_ML_ENVIRONMENT",
        "APP_ENV",
        "GO_ENV",
        "ENVIRONMENT",
        "RAILWAY_ENVIRONMENT_NAME",
        "VOICE_ML_API_KEY",
        "LINEAR_ML_API__API_KEY",
        "LINEAR_ML_API_KEY",
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "staging")
    monkeypatch.setenv("VOICE_ML_DATA_DIR", str(tmp_path))
    settings = VoiceSettings.from_env()
    assert settings.environment == "staging"
    with pytest.raises(RuntimeError, match="VOICE_ML_API_KEY"):
        create_app(settings)
