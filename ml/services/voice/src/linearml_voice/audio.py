from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
import uuid
import wave
from collections.abc import Callable, Sequence
from pathlib import Path

import numpy as np

from linearml_voice.errors import BackendError, InvalidRequestError

Runner = Callable[..., subprocess.CompletedProcess[str]]


def split_text(text: str, limit: int) -> list[str]:
    normalized = " ".join(text.split())
    if not normalized:
        raise InvalidRequestError("text must not be empty")

    sentences = re.split(r"(?<=[.!?])\s+", normalized)
    chunks: list[str] = []
    current = ""

    def append_piece(piece: str) -> None:
        nonlocal current
        candidate = f"{current} {piece}".strip()
        if current and len(candidate) > limit:
            chunks.append(current)
            current = piece
        else:
            current = candidate

    for sentence in sentences:
        if len(sentence) <= limit:
            append_piece(sentence)
            continue
        words = sentence.split()
        piece = ""
        for word in words:
            if len(word) > limit:
                if piece:
                    append_piece(piece)
                    piece = ""
                for start in range(0, len(word), limit):
                    append_piece(word[start : start + limit])
                continue
            candidate = f"{piece} {word}".strip()
            if piece and len(candidate) > limit:
                append_piece(piece)
                piece = word
            else:
                piece = candidate
        if piece:
            append_piece(piece)
    if current:
        chunks.append(current)
    return chunks


