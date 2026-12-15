"""Artifact-free Pad operations and the compatibility status of retired endpoints."""

from collections.abc import Callable
from typing import Any

Payload = dict[str, Any]


class RetiredPrediction(Exception):
    """A prediction mode used a retired trained artifact."""


def _anomaly(payload: Payload) -> Payload:
    from linearml_pad.anomaly.runtime import AnomalyPredictor

    return AnomalyPredictor(default_sensitivity=0.5, per_metric={}).predict(payload)


def _codelang(payload: Payload) -> Payload:
    from linearml_pad.codelang.runtime import predict

    return predict(payload)


def _education(payload: Payload) -> Payload:
    from linearml_pad.education.runtime import LexiconPredictor

    return LexiconPredictor().predict(payload)


def _feedback_triage(payload: Payload) -> Payload:
    from linearml_pad.feedback_triage.runtime import predict

    return predict(payload)


def _fsrs(payload: Payload) -> Payload:
    from linearml_pad.fsrs.runtime import default_prediction

    return default_prediction(payload)


def _jobdigest(payload: Payload) -> Payload:
    from linearml_pad.jobdigest.runtime import predict

    return predict(payload)


def _neardup(payload: Payload) -> Payload:
    if "text" in payload and "texts" in payload:
        raise ValueError("send either 'text' or 'texts', not both")
    if "text" in payload:
        raise RetiredPrediction(
            "Indexed lookups were retired. Submit 'texts' for batch comparison."
        )
    if "texts" not in payload:
        raise ValueError("'texts' is required")

    from linearml_pad.neardup.runtime import predict

    return predict(payload)


def _plan_pacing(payload: Payload) -> Payload:
    from linearml_pad.plan_pacing.pacing import DEFAULT_PRIOR
    from linearml_pad.plan_pacing.runtime import PlanPacingPredictor

    return PlanPacingPredictor(*DEFAULT_PRIOR).predict(payload)


def _roles(payload: Payload) -> Payload:
    from linearml_pad.roles.weak_labels import classify_role

    title = str(payload.get("title") or "")
    department = str(payload.get("department") or "")
    role = classify_role(title, department or None)
    return {"role": role, "weak_label": role, "confidence": 0.0, "engine": "rules"}


def _sentiment(payload: Payload) -> Payload:
    from linearml_pad.sentiment.runtime import predict

    return predict(payload)


def _skills(payload: Payload) -> Payload:
    from linearml_pad.skills.lexicon import LEXICON
    from linearml_pad.skills.runtime import LexiconPredictor

    return LexiconPredictor(LEXICON).predict(payload)


def _study_time(payload: Payload) -> Payload:
    import numpy as np

    from linearml_pad.study_time.runtime import StudyTimePredictor
    from linearml_pad.study_time.slots import N_SLOTS, SmoothingParams

    return StudyTimePredictor(
        prior=np.full(N_SLOTS, 1.0 / N_SLOTS),
        params=SmoothingParams(alpha=1.0, sigma=0.0, daily_weight=0.0),
    ).predict(payload)


PREDICTORS: dict[str, Callable[[Payload], Payload]] = {
    "anomaly": _anomaly,
    "codelang": _codelang,
    "education": _education,
    "feedback_triage": _feedback_triage,
    "fsrs": _fsrs,
    "jobdigest": _jobdigest,
    "neardup": _neardup,
    "plan_pacing": _plan_pacing,
    "roles": _roles,
    "sentiment": _sentiment,
    "skills": _skills,
    "study_time": _study_time,
}

RETIRED = frozenset(
    {
        "approach",
        "autotag",
        "churn",
        "complexity",
        "difficulty",
        "echoes",
        "ghostjobs",
        "item_analysis",
        "knowledge_trace",
        "mailintent",
        "prereq_graph",
        "recommend",
        "resume_sections",
        "retention",
        "solve_time",
        "spellfix",
        "streak_risk",
        "stuck",
        "text_embed",
        "upgrade",
    }
)
