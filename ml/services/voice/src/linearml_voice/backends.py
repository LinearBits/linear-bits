from __future__ import annotations

import json
from pathlib import Path
from typing import Protocol

from linearml_voice.audio import FFmpegAudio
from linearml_voice.errors import InvalidRequestError, ModelNotReadyError


class VoiceBackend(Protocol):
    mode: str
    model_id: str
    display_name: str
    version: str

    @property
    def ready(self) -> bool: ...

    @property
    def status(self) -> str: ...

    @property
    def error(self) -> str | None: ...

    def load(self) -> None: ...

    def clone(self, reference: Path, artifact_dir: Path, profile_id: str) -> tuple[Path, int]: ...

    def synthesize(
        self,
        text: str,
        artifact_path: Path,
        language: str,
        output_path: Path,
    ) -> None: ...


class StubBackend:
    mode = "stub"
    model_id = "voice-stub"
    display_name = "Voice development stub"
    version = "1"

    def __init__(self, audio: FFmpegAudio) -> None:
        self._audio = audio
        self._ready = False

    @property
    def ready(self) -> bool:
        return self._ready

    @property
    def status(self) -> str:
        return "ready" if self.ready else "loading"

    @property
    def error(self) -> None:
        return None

    def load(self) -> None:
        self._ready = True

    def clone(self, reference: Path, artifact_dir: Path, profile_id: str) -> tuple[Path, int]:
        if not self.ready:
            raise ModelNotReadyError
        artifact_path = artifact_dir / "voice-stub.json"
        temporary = artifact_dir / ".voice-stub.json.tmp"
        temporary.write_text(
            json.dumps(
                {
                    "mode": "stub",
                    "profile_id": profile_id,
                    "reference_path": str(reference),
                },
                sort_keys=True,
            ),
            encoding="utf-8",
        )
        temporary.replace(artifact_path)
        return artifact_path, 0

    def synthesize(
        self,
        text: str,
        artifact_path: Path,
        language: str,
        output_path: Path,
    ) -> None:
        if not self.ready:
            raise ModelNotReadyError
        if artifact_path.name != "voice-stub.json":
            raise InvalidRequestError("voice artifact is incompatible with stub mode")
        try:
            payload = json.loads(artifact_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise InvalidRequestError("voice artifact is invalid") from exc
        if payload.get("mode") != "stub" or language != "en":
            raise InvalidRequestError("voice artifact is invalid")
        duration = min(4.0, max(0.3, len(text) * 0.025))
        self._audio.write_tone(output_path, duration)
