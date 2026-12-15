# Voice compatibility API

Run `make -C ml voice-serve` from the repository root for the service on
port 8095. Configure `VOICE_ML_API_KEY` for production access.

Local voice cloning and dubbing return HTTP 410. The discovery and readiness
routes continue to serve `/manifest`, `/healthz`, `/readyz`, and `/models`.

For development only, install FFmpeg and run `make -C ml voice-stub-serve`.
This explicit fixture exercises file validation, duration, and audio
processing with generated audio. Production disables the fixture.
