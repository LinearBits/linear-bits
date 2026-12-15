from __future__ import annotations

import uvicorn

from linearml_resume.api import create_app
from linearml_resume.config import Settings

app = create_app()


def run() -> None:
    settings = Settings.from_env()
    uvicorn.run(app, host=settings.host, port=settings.port, log_config=None)


if __name__ == "__main__":
    run()
