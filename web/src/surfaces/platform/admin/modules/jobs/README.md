# Jobs operations (`/admin/jobs`)

Console access rules are in [docs/ADMIN-CONSOLE.md](../../../../../../../docs/ADMIN-CONSOLE.md).

`/admin/jobs` ([`JobsWorkbench.tsx`](JobsWorkbench.tsx), mounting `@jobs-platform` from `../linear-job-oss/web/jobsPlatform/` behind [`JobsAdminHost`](../../../../../lib/jobsPlatform/adminHost.tsx)) runs the Jobs board Learn serves at `/jobs`. Every
route it calls (`/api/jobs/admin/*`, `/api/jobs/companies`, `/api/jobs/sources`, the email-apply
resolve and the employer manual-verification approve) is gated on `CanManageJobSources`, which is
Site Config **manage**, reads included. The registry entry therefore rides the `config` grant with
`viaLevel: 'manage'`: a view-only Site Config grant does not show the card. There is no separate
`jobs` row in the access grid. Tabs, with their filters in the URL:

- **Overview**: a _Needs attention_ list first (late or missing board polls against the ATS loop's
  interval, background loops not running, email applications to resolve, dead notifications, stuck
  forwards, employers waiting, unclassified roles, postings hidden as not tech), then catalog
  health, live roles by each of the 13 role categories (each opens the board filtered to it),
  members, employers, Jobs credits and auto-apply, mail queues and the poll loops. Header actions:
  **Poll now** (every poll-enabled board and feed; 409 while one runs) and **Enrich logos**.
- **Sources**: company boards (search, curated or feed-created, polling on or off; add from a
  careers URL or ATS + board identifier, re-point, switch polling, poll one, find a logo, delete)
  and ingest sources (on/off, fetch cap 1–500, priority 1–1000; only the United States sources can
  be switched on). Editing a board changes its name, ATS and identifier in place
  (`PATCH /api/jobs/companies/{id}`); its slug and polling state stay. Deleting a board deletes its
  roles; the operator types its slug to confirm, and members' tracked applications keep their own
  copy.
- **Moderation**: the IT-only queue by reason (`not_it_role`, `operator_hidden`, `operator_kept`,
  all), title/company search and paging. **Restore** files the posting under one of the 13 role
  categories, defaulting to the classifier's verdict when it names a tech role, and marks it kept so
  the sweep and ingest leave it; **Hide** (confirmed) takes it off for good.
- **Mail**: dead notifications, stuck personal forwards and email applications in review. The first
  two **Retry** (confirmed) with a fresh attempt budget. An email application is never retried;
  **Resolve** records _sent_ (optional provider message id) or _not sent_ (the application returns
  to saved and the Jobs credit is refunded) with a required note, through
  `POST /api/jobs/email-apply-operations/{id}/resolve`, which keeps its own resolution audit.
- **Employers**: manual domain-verification requests; **Approve** puts the organization's published
  postings on the board, **Reject** keeps them off. Both are confirmed and recorded in the employer
  audit trail.
- **Extension**: Job Companion keys across members (active or all, by profile id); **Revoke** is
  confirmed and cannot be undone.
- **AI Providers**: Bring-Your-Own-AI controls (`?tab=ai`). A read-only note states that platform AI
  (the server's env-var keys) serves only the owner and admins, so members connect their personal
  LLM key to run AI actions; the stored fallback toggle is no longer shown and the resolver ignores
  it. Enable or disable supported AI providers across the platform, review connected key adoption
  across members, and inspect 24-hour privacy-preserving usage metrics (call and error counts by
  provider).

Recipient and key rows link to the account (Accounts view) and open the member's **Jobs credits**
(Revenue view). Those credits are the Jobs application-credit ledger (`linear_job`), the same sheet
Revenue → a subscriber → _Jobs credits_ opens: balance, the 50 latest movements in words, and a
signed, reasoned, idempotent adjustment audited as `user_credits`. They are not Learn tokens. The
Home card reads the KPIs (live roles and how many items need attention).

Every successful Jobs operator write (board and source changes, polls, imports, moderation, outbox
retries, extension-key revokes) is recorded in the Audit log under resource `jobs`, with actions
such as `jobs.moderation.restore` and the touched record id.

## Jobs settings (the `jobs` site-config block)

Site Config's **Jobs** section only links to Admin → Jobs → Settings, the one editor of the `jobs` block of
the site config. Site Config saves never send that block, so the server's merge keeps it as stored.
`GET /api/config/site` publishes the block and `/jobs` reads it through `useJobsSiteConfig()`. It
holds the Linear Job Companion listing per store (`extensionStores`: Chrome, Edge, Firefox, Safari;
each empty or an https link on that store's own marketplace host), the board's `defaultView` (list
or grid) and `defaultSort` for viewers with no saved preference, and `featuredRoles`, the role
categories Jobs Home offers as Browse chips in the operator's order (none picked shows all 13). A
store left empty falls back to the build's `VITE_JOB_EXTENSION_<BROWSER>_URL`, and Chrome then to
the published listing. Jobs → Settings saves the block whole; the server refuses an off-host
listing, an unknown view or sort, or an unknown or repeated role, and the public read drops any such
stored value field by field.
