from linearml_hub.adapters import (
    erp_catalog,
    generic_catalog,
    news_catalog,
    pad_catalog,
    resume_catalog,
)


def test_pad_catalog_normalizes_artifacts() -> None:
    items = pad_catalog(
        {
            "models": [
                {
                    "module": "ghostjobs",
                    "version": "v2",
                    "metadata": {"metrics": {"f1": 0.91}},
                }
            ]
        }
    )
    assert items[0].id == "pad:ghostjobs"
    assert items[0].metrics == {"f1": 0.91}


def test_erp_catalog_normalizes_tasks() -> None:
    items = erp_catalog(
        {
            "tasks": {
                "tasks": [
                    {"name": "customer.churn", "title": "Customer churn", "domain": "customer"}
                ]
            }
        }
    )
    assert items[0].id == "erp:customer.churn"
    assert items[0].kind == "customer"


def test_resume_catalog_handles_string_and_object_parsers() -> None:
    items = resume_catalog({"parsers": {"parsers": ["spacy", {"id": "spark", "available": False}]}})
    assert [item.id for item in items] == ["resume:spacy", "resume:spark"]
    assert items[1].status == "unavailable"


def test_news_catalog_normalizes_published_models() -> None:
    items = news_catalog(
        {
            "models": [
                {
                    "module": "embed",
                    "model": "multilingual-mini-lm",
                    "model_version": 3,
                    "dim": 384,
                    "engine": "real",
                    "loaded": True,
                }
            ]
        }
    )
    assert items[0].id == "news:embed"
    assert items[0].version == "3"
    assert items[0].status == "loaded"
    assert items[0].metrics == {"dim": 384, "engine": "real", "loaded": True}


def test_generic_catalog_normalizes_voice_model() -> None:
    items = generic_catalog(
        {
            "models": [
                {
                    "id": "openvoice-v1-vits",
                    "name": "OpenVoice (VITS)",
                    "version": "0.27.5",
                    "kind": "voice-clone",
                    "status": "available",
                    "metrics": {"sample_rate": 24_000},
                }
            ]
        }
    )
    assert items[0].id == "openvoice-v1-vits"
    assert items[0].kind == "voice-clone"
    assert items[0].metrics == {"sample_rate": 24_000}
