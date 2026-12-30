"""Run the Pad Python utility service or list its deterministic capabilities."""

from __future__ import annotations

import argparse
import sys

from linearml_core.config import get_settings
from pydantic_settings import BaseSettings, SettingsConfigDict

from linearml_pad.serving.app import create_app
from linearml_pad.serving.deterministic import PREDICTORS


class _LogSettings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")
    log_level: str = "info"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="linear-ml-pad", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("modules", help="List deterministic capabilities")
    serve = commands.add_parser("serve", help="Serve deterministic utilities over HTTP")
    serve.add_argument("--host")
    serve.add_argument("--port", type=int)
    args = parser.parse_args(argv)

    if args.command == "modules":
        sys.stdout.write("\n".join(sorted(PREDICTORS)) + "\n")
        return 0

    import uvicorn
    from linearml_core.auth import is_production
    from linearml_core.serving import UvicornOptions

    settings = get_settings()
    uvicorn_kwargs: UvicornOptions = {
        "host": args.host or settings.host,
        "port": args.port or settings.port,
        "log_level": _LogSettings().log_level.lower(),
        "timeout_graceful_shutdown": 20,
    }
    if is_production(settings.environment):
        uvicorn_kwargs["log_config"] = None
    uvicorn.run(create_app(settings), **uvicorn_kwargs)
    return 0
