"""Job-description intelligence: extractive summary, sections, requirements."""

from linearml_pad.jobdigest.weak_labels import SECTION_LABELS, cascade_labels

__all__ = [
    "SECTION_LABELS",
    "cascade_labels",
]
