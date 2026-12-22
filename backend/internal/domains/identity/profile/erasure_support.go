package profile

import "github.com/LinearBits/linear-bits/internal/platform/privacy"

var erasureSupportRules = []privacy.ErasureRule{
	{
		Table: "crm_ops.tickets", Column: "reporter_profile_id", Action: privacy.ErasureScrub,
		SQL:    feedbackScreenshotDeleteSQL,
		Reason: "The report stays because the bug it describes is still real and the\n\t\t\tthread may be mid-conversation. The attached screenshot is a picture\n\t\t\tof somebody's own screen and does not.",
	},
	{
		Table: "crm_ops.tickets", Column: "reporter_profile_id", Action: privacy.ErasureScrub,
		SQL:    feedbackContactScrubSQL,
		Reason: "contact_email is the address they typed, and allow_contact would let an\n\t\t\toperator reply into an erased account. client_ip and user_agent were\n\t\t\tcaptured with the report and are personal data.",
	},
	{Table: "crm_ops.tickets", Column: "assignee_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's report."},
	{Table: "crm_ops.tickets", Column: "resolved_by_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's report."},
	{
		Table: "crm_ops.ticket_comments", Column: "author_profile_id", Action: privacy.ErasureScrub,
		SQL: `update crm_ops.ticket_comments
   set author_profile_id = null, author_name = ''
 where author_profile_id = $1`,
		Reason: "The reply is part of a thread another person is reading, so it stays. The " +
			"link goes, and so does author_name: it is the display name they wrote " +
			"under, often a real name. A blank name already renders as Reporter or " +
			"Support in the thread.",
	},
	{
		Table: "kernel.audit_logs", Column: "actor_profile_id", Action: privacy.ErasureScrub,
		SQL: `update kernel.audit_logs` + auditActorScrubSQL,
		Reason: "The audit trail is retained under Art. 17(3)(b) and (e) — it is how " +
			"privileged actions stay accountable, including the erasure itself. " +
			"actor_profile_id is kept so the trail stays joinable, and it now " +
			"points at an anonymised row; actor_email, user_email, user_name, " +
			"ip_address, and user_agent are personal identifiers and are cleared.",
	},
	{
		Table: "kernel.audit_logs_archive", Column: "actor_profile_id", Action: privacy.ErasureScrub,
		SQL:    `update kernel.audit_logs_archive` + auditActorScrubSQL,
		Reason: "The older part of the same trail, kept and cleared the same way.",
	},
	{
		Table: "kernel.audit_logs", Column: "before_json", Action: privacy.ErasureScrub,
		SQL: `update kernel.audit_logs` + orbitCommentAuditScrubSQL,
		Reason: "A community moderation row copies the comment it acted on, the author's " +
			"address, display name and words included, into before_json and " +
			"after_json.comment. The row stays for the same reasons as the rest of " +
			"the trail and profileId keeps it joinable; the copied author fields go.",
	},
	{
		Table: "kernel.audit_logs_archive", Column: "before_json", Action: privacy.ErasureScrub,
		SQL:    `update kernel.audit_logs_archive` + orbitCommentAuditScrubSQL,
		Reason: "Moderation rows moved to the archive carry the same copy.",
	},
	{Table: "public.feature_flag_overrides", Column: "updated_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on a platform-wide setting."},
	{Table: "public.analytics_integration_configs", Column: "updated_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on platform-wide analytics configuration."},
	{Table: "public.client_error_triage", Column: "updated_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on a crash-group triage note."},
	{Table: "public.ops_alert_events", Column: "acknowledged_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on an acknowledged platform alert."},
	{Table: "billing.stripe_webhook_events", Column: "dismissed_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on a dismissed failed Stripe webhook."},
	{Table: "public.admin_platform_report_settings", Column: "updated_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on platform-wide report delivery settings."},
	{Table: "public.admin_platform_report_runs", Column: "requested_by", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on a durable aggregate report delivery audit."},
	{Table: "public.admin_product_update_campaigns", Column: "created_by", Action: privacy.ErasureScrub,
		Reason: "The product announcement remains, but its operator attribution is removed."},
	{Table: "public.admin_product_update_campaigns", Column: "cursor_profile_id", Action: privacy.ErasureScrub,
		Reason: "The campaign delivery cursor may point to this person; clearing it also preserves campaign progress."},
	{Table: "public.profiles", Column: "suspended_by_profile_id", Action: privacy.ErasureScrub,
		Reason: "Operator attribution on somebody else's account suspension; the suspension itself stays."},
}

// The audit log is append-only: its trigger (public.audit_logs_append_only)
// lets the server clear exactly the columns and comment fields below and
// refuses any other change, so a column added here needs one there too.
const auditActorScrubSQL = `
   set actor_email = null, user_email = null, user_name = null, ip_address = null, user_agent = null
 where actor_profile_id = $1
   and (actor_email is not null or user_email is not null or user_name is not null
        or ip_address is not null or user_agent is not null)`

// orbitCommentAuditScrubSQL removes the copy of an erased author's comment
// from community moderation rows (admin/community.go writes the comment as
// before_json and as after_json.comment). The rows name their author only by
// the profileId inside that JSON, so the match does not depend on the
// orbit_comments link the orbit plan has already cleared.
const orbitCommentAuditScrubSQL = `
   set before_json = case when jsonb_typeof(before_json) = 'object'
                          then before_json - '{authorEmail,authorName,body}'::text[]
                          else before_json end,
       after_json = case when jsonb_typeof(after_json -> 'comment') = 'object'
                         then jsonb_set(after_json, '{comment}',
                                        (after_json -> 'comment') - '{authorEmail,authorName,body}'::text[])
                         else after_json end
 where resource = 'orbit_comments'
   and (before_json ->> 'profileId' = $1::uuid::text
        or after_json #>> '{comment,profileId}' = $1::uuid::text)
   and (before_json ?| '{authorEmail,authorName,body}'::text[]
        or after_json -> 'comment' ?| '{authorEmail,authorName,body}'::text[])`
