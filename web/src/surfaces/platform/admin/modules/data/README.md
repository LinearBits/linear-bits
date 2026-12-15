# Database (`/admin/data`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).
The Audit log rides this module's grant; see [Audit log](../audit/README.md).

- **Database.** Saved views keep a table's search, filters, sort, hidden columns and page size in
  this browser, per table, and apply only when picked. "Copy row as JSON" in the record sheet.

Database exports write an `export` audit row (resource, filters, row count, format) before the file
is built; if the row cannot be written, no file is made. The explorer's generic create, edit, and
delete need Database manage, and refuse tables another module owns (`mutationMode: domain_only`):
accounts, site config, scheduling, plan templates, and the `plan_catalog` / `credit_pack_catalog`
price tables, which change only through owner-only Billing Catalog. The `site_config` resource omits
the `adminAccess` row; the company admin domain is visible only to the platform owner through Admin
Access and cannot be changed there.

**Import data** is available only for Tags, Games, Achievements, and Daily challenges. Those simple
catalogs have operator-supplied primary keys, so retrying after a lost response cannot duplicate a
row under a new generated key. Content items, solutions, and other domain-managed records use their
validated editors instead. Import accepts one CSV with exact writable-column headers or one JSON
array of row objects. Download the table-specific CSV template, choose or drop a file, inspect the
first five rows, then explicitly import. The client rejects unknown/read-only columns, invalid
types, missing required fields, files over 512 KiB, and batches over 100 rows. The owner-only
`POST /api/admin/resources/{resource}/bulk` create operation repeats the allowlist and field checks,
caps the request at 2 MiB, and inserts and audits all rows in one transaction. Any invalid or
conflicting row rolls the whole batch back; it never updates existing rows. A definite client error
keeps the preview and names the rejected row so the operator can correct the file. After a network,
server, or incomplete-response failure, refresh the table before selecting the file again. Use a
separate file for each 100-row batch.
