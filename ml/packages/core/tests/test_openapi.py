from linearml_core.openapi import docs_urls


def test_docs_urls_enabled_in_development() -> None:
    assert docs_urls("development") == {
        "docs_url": "/docs",
        "redoc_url": "/redoc",
        "openapi_url": "/openapi.json",
    }


def test_docs_urls_disabled_in_production() -> None:
    assert docs_urls("production") == {
        "docs_url": None,
        "redoc_url": None,
        "openapi_url": None,
    }
    assert docs_urls("prod") == {
        "docs_url": None,
        "redoc_url": None,
        "openapi_url": None,
    }
