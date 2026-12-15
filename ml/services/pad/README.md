# linearml-pad

Pad serves deterministic Python utilities. From the ML workspace root, run
`uv run --package linearml-pad linear-ml-pad modules` to list capabilities or
`uv run --package linearml-pad linear-ml-pad serve --port 8092` to start it.

`GET /manifest` lists the active capabilities. `GET /healthz` and `GET /readyz`
report service health and readiness. Predictions and the model catalog require
the configured `X-API-Key`. The model catalog returns an empty list.

| Capability | Operation |
| --- | --- |
| `anomaly` | Detect anomalies in a supplied time series using fixed statistical rules. |
| `codelang` | Identify language through code syntax and keywords. |
| `education`, `skills` | Extract matching education and skill terms from text. |
| `feedback_triage` | Classify feedback and assign priority using keyword rules. |
| `fsrs` | Return the scheduler's built-in FSRS defaults and valid review count. |
| `jobdigest` | Extract job requirements, sections, skills, and summaries. |
| `neardup` | Group near-duplicates within the supplied `texts` batch. |
| `plan_pacing` | Estimate pacing from plan progress with a fixed prior. |
| `roles` | Classify a title and department with role rules. |
| `sentiment` | Score text with the negation-aware lexicon. |
| `study_time` | Rank study slots from supplied session timestamps. |

Requests to a retired trained capability, including an indexed single-text
near-duplicate lookup, return HTTP 410 and `detail.code=capability_retired`.
The service uses the same API under `/pad` in the unified gateway.
