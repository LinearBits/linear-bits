# Extensions (`/admin/extensions`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md);
how extensions are built is in [docs/EXTENDING.md](../../../../../../../docs/EXTENDING.md).

Search the catalog by module, pack, suite, or switch. **Configure switch** opens the registered
flag for that module and gives you a link to the same control.

- **Extensions (`/extensions`)** is owner-only (`GET /api/admin/extensions` and
  `PATCH /api/admin/extensions/flags`). It inspects installed frontend `PluginPack`s, mounted Go
  `/api/ext/<name>/*` modules (`HealthModule` probe status, `WorkerModule` capability, and
  `PrivacyModule` GDPR table ownership), and toggles or resets registered `ext_*` feature flags
  (`kernel.audit_logs` resource `extension_flags`) without polluting the core `/admin/flags` drift
  check.
