from __future__ import annotations

import uvicorn

from linearml_voice.api import create_app
from linearml_voice.config import VoiceSettings

app = create_app()


def run() -> None:
    settings = VoiceSettings.from_env()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        log_config=None,
    )


if __name__ == "__main__":
    run()
