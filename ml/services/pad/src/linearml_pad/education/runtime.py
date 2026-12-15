"""Model-free education operations."""

from typing import Any

from linearml_pad.education.lexicon import education_spans, normalize_degree


def _entity(label: str, surface: str, start: int, end: int) -> dict[str, Any]:
    entity: dict[str, Any] = {"label": label, "text": surface, "start": start, "end": end}
    if label == "DEGREE":
        canonical, level = normalize_degree(surface)
        entity["canonical"] = canonical
        entity["level"] = level
    return entity


class LexiconPredictor:
    engine = "lexicon"

    def predict(self, payload: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(payload, dict):
            raise ValueError("payload must be a JSON object")
        raw_text = payload.get("text")
        if raw_text is not None and not isinstance(raw_text, str):
            raise ValueError("'text' must be a string")
        text = raw_text or ""
        if len(text.encode("utf-8", "surrogatepass")) > 256 * 1024:
            raise ValueError(f"'text' exceeds {256 * 1024} bytes")
        education = [
            _entity(label, text[start:end], start, end)
            for start, end, label, _canonical in education_spans(text)
        ]
        return {"education": education, "engine": self.engine}
