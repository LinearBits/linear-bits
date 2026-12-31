# Admin domain

Operational, telemetry, and studio-management packages backing the platform admin console and
internal maintenance endpoints. Domain ownership and boundaries are documented in
[the architecture](../../../../docs/ARCHITECTURE.md).

## Package layout

- `admin/` — Platform admin console APIs (users, roles, flags, audit logs, feedback, health, and
  operational controls).
- `clienterror/` — Client-side crash and error ingestion endpoints and aggregation.
- `engagement/` — Product engagement telemetry, funnel summaries, and reporting queries.
- `maintenance/` — Scheduled and on-demand operational maintenance jobs.
- `retention/` — Data retention sweeps and lifecycle cleanup jobs.
- `youtubestudio/` — Creator / Articles Studio workflow, script staging, and publishing support.

Product update campaigns require the delivery workers and an `API_PUBLIC_URL` for unsubscribe
links. The engagement API reports whether delivery is available. When either requirement is
missing, the worker leaves queued campaigns for the next configured run.
