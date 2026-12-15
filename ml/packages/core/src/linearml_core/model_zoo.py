"""Extensible CPU-first classical model registry and holdout benchmark.

These are algorithms from scikit-learn, not downloaded weights or hosted
inference.  The defaults intentionally cap native threads so training stays
predictable on laptops, CI workers, and small startup instances.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any, Literal

from linearml_core.model_zoo_benchmark import (
    BenchmarkRecord,
    BenchmarkReport,
    benchmark_holdout,
    build_tabular_preprocessor,
)

__all__ = [
    "BenchmarkRecord",
    "BenchmarkReport",
    "CostTier",
    "EstimatorFactory",
    "ModelSpec",
    "ModelZoo",
    "ProblemType",
    "benchmark_holdout",
    "build_tabular_preprocessor",
    "default_model_zoo",
]

ProblemType = Literal["classification", "regression", "clustering", "anomaly"]
CostTier = Literal["tiny", "small", "medium"]
EstimatorFactory = Callable[[dict[str, Any]], Any]


@dataclass(frozen=True, slots=True)
class ModelSpec:
    """Metadata and factory for one model variation."""

    name: str
    problem_type: ProblemType
    family: str
    factory: EstimatorFactory = field(repr=False, compare=False)
    license_spdx: str = "bsd-3-clause"
    cost_tier: CostTier = "small"
    supports_probability: bool = False
    supports_partial_fit: bool = False
    explainability: str = "permutation"
    notes: str = ""

    def build(self, **overrides: Any) -> Any:
        return self.factory(dict(overrides))

    def metadata(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "problem_type": self.problem_type,
            "family": self.family,
            "license_spdx": self.license_spdx,
            "cost_tier": self.cost_tier,
            "supports_probability": self.supports_probability,
            "supports_partial_fit": self.supports_partial_fit,
            "explainability": self.explainability,
            "notes": self.notes,
        }


class ModelZoo:
    """Model plugin registry; duplicate names are rejected by default."""

    def __init__(self) -> None:
        self._specs: dict[str, ModelSpec] = {}

    def register(self, spec: ModelSpec, *, replace: bool = False) -> None:
        if spec.name in self._specs and not replace:
            raise ValueError(f"model variation already registered: {spec.name}")
        self._specs[spec.name] = spec

    def get(self, name: str) -> ModelSpec:
        try:
            return self._specs[name]
        except KeyError as exc:
            choices = ", ".join(sorted(self._specs))
            raise KeyError(f"unknown model variation {name!r}; choices: {choices}") from exc

    def build(self, name: str, **overrides: Any) -> Any:
        return self.get(name).build(**overrides)

    def list(self, problem_type: ProblemType | None = None) -> tuple[ModelSpec, ...]:
        return tuple(
            self._specs[name]
            for name in sorted(self._specs)
            if problem_type is None or self._specs[name].problem_type == problem_type
        )


def _merged(defaults: dict[str, Any], overrides: dict[str, Any]) -> dict[str, Any]:
    return {**defaults, **overrides}


def default_model_zoo(*, seed: int = 7, cpu_threads: int = 1) -> ModelZoo:
    """Return 27 practical model variations backed by permissive BSD code."""
    if cpu_threads < 1:
        raise ValueError("cpu_threads must be positive")

    zoo = ModelZoo()

    def add(
        name: str,
        problem_type: ProblemType,
        family: str,
        factory: EstimatorFactory,
        **metadata: Any,
    ) -> None:
        zoo.register(
            ModelSpec(
                name=name,
                problem_type=problem_type,
                family=family,
                factory=factory,
                **metadata,
            )
        )

    def logistic(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import LogisticRegression

        return LogisticRegression(**_merged({"max_iter": 1_000, "random_state": seed}, params))

    def sgd_classifier(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import SGDClassifier

        return SGDClassifier(
            **_merged(
                {"loss": "log_loss", "max_iter": 2_000, "tol": 1e-3, "random_state": seed},
                params,
            )
        )

    def calibrated_svm(params: dict[str, Any]) -> Any:
        from sklearn.calibration import CalibratedClassifierCV
        from sklearn.svm import LinearSVC

        cv = int(params.pop("cv", 3))
        return CalibratedClassifierCV(
            estimator=LinearSVC(**_merged({"random_state": seed}, params)), cv=cv
        )

    def random_forest_classifier(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import RandomForestClassifier

        return RandomForestClassifier(
            **_merged(
                {
                    "n_estimators": 300,
                    "min_samples_leaf": 2,
                    "random_state": seed,
                    "n_jobs": cpu_threads,
                    "class_weight": "balanced_subsample",
                },
                params,
            )
        )

    def extra_trees_classifier(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import ExtraTreesClassifier

        return ExtraTreesClassifier(
            **_merged(
                {
                    "n_estimators": 300,
                    "min_samples_leaf": 2,
                    "random_state": seed,
                    "n_jobs": cpu_threads,
                    "class_weight": "balanced",
                },
                params,
            )
        )

    def hist_classifier(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import HistGradientBoostingClassifier

        return HistGradientBoostingClassifier(
            **_merged({"max_iter": 200, "learning_rate": 0.06, "random_state": seed}, params)
        )

    def gradient_classifier(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import GradientBoostingClassifier

        return GradientBoostingClassifier(
            **_merged({"n_estimators": 200, "learning_rate": 0.05, "random_state": seed}, params)
        )

    def gaussian_nb(params: dict[str, Any]) -> Any:
        from sklearn.naive_bayes import GaussianNB

        return GaussianNB(**params)

    def bernoulli_nb(params: dict[str, Any]) -> Any:
        from sklearn.naive_bayes import BernoulliNB

        return BernoulliNB(**params)

    add(
        "classification.logistic_regression",
        "classification",
        "linear",
        logistic,
        supports_probability=True,
        cost_tier="tiny",
        explainability="coefficients",
    )
    add(
        "classification.sgd_log_loss",
        "classification",
        "online-linear",
        sgd_classifier,
        supports_probability=True,
        supports_partial_fit=True,
        cost_tier="tiny",
        explainability="coefficients",
    )
    add(
        "classification.calibrated_linear_svm",
        "classification",
        "linear-margin",
        calibrated_svm,
        supports_probability=True,
        cost_tier="small",
        explainability="coefficients",
    )
    add(
        "classification.random_forest",
        "classification",
        "bagged-trees",
        random_forest_classifier,
        supports_probability=True,
        cost_tier="medium",
        explainability="feature-importance",
    )
    add(
        "classification.extra_trees",
        "classification",
        "randomized-trees",
        extra_trees_classifier,
        supports_probability=True,
        cost_tier="medium",
        explainability="feature-importance",
    )
    add(
        "classification.hist_gradient_boosting",
        "classification",
        "boosted-trees",
        hist_classifier,
        supports_probability=True,
        cost_tier="small",
        explainability="permutation",
    )
    add(
        "classification.gradient_boosting",
        "classification",
        "boosted-trees",
        gradient_classifier,
        supports_probability=True,
        cost_tier="medium",
    )
    add(
        "classification.gaussian_naive_bayes",
        "classification",
        "probabilistic",
        gaussian_nb,
        supports_probability=True,
        cost_tier="tiny",
    )
    add(
        "classification.bernoulli_naive_bayes",
        "classification",
        "probabilistic",
        bernoulli_nb,
        supports_probability=True,
        cost_tier="tiny",
        notes="Best for binary/count features.",
    )

    def ridge(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import Ridge

        return Ridge(**_merged({"alpha": 1.0, "random_state": seed}, params))

    def elastic_net(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import ElasticNet

        return ElasticNet(
            **_merged(
                {
                    "alpha": 0.01,
                    "l1_ratio": 0.25,
                    "max_iter": 2_000,
                    "random_state": seed,
                },
                params,
            )
        )

    def huber(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import HuberRegressor

        return HuberRegressor(**_merged({"max_iter": 500}, params))

    def sgd_regressor(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import SGDRegressor

        return SGDRegressor(
            **_merged(
                {"loss": "huber", "max_iter": 2_000, "tol": 1e-3, "random_state": seed},
                params,
            )
        )

    def random_forest_regressor(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import RandomForestRegressor

        return RandomForestRegressor(
            **_merged(
                {
                    "n_estimators": 300,
                    "min_samples_leaf": 2,
                    "random_state": seed,
                    "n_jobs": cpu_threads,
                },
                params,
            )
        )

    def extra_trees_regressor(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import ExtraTreesRegressor

        return ExtraTreesRegressor(
            **_merged(
                {
                    "n_estimators": 300,
                    "min_samples_leaf": 2,
                    "random_state": seed,
                    "n_jobs": cpu_threads,
                },
                params,
            )
        )

    def hist_regressor(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import HistGradientBoostingRegressor

        return HistGradientBoostingRegressor(
            **_merged({"max_iter": 200, "learning_rate": 0.06, "random_state": seed}, params)
        )

    def gradient_regressor(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import GradientBoostingRegressor

        return GradientBoostingRegressor(
            **_merged({"n_estimators": 200, "learning_rate": 0.05, "random_state": seed}, params)
        )

    def poisson(params: dict[str, Any]) -> Any:
        from sklearn.linear_model import PoissonRegressor

        return PoissonRegressor(**_merged({"alpha": 0.1, "max_iter": 500}, params))

    add(
        "regression.ridge",
        "regression",
        "linear",
        ridge,
        cost_tier="tiny",
        explainability="coefficients",
    )
    add(
        "regression.elastic_net",
        "regression",
        "sparse-linear",
        elastic_net,
        cost_tier="small",
        explainability="coefficients",
    )
    add("regression.huber", "regression", "robust-linear", huber, cost_tier="small")
    add(
        "regression.sgd_huber",
        "regression",
        "online-linear",
        sgd_regressor,
        supports_partial_fit=True,
        cost_tier="tiny",
        explainability="coefficients",
    )
    add(
        "regression.random_forest",
        "regression",
        "bagged-trees",
        random_forest_regressor,
        cost_tier="medium",
        explainability="feature-importance",
    )
    add(
        "regression.extra_trees",
        "regression",
        "randomized-trees",
        extra_trees_regressor,
        cost_tier="medium",
        explainability="feature-importance",
    )
    add(
        "regression.hist_gradient_boosting",
        "regression",
        "boosted-trees",
        hist_regressor,
        cost_tier="small",
    )
    add(
        "regression.gradient_boosting",
        "regression",
        "boosted-trees",
        gradient_regressor,
        cost_tier="medium",
    )
    add(
        "regression.poisson",
        "regression",
        "generalized-linear",
        poisson,
        cost_tier="small",
        explainability="coefficients",
        notes="Target must be non-negative.",
    )

    def kmeans(params: dict[str, Any]) -> Any:
        from sklearn.cluster import KMeans

        return KMeans(**_merged({"n_clusters": 8, "n_init": 10, "random_state": seed}, params))

    def minibatch_kmeans(params: dict[str, Any]) -> Any:
        from sklearn.cluster import MiniBatchKMeans

        return MiniBatchKMeans(
            **_merged(
                {
                    "n_clusters": 8,
                    "n_init": 10,
                    "batch_size": 1_024,
                    "random_state": seed,
                },
                params,
            )
        )

    def birch(params: dict[str, Any]) -> Any:
        from sklearn.cluster import Birch

        return Birch(**_merged({"n_clusters": 8}, params))

    def agglomerative(params: dict[str, Any]) -> Any:
        from sklearn.cluster import AgglomerativeClustering

        return AgglomerativeClustering(**_merged({"n_clusters": 8}, params))

    def gaussian_mixture(params: dict[str, Any]) -> Any:
        from sklearn.mixture import GaussianMixture

        return GaussianMixture(
            **_merged({"n_components": 8, "covariance_type": "diag", "random_state": seed}, params)
        )

    add("clustering.kmeans", "clustering", "centroid", kmeans, cost_tier="small")
    add(
        "clustering.mini_batch_kmeans",
        "clustering",
        "online-centroid",
        minibatch_kmeans,
        supports_partial_fit=True,
        cost_tier="tiny",
    )
    add("clustering.birch", "clustering", "hierarchical", birch, cost_tier="small")
    add(
        "clustering.agglomerative",
        "clustering",
        "hierarchical",
        agglomerative,
        cost_tier="medium",
    )
    add(
        "clustering.gaussian_mixture",
        "clustering",
        "probabilistic",
        gaussian_mixture,
        supports_probability=True,
        cost_tier="medium",
    )

    def isolation_forest(params: dict[str, Any]) -> Any:
        from sklearn.ensemble import IsolationForest

        return IsolationForest(
            **_merged({"n_estimators": 250, "random_state": seed, "n_jobs": cpu_threads}, params)
        )

    def one_class_svm(params: dict[str, Any]) -> Any:
        from sklearn.svm import OneClassSVM

        return OneClassSVM(**_merged({"nu": 0.05, "gamma": "scale"}, params))

    def local_outlier_factor(params: dict[str, Any]) -> Any:
        from sklearn.neighbors import LocalOutlierFactor

        return LocalOutlierFactor(
            **_merged({"novelty": True, "n_neighbors": 20, "n_jobs": cpu_threads}, params)
        )

    def elliptic_envelope(params: dict[str, Any]) -> Any:
        from sklearn.covariance import EllipticEnvelope

        return EllipticEnvelope(**_merged({"contamination": 0.05, "random_state": seed}, params))

    add(
        "anomaly.isolation_forest",
        "anomaly",
        "random-partition",
        isolation_forest,
        cost_tier="small",
    )
    add("anomaly.one_class_svm", "anomaly", "kernel", one_class_svm, cost_tier="medium")
    add(
        "anomaly.local_outlier_factor",
        "anomaly",
        "neighborhood",
        local_outlier_factor,
        cost_tier="medium",
    )
    add(
        "anomaly.elliptic_envelope",
        "anomaly",
        "robust-covariance",
        elliptic_envelope,
        cost_tier="medium",
    )
    return zoo
