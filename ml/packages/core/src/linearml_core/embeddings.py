"""Deterministic vectors and identifiers for existing embedding data."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import Any, Literal

import numpy as np

from linearml_core.model_policy import require_commercial_model

Engine = Literal["sentence-transformers", "hashing"]

# Canonical spaces used across LinearBits ML services.
SPACE_MINILM_EN = "sentence-transformers/all-MiniLM-L6-v2"
SPACE_MINILM_MULTI = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
SPACE_HASH_384 = "hashing/blake2b-token-bigram-v2/384"

_TOKEN_RE = re.compile(r"\w+", re.UNICODE)


@dataclass(frozen=True, slots=True)
class EmbeddingSpace:
    """Identifies a vector space; mixing spaces is a hard error."""

    id: str
    dim: int
    engine: Engine
    revision: str | None = None
    license_spdx: str | None = None

    @property
    def fingerprint(self) -> str:
        return f"{self.id}@{self.revision}" if self.revision else self.id

    def assert_compatible(self, other: EmbeddingSpace) -> None:
        if self.fingerprint != other.fingerprint or self.dim != other.dim:
            raise ValueError(
                f"incompatible embedding spaces: {self.fingerprint!r} (dim={self.dim}) vs "
                f"{other.fingerprint!r} (dim={other.dim})"
            )


_PAD_ASSET = require_commercial_model(SPACE_MINILM_EN)
_NEWS_ASSET = require_commercial_model(SPACE_MINILM_MULTI)

PAD_TEXT_SPACE = EmbeddingSpace(
    id=SPACE_MINILM_EN,
    dim=384,
    engine="sentence-transformers",
    revision=_PAD_ASSET.revision,
    license_spdx=_PAD_ASSET.license_spdx,
)
NEWS_TEXT_SPACE = EmbeddingSpace(
    id=SPACE_MINILM_MULTI,
    dim=384,
    engine="sentence-transformers",
    revision=_NEWS_ASSET.revision,
    license_spdx=_NEWS_ASSET.license_spdx,
)
HASH_SPACE = EmbeddingSpace(id=SPACE_HASH_384, dim=384, engine="hashing")


def _bucket(feature: str, dim: int) -> tuple[int, float]:
    value = int.from_bytes(hashlib.blake2b(feature.encode(), digest_size=8).digest(), "little")
    return value % dim, 1.0 if (value >> 63) & 1 else -1.0


def hashing_embed(texts: list[str], *, dim: int = 384) -> np.ndarray:
    """Deterministic signed token/n-gram hashing (tests / explicit offline engine).

    Word unigrams and bigrams land in signed buckets so similar texts produce
    similar L2-normalized vectors (same approach as news ``hash_embedder``).
    """
    out = np.zeros((len(texts), dim), dtype=np.float32)
    for i, text in enumerate(texts):
        tokens = [token.lower() for token in _TOKEN_RE.findall(text)]
        grams = [f"u:{token}" for token in tokens]
        grams.extend(f"b:{tokens[j]} {tokens[j + 1]}" for j in range(max(0, len(tokens) - 1)))
        for gram in grams:
            idx, sign = _bucket(gram, dim)
            out[i, idx] += sign
        norm = float(np.linalg.norm(out[i])) or 1.0
        out[i] /= norm
    return out


def get_sentence_transformer(
    model_name: str, *, device: str = "cpu", revision: str | None = None
) -> Any:
    """Reject requests for the retired local model runtime."""
    raise RuntimeError("Local sentence transformer models have been retired")


def encode_texts(
    texts: list[str],
    *,
    space: EmbeddingSpace,
    device: str = "cpu",
    batch_size: int = 32,
    engine: Engine | None = None,
    allow_hash_fallback: bool = False,
) -> np.ndarray:
    """Encode ``texts`` into ``space``.

    Hashing is used only with an explicitly hashing ``EmbeddingSpace``.  A
    MiniLM request can never return a different vector space silently.
    """
    if allow_hash_fallback:
        raise ValueError(
            "hash fallback cannot preserve an embedding-space contract; catch the model "
            "error and explicitly encode with HASH_SPACE"
        )
    chosen = engine or space.engine
    if chosen != space.engine:
        raise ValueError(
            f"engine {chosen!r} does not match embedding space engine {space.engine!r}"
        )
    if not texts:
        return np.empty((0, space.dim), dtype=np.float32)
    if chosen == "hashing":
        return hashing_embed(texts, dim=space.dim)
    raise RuntimeError("Local sentence transformer models have been retired")


def clear_embedding_cache() -> None:
    """Compatibility hook for callers that previously cleared local models."""
