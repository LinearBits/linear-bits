# Audit log (`/admin/audit`)

Who may open the Audit log is set in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

- **Audit log (`/audit`)** rides the Database grant (`viaModule: 'database'`), exactly as
  `GET /api/admin/audit` authorizes an unfiltered read. It filters by text, action, resource, actor
  email, date range and record id; filters and the open entry live in the URL. Facets
  (`GET /api/admin/audit/facets`) list values seen in the last 365 days. The entry sheet
  (`GET /api/admin/audit/{id}`) shows metadata and a key-by-key before/after diff; an entry whose
  resource the caller cannot read answers the same 404 as a missing one. CSV export takes the
  current filter, newest first, up to 5,000 rows.
- **Unified Audit & Revenue Ledger**: the **Audit** workbench reads
  `GET /api/admin/audit?source=...` over `kernel.audit_logs` with a source filter (`All sources`,
  `Pad`, `ERP`) and source badges. The Revenue side of the unified ledger is described in
  [Revenue](../billing/README.md#revenue); ERP tenant types in
  [ERP Platform Ops](../erp/README.md).
