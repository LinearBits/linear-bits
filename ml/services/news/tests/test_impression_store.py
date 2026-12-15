import sys
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest

from linearml_news.rank.features import FEATURE_NAMES
from linearml_news.rank.impressions import (
    FEATURE_SCHEMA_VERSION,
    ImpressionFeatureConflictError,
    ImpressionFeatureRecord,
    PostgresImpressionFeatureStore,
)


class _Cursor:
    def __init__(self, results):
        self.results = iter(results)
        self.executions = []
        self.current = None

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def execute(self, sql, params):
        self.executions.append((sql, params))
        self.current = next(self.results)

    def fetchone(self):
        return self.current[0] if self.current else None

    def fetchall(self):
        return list(self.current or ())


class _Connection:
    def __init__(self, cursor):
        self._cursor = cursor
        self.exit_exception = None

    def __enter__(self):
        return self

    def __exit__(self, exception_type, *_args):
        self.exit_exception = exception_type
        return False

    def cursor(self):
        return self._cursor


def _record(story_id: str = "story-1") -> ImpressionFeatureRecord:
    return ImpressionFeatureRecord(
        request_id="request-1",
        owner_id="owner-1",
        story_id=story_id,
        occurred_at=datetime(2026, 8, 1, 12, tzinfo=UTC),
        surface="foryou",
        features={name: 0.25 for name in FEATURE_NAMES},
    )


def test_postgres_store_confirms_each_row_in_one_transaction(monkeypatch):
    cursor = _Cursor([[("request-1",), ("request-1",)]])
    connection = _Connection(cursor)
    urls = []
    monkeypatch.setitem(
        sys.modules,
        "psycopg",
        SimpleNamespace(connect=lambda url: urls.append(url) or connection),
    )

    persisted = PostgresImpressionFeatureStore("postgresql://db/news").persist(
        [_record(), _record("story-2")]
    )
    assert persisted == 2
    assert urls == ["postgresql://db/news"]
    assert len(cursor.executions) == 1
    params = cursor.executions[0][1]
    row_width = 6 + len(FEATURE_NAMES)
    assert len(params) == row_width * 2
    assert params[:6] == (
        "request-1",
        "owner-1",
        "story-1",
        "foryou",
        datetime(2026, 8, 1, 12, tzinfo=UTC),
        FEATURE_SCHEMA_VERSION,
    )
    assert params[6:row_width] == tuple(0.25 for _ in FEATURE_NAMES)
    assert connection.exit_exception is None


def test_postgres_store_rolls_back_conflicting_retry(monkeypatch):
    cursor = _Cursor([[]])
    connection = _Connection(cursor)
    monkeypatch.setitem(
        sys.modules,
        "psycopg",
        SimpleNamespace(connect=lambda _url: connection),
    )

    with pytest.raises(ImpressionFeatureConflictError):
        PostgresImpressionFeatureStore("postgresql://db/news").persist([_record()])
    assert connection.exit_exception is ImpressionFeatureConflictError


class _PooledConnection:
    def __init__(self, results):
        self._cursor = _Cursor(results)
        self.closed = False
        self.broken = False
        self.transactions = 0
        self.rollbacks = 0

    def transaction(self):
        conn = self

        class _Tx:
            def __enter__(self):
                conn.transactions += 1
                return self

            def __exit__(self, exc_type, *_args):
                if exc_type is not None:
                    conn.rollbacks += 1
                return False

        return _Tx()

    def cursor(self):
        return self._cursor

    def close(self):
        self.closed = True


def test_postgres_store_reuses_pooled_connections_and_closes_on_shutdown(monkeypatch):
    created: list[_PooledConnection] = []

    def fake_connect(_url, **_kwargs):
        conn = _PooledConnection([[("request-1",)], [("request-1",)]])
        created.append(conn)
        return conn

    monkeypatch.setitem(sys.modules, "psycopg", SimpleNamespace(connect=fake_connect))
    store = PostgresImpressionFeatureStore("postgresql://db/news", max_connections=2)

    assert store.persist([_record("story-1")]) == 1
    assert store.persist([_record("story-2")]) == 1
    assert len(created) == 1
    assert created[0].transactions == 2
    assert created[0].closed is False

    store.close()
    assert created[0].closed is True
    with pytest.raises(RuntimeError, match="closed"):
        store.persist([_record("story-3")])


def test_impression_route_bounds_concurrency_and_times_out(monkeypatch):
    import threading
    from concurrent.futures import ThreadPoolExecutor
    from importlib import import_module

    from fastapi.testclient import TestClient

    from linearml_news.config import NewsSettings
    from linearml_news.serving.app import create_app

    serving = import_module("linearml_news.serving.app")
    monkeypatch.setattr(serving, "IMPRESSION_CONCURRENCY", 1)
    monkeypatch.setattr(serving, "IMPRESSION_MAX_INFLIGHT", 1)
    monkeypatch.setattr(serving, "IMPRESSION_TIMEOUT_S", 0.1)

    started = threading.Event()
    release = threading.Event()

    class _SlowStore:
        def persist(self, records):
            started.set()
            release.wait(timeout=5)
            return len(records)

    payload = {
        "impressions": [
            {
                "request_id": "req-1",
                "owner_id": "owner-1",
                "story_id": "story-1",
                "occurred_at": "2026-08-01T12:00:00Z",
                "surface": "foryou",
                "features": {name: 0.25 for name in FEATURE_NAMES},
            }
        ]
    }
    app = create_app(
        NewsSettings(news_engine="hash", api={"api_key": None}, database_url=None),
        impression_store=_SlowStore(),
    )
    with TestClient(app) as client, ThreadPoolExecutor(max_workers=2) as pool:
        first = pool.submit(client.post, "/log/impression-features", json=payload)
        try:
            assert started.wait(timeout=2)
            busy = client.post("/log/impression-features", json=payload)
            assert busy.status_code == 503
            assert busy.json()["detail"]["code"] == "impression_feature_sink_busy"
            timed_out = first.result(timeout=2)
            assert timed_out.status_code == 504
            assert timed_out.json()["detail"]["code"] == "impression_feature_persist_timeout"
        finally:
            release.set()


def test_app_lifespan_closes_owned_postgres_impression_pool(monkeypatch):
    from fastapi.testclient import TestClient

    from linearml_news.config import NewsSettings
    from linearml_news.serving.app import create_app

    created: list[_PooledConnection] = []

    def fake_connect(_url, **_kwargs):
        conn = _PooledConnection([[("request-1",)]])
        created.append(conn)
        return conn

    monkeypatch.setitem(sys.modules, "psycopg", SimpleNamespace(connect=fake_connect))
    payload = {
        "impressions": [
            {
                "request_id": "request-1",
                "owner_id": "owner-1",
                "story_id": "story-1",
                "occurred_at": "2026-08-01T12:00:00Z",
                "surface": "foryou",
                "features": {name: 0.25 for name in FEATURE_NAMES},
            }
        ]
    }
    monkeypatch.setenv("LINEAR_ML_DATABASE_URL", "postgresql://db/news")
    app = create_app(
        NewsSettings(
            news_engine="hash",
            api={"api_key": None},
        )
    )
    with TestClient(app) as client:
        res = client.post("/log/impression-features", json=payload)
        assert res.status_code == 201
        assert len(created) == 1
        assert created[0].closed is False
    assert created[0].closed is True
