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
