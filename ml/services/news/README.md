# News Python API

The News service provides deterministic hash vectors, heuristic ranking, and
impression logging. Hash vectors have their own model identifier. Existing
stored embeddings from another vector space need to stay separate. The legacy
sentiment response identifies its neutral placeholder.

Run `make -C ml news-serve` from the repository root. The service listens on
port 8094. Set `LINEAR_ML_API__API_KEY` for bearer authentication in production.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/manifest`, `/healthz`, `/readyz` | Discovery and health |
| GET | `/models` | Current deterministic policy identifiers |
| POST | `/predict/embed` | Hash vectors |
| POST | `/predict/sentiment` | Legacy neutral response |
| POST | `/predict/rank` | Heuristic ranking |
| POST | `/log/impression-features` | Durable, versioned impression features |

Configure `LINEAR_ML_DB__URL` for durable impression logging. The endpoint
acknowledges a batch only after the transaction commits. An identical retry is
safe. An impression identity with changed features is a conflict.

Local model training, registration, and artifact loading are retired.
