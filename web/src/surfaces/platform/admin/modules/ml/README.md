# ML Lab (`/admin/ml`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

`/admin/ml` (this folder) is owner-only and exercises the self-owned pad models
served by `linearml-pad`. Tabs: Models (latest artifact per module, key metrics, baseline result and
promotion status), Playground (any of the 20 insight models with a fixed sample payload), and Anomalies
(daily signups, attempts, submissions, active learners, client errors and feedback with the expected
band). The server routes are `GET /api/learning/ml/staff/models` and
`POST /api/learning/ml/staff/predict/{module}` (owner or granted admin), and
`GET /api/learning/ml/staff/anomalies` (platform owner only, because it reads account-level data). The Feedback inbox reads each page with
`feedback_triage` and `sentiment` (one batched call per model per page, cached per report) and draws
a suggested-priority chip per row, with a page-local "Suggested priority" sort and filter; the
report panel shows the same read and, from `neardup`, "Possible duplicate of FB-… (82%)" with a
one-click merge through the ordinary merge (no reporter mail) and a Dismiss. These are suggestions
only: nothing is written back, and the operator's kind, priority and tags stay the record. Content
QA links to item analysis once that model is trained. Outside the Lab, the same models appear where
the work happens: Accounts badges medium/high churn risk on paying rows and upgrade propensity on
recently active free rows (one `staff/accounts` request per page, platform owner only), and the
account workspace shows the read with its top drivers and a session Hide; Growth's Overview adds
At-risk Pro and Ready to upgrade shortlists that open the account; and the Content quiz editor flags
questions (and the quiz as a whole) from one batched `item_analysis` `question_ids` lookup (admin
tier), skipping ids the model has never seen. Every panel says the service is unavailable instead of
failing when `LINEAR_ML_PAD_BASE_URL` is unset or a model has no artifact; train one with
`uv run linear-ml-pad train <module> --source db` from `ml/`.
