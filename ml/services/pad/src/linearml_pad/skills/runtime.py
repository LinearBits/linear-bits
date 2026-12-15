"""Model-free skills operations."""

from __future__ import annotations

from typing import Any

from linearml_pad.skills.lexicon import LexiconEntry, lexicon_spans


class LexiconPredictor:
    engine = "lexicon"

    def __init__(self, lexicon: list[LexiconEntry]) -> None:
        self._lexicon = lexicon

    def predict(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("payload must be a JSON object")
        raw_text = payload.get("text")
        if raw_text is not None and not isinstance(raw_text, str):
            raise ValueError("'text' must be a string")
        text = raw_text or ""
        if len(text.encode("utf-8", "surrogatepass")) > 256 * 1024:
            raise ValueError(f"'text' exceeds {256 * 1024} bytes")
        skills = [
            {"name": name, "start": start, "end": end}
            for start, end, name in lexicon_spans(text, self._lexicon)
        ]
        return {"skills": skills, "engine": self.engine}
