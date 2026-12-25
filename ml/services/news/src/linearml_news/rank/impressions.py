"""Durable, immutable impression-time feature logging for news ranking."""

import inspect
import threading
from collections.abc import Mapping, Sequence
from contextlib import suppress
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

from linearml_news.rank.features import FEATURE_NAMES

FEATURE_SCHEMA_VERSION = 1
IMPRESSION_FEATURE_TABLE = "platform.linearml_news_impression_features"


class ImpressionFeatureConflictError(RuntimeError):
    """A retry reused an impression identity with different immutable data."""


@dataclass(frozen=True, slots=True)
class ImpressionFeatureRecord:
    request_id: str
    owner_id: str
    story_id: str
    occurred_at: datetime
    surface: str
    features: Mapping[str, float]


class ImpressionFeatureStore(Protocol):
    def persist(self, records: Sequence[ImpressionFeatureRecord]) -> int:
        """Commit every record atomically and return the confirmed record count."""


_FEATURE_IDEMPOTENCY_PREDICATE = " and ".join(
    f"stored.{name} is not distinct from excluded.{name}" for name in FEATURE_NAMES
)
_INSERT_SQL = f"""
insert into {IMPRESSION_FEATURE_TABLE} as stored (
    request_id,
    owner_id,
    story_id,
    surface,
    occurred_at,
    feature_schema_version,
    {", ".join(FEATURE_NAMES)}
)
values (
    %s, %s, %s, %s, %s, %s,
    {", ".join(["%s"] * len(FEATURE_NAMES))}
)
on conflict (request_id, owner_id, story_id) do update
set ingested_at = stored.ingested_at
where stored.surface is not distinct from excluded.surface
  and stored.occurred_at is not distinct from excluded.occurred_at
  and stored.feature_schema_version is not distinct from excluded.feature_schema_version
  and {_FEATURE_IDEMPOTENCY_PREDICATE}
returning request_id
"""


_ROW_PLACEHOLDERS = f"(%s, %s, %s, %s, %s, %s, {', '.join(['%s'] * len(FEATURE_NAMES))})"


def _batch_insert_sql(count: int) -> str:
    rows_sql = ",\n    ".join([_ROW_PLACEHOLDERS] * count)
    return f"""
insert into {IMPRESSION_FEATURE_TABLE} as stored (
    request_id,
    owner_id,
    story_id,
    surface,
    occurred_at,
    feature_schema_version,
    {", ".join(FEATURE_NAMES)}
)
values
    {rows_sql}
on conflict (request_id, owner_id, story_id) do update
set ingested_at = stored.ingested_at
where stored.surface is not distinct from excluded.surface
  and stored.occurred_at is not distinct from excluded.occurred_at
  and stored.feature_schema_version is not distinct from excluded.feature_schema_version
  and {_FEATURE_IDEMPOTENCY_PREDICATE}
returning request_id
"""


_CONNECT_TIMEOUT_CACHE: tuple[object | None, bool] = (None, False)


def _supports_connect_timeout(connect_fn: object) -> bool:
    global _CONNECT_TIMEOUT_CACHE
    cached_fn, supported = _CONNECT_TIMEOUT_CACHE
    if cached_fn is connect_fn:
        return supported
    supported = "connect_timeout" in inspect.signature(connect_fn).parameters  # type: ignore[arg-type]
    _CONNECT_TIMEOUT_CACHE = (connect_fn, supported)
    return supported


DEFAULT_POOL_MAX_CONNECTIONS = 4
DEFAULT_POOL_ACQUIRE_TIMEOUT_S = 5.0


class PostgresImpressionFeatureStore:
    """Postgres sink with bounded connection reuse and all-or-nothing idempotent retries."""

    def __init__(
        self,
        database_url: str,
        *,
        max_connections: int = DEFAULT_POOL_MAX_CONNECTIONS,
        acquire_timeout_seconds: float = DEFAULT_POOL_ACQUIRE_TIMEOUT_S,
    ) -> None:
        if not database_url.strip():
            raise ValueError("database_url must not be empty")
        if max_connections < 1:
            raise ValueError("max_connections must be at least 1")
        if acquire_timeout_seconds <= 0:
            raise ValueError("acquire_timeout_seconds must be positive")
        self._database_url = database_url
        self._max_connections = max_connections
        self._acquire_timeout_seconds = acquire_timeout_seconds
        self._slots = threading.BoundedSemaphore(max_connections)
        self._lock = threading.Lock()
        self._idle: list[Any] = []
        self._closed = False

    def _open_connection(self) -> Any:
        import psycopg

        if _supports_connect_timeout(psycopg.connect):
            return psycopg.connect(
                self._database_url,
                connect_timeout=10,
                options="-c statement_timeout=30000",
            )
        return psycopg.connect(self._database_url)

    @staticmethod
    def _is_reusable(connection: Any) -> bool:
        return (
            callable(getattr(connection, "transaction", None))
            and not getattr(connection, "closed", False)
            and not getattr(connection, "broken", False)
        )

    @staticmethod
    def _close_quietly(connection: Any) -> None:
        close = getattr(connection, "close", None)
        if callable(close):
            with suppress(Exception):
                close()

    def _acquire(self) -> Any:
        if not self._slots.acquire(timeout=self._acquire_timeout_seconds):
            raise TimeoutError("postgres impression connection pool exhausted")
        try:
            with self._lock:
                if self._closed:
                    raise RuntimeError("impression feature store is closed")
                while self._idle:
                    candidate = self._idle.pop()
                    if self._is_reusable(candidate):
                        return candidate
                    self._close_quietly(candidate)
            return self._open_connection()
        except BaseException:
            self._slots.release()
            raise

    def _release(self, connection: Any, *, reusable: bool) -> None:
        try:
            if reusable and self._is_reusable(connection):
                with self._lock:
                    if not self._closed and len(self._idle) < self._max_connections:
                        self._idle.append(connection)
                        connection = None
            if connection is not None:
                self._close_quietly(connection)
        finally:
            self._slots.release()

    def close(self) -> None:
        with self._lock:
            self._closed = True
            idle = list(self._idle)
            self._idle.clear()
        for connection in idle:
            self._close_quietly(connection)

    def persist(self, records: Sequence[ImpressionFeatureRecord]) -> int:
        if not records:
            return 0
        params: list[object] = []
        for record in records:
            params.extend(
                (
                    record.request_id,
                    record.owner_id,
                    record.story_id,
                    record.surface,
                    record.occurred_at,
                    FEATURE_SCHEMA_VERSION,
                    *(float(record.features[name]) for name in FEATURE_NAMES),
                )
            )
        sql = _batch_insert_sql(len(records))
        connection = self._acquire()
        reusable = False
        try:
            transaction = getattr(connection, "transaction", None)
            if callable(transaction):
                with transaction(), connection.cursor() as cur:
                    cur.execute(sql, tuple(params))
                    returned = cur.fetchall()
                    if len(returned) != len(records):
                        raise ImpressionFeatureConflictError(
                            "impression identity already exists with different feature data"
                        )
                reusable = True
                return len(returned)
            with connection as conn, conn.cursor() as cur:
                cur.execute(sql, tuple(params))
                returned = cur.fetchall()
                if len(returned) != len(records):
                    raise ImpressionFeatureConflictError(
                        "impression identity already exists with different feature data"
                    )
            return len(returned)
        except ImpressionFeatureConflictError:
            reusable = callable(getattr(connection, "transaction", None))
            raise
        finally:
            self._release(connection, reusable=reusable)
