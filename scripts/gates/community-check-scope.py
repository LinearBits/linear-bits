"""Select the build and test work required by a Community setup push."""

from __future__ import annotations

import subprocess
import sys

from workspace_diff import PINS_PATH, STANDALONE_ML_PYTHON, changed_paths, changed_pins

APP_TREES = (
    "backend/",
    "web/",
    "packages/",
    "extensions/",
    "linear-services/",
    "docs/",
)


def select(base: str) -> tuple[bool, bool]:
    app = ml = False
    for path in changed_paths(base):
        if path == PINS_PATH:
            app |= bool(changed_pins(base).keys() - {"linear-private", "linear-mobile"})
        elif path.startswith("docs/") and path.endswith((".md", ".mdx")):
            continue  # The source export and its documentation checks still run.
        elif path.startswith(APP_TREES):
            app = True
        elif path.startswith("ml/"):
            ml = True
            # Shared schemas, contracts and fixtures can also feed the host suites.
            if not STANDALONE_ML_PYTHON.fullmatch(path):
                app = True
        else:
            return True, True
    return app, ml


if __name__ == "__main__":
    try:
        app, ml = select(sys.argv[1])
    except (ValueError, OSError, subprocess.SubprocessError):
        print(
            "Running both suites because the source comparison is unavailable.",
            file=sys.stderr,
        )
        app = ml = True
    print(f"app={str(app).lower()}")
    print(f"ml={str(ml).lower()}")
