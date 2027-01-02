from __future__ import annotations

from collections.abc import Iterator
from xml.dom import Node

from odf.namespaces import TABLENS, TEXTNS

from .common import append_bounded
from .types import CORRUPT_FILE, ExtractionContextProtocol, ExtractionError

MAX_ODT_XML_DEPTH = 64
_ODT_TABLE_ROW_GROUPS = frozenset({"table-header-rows", "table-rows", "table-row-group"})


class _ODTAccumulator:
    __slots__ = ("character_count", "metrics", "parts")

    def __init__(self) -> None:
        self.parts: list[str] = []
        self.character_count = 0
        self.metrics: dict[str, int] = {"paragraphs": 0, "tables": 0}

    def add_part(self, value: str) -> None:
        self.character_count = append_bounded(self.parts, value, self.character_count)


def _odt_local_name(node: object) -> str:
    qname = getattr(node, "qname", None)
    return qname[1] if isinstance(qname, tuple) and len(qname) == 2 else ""


def _odt_inline_into(
    node: object,
    out: list[str],
    count: int,
    context: ExtractionContextProtocol,
    *,
    depth: int,
) -> int:
    context.check()
    if depth > MAX_ODT_XML_DEPTH:
        raise ExtractionError(CORRUPT_FILE, "ODT structure is too deeply nested")
    if getattr(node, "nodeType", None) == Node.TEXT_NODE:
        return append_bounded(out, str(getattr(node, "data", "")), count)
    local = _odt_local_name(node)
    if local == "s":
        try:
            spaces = int(node.getAttribute("c") or 1)  # type: ignore[attr-defined]
        except (TypeError, ValueError):
            spaces = 1
        return append_bounded(out, " " * min(max(1, spaces), 1_000), count)
    if local == "tab":
        return append_bounded(out, "\t", count)
    if local == "line-break":
        return append_bounded(out, "\n", count)
    if local == "a":
        link_parts: list[str] = []
        link_count = count
        for child in getattr(node, "childNodes", ()):
            link_count = _odt_inline_into(child, link_parts, link_count, context, depth=depth + 1)
        url = str(node.getAttribute("href") or "").strip()  # type: ignore[attr-defined]
        label = "".join(link_parts).strip()
        formatted = f"{label} ({url})" if label and url and label != url else (label or url)
        return append_bounded(out, formatted, count) if formatted else count
    for child in getattr(node, "childNodes", ()):
        count = _odt_inline_into(child, out, count, context, depth=depth + 1)
    return count


def _odt_inline(
    node: object,
    context: ExtractionContextProtocol,
    *,
    base_chars: int = 0,
    depth: int = 0,
) -> str:
    fragments: list[str] = []
    _odt_inline_into(node, fragments, base_chars, context, depth=depth)
    return "".join(fragments)


def _render_odt_blocks(
    node: object,
    state: _ODTAccumulator,
    context: ExtractionContextProtocol,
    *,
    depth: int = 0,
) -> None:
    if depth > MAX_ODT_XML_DEPTH:
        raise ExtractionError(CORRUPT_FILE, "ODT structure is too deeply nested")
    for child in getattr(node, "childNodes", ()):
        context.check()
        local = _odt_local_name(child)
        namespace = getattr(child, "qname", (None, None))[0]
        if namespace == TEXTNS and local in ("p", "h"):
            value = _odt_inline(
                child, context, base_chars=state.character_count, depth=depth + 1
            ).strip()
            if value:
                state.add_part(value)
                state.metrics["paragraphs"] += 1
        elif namespace == TEXTNS and local == "list":
            _render_odt_list(child, state, context, depth=depth + 1)
        elif namespace == TABLENS and local == "table":
            state.metrics["tables"] += 1
            _render_odt_table(child, state, context, depth=depth + 1)
        else:
            _render_odt_blocks(child, state, context, depth=depth + 1)


