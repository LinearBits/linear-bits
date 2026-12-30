from __future__ import annotations

from pathlib import Path

import pytest

from linearml_voice.oss_engines import (
    load_kokoro_tts,
    transcribe_audio_whisper,
    voice_engine_capabilities,
)


def test_voice_engine_capabilities_booleans() -> None:
    caps = voice_engine_capabilities()
    assert isinstance(caps.kokoro, bool)
    assert isinstance(caps.piper, bool)
    assert isinstance(caps.faster_whisper, bool)


def test_missing_audio_and_assets_raise_file_not_found(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        transcribe_audio_whisper(tmp_path / "missing.wav")
    with pytest.raises(FileNotFoundError):
        load_kokoro_tts(tmp_path / "kokoro.onnx", tmp_path / "voices.bin")
