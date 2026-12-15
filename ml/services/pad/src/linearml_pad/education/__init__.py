"""Education extraction from resume text.

Distant supervision from a degree taxonomy (with canonical names and levels),
optionally corrected by humans in Label Studio, trains a spaCy NER model that
labels DEGREE / FIELD / INSTITUTION / GRAD_YEAR spans. Without the ``nlp`` extra
the module still predicts through the pure lexicon matcher.
"""

from linearml_pad.education.lexicon import (
    DEGREE_TAXONOMY,
    LABELS,
    education_spans,
    normalize_degree,
)

__all__ = [
    "DEGREE_TAXONOMY",
    "LABELS",
    "education_spans",
    "normalize_degree",
]