def _render_odt_list(
    node: object,
    state: _ODTAccumulator,
    context: ExtractionContextProtocol,
    *,
    depth: int = 0,
) -> None:
    if depth > MAX_ODT_XML_DEPTH:
        raise ExtractionError(CORRUPT_FILE, "ODT structure is too deeply nested")
    for item in getattr(node, "childNodes", ()):
        context.check()
        if _odt_local_name(item) != "list-item":
            continue
        values: list[str] = []
        running_chars = state.character_count
        for child in getattr(item, "childNodes", ()):
            if _odt_local_name(child) in ("p", "h"):
                piece = _odt_inline(
                    child, context, base_chars=running_chars, depth=depth + 1
                ).strip()
                if piece:
                    running_chars = append_bounded(values, piece, running_chars)
        value = " ".join(values)
        if value:
            state.add_part(f"• {value}")
            state.metrics["paragraphs"] += 1
        for child in getattr(item, "childNodes", ()):
            if _odt_local_name(child) == "list":
                _render_odt_list(child, state, context, depth=depth + 1)


def _render_odt_table(
    node: object,
    state: _ODTAccumulator,
    context: ExtractionContextProtocol,
    *,
    depth: int = 0,
) -> None:
    for row_text in _odt_table_rows(node, state, context, depth=depth):
        state.add_part(row_text)


def _odt_table_own_rows(
    node: object,
    context: ExtractionContextProtocol,
    *,
    depth: int,
) -> Iterator[object]:
    if depth > MAX_ODT_XML_DEPTH:
        raise ExtractionError(CORRUPT_FILE, "ODT tables are too deeply nested")
    for child in getattr(node, "childNodes", ()):
        context.check()
        qname = getattr(child, "qname", None)
        if qname == (TABLENS, "table-row"):
            yield child
        elif qname == (TABLENS, "table"):
            # Nested tables belong to their enclosing cell, never to an outer table traversal.
            continue
        elif isinstance(qname, tuple) and qname[0] == TABLENS and qname[1] in _ODT_TABLE_ROW_GROUPS:
            yield from _odt_table_own_rows(child, context, depth=depth + 1)


def _odt_cell_values(
    node: object,
    state: _ODTAccumulator,
    context: ExtractionContextProtocol,
    values: list[str],
    running_chars: int,
    *,
    depth: int,
) -> int:
    if depth > MAX_ODT_XML_DEPTH:
        raise ExtractionError(CORRUPT_FILE, "ODT tables are too deeply nested")
    for child in getattr(node, "childNodes", ()):
        context.check()
        qname = getattr(child, "qname", None)
        if qname in ((TEXTNS, "p"), (TEXTNS, "h")):
            piece = _odt_inline(child, context, base_chars=running_chars, depth=depth + 1).strip()
            if piece:
                running_chars = append_bounded(values, piece, running_chars)
        elif qname == (TABLENS, "table"):
            state.metrics["tables"] += 1
            for nested_row in _odt_table_rows(
                child, state, context, base_chars=running_chars, depth=depth + 1
            ):
                running_chars = append_bounded(values, nested_row, running_chars)
        else:
            running_chars = _odt_cell_values(
                child, state, context, values, running_chars, depth=depth + 1
            )
    return running_chars


def _odt_table_rows(
    node: object,
    state: _ODTAccumulator,
    context: ExtractionContextProtocol,
    *,
    base_chars: int | None = None,
    depth: int = 0,
) -> Iterator[str]:
    if depth > MAX_ODT_XML_DEPTH:
        raise ExtractionError(CORRUPT_FILE, "ODT tables are too deeply nested")
    for row in _odt_table_own_rows(node, context, depth=depth):
        context.check()
        cells: list[str] = []
        row_chars = state.character_count if base_chars is None else base_chars
        for cell in getattr(row, "childNodes", ()):
            if getattr(cell, "qname", None) != (TABLENS, "table-cell"):
                continue
            values: list[str] = []
            row_chars = _odt_cell_values(cell, state, context, values, row_chars, depth=depth + 1)
            cell_text = " / ".join(values)
            if cell_text:
                cells.append(cell_text)
        value = "\t".join(cells)
        if value:
            yield value
