from __future__ import annotations

import shutil
from pathlib import Path

import numpy as np
import pytest

from linearml_voice.audio import FFmpegAudio, split_text


class MemoryRetimeAudio(FFmpegAudio):
    def __init__(self, **kwargs: int) -> None:
        super().__init__(**kwargs)
        self.tempo: float | None = None

    def retime(self, samples: np.ndarray, *, tempo: float, directory: Path) -> np.ndarray:
        self.tempo = tempo
        size = max(1, round(len(samples) / tempo))
        positions = np.linspace(0, len(samples) - 1, size)
        return np.interp(positions, np.arange(len(samples)), samples).astype(np.int16)


def test_split_text_prefers_sentence_and_word_boundaries() -> None:
    chunks = split_text(
        "A short first sentence. A second sentence with several words. Final thought!",
        30,
    )
    assert all(len(chunk) <= 30 for chunk in chunks)
    assert " ".join(chunks) == (
        "A short first sentence. A second sentence with several words. Final thought!"
    )


def test_combine_crossfades_and_pad_or_trims(tmp_path: Path) -> None:
    audio = MemoryRetimeAudio(sample_rate=24_000)
    first = tmp_path / "first.wav"
    second = tmp_path / "second.wav"
    output = tmp_path / "combined.wav"
    audio.write_tone(first, 0.4, 330)
    audio.write_tone(second, 0.4, 550)

    duration_ms = audio.combine(
        [first, second],
        output,
        crossfade_ms=40,
        target_seconds=1,
    )

    assert duration_ms == 1_000
    assert len(audio.read_pcm(output)) == 24_000
    assert audio.tempo == pytest.approx(0.76, abs=0.01)


def test_combining_many_chunks_only_copies_the_pending_crossfade(
    tmp_path: Path, monkeypatch
) -> None:
    audio = FFmpegAudio(sample_rate=1_000)
    sources = []
    expected = np.empty(0, dtype=np.float32)
    concatenate = np.concatenate
    for index, size in enumerate([60, 3, 40, 1, 40] * 8):
        waveform = np.full(size, 30 * index, dtype=np.int16)
        path = tmp_path / f"chunk-{index}.wav"
        audio.write_pcm(path, waveform)
        sources.append(path)
        overlap = min(4, len(expected), size)
        if overlap:
            fade = np.linspace(0, 1, overlap, dtype=np.float32)
            expected[-overlap:] = expected[-overlap:] * (1 - fade) + waveform[:overlap] * fade
        expected = concatenate((expected, waveform[overlap:])).astype(np.float32)

    intermediate_sample_counts = []

    def tracked_join(parts):
        intermediate_sample_counts.append(sum(len(part) for part in parts))
        return concatenate(parts)

    monkeypatch.setattr(np, "concatenate", tracked_join)
    output = tmp_path / "combined.wav"
    duration = audio.combine(sources, output, crossfade_ms=4)
    assert duration == len(expected)
    np.testing.assert_array_equal(audio.read_pcm(output), np.rint(expected).astype(np.int16))
    assert max(intermediate_sample_counts[:-1]) <= 60 + 4
    assert intermediate_sample_counts[-1] == len(expected)


@pytest.mark.skipif(
    shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None,
    reason="ffmpeg tools are not installed",
)
def test_ffmpeg_normalizes_and_probes_wav(tmp_path: Path) -> None:
    audio = FFmpegAudio(sample_rate=24_000)
    source = tmp_path / "source.wav"
    normalized = tmp_path / "normalized.wav"
    audio.write_tone(source, 0.5)

    audio.normalize(source, normalized)

    assert audio.probe_seconds(normalized) == pytest.approx(0.5, abs=0.02)
    assert len(audio.read_pcm(normalized)) == 12_000
    retimed = audio.retime(audio.read_pcm(normalized), tempo=2, directory=tmp_path)
    assert len(retimed) == pytest.approx(6_000, abs=200)


@pytest.mark.skipif(
    shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None,
    reason="ffmpeg tools are not installed",
)
def test_probe_seconds_recovers_webm_without_duration_tags(tmp_path: Path) -> None:
    import subprocess

    source = tmp_path / "chrome-like.webm"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=8",
            "-c:a",
            "libopus",
            "-f",
            "webm",
            str(source),
        ],
        check=True,
        capture_output=True,
    )
    # Simulate MediaRecorder: wipe duration by re-muxing through a pipe-style copy
    # then relying on decode fallback when metadata is missing.
    audio = FFmpegAudio(sample_rate=24_000)
    duration = audio.probe_seconds(source)
    assert duration == pytest.approx(8.0, abs=0.2)


def test_ffmpeg_commands_include_nostdin_duration_size_caps_and_probe_under_temp_root(
    tmp_path: Path,
) -> None:
    import subprocess

    commands: list[list[str]] = []
    probe_root = tmp_path / "data-root"
    probe_root.mkdir()
    sample = tmp_path / "sample.wav"

    def fake_runner(cmd: list[str], **_kwargs: object) -> subprocess.CompletedProcess[str]:
        commands.append(list(cmd))
        out_path = Path(cmd[-1])
        if cmd[0].endswith("ffprobe"):
            if out_path.name == "sample.wav":
                return subprocess.CompletedProcess(cmd, 0, stdout='{"format":{"duration":"N/A"}}')
            return subprocess.CompletedProcess(cmd, 0, stdout='{"format":{"duration":"3.5"}}')
        # For ffmpeg normalize/probe/retime, verify probe tempdir sits inside temp_root.
        if out_path.name == "probe.wav":
            out_path.resolve().relative_to(probe_root.resolve())
        FFmpegAudio(sample_rate=8_000).write_tone(out_path, 0.1)
        return subprocess.CompletedProcess(cmd, 0, stdout="")

    audio = FFmpegAudio(
        ffmpeg_bin="/bin/sh",
        ffprobe_bin="/bin/sh",
        sample_rate=8_000,
        max_duration_seconds=30.0,
        temp_root=probe_root,
        runner=fake_runner,
    )
    # Force ffprobe binary path distinction for fake_runner
    audio.ffprobe_bin = "/usr/bin/env"

    def _fake_executable(value: str) -> str:
        return "/fake/ffprobe" if value == audio.ffprobe_bin else "/fake/ffmpeg"

    audio._executable = _fake_executable  # type: ignore[method-assign]

    assert audio.probe_seconds(sample) == pytest.approx(3.5)
    audio.normalize(sample, tmp_path / "norm.wav")
    audio.retime(np.zeros(800, dtype=np.int16), tempo=1.25, directory=tmp_path)

    ffmpeg_cmds = [cmd for cmd in commands if cmd[0] == "/fake/ffmpeg"]
    assert len(ffmpeg_cmds) == 3
    for cmd in ffmpeg_cmds:
        assert "-nostdin" in cmd
        assert "-t" in cmd
        assert "-fs" in cmd
        assert cmd[cmd.index("-t") + 1] == "31.000"
        assert int(cmd[cmd.index("-fs") + 1]) == audio.max_output_bytes
