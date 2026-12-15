"""Validate the book's vector lessons against their published source traces."""

import copy
import json
import os
from pathlib import Path
import re
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from reportlab.graphics import renderSVG
from reportlab.graphics.shapes import String
from reportlab.pdfbase.pdfmetrics import getAscentDescent, stringWidth

import book_diagrams


ROOT = Path(__file__).resolve().parents[2]
MEMORY_LANGUAGE = Path(os.environ.get("MEMORY_LANGUAGE_DIR") or ROOT.parents[1] / "linear-memory-language-oss")
EXAMPLES = {
    example["id"]: example
    for example in json.loads(
        (MEMORY_LANGUAGE / "docs/memory-language-book-examples.json").read_text()
    )["examples"]
}
CONCEPT_IDS = set(
    re.findall(
        r"^\[\[diagram:([a-z-]+)\]\]$",
        (MEMORY_LANGUAGE / "docs/memory-language-book.md").read_text(),
        re.MULTILINE,
    )
)


def normalized_text(value):
    replacements = {"→": "->", "←": "<-", "−": "-", "–": "-", "×": "x", "…": "..."}
    for source, target in replacements.items():
        value = value.replace(source, target)
    return " ".join(value.split())


class BookDiagramTests(unittest.TestCase):
    def assert_svg(self, drawing):
        root = ET.fromstring(renderSVG.drawToString(drawing))
        self.assertEqual(root.tag, "{http://www.w3.org/2000/svg}svg")
        self.assertEqual((drawing.width, drawing.height), (1000, 420))
        self.assertTrue(root.findall(".//{http://www.w3.org/2000/svg}text"))
        self.assertFalse(root.findall(".//{http://www.w3.org/2000/svg}image"))
        return normalized_text(" ".join(root.itertext()))

    def test_every_manuscript_directive_has_a_vector(self):
        self.assertEqual(len(CONCEPT_IDS), 9)
        self.assertEqual(CONCEPT_IDS, set(book_diagrams.CONCEPTS))
        for identity in sorted(CONCEPT_IDS):
            with self.subTest(concept=identity):
                drawing = book_diagrams.concept_diagram(identity)
                self.assert_svg(drawing)
                self.assertEqual(drawing.diagram_metadata["id"], identity)
                self.assertEqual(drawing.diagram_metadata["kind"], "concept")

    def test_all_twelve_examples_preserve_source_traces_and_metadata(self):
        self.assertEqual(len(EXAMPLES), 12)
        self.assertEqual(set(EXAMPLES), set(book_diagrams.PROBLEMS))
        for identity, example in EXAMPLES.items():
            with self.subTest(example=identity):
                original = copy.deepcopy(example)
                drawing = book_diagrams.problem_diagram(example)
                text = self.assert_svg(drawing)
                source = example["diagram"]
                self.assertEqual(
                    drawing.diagram_metadata,
                    {
                        "id": identity,
                        "kind": source["kind"],
                        "title": example["title"],
                        "description": ". ".join(source["trace"]),
                        "trace": source["trace"],
                        "labels": source["labels"],
                        "edges": source.get("edges", []),
                        "highlight": source.get("highlight", []),
                    },
                )
                for step in source["trace"]:
                    self.assertIn(normalized_text(step), text)
                self.assertEqual(example, original)

    def test_metadata_does_not_alias_mutable_source_data(self):
        example = copy.deepcopy(EXAMPLES["unweighted-shortest-path"])
        drawing = book_diagrams.problem_diagram(example)
        expected = copy.deepcopy(drawing.diagram_metadata)
        for key in ("trace", "labels", "highlight"):
            example["diagram"][key][0] = "changed"
        example["diagram"]["edges"][0][1] = 99
        self.assertEqual(drawing.diagram_metadata, expected)

    def test_bfs_and_topological_sort_render_actual_queue_order(self):
        for identity, expected in (
            ("unweighted-shortest-path", [["0"], ["1", "2"], ["2", "3"]]),
            ("course-schedule", [["0"], ["1", "2"], ["3"]]),
        ):
            with self.subTest(example=identity):
                with patch.object(book_diagrams, "_queue", wraps=book_diagrams._queue) as queue:
                    book_diagrams.problem_diagram(EXAMPLES[identity])
                self.assertEqual([call.args[1] for call in queue.call_args_list], expected)

    def test_array_two_pass_and_dp_rolling_frames_match_worked_values(self):
        for identity, expected in (
            ("product-except-self", [[1, 1, 2, 6], [24, 12, 4, 1], [24, 12, 8, 6]]),
            ("climbing-stairs", [[1, 1], [3, 5], [5, 8]]),
        ):
            with self.subTest(example=identity):
                with patch.object(book_diagrams, "_cells", wraps=book_diagrams._cells) as cells:
                    book_diagrams.problem_diagram(EXAMPLES[identity])
                self.assertEqual([call.args[1] for call in cells.call_args_list], expected)

    def test_merge_frame_keeps_the_existing_next_links_after_two_splices(self):
        with patch.object(book_diagrams, "_chain", wraps=book_diagrams._chain) as chain:
            book_diagrams.problem_diagram(EXAMPLES["merge-two-sorted-lists"])
        self.assertEqual(
            [call.args[1] for call in chain.call_args_list],
            [["1", "3", "5"], ["2", "4", "6"], ["1", "2", "4", "6"],
             ["3", "5"], ["1", "2", "3", "4", "5", "6"]],
        )

    def test_cycle_pointer_key_is_readable_and_clear_of_the_panels(self):
        drawing = book_diagrams.problem_diagram(EXAMPLES["linked-list-cycle"])
        key = next(item for item in drawing.contents if isinstance(item, String) and item.text.startswith("S = one link"))
        self.assertGreaterEqual(key.fontSize * 500 / drawing.width, 9)
        self.assertLessEqual(stringWidth(key.text, key.fontName, key.fontSize), drawing.width - 48)
        ascent, descent = getAscentDescent(key.fontName, key.fontSize)
        self.assertGreaterEqual(key.y + descent, 0)
        self.assertLess(key.y + ascent, 22)

    def test_coin_change_excludes_unreachable_predecessors(self):
        example = copy.deepcopy(EXAMPLES["coin-change"])
        example["example"]["input"] = "coins = [3, 4], amount = 6"
        example["diagram"]["labels"] = ["0:0", "1:-1", "2:-1", "3:1", "4:1", "5:-1", "6:2"]
        example["diagram"]["trace"] = [
            "dp[3]=1 using coin 3", "dp[2] is unreachable", "3 + 3 makes 6 with two coins",
        ]
        with patch.object(book_diagrams, "_node", wraps=book_diagrams._node) as node:
            drawing = book_diagrams.problem_diagram(example)
        text = self.assert_svg(drawing)
        self.assertIn("dp[6] = 2", text)
        self.assertNotIn("dp[6] = 0", text)
        self.assertEqual([call.args[3] for call in node.call_args_list], [3, 3])

    def test_coin_change_rejects_an_unreachable_final_amount(self):
        example = copy.deepcopy(EXAMPLES["coin-change"])
        example["example"]["input"] = "coins = [3, 4], amount = 5"
        example["diagram"]["labels"] = ["0:0", "1:-1", "2:-1", "3:1", "4:1", "5:-1"]
        example["diagram"]["highlight"] = [3, 5]
        with self.assertRaisesRegex(ValueError, "reachable positive final amount"):
            book_diagrams.problem_diagram(example)

    def test_rejects_unknown_and_mismatched_diagrams(self):
        with self.assertRaisesRegex(ValueError, "Unknown concept"):
            book_diagrams.concept_diagram("missing-concept")
        for field, value, message in (
            ("id", "missing-example", "Unknown problem diagram:"),
            ("kind", "decoration", "Unknown problem diagram kind:"),
            ("kind", "graph", "requires diagram kind array"),
        ):
            with self.subTest(field=field, value=value):
                example = copy.deepcopy(EXAMPLES["two-sum"])
                target = example if field == "id" else example["diagram"]
                target[field] = value
                with self.assertRaisesRegex(ValueError, message):
                    book_diagrams.problem_diagram(example)

    def test_rejects_invalid_source_geometry_and_incomplete_traces(self):
        cases = (
            ("two-sum", "trace", ["only one step"], "three provided trace steps"),
            ("two-sum", "trace", ["one", " ", "three"], "three provided trace steps"),
            ("two-sum", "labels", [], "nonempty string array"),
            ("two-sum", "highlight", [0, 99], "Invalid highlight"),
            ("unweighted-shortest-path", "edges", [[0, 99]], "Invalid diagram edge"),
            ("number-of-islands", "labels", ["11", "1"], "rectangular 0/1 grid"),
            ("number-of-islands", "labels", ["1x", "01"], "rectangular 0/1 grid"),
        )
        for identity, field, value, message in cases:
            with self.subTest(example=identity, field=field, value=value):
                example = copy.deepcopy(EXAMPLES[identity])
                example["diagram"][field] = value
                with self.assertRaisesRegex(ValueError, message):
                    book_diagrams.problem_diagram(example)

    def test_rejects_arithmetic_and_algorithmic_contradictions(self):
        cases = (
            ("two-sum", "highlight", [1, 2], "adding to target"),
            ("two-sum", "highlight", [0, 0], "distinct indices"),
            ("best-time-to-buy-sell-stock", "highlight", [4, 1], "buy-before-sell"),
            ("best-time-to-buy-sell-stock", "highlight", [0, 5], "optimal"),
            ("climbing-stairs", "labels", ["0:1", "1:1", "2:2", "3:3", "4:99", "5:8"], "recurrence"),
            ("coin-change", "labels", ["0:0", "1:1", "2:2", "3:1", "4:1", "5:2", "6:3"], "recurrence"),
            ("house-robber", "highlight", [0, 1], "optimal nonadjacent set"),
            ("merge-two-sorted-lists", "labels", ["3", "1", "5", "2", "4", "6"], "must be sorted"),
            ("course-schedule", "edges", [[1, 0], [0, 1]], "blocked vertex"),
        )
        for identity, field, value, message in cases:
            with self.subTest(example=identity, field=field):
                example = copy.deepcopy(EXAMPLES[identity])
                example["diagram"][field] = value
                with self.assertRaisesRegex(ValueError, message):
                    book_diagrams.problem_diagram(example)


if __name__ == "__main__":
    unittest.main()
