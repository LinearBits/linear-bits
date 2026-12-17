# Jobs release flags

Release-flag policy for the embedded Jobs product, whose flag keys are
declared in [featureflags.go](featureflags.go). The flag contract is
[docs/FEATURE-FLAGS.md](../../../docs/FEATURE-FLAGS.md#jobs-module-flags).
Paths starting with `../linear-job/` are in the sibling Jobs repository, next to
this one.

## One guarded router

`../linear-job/backend` (injected via `-tags jobs_embedded` through `backend/shared/jobcontract`) is the one deliberate exception to per-route gating: its
`Register` hands every handler to a guarded router (`../linear-job/backend/guard.go`)
and no Jobs route can reach the mux unwrapped. `jobs` off answers 503 with
`Retry-After` everywhere, reads included. `jobs_customers` ships **on**: Jobs is
open to everyone. Turned off, it restores the admin preview, where only a
signed-in, non-impersonating owner or admin passes (403 `Jobs is in admin
preview` otherwise); an extension request is judged by its token's profile, and
the Resend inbound webhook checks `jobs` alone. So do the routes whose callers
carry no Jobs session (`jobs.IsConnectorRoute`, `resume.IsPublicRoute`): OAuth
discovery, client registration, token exchange and revocation, `/api/mcp`
(delegated to the host platform MCP module when `HostManagedMCP` is enabled),
the signed Telegram webhook, and `GET /api/public/resumes/{slug}`. An MCP call
or a Telegram action is judged instead by the profile behind its token or chat,
on every call (`Handler.SetConnectorAudience`): never a suspended or guest
account, and while `jobs_customers` is off only the owner and admins.
`../linear-job/backend/hub_test.go` drives every registered route through both flags;
`../linear-job/backend/connector_routes_test.go` covers the session-less routes.

## Jobs module flags

Each major part of Jobs has its own flag in the **Jobs** group of `/admin/flags`.
All ship on, depend on `jobs`, and can only narrow what it allows. A module
flag turned off hides the module's header, drawer, dock, tab and ⌘K entries,
shows a "switched off" page on its routes (`JobsModuleGate`), answers 503 with
`Retry-After` on its API routes, and pauses its background loops
(`Hub.moduleActive`). Search, companies, the application tracker, the
work-search log (`/jobs/work-search`, `/api/jobs/work-search`), settings and
the Jobs admin console answer to `jobs` alone: AI Apply, the inbox and
interviews all write into the tracker, and the work-search record is built from it.

| Flag | Pages (`../linear-job/web/apps/jobs`) | API prefixes (`moduleFlagFor`) | Loops it pauses |
| --- | --- | --- | --- |
| `jobs_resumes` | `/jobs/resumes` | `/api/resumes`, `/api/public/resumes`, `/api/{parse,parsers,extract,formats}`, `/api/jobs/resume-intel` | — |
| `jobs_ai_apply` (needs `jobs_resumes`) | `/jobs/apply/ai` | `/api/jobs/{ai-apply,autopilot,review,apply-preferences,email-apply-operations}` | autopilot, email apply, apply identity |
| `jobs_inbox` | `/jobs/pipeline/inbox` | `/api/jobs/{mail,inbox,apply-inbox,first-party}` | personal mail forwarding |
| `jobs_interviews` | `/jobs/pipeline/{interviews,scheduler}` | `/api/jobs/{interview-events,mock-interviews,prep}` | interview reminders |
| `jobs_market` | `/jobs/market` | `/api/jobs/{market,salary-insights,comp,offers}` | — |
| `jobs_writing_kit` | `/jobs/apply/{profile,cover-letters,templates,kits}` | `/api/jobs/{answers,cover-letters,kits}` | — |
| `jobs_hiring` | `/jobs/employer` | `/api/employer` | — |
| `jobs_extension` | Companion panel in the header's ⚙ workspace menu | `/api/extension` | — |
| `jobs_connectors` | `/jobs/connect` (host `/connect` handles platform OAuth) | Host manages `/api/mcp`, `/api/oauth`, `/.well-known/oauth-*`; `jobs_connectors` gates `/api/jobs/{oauth,connected-apps,telegram}`, `/api/telegram`, and Jobs MCP tool/resource/prompt registration | Telegram summaries |

The client maps pages to modules once (`jobsModuleForPath` in
`../linear-job/web/apps/jobs/lib/jobsModules.ts`) and the server maps routes once
(`jobsModuleRoutes` in `../linear-job/backend/guard.go`).
`../linear-job/backend/module_flags_test.go` fails when a module flag owns no
registered route. The inbound mail webhook stays on `jobs` alone, so switching
the inbox off pauses forwarding but loses no mail.

## Hosted résumé drafts

`JOBS_HOSTED_RESUME_DRAFTS_ENABLED` defaults off. Enable it after validating
the paid provider and spend controls for the pilot. Résumé Customize and Cover
Letters accept an explicit hosted preview only for a Pro subscriber's own
résumé and a job posting. Both share the monthly `hosted_resume_drafts`
allowance, the `ACCOUNT_AI_DAILY_CEILING_CENTS` account budget (50 cents by
default), and the global provider spend guard. Tailor and Cover Letters show
the option when the server offers it. The user can edit or save the draft
after reviewing it. Personal provider settings follow their existing rules.
