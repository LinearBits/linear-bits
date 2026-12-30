"""Run deterministic News services and smoke checks."""

from __future__ import annotations

import argparse
import json
import sys

from pydantic_settings import BaseSettings, SettingsConfigDict

from linearml_news.config import get_settings

MODULES: dict[str, str] = {
    "embed": "linearml_news.embed",
    "sentiment": "linearml_news.sentiment",
}

_SMOKE_TEXTS = [
    "Markets rallied after the central bank held rates steady.",
    "The outage left thousands of customers without power overnight.",
    "La croissance economique reste stable ce trimestre.",
]


class _LogSettings(BaseSettings):
    model_config = SettingsConfigDict(extra="ignore")
    log_level: str = "info"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="linear-ml-news", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("modules", help="List available model modules")
    sub.add_parser("smoke", help="Run a tiny batch through both modules (hash engine, offline)")

    serve = sub.add_parser("serve", help="Serve the embed/sentiment API over HTTP")
    serve.add_argument("--host", default=None)
    serve.add_argument("--port", type=int, default=None)

    args = parser.parse_args(argv)
    settings = get_settings()

    if args.command == "modules":
        for name in sorted(MODULES):
            sys.stdout.write(f"{name}\n")
        return 0

    if args.command == "smoke":
        from linearml_news import embed, sentiment

        vectors = embed.embed_texts(_SMOKE_TEXTS, engine="hash")
        results = sentiment.score_texts(_SMOKE_TEXTS, engine="hash")
        sys.stdout.write(
            json.dumps(
                {
                    "embed": {
                        "model": embed.model_name("hash"),
                        "model_version": embed.model_version("hash"),
                        "dim": embed.DIM,
                        "n_texts": len(vectors),
                    },
                    "sentiment": {
                        "model": sentiment.model_name("hash"),
                        "model_version": sentiment.model_version("hash"),
                        "results": results,
                    },
                },
                indent=2,
            )
            + "\n"
        )
        return 0

    if args.command == "serve":
        import uvicorn
        from linearml_core.auth import is_production
        from linearml_core.serving import UvicornOptions

        from linearml_news.serving.app import create_app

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

    return 1


if __name__ == "__main__":
    sys.exit(main())