class FFmpegAudio:
    def __init__(
        self,
        *,
        ffmpeg_bin: str = "ffmpeg",
        ffprobe_bin: str = "ffprobe",
        sample_rate: int = 24_000,
        max_duration_seconds: float = 600.0,
        max_output_bytes: int | None = None,
        temp_root: Path | None = None,
        runner: Runner = subprocess.run,
    ) -> None:
        self.ffmpeg_bin = ffmpeg_bin
        self.ffprobe_bin = ffprobe_bin
        self.sample_rate = sample_rate
        self.max_duration_seconds = max(1.0, float(max_duration_seconds))
        self._decode_limit_seconds = self.max_duration_seconds + 1.0
        default_max_bytes = max(
            1 << 20,
            int((self._decode_limit_seconds + 1.0) * self.sample_rate * 2) + 65_536,
        )
        self.max_output_bytes = (
            max_output_bytes if max_output_bytes is not None else default_max_bytes
        )
        self.temp_root = temp_root
        self._runner = runner

    def _executable(self, value: str) -> str | None:
        if os.sep in value:
            path = Path(value)
            return str(path) if path.is_file() and os.access(path, os.X_OK) else None
        return shutil.which(value)

    def availability(self) -> dict[str, bool]:
        return {
            "ffmpeg": self._executable(self.ffmpeg_bin) is not None,
            "ffprobe": self._executable(self.ffprobe_bin) is not None,
        }

    @property
    def ready(self) -> bool:
        return all(self.availability().values())

    def probe_seconds(self, source: Path) -> float:
        try:
            return self._probe_seconds_ffprobe(source)
        except InvalidRequestError:
            # Chrome MediaRecorder WebM often has Duration: N/A but decodes cleanly.
            return self._probe_seconds_by_decode(source)

    def _probe_seconds_ffprobe(self, source: Path) -> float:
        executable = self._executable(self.ffprobe_bin)
        if executable is None:
            raise BackendError("ffprobe is unavailable", 503)
        try:
            result = self._runner(
                [
                    executable,
                    "-protocol_whitelist",
                    "file",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration:stream=duration",
                    "-of",
                    "json",
                    str(source),
                ],
                check=True,
                capture_output=True,
                text=True,
                timeout=30,
            )
            payload = json.loads(result.stdout)
            if not isinstance(payload, dict):
                raise InvalidRequestError("audio file could not be decoded")
            fmt = payload.get("format")
            streams = payload.get("streams")
            values = [fmt.get("duration") if isinstance(fmt, dict) else None]
            if isinstance(streams, list):
                values.extend(
                    stream.get("duration") for stream in streams if isinstance(stream, dict)
                )
            duration = next(float(value) for value in values if value not in {None, "N/A"})
        except (
            AttributeError,
            json.JSONDecodeError,
            OSError,
            StopIteration,
            subprocess.CalledProcessError,
            subprocess.TimeoutExpired,
            TypeError,
            ValueError,
        ) as exc:
            raise InvalidRequestError("audio file could not be decoded") from exc
        if not np.isfinite(duration) or duration <= 0:
            raise InvalidRequestError("audio duration must be greater than zero")
        return duration

    def _probe_seconds_by_decode(self, source: Path) -> float:
        executable = self._executable(self.ffmpeg_bin)
        if executable is None:
            raise BackendError("ffmpeg is unavailable", 503)
        try:
            probe_dir = self.temp_root
            if probe_dir is not None:
                probe_dir.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(prefix=".voice-probe-", dir=probe_dir) as raw:
                wav = Path(raw) / "probe.wav"
                self._runner(
                    [
                        executable,
                        "-nostdin",
                        "-v",
                        "error",
                        "-y",
                        "-protocol_whitelist",
                        "file",
                        "-i",
                        str(source),
                        "-vn",
                        "-t",
                        f"{self._decode_limit_seconds:.3f}",
                        "-ac",
                        "1",
                        "-ar",
                        str(self.sample_rate),
                        "-c:a",
                        "pcm_s16le",
                        "-fs",
                        str(self.max_output_bytes),
                        str(wav),
                    ],
                    check=True,
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
                return self._probe_seconds_ffprobe(wav)
        except (
            OSError,
            subprocess.CalledProcessError,
            subprocess.TimeoutExpired,
            InvalidRequestError,
        ) as exc:
            raise InvalidRequestError("audio file could not be decoded") from exc

    def normalize(self, source: Path, destination: Path) -> None:
        executable = self._executable(self.ffmpeg_bin)
        if executable is None:
            raise BackendError("ffmpeg is unavailable", 503)
        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary = destination.with_name(f".{destination.stem}-{uuid.uuid4().hex}.wav")
        try:
            self._runner(
                [
                    executable,
                    "-nostdin",
                    "-v",
                    "error",
                    "-y",
                    "-protocol_whitelist",
                    "file",
                    "-i",
                    str(source),
                    "-vn",
                    "-t",
                    f"{self._decode_limit_seconds:.3f}",
                    "-ac",
                    "1",
                    "-ar",
                    str(self.sample_rate),
                    "-c:a",
                    "pcm_s16le",
                    "-fs",
                    str(self.max_output_bytes),
                    str(temporary),
                ],
                check=True,
                capture_output=True,
                text=True,
                timeout=120,
            )
            temporary.replace(destination)
        except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
            raise InvalidRequestError("audio file could not be normalized") from exc
        finally:
            temporary.unlink(missing_ok=True)

    def read_pcm(self, source: Path) -> np.ndarray:
        try:
            with wave.open(str(source), "rb") as handle:
                if (
                    handle.getnchannels() != 1
                    or handle.getsampwidth() != 2
                    or handle.getframerate() != self.sample_rate
                ):
                    raise BackendError("normalized audio has an unsupported WAV format")
                frames = handle.readframes(handle.getnframes())
        except (OSError, EOFError, wave.Error) as exc:
            raise BackendError("normalized WAV could not be read") from exc
        return np.frombuffer(frames, dtype="<i2").copy()

    def write_pcm(self, destination: Path, samples: np.ndarray, *, exclusive: bool = False) -> None:
        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary = destination.with_name(f".{destination.name}-{uuid.uuid4().hex}")
        values = np.asarray(samples, dtype="<i2")
        try:
            with wave.open(str(temporary), "wb") as handle:
                handle.setnchannels(1)
                handle.setsampwidth(2)
                handle.setframerate(self.sample_rate)
                handle.writeframes(values.tobytes())
            if exclusive:
                try:
                    os.link(str(temporary), str(destination))
                except FileExistsError as exc:
                    raise InvalidRequestError(
                        "output_path must not overwrite an existing file"
                    ) from exc
            else:
                temporary.replace(destination)
        except InvalidRequestError:
            raise
        except (OSError, wave.Error) as exc:
            raise BackendError("WAV output could not be written") from exc
        finally:
            temporary.unlink(missing_ok=True)

    def write_tone(
        self, destination: Path, duration_seconds: float, frequency: float = 440
    ) -> None:
        count = max(1, round(duration_seconds * self.sample_rate))
        timeline = np.arange(count, dtype=np.float32) / self.sample_rate
        envelope = np.minimum(1.0, np.minimum(timeline * 20, (duration_seconds - timeline) * 20))
        samples = np.sin(2 * np.pi * frequency * timeline) * np.maximum(envelope, 0) * 2_000
        self.write_pcm(destination, samples.astype(np.int16))

    def retime(self, samples: np.ndarray, *, tempo: float, directory: Path) -> np.ndarray:
        executable = self._executable(self.ffmpeg_bin)
        if executable is None:
            raise BackendError("ffmpeg is unavailable", 503)
        try:
            with tempfile.TemporaryDirectory(prefix=".voice-retime-", dir=directory) as raw:
                temporary_root = Path(raw)
                source = temporary_root / "source.wav"
                output = temporary_root / "output.wav"
                self.write_pcm(source, samples)
                self._runner(
                    [
                        executable,
                        "-nostdin",
                        "-v",
                        "error",
                        "-y",
                        "-protocol_whitelist",
                        "file",
                        "-i",
                        str(source),
                        "-filter:a",
                        f"atempo={tempo:.6f}",
                        "-t",
                        f"{self._decode_limit_seconds:.3f}",
                        "-ac",
                        "1",
                        "-ar",
                        str(self.sample_rate),
                        "-c:a",
                        "pcm_s16le",
                        "-fs",
                        str(self.max_output_bytes),
                        str(output),
                    ],
                    check=True,
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
                return self.read_pcm(output)
        except (OSError, subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
            raise BackendError("synthesized audio could not be retimed") from exc

    def combine(
        self,
        sources: Sequence[Path],
        destination: Path,
        *,
        crossfade_ms: int,
        target_seconds: float | None = None,
        exclusive: bool = False,
    ) -> int:
        if not sources:
            raise BackendError("no synthesized audio chunks were produced")
        requested_overlap = round(self.sample_rate * crossfade_ms / 1_000)
        completed = []
        tail = np.empty(0, dtype=np.float32)
        for source in sources:
            following = self.read_pcm(source).astype(np.float32)
            overlap = min(requested_overlap, len(tail), len(following))
            if overlap:
                fade_in = np.linspace(0, 1, overlap, dtype=np.float32)
                tail[-overlap:] = tail[-overlap:] * (1 - fade_in) + following[:overlap] * fade_in
            tail = np.concatenate((tail, following[overlap:]))
            finalized = len(tail) - requested_overlap
            if finalized > 0:
                completed.append(tail[:finalized])
                tail = tail[finalized:]
        combined = np.concatenate([*completed, tail])

        if target_seconds is not None:
            target_samples = max(1, round(target_seconds * self.sample_rate))
            tempo = min(2.0, max(0.5, len(combined) / target_samples))
            if abs(tempo - 1.0) >= 0.01:
                retime_pcm = np.clip(np.rint(combined), -32_768, 32_767).astype(np.int16)
                combined = self.retime(
                    retime_pcm,
                    tempo=tempo,
                    directory=destination.parent,
                ).astype(np.float32)
            if len(combined) < target_samples:
                combined = np.pad(combined, (0, target_samples - len(combined)))
            elif len(combined) > target_samples:
                combined = combined[:target_samples].copy()
                fade_samples = min(len(combined), round(self.sample_rate * 0.08))
                if fade_samples:
                    combined[-fade_samples:] *= np.linspace(
                        1,
                        0,
                        fade_samples,
                        dtype=np.float32,
                    )

        clipped = np.clip(np.rint(combined), -32_768, 32_767).astype(np.int16)
        self.write_pcm(destination, clipped, exclusive=exclusive)
        return max(1, round(len(clipped) * 1_000 / self.sample_rate))
