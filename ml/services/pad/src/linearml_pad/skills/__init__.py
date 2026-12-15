"""Skill extraction from job descriptions.

Distant supervision from a hand-ported skill lexicon (linear-job-oss's jobDigest
``SKILL_LEXICON``), optionally corrected by humans in Label Studio and extended
with open data (ESCO, SkillSpan), trains a spaCy NER model. Without the ``nlp``
extra the module still predicts through the pure lexicon matcher.
"""

from linearml_pad.skills.lexicon import LEXICON, lexicon_spans

__all__ = ["LEXICON", "lexicon_spans"]
