import pytest

from linearml_core.auth import api_key_matches, is_production, require_production_api_key


def test_api_key_compare_handles_non_ascii():
    # HTTP headers are ASCII-only; exercise the bytes compare helper directly so
    # non-ASCII secrets never raise TypeError inside hmac.compare_digest.
    key = "clé-密钥"
    assert api_key_matches(key, key)
    assert not api_key_matches(key, key + "x")


@pytest.mark.parametrize("env", ["dev", "development", "local", "test", "DEV"])
def test_dev_environments_allow_missing_api_key(env: str):
    assert not is_production(env)
    require_production_api_key(env, None, env_name="TEST_KEY")


@pytest.mark.parametrize("env", ["prod", "production", "staging", "preview", "canary", ""])
def test_non_dev_environments_require_api_key(env: str):
    assert is_production(env)
    with pytest.raises(RuntimeError, match="TEST_KEY"):
        require_production_api_key(env, None, env_name="TEST_KEY")
    require_production_api_key(env, "secret", env_name="TEST_KEY")
