from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _positive_int(name: str, value: str | int) -> int:
    parsed = int(value)
    if parsed <= 0:
        raise ValueError(f"{name} must be greater than zero")
    return parsed


def _positive_float(name: str, value: str | float) -> float:
    parsed = float(value)
    if parsed <= 0:
        raise ValueError(f"{name} must be greater than zero")
    return parsed


def _stub_enabled(value: str | None) -> bool:
    normalized = (value or "").strip()
    if normalized in {"", "0"}:
        return False
    if normalized == "1":
        return True
    raise ValueError("VOICE_ML_STUB must be 1 to enable stub mode or 0 to disable it")


@dataclass(frozen=True, slots=True)
class VoiceSettings:
    host: str = "127.0.0.1"
    port: int = 8095
    environment: str = "development"
    api_key: str | None = None
    data_root: Path = Path(".local/voice-clone")
    stub: bool = False
    device: str = "cpu"
    model_dir: Path = Path(".local/voice-models/openvoice-v1")
    base_speaker: str = "default"
    ffmpeg_bin: str = "ffmpeg"
    ffprobe_bin: str = "ffprobe"
    sample_rate: int = 24_000
    sample_min_seconds: float = 6.0
    sample_max_seconds: float = 30.0
    sample_max_bytes: int = 15 << 20
    source_max_bytes: int = 50 << 20
    source_max_seconds: float = 600.0
    max_text_characters: int = 5_000
    chunk_characters: int = 240
    crossfade_ms: int = 40
    inference_timeout_seconds: float = 120.0
    temp_max_age_seconds: int = 86_400
    output_root: Path | None = None

    def __post_init__(self) -> None:
        if not self.host.strip():
            raise ValueError("host must not be empty")
        if self.device not in {"cpu", "mps", "cuda"}:
            raise ValueError("VOICE_ML_DEVICE must be cpu, mps, or cuda")
        if not self.base_speaker.strip():
            raise ValueError("VOICE_ML_BASE_SPEAKER must not be empty")
        for name in (
            "port",
            "sample_rate",
            "sample_max_bytes",
            "source_max_bytes",
            "source_max_seconds",
            "max_text_characters",
            "chunk_characters",
            "inference_timeout_seconds",
            "temp_max_age_seconds",
        ):
            if getattr(self, name) <= 0:
                raise ValueError(f"{name} must be greater than zero")
        if self.crossfade_ms < 0:
            raise ValueError("crossfade_ms must not be negative")
        if self.temp_max_age_seconds < 300:
            raise ValueError("VOICE_ML_TEMP_MAX_AGE_SECONDS must be at least 300")
        if self.sample_min_seconds >= self.sample_max_seconds:
            raise ValueError("sample_min_seconds must be less than sample_max_seconds")
        resolved_data_root = self.data_root.expanduser().resolve()
        object.__setattr__(self, "data_root", resolved_data_root)
        object.__setattr__(self, "model_dir", self.model_dir.expanduser().resolve())
        if self.output_root is not None:
            resolved_output_root = self.output_root.expanduser().resolve()
            try:
                resolved_output_root.relative_to(resolved_data_root)
            except ValueError as exc:
                raise ValueError("output_root must be inside data_root") from exc
            object.__setattr__(self, "output_root", resolved_output_root)

    @classmethod
    def from_env(cls) -> VoiceSettings:
        data_root = (
            os.getenv("VOICE_ML_DATA_DIR")
            or os.getenv("VOICE_CLONE_DATA_DIR")
            or ".local/voice-clone"
        )
        model_dir = os.getenv("VOICE_ML_MODEL_DIR") or str(
            Path(data_root) / ".models" / "openvoice-v1"
        )
        return cls(
            host=os.getenv("VOICE_ML_HOST", "127.0.0.1"),
            port=_positive_int("VOICE_ML_PORT", os.getenv("VOICE_ML_PORT", "8095")),
            environment=(
                os.getenv("VOICE_ML_ENVIRONMENT")
                or os.getenv("LINEAR_ML_ENVIRONMENT")
                or "development"
            ),
            api_key=(
                os.getenv("VOICE_ML_API_KEY")
                or os.getenv("LINEAR_ML_API__API_KEY")
                or os.getenv("LINEAR_ML_API_KEY")
            ),
            data_root=Path(data_root),
            stub=_stub_enabled(os.getenv("VOICE_ML_STUB")),
            device=os.getenv("VOICE_ML_DEVICE", "cpu").strip().lower(),
            model_dir=Path(model_dir),
            base_speaker=os.getenv("VOICE_ML_BASE_SPEAKER", "default"),
            ffmpeg_bin=os.getenv("VOICE_ML_FFMPEG_BIN", "ffmpeg"),
            ffprobe_bin=os.getenv("VOICE_ML_FFPROBE_BIN", "ffprobe"),
            sample_rate=_positive_int(
                "VOICE_ML_SAMPLE_RATE",
                os.getenv("VOICE_ML_SAMPLE_RATE", "24000"),
            ),
            sample_min_seconds=_positive_float(
                "VOICE_ML_SAMPLE_MIN_SECONDS",
                os.getenv("VOICE_ML_SAMPLE_MIN_SECONDS", "6"),
            ),
            sample_max_seconds=_positive_float(
                "VOICE_ML_SAMPLE_MAX_SECONDS",
                os.getenv("VOICE_ML_SAMPLE_MAX_SECONDS", "30"),
            ),
            sample_max_bytes=_positive_int(
                "VOICE_ML_SAMPLE_MAX_BYTES",
                os.getenv("VOICE_ML_SAMPLE_MAX_BYTES", str(15 << 20)),
            ),
            source_max_bytes=_positive_int(
                "VOICE_ML_SOURCE_MAX_BYTES",
                os.getenv("VOICE_ML_SOURCE_MAX_BYTES", str(50 << 20)),
            ),
            source_max_seconds=_positive_float(
                "VOICE_ML_SOURCE_MAX_SECONDS",
                os.getenv("VOICE_ML_SOURCE_MAX_SECONDS", "600"),
            ),
            max_text_characters=_positive_int(
                "VOICE_ML_MAX_TEXT_CHARACTERS",
                os.getenv("VOICE_ML_MAX_TEXT_CHARACTERS", "5000"),
            ),
            chunk_characters=_positive_int(
                "VOICE_ML_CHUNK_CHARACTERS",
                os.getenv("VOICE_ML_CHUNK_CHARACTERS", "240"),
            ),
            crossfade_ms=int(os.getenv("VOICE_ML_CROSSFADE_MS", "40")),
            inference_timeout_seconds=_positive_float(
                "VOICE_ML_INFERENCE_TIMEOUT_SECONDS",
                os.getenv("VOICE_ML_INFERENCE_TIMEOUT_SECONDS", "120"),
            ),
            temp_max_age_seconds=_positive_int(
                "VOICE_ML_TEMP_MAX_AGE_SECONDS",
                os.getenv("VOICE_ML_TEMP_MAX_AGE_SECONDS", "86400"),
            ),
            output_root=(
                Path(os.environ["VOICE_ML_OUTPUT_DIR"])
                if (os.getenv("VOICE_ML_OUTPUT_DIR") or "").strip()
                else None
            ),
        )
