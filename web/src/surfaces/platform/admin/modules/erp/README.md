# ERP Platform Ops: the one platform admin

**ERP Platform Ops** (`/admin/erp`, rendering `@erp-platform/ErpPlatformConsole`) is
where the whole ERP is administered. The old `/erp/platform` address redirects here and keeps its
`?tab=` and `?q=`. Every "Platform Admin" entry point (the ERP
home, the ERP Workspaces pack, System, Audit) links here through `platformAdminUrl(tab?, q?)` in
`src/lib/adminUrl.ts`; inside the console the links use the console router.

- **Who opens it:** the platform owner and delegated admins with the `erp-platform` grant (`view`
  read-only, `manage` read-write), enforced in `../linear-erp-oss/backend/erp/session_auth.go` and
  `/api/erp/admin/overview`. Platform admins are granted only there, in **Admin Access**; the Users
  tab explains this and links to Access instead of assigning an ERP "super admin" role. Its
  `platform_admin` filter reads **LinearBits platform admin (linked)**: those rows are the ERP side
  of a LinearBits admin account.
- **Delegate scope:** an `erp-platform` grant gives operator claims only on platform routes
  (`/api/platform/*`, `/api/v1/platform/*`, `Platform*` entities and `platform*` functions) and on the
  console's own operator calls. Saving plans, deleting a workspace, and browsing or exporting a
  workspace's records across tenants stay with the platform owner; the console shows those controls
  disabled for delegates (`ownerControl` in `../linear-erp-oss/web/erpPlatform/access.tsx`).
- **Users:** the account panel in Users shows the ERP workspaces, companies and roles a LinearBits
  account belongs to, plus its pending invitations (`GET /api/erp/admin/users/{id}/workspaces`). The
  card and the endpoint need the same `erp-platform` grant (or owner) as the console.
- **View-only:** the console takes `canManage` from the grant and shares it with every tab
  (`ErpPlatformAccessContext` in `../linear-erp-oss/web/erpPlatform/access.tsx`, read-only by default). For a
  `view` grant every write control (provision, suspend, archive, grant tenant admin, user status,
  MFA reset, delete, plans, flag revisions, templates, platform export, log level) is disabled with
  the tooltip "Requires ERP Platform Ops manage access".
- **Runtime offline:** the module first reads `GET /api/erp/status`. When `enabled` or `mounted` is
  false, or the call answers 404, 503 or not at all, it shows "The ERP runtime is not running on
  this server" with links to Feature flags and System instead of the tabs, and the Home teaser reads
  "ERP runtime offline".
- **Cross-links:** System has **ERP health** (`/admin/erp?tab=health`); Audit log has **ERP logs**
  (`/admin/erp?tab=logs`) for operators who can open the module. The owner-only **ERP Runtime**
  extension module (`/admin/ext-erp-hub-runtime`) is a short runtime summary that links into ERP
  Platform Ops rather than repeating its tenant directory.
- **App-level links:** the console router follows app-level URL writes that stay under `/admin`, so
  a link from an extension panel to `/admin/erp` opens the module in place (see
  [the console shell](../../README.md#console-chrome)).

**ERP Platform → Tenants** surfaces `tenant_type` (`organization` / `personal` / `system`) badges
and filtering alongside `tenantSummary` on `/api/erp/admin/overview`. **Tenant Modules** opens with
an overview of stored enablement. Selecting a tenant shows the effective module catalog, including
defaults and modules fixed by platform policy. Leaving the console with an unsaved feature flag or
template draft prompts for confirmation. ERP audit entries and ERP SaaS revenue also appear in the
console's unified [Audit log](../audit/README.md) and [Revenue ledger](../billing/README.md#revenue).
