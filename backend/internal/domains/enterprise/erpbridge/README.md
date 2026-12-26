# ERP bridge

`backend/internal/domains/enterprise/erpbridge` exposes `/api/erp/*` and runs the cross-module flows
between Pad and the embedded ERP over the exported `erpcontract` methods. Learn, Jobs and the ERP
share one database but each owns its tables; see
[the architecture](../../../../../docs/ARCHITECTURE.md#product-surfaces-srcsurfaces) and
[table ownership](../../../../db/ownership.yaml).

## Cross-module flows

- **Learning at work.** A training course imported from Linear Learn has `course_code =
  LEARN:<courseId>`. The Training hub's "Import from Linear Learn" posts course ids to
  `POST /api/erp/training/learn-courses`; the server reads the courses from Pad's catalog and
  `ImportLearnCourses` creates them as the member's own workspace account, which must hold
  `training_courses:create`. `SyncLearnCourseProgress` then starts or completes, through the
  training lifecycle, only the enrollments an employer already assigned to an employee linked to
  the learner (`erp.workspace_members.user_id` via `workspace_members.employee_id` or `employees.user_id`, in any
  workspace); it never creates one, so employers see only learning they assigned. Learn progress
  reaches it three ways: `course.completed` and `lesson.completed` subscribers (best effort, the
  in-process bus drops when full), a catch-up worker (`erp-learn-progress-sync`, every five
  minutes) that reads `course_enrollments` changed past a watermark for linked members, and an
  hourly pass over every open LEARN assignment, which catches training assigned after the member
  had already finished. Progress made before the enrollment counts from the enrollment day; an
  enrollment that starts in the future waits. The Training hub and the employee's My training list
  these enrollments with their Learn state and a "Continue in Linear Learn" link
  (`/learn/map/<courseId>`).
- **Platform revenue.** The `erp-platform-revenue-poster` worker books Pad billing's purchases and
  refunds in the LinearBits Platform company of the LINEARBITS tenant through finance's services
  (see [Billing engine](../../../../../docs/BILLING-ENGINE.md#erp-revenue-postings)); billing stays the source of
  truth and its webhook path is untouched.

## Sign-in rules

A workspace can limit how, and how long ago, its people signed in to LinearBits. The session keeps the method, `PadSessionResolver` passes it on with the time, and the ERP checks both on its own requests. A route here that reads or changes a workspace for a member passes `h.withSignIn(ctx)` to the runtime, which then checks the same rules. The MCP connector has no session, so its search leaves out workspaces with a rule.

## Deleted workspaces

`GET /api/erp/workspaces` also lists the workspaces the member owned and deleted, while they can
still be restored, and `POST /api/erp/workspaces/restore` brings one back. Both go through the
runtime's optional `erpcontract.WorkspaceRecoveryPort`. A support agent signed in as the owner sees
neither. What happens after that date is in the ERP's
[configuration guide](../../../../../../linear-erp/docs/CONFIGURATION.md#erasing-deleted-workspaces).

## Hiring

**Hiring.** A Jobs employer organization links to one ERP company (`linear_job.employer_erp_links`,
`GET/PUT/DELETE /api/jobs/employer/{orgId}/erp-link`, the Employer Settings card). Only an
organization owner or admin who administers that company in the ERP (owner, tenant admin, admin or
company admin there, by verified email) may link it, and only to a workspace running Applicant
Tracking. Linked postings and applicants are mirrored into ERP recruitment as `JobPosting` and
`JobApplication` rows keyed by `external_source = 'linear_jobs'` and the Jobs ID (unique per
workspace), each application linking back to the applicant (`resume_url`). Stages map new → applied,
screening, interview, offer → offer, rejected and withdrawn → rejected; Jobs' hired stays at offer,
because only the ERP's `hireApplicant` creates the employee. That hire comes back: it reaches Pad as
`ERPDomainEvent` (`entity.status_changed`) and the applicant moves to hired, recorded with no team
member as actor. A hired ERP application is never changed by a later mirror.

Every mirror write is an idempotent upsert, so the three paths can overlap or repeat: right after a
Jobs request commits (apply, stage change, scheduled interview; failures are logged and never fail
the request), on the ERP's hire event, and in the `jobs-erp-sync` worker. Pad's event bus is
in-memory and drops when full, so the worker is what makes a lost write or event harmless: every ten
minutes, one replica at a time (advisory lock), it replays each link's postings and applicants
changed since the link's `last_synced_at` watermark (minus five minutes), asks the ERP which of the
organization's open applicants it has hired, and advances the watermark only after a clean pass.
**Sync now** (`POST …/erp-link/sync`) replays the organization's most recent 500 applicants at once.
Unlinking stops the mirror and leaves what was mirrored in the ERP.
