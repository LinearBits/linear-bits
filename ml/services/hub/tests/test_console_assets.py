from __future__ import annotations

import re
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

STATIC_DIR = Path(__file__).resolve().parents[1] / "src" / "linearml_hub" / "static"


class ConsoleHTMLParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.elements: list[tuple[str, dict[str, str | None]]] = []
        self.elements_by_id: dict[str, tuple[str, dict[str, str | None]]] = {}
        self.tags: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        self.elements.append((tag, attributes))
        self.tags.add(tag)
        element_id = attributes.get("id")
        if element_id:
            self.elements_by_id[element_id] = (tag, attributes)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        self.handle_starttag(tag, attrs)


def _read_css_bundle(path: Path) -> str:
    text = path.read_text(encoding="utf-8")
    return re.sub(
        r"""^\s*@import\s+['"](\./[^'"]+)['"];\s*$""",
        lambda match: _read_css_bundle(path.parent / match.group(1)),
        text,
        flags=re.MULTILINE,
    )


class ConsoleAssetContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.html = (STATIC_DIR / "index.html").read_text(encoding="utf-8")
        cls.css = _read_css_bundle(STATIC_DIR / "app.css")
        cls.parser = ConsoleHTMLParser()
        cls.parser.feed(cls.html)
        cls.parser.close()
        cls.script_urls = [
            attrs["src"]
            for tag, attrs in cls.parser.elements
            if tag == "script" and attrs.get("src")
        ]
        cls.js_parts = [
            (STATIC_DIR / url.removeprefix("./static/")).read_text(encoding="utf-8")
            for url in cls.script_urls
            if url.startswith("./static/") and url.endswith(".js")
        ]
        cls.js = "\n".join(cls.js_parts)

    def test_html_uses_only_local_runtime_assets(self) -> None:
        scripts = self.script_urls
        stylesheets = [
            attrs.get("href")
            for tag, attrs in self.parser.elements
            if tag == "link"
            and "stylesheet" in (attrs.get("rel") or "").split()
            and attrs.get("href")
        ]

        expected_scripts = [
            "./static/app-format.js",
            "./static/app-render.js",
            "./static/app.js",
        ]
        self.assertEqual(expected_scripts, scripts)
        self.assertIn("./static/app.css", stylesheets)
        for url in scripts:
            self.assertTrue((STATIC_DIR / url.removeprefix("./static/")).is_file(), url)

        runtime_urls = [url for url in [*scripts, *stylesheets] if url]
        for url in runtime_urls:
            parsed = urlsplit(url)
            self.assertFalse(parsed.scheme or parsed.netloc, f"remote runtime asset: {url}")

        inline_scripts = [
            attrs for tag, attrs in self.parser.elements if tag == "script" and not attrs.get("src")
        ]
        inline_styles = [attrs for tag, attrs in self.parser.elements if tag == "style"]
        style_attributes = [
            (tag, attrs["style"])
            for tag, attrs in self.parser.elements
            if attrs.get("style") is not None
        ]
        self.assertEqual([], inline_scripts)
        self.assertEqual([], inline_styles)
        self.assertEqual([], style_attributes)
        self.assertNotRegex(self.css, r"url\s*\(\s*['\"]?(?:https?:)?//")

    def test_html_exposes_console_landmarks_controls_and_outputs(self) -> None:
        expected_ids = {
            "main-content": "main",
            "top": "header",
            "fleet": "section",
            "catalog": "section",
            "toolchain": "section",
            "developers": "section",
            "refresh-button": "button",
            "catalog-search": "input",
            "application-filter": "select",
            "status-filter": "select",
            "clear-filters": "button",
            "copy-command": "button",
            "fleet-kpis": "div",
            "service-grid": "div",
            "catalog-body": "tbody",
            "catalog-empty": "div",
            "tool-grid": "div",
            "system-message": "div",
        }
        for element_id, tag in expected_ids.items():
            with self.subTest(element_id=element_id):
                self.assertIn(element_id, self.parser.elements_by_id)
                self.assertEqual(tag, self.parser.elements_by_id[element_id][0])

        self.assertTrue({"aside", "nav", "main", "header", "section", "footer"} <= self.parser.tags)
        labelled_navigation = [
            attrs
            for tag, attrs in self.parser.elements
            if tag in {"aside", "nav"} and attrs.get("aria-label")
        ]
        self.assertTrue(labelled_navigation)

        label_targets = {
            attrs.get("for")
            for tag, attrs in self.parser.elements
            if tag == "label" and attrs.get("for")
        }
        self.assertTrue({"catalog-search", "application-filter", "status-filter"} <= label_targets)
        self.assertTrue(any(attrs.get("role") == "search" for _, attrs in self.parser.elements))
        self.assertTrue(any(attrs.get("aria-live") for _, attrs in self.parser.elements))

    def test_javascript_avoids_unsafe_html_execution_sinks(self) -> None:
        for forbidden in ("innerHTML", "outerHTML", "insertAdjacentHTML", "document.write"):
            with self.subTest(forbidden=forbidden):
                self.assertNotIn(forbidden, self.js)
        self.assertNotRegex(self.js, r"\beval\s*\(")

    def test_javascript_files_respect_line_cap(self) -> None:
        js_files = sorted(STATIC_DIR.glob("*.js"))
        self.assertTrue(js_files)
        for path in js_files:
            loc = len(path.read_text(encoding="utf-8").splitlines())
            with self.subTest(file=path.name, loc=loc):
                self.assertLessEqual(loc, 600, f"{path.name} has {loc} LOC (> 600)")

    def test_every_literal_dom_id_query_exists_in_html(self) -> None:
        selector_ids = set(
            re.findall(
                r"""document\.querySelector(?:All)?\(\s*["']#([A-Za-z][\w:.-]*)["']\s*\)""",
                self.js,
            )
        )
        element_ids = set(
            re.findall(
                r"""document\.getElementById\(\s*["']([A-Za-z][\w:.-]*)["']\s*\)""",
                self.js,
            )
        )
        queried_ids = selector_ids | element_ids
        self.assertTrue(queried_ids)
        self.assertEqual(set(), queried_ids - set(self.parser.elements_by_id))

    def test_css_has_responsive_breakpoints_and_visible_focus(self) -> None:
        max_widths = [
            int(value)
            for value in re.findall(
                r"@media\s*\(\s*max-width\s*:\s*(\d+)px\s*\)",
                self.css,
            )
        ]
        self.assertTrue(any(width >= 900 for width in max_widths))
        self.assertTrue(any(width <= 760 for width in max_widths))

        focus_blocks = re.findall(r":focus-visible\s*\{([^}]*)\}", self.css, re.DOTALL)
        self.assertTrue(focus_blocks)
        self.assertTrue(
            any(re.search(r"\b(?:outline|box-shadow|border)\s*:", block) for block in focus_blocks)
        )


if __name__ == "__main__":
    unittest.main()
