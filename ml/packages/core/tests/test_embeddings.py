import numpy as np
import pytest

from linearml_core.embeddings import (
    HASH_SPACE,
    NEWS_TEXT_SPACE,
    PAD_TEXT_SPACE,
    clear_embedding_cache,
    encode_texts,
    hashing_embed,
)


def test_spaces_are_incompatible():
    with pytest.raises(ValueError, match="incompatible"):
        PAD_TEXT_SPACE.assert_compatible(NEWS_TEXT_SPACE)
    assert "@" in PAD_TEXT_SPACE.fingerprint
    assert PAD_TEXT_SPACE.license_spdx == "apache-2.0"


def test_hashing_embed_is_deterministic():
    a = hashing_embed(["hello world"], dim=32)
    b = hashing_embed(["hello world"], dim=32)
    assert a.shape == (1, 32)
    np.testing.assert_allclose(a, b)
    assert abs(float(np.linalg.norm(a[0])) - 1.0) < 1e-5


def test_hashing_embed_similar_texts_are_closer_than_unrelated():
    similar_a, similar_b, unrelated = hashing_embed(
        [
            "python backend engineer builds apis",
            "python backend developer builds apis",
            "gardening tips for tomato seedlings",
        ],
        dim=384,
    )
    similar = float(np.dot(similar_a, similar_b))
    distant = float(np.dot(similar_a, unrelated))
    assert similar > distant
    assert similar > 0.2


def test_encode_texts_hash_space():
    clear_embedding_cache()
    vecs = encode_texts(["a", "b"], space=HASH_SPACE, engine="hashing")
    assert vecs.shape == (2, HASH_SPACE.dim)


@pytest.mark.parametrize("space", [PAD_TEXT_SPACE, HASH_SPACE])
def test_empty_embedding_batch_keeps_its_dimension_without_loading_a_model(monkeypatch, space):
    def unexpected_load(*_args, **_kwargs):
        pytest.fail("Empty batches must not load a model")

    monkeypatch.setattr("linearml_core.embeddings.get_sentence_transformer", unexpected_load)
    vectors = encode_texts([], space=space)
    assert vectors.shape == (0, space.dim)
    assert vectors.dtype == np.float32


def test_retired_embedding_space_does_not_produce_hash_vectors():
    with pytest.raises(RuntimeError, match="retired"):
        encode_texts(["hello"], space=PAD_TEXT_SPACE)


def test_encode_texts_rejects_space_lying_hash_fallback(monkeypatch):
    clear_embedding_cache()

    def boom(*_args, **_kwargs):
        raise RuntimeError("st unavailable")

    monkeypatch.setattr(
        "linearml_core.embeddings.get_sentence_transformer",
        boom,
    )
    with pytest.raises(ValueError, match="cannot preserve an embedding-space contract"):
        encode_texts(["hello world"], space=PAD_TEXT_SPACE, allow_hash_fallback=True)


def test_encode_texts_rejects_engine_space_mismatch():
    with pytest.raises(ValueError, match="does not match"):
        encode_texts(["hello"], space=PAD_TEXT_SPACE, engine="hashing")
