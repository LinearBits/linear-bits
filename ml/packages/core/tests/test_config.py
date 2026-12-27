from linearml_core.config import Settings


def test_defaults_are_local_friendly():
    settings = Settings(_env_file=None)
    assert settings.environment == "development"
    assert settings.api_key is None
    assert settings.host == "127.0.0.1"
    assert settings.port == 8092
    assert settings.artifact_root.name == "artifacts"


def test_settings_load_from_environment(monkeypatch):
    monkeypatch.setenv("LINEAR_ML_ENVIRONMENT", "production")
    monkeypatch.setenv("LINEAR_ML_API_KEY", "pad-secret")
    monkeypatch.setenv("LINEAR_ML_HOST", "0.0.0.0")
    monkeypatch.setenv("LINEAR_ML_PORT", "9000")

    settings = Settings(_env_file=None)

    assert settings.environment == "production"
    assert settings.api_key == "pad-secret"
    assert settings.host == "0.0.0.0"
    assert settings.port == 9000


def test_database_url_aliases(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://db/main")
    settings = Settings(_env_file=None)
    assert settings.database_url == "postgresql://db/main"


def test_settings_falls_back_to_railway_environment(monkeypatch):
    import pytest

    from linearml_core.auth import require_production_api_key

    for var in (
        "LINEAR_ML_ENVIRONMENT",
        "APP_ENV",
        "GO_ENV",
        "ENVIRONMENT",
        "RAILWAY_ENVIRONMENT_NAME",
    ):
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setenv("RAILWAY_ENVIRONMENT", "production")

    settings = Settings(_env_file=None)
    assert settings.environment == "production"
    with pytest.raises(RuntimeError, match="LINEAR_ML_API_KEY is required in production"):
        require_production_api_key(settings.environment, None, env_name="LINEAR_ML_API_KEY")
