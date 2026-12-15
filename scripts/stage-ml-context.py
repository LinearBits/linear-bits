"""Stage the committed Python gateway build context."""

from __future__ import annotations

import argparse
import io
import json
import subprocess
import tarfile
from pathlib import Path


def stage_context(repo: Path, destination: Path, ref: str = "HEAD") -> dict:
    revision = subprocess.check_output(
        ["git", "-C", str(repo), "rev-parse", "--verify", ref + "^{commit}"], text=True
    ).strip()
    destination.mkdir(parents=True, exist_ok=True)
    if any(destination.iterdir()):
        raise ValueError("ML staging destination must be empty")
    archive = subprocess.check_output(
        ["git", "-C", str(repo), "archive", revision + ":ml"]
    )
    with tarfile.open(fileobj=io.BytesIO(archive)) as source:
        dockerfile = source.extractfile("Dockerfile")
        if dockerfile is None or any(
            line.startswith(b"COPY artifacts ") for line in dockerfile
        ):
            raise ValueError("Model-backed gateway revisions have been retired")
        files = (
            member
            for member in source.getmembers()
            if Path(member.name).parts[:1] != ("artifacts",)
        )
        source.extractall(destination, members=files, filter="data")
    result = {"source_revision": revision}
    (destination / ".release-ml.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--ref", default="HEAD")
    args = parser.parse_args()
    print(
        json.dumps(
            stage_context(
                Path(__file__).resolve().parents[1], args.destination, args.ref
            )
        )
    )


if __name__ == "__main__":
    main()
