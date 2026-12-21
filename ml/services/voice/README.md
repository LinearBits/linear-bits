# Voice compatibility API

Keeps the voice API's routes available for existing clients, and provides generated audio for development.

Local voice cloning and dubbing are retired. `/clone` and `/dub` return HTTP 410 unless you run the
development fixture.

## Run it

From the repository root:

```bash
make -C ml sync
make -C ml voice-serve
curl http://127.0.0.1:8095/healthz
```

| Method | Path | Response |
| --- | --- | --- |
| GET | `/healthz`, `/readyz` | Health. `mode` is `retired` outside the fixture |
| GET | `/manifest` | Service description |
| GET | `/models` | An empty list outside the fixture |
| POST | `/clone`, `/dub` | HTTP 410 outside the fixture |

## Development fixture

Install FFmpeg, then run:

```bash
make -C ml voice-stub-serve
```

The fixture checks files, measures duration, and processes audio with FFmpeg, but the voice it returns is
generated. Use it to test a client's upload flow. It is always off in production.

`/clone` and `/dub` accept file paths only inside `VOICE_ML_DATA_DIR`.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `VOICE_ML_HOST`, `VOICE_ML_PORT` | `127.0.0.1`, `8095` | Address and port |
| `VOICE_ML_API_KEY` | none | Key for `/models`, `/clone`, and `/dub`. Required in production |
| `VOICE_ML_STUB` | `0` | `1` turns on the fixture |
| `VOICE_ML_DATA_DIR` | `.local/voice-clone` | Where the fixture reads samples and writes results |
| `VOICE_ML_FFMPEG_BIN`, `VOICE_ML_FFPROBE_BIN` | `ffmpeg`, `ffprobe` | FFmpeg commands |

The size and duration limits are in [`config.py`](src/linearml_voice/config.py).

## Test

From `ml/`:

```bash
uv run --package linearml-voice pytest services/voice/tests
```
