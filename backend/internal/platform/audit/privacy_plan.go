package audit

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/privacy"
	"github.com/jackc/pgx/v5/pgconn"
)

// Execer is the slice of pgxpool.Pool / pgx.Tx needed to write a closure audit row.
type Execer interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}

const closureAuditInsertSQL = `
insert into kernel.audit_logs
  (tenant_id, source_domain, actor_profile_id, actor_id, actor_email, user_email, actor_role, role_type,
   action, resource, record_id, entity_id, summary, ip_address, user_agent)
values (kernel.system_tenant_id(), 'pad_admin', $1::uuid, $1::text, null, null, 'self', 'self',
   'anonymize', 'profiles', $2, $2, $3, null, null)`

// RecordClosureAudit writes the self-service erasure event into kernel.audit_logs
// without persisting direct identifiers (actor_email, user_email, ip_address, user_agent).
func RecordClosureAudit(ctx context.Context, exec Execer, uid any, profileID, summary string) error {
	_, err := exec.Exec(ctx, closureAuditInsertSQL, uid, profileID, summary)
	return err
}

// PrivacyPlan is what account erasure does with the audit trail owned by
// platform/audit. internal/app/privacyplan registers it in the account-data plan.
func PrivacyPlan() privacy.Plan {
	return privacy.Plan{
		Owner: "platform/audit",
		ErasureRules: []privacy.ErasureRule{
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
		},
	}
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
