# Site Config (`/admin/config`)

Use **Jump to a section** or **Find site settings** to locate a control without interrupting
your draft. The URL opens the same section when shared with another authorized operator.

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

- **Site Config.** Saves are version-checked (`configVersion` / `expectedVersion`); a save without
  `expectedVersion` is refused (400). If someone else saved first, nothing is written (409) and a
  banner keeps the draft with Reload latest and Re-apply.
- **Site Config.** Two more version-checked sections: Legal terms (`legalTerms`: version, URL,
  effective date) and the Announcement banner (`announcement`: enabled, id, message ≤500, link, tone
  info / warning / success, dismissible, live preview). `GET /api/config/site` projects
  `announcement` for the learner shell, which shows it beside the maintenance notice and remembers a
  dismissal per id in this browser. View grant locks both sections.

Site Config includes the platform owner's daily system report. Its initial schedule and recipient
list are seeded and owned by the backend; the console reads the stored values instead of carrying a
second default. The owner can pause the schedule, change its time or timezone, manage recipients,
and send an immediate report; delegated admins cannot read or redirect this business-metrics email.
A Site Config view grant reads the stored layout and maintenance settings with every control locked;
saving needs manage. Learn's Feature Flags module owns flag changes; the stored Job Hub default tab
has no Learn consumer and is no longer editable here. Linear Apps Admin links to both Learn editors
instead of keeping a second config form. Linear Apps Admin also opens Learn's Database explorer,
preserving table and record links.

The `jobs` block of the site config is edited only in Jobs → Settings; see
[Jobs operations](../jobs/README.md#jobs-settings-the-jobs-site-config-block). The Library's lead
rows (`libraryPins`) are set from [Content Studio](../content/README.md#catalog-rules).

- **Brand & contact.** Optional public overrides (`brand.contactEmail`, `brand.authorName`)
  projected on `GET /api/config/site`; leave blank to fall back to build/env operator defaults.
- **Operational limits.** Admin-only ceilings (`limits`) driven by `limitDefs` from
  `backend/internal/platform/runtimeconfig` (games hourly/daily caps, workspace and study canvas
  caps, interview waiting-room and roster caps, comp invitation expiry, template test-send
  cooldown, and daily report recipient cap). Never published on `GET /api/config/site`.
  Changes propagate within 5 seconds across replicas and immediately on the writing node.
