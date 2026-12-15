import numpy as np
import pandas as pd
import pytest

from linearml_core.evaluation import beats_baseline, binary_metrics, multiclass_metrics, time_split


def test_time_split_is_temporal():
    df = pd.DataFrame({"t": pd.date_range("2026-01-01", periods=10), "y": range(10)})
    train, test = time_split(df.sample(frac=1, random_state=0), "t", test_fraction=0.3)
    assert train["t"].max() < test["t"].min()
    assert len(train) + len(test) == 10


def test_time_split_orders_iso_offsets_by_instant_and_preserves_rows():
    df = pd.DataFrame(
        {
            "t": ["2026-01-01T23:30:00-05:00", "2026-01-02T00:00:00+10:00"],
            "row": ["later", "earlier"],
        },
        index=[4, 4],
    )
    train, test = time_split(df, "t", test_fraction=0.5)
    assert train["row"].tolist() == ["earlier"]
    assert test["row"].tolist() == ["later"]
    assert train.index.tolist() == test.index.tolist() == [4]


def test_binary_metrics_and_baseline_rule():
    rng = np.random.default_rng(0)
    y = rng.integers(0, 2, 400)
    good = np.clip(y * 0.7 + rng.normal(0.15, 0.1, 400), 0, 1)
    coin = rng.uniform(size=400)
    strong, weak = binary_metrics(y, good), binary_metrics(y, coin)
    assert strong["roc_auc"] > 0.9
    assert beats_baseline(strong, weak)
    assert not beats_baseline(weak, strong)
    assert strong["calibration"]


def test_multiclass_metrics():
    metrics = multiclass_metrics(np.array(["a", "b", "a", "c"]), np.array(["a", "b", "b", "c"]))
    assert metrics["accuracy"] == pytest.approx(0.75)
    assert "a" in metrics["per_class"]
