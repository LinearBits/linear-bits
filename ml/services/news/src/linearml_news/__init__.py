"""linearml-news — multilingual embedding + sentiment serving for open-news.

Two model modules behind one bearer-authenticated FastAPI surface:

- ``embed``     — 384-dim normalized sentence embeddings
                  (paraphrase-multilingual-MiniLM-L12-v2, ``embeddings`` extra)
- ``sentiment`` — 3-class multilingual sentiment mapped to a [-1, 1] score
                  (policy-pinned lxyuan DistilBERT, ``nlp`` extra)

Each module also ships a deterministic, network-free fallback engine selected
via ``LINEAR_ML_NEWS_ENGINE=hash`` so tests and smoke runs never touch the
network. The Go backend integrates through ``internal/platform/mlclient``.
"""

__version__ = "0.1.0"
