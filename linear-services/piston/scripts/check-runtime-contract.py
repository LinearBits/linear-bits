#!/usr/bin/env python3
import json
import sys
from pathlib import Path


CONTRACT_PATH = Path(__file__).resolve().parent.parent / "runtime-versions.env"
VERSION_KEYS = {
    "go": "PISTON_GO_VERSION",
    "java": "PISTON_JAVA_VERSION",
    "python": "PISTON_PYTHON_VERSION",
    "typescript": "PISTON_TYPESCRIPT_VERSION",
}


def load_contract() -> dict[str, str]:
    values: dict[str, str] = {}
    for raw_line in CONTRACT_PATH.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        key, separator, value = line.partition("=")
        if not separator or not key or not value:
            raise ValueError(f"invalid runtime contract line: {raw_line!r}")
        values[key] = value
    missing = sorted(set(VERSION_KEYS.values()) - values.keys())
    unknown = sorted(values.keys() - set(VERSION_KEYS.values()))
    if missing or unknown:
        raise ValueError(f"runtime contract keys mismatch; missing={missing}, unknown={unknown}")
    return {language: values[key] for language, key in VERSION_KEYS.items()}


def main() -> None:
    expected = load_contract()
    payload = json.load(sys.stdin)
    if not isinstance(payload, list):
        raise ValueError("Piston runtimes response must be a JSON array")

    actual: dict[str, set[str]] = {language: set() for language in expected}
    for runtime in payload:
        if not isinstance(runtime, dict):
            continue
        language = runtime.get("language")
        version = runtime.get("version")
        if language in actual and isinstance(version, str):
            actual[language].add(version)

    mismatches = []
    for language, expected_version in expected.items():
        versions = sorted(actual[language])
        if versions != [expected_version]:
            mismatches.append(f"{language}: expected only {expected_version}, found {versions or 'none'}")
    if mismatches:
        raise ValueError("Piston runtime contract mismatch: " + "; ".join(mismatches))

    print(
        "Piston runtime contract OK: "
        + ", ".join(f"{language}={version}" for language, version in expected.items())
    )


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, json.JSONDecodeError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        raise SystemExit(1)
