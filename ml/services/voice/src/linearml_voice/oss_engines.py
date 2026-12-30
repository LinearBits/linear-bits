"""Optional open-source TTS (Kokoro/Piper) and ASR (faster-whisper) adapters.

Keeps default installs lightweight: heavy ONNX/CTranslate2 runtimes are loaded
lazily only when the matching optional extra is installed.
"""

from __future__ import annotations

from dataclasses import dataclass
from importlib.util import find_spec
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class VoiceEngineCapabilities:
    """Reports which optional local voice engines are installed."""

    kokoro: bool
    piper: bool
    faster_whisper: bool


def voice_engine_capabilities() -> VoiceEngineCapabilities:
    """Probe optional Kokoro, Piper, and faster-whisper availability."""
    return VoiceEngineCapabilities(
        kokoro=find_spec("kokoro_onnx") is not None,
        piper=find_spec("piper") is not None,
        faster_whisper=find_spec("faster_whisper") is not None,
    )


def transcribe_audio_whisper(
    audio_path: Path,
    *,
    model_size: str = "base",
    compute_type: str = "int8",
) -> str:
    """Transcribe a local audio file with faster-whisper (MIT, CTranslate2)."""
    path = Path(audio_path)
    if not path.is_file():
        raise FileNotFoundError(f"Audio file not found: {path}")
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError(
            "faster-whisper is not installed. "
            "Install with: uv sync --package linearml-voice --extra asr"
        ) from exc
    model = WhisperModel(model_size, device="cpu", compute_type=compute_type)
    segments, _ = model.transcribe(str(path))
    return " ".join(seg.text.strip() for seg in segments if seg.text.strip())


def load_kokoro_tts(model_path: Path, voices_path: Path) -> Any:
    """Load a local Kokoro ONNX TTS synthesizer (Apache-2.0)."""
    for candidate in (Path(model_path), Path(voices_path)):
        if not candidate.is_file():
            raise FileNotFoundError(f"Kokoro asset not found: {candidate}")
    try:
        from kokoro_onnx import Kokoro
    except ImportError as exc:
        raise RuntimeError(
            "kokoro-onnx is not installed. "
            "Install with: uv sync --package linearml-voice --extra tts"
        ) from exc
    return Kokoro(str(model_path), str(voices_path))
