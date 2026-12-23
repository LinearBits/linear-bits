package audit

import (
	"context"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// TableAuditLogs is the canonical schema-qualified audit table name.
const TableAuditLogs = "kernel.audit_logs"

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// LogRow is one row from kernel.audit_logs for admin browsers and user activity.
type LogRow struct {
	ID           int64
	SourceDomain string
	TenantID     *string
	ActorID      *string
	ActorEmail   *string
	ActorRole    *string
	Action       string
	Resource     string
	RecordID     *string
	Summary      *string
	IP           *string
	RequestID    *string
	CreatedAt    time.Time
}

// LogDetail extends LogRow with user agent and before/after JSON snapshots.
type LogDetail struct {
	LogRow
	UserAgent *string
	Before    []byte
	After     []byte
}

// FacetCount is one value/count pair for audit filter facets.
type FacetCount struct {
	Value string
	Count int64
}

// EstimatedRowCount returns pg_class.reltuples, falling back to an exact count
// when the table has never been analyzed (reltuples < 0).
func EstimatedRowCount(ctx context.Context, q AdminQueryer) (int64, error) {
	var n int64
	err := q.QueryRow(ctx, `
select coalesce((select case
  when c.reltuples < 0 then (select count(*) from kernel.audit_logs)
  else c.reltuples::bigint
end from pg_class c where c.oid = 'kernel.audit_logs'::regclass), 0)`).Scan(&n)
	return n, err
}

// ListLogs queries kernel.audit_logs with caller-supplied safe WHERE SQL and args.
func ListLogs(ctx context.Context, q AdminQueryer, whereSQL string, args []any, offset, limit int) ([]LogRow, int, bool, error) {
	var total int
	if err := q.QueryRow(ctx, "select count(*) from kernel.audit_logs where "+whereSQL, args...).Scan(&total); err != nil {
		return nil, 0, true, err
	}
	listArgs := append(append([]any{}, args...), offset, limit)
	query := fmt.Sprintf(`
select seq_id, source_domain, tenant_id::text, actor_profile_id::text,
       coalesce(actor_email, user_email), coalesce(actor_role, role_type),
       coalesce(action, ''), coalesce(resource, entity_type, entity_name, ''),
       coalesce(record_id, entity_id), summary, ip_address, request_id, created_at
from kernel.audit_logs
where %s
order by seq_id desc
offset $%d limit $%d`, whereSQL, len(args)+1, len(args)+2)
	rows, err := q.Query(ctx, query, listArgs...)
	if err != nil {
		return nil, 0, false, err
	}
	defer rows.Close()
	out := make([]LogRow, 0, limit)
	for rows.Next() {
		var a LogRow
		if err := rows.Scan(&a.ID, &a.SourceDomain, &a.TenantID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action,
			&a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt); err != nil {
			return nil, 0, false, err
		}
		out = append(out, a)
	}
	return out, total, false, rows.Err()
}

// LoadLogDetail returns one audit row by seq_id with before/after snapshots.
func LoadLogDetail(ctx context.Context, q AdminQueryer, id int64) (LogDetail, error) {
	var d LogDetail
	err := q.QueryRow(ctx, `
select seq_id, source_domain, tenant_id::text, actor_profile_id::text,
       coalesce(actor_email, user_email), coalesce(actor_role, role_type),
       coalesce(action, ''), coalesce(resource, entity_type, entity_name, ''),
       coalesce(record_id, entity_id), summary, ip_address, request_id, created_at,
       user_agent, before_json, coalesce(after_json, case when changes <> '{}'::jsonb then changes end)
from kernel.audit_logs
where seq_id = $1`, id).Scan(&d.ID, &d.SourceDomain, &d.TenantID, &d.ActorID, &d.ActorEmail, &d.ActorRole, &d.Action,
		&d.Resource, &d.RecordID, &d.Summary, &d.IP, &d.RequestID, &d.CreatedAt,
		&d.UserAgent, &d.Before, &d.After)
	return d, err
}

// LoadFacets returns 365-day action, resource, and source counts matching visibilitySQL.
func LoadFacets(ctx context.Context, q AdminQueryer, visibilitySQL string) (actions, resources, sources []FacetCount, err error) {
	actions, resources, sources = []FacetCount{}, []FacetCount{}, []FacetCount{}
	query := fmt.Sprintf(`
select 'action' as kind, coalesce(action, '') as value, count(*) as n
from kernel.audit_logs
where created_at >= now() - interval '365 days' and coalesce(action, '') <> '' and (%s)
group by 2
union all
select 'resource', coalesce(resource, entity_type, entity_name, ''), count(*)
from kernel.audit_logs
where created_at >= now() - interval '365 days' and coalesce(resource, entity_type, entity_name, '') <> '' and (%s)
group by 2
union all
select 'source', source_domain, count(*)
from kernel.audit_logs
where created_at >= now() - interval '365 days' and (%s)
group by 2
order by 1, 3 desc, 2`, visibilitySQL, visibilitySQL, visibilitySQL)
	rows, err := q.Query(ctx, query)
	if err != nil {
		return nil, nil, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var kind string
		var f FacetCount
		if err := rows.Scan(&kind, &f.Value, &f.Count); err != nil {
			return nil, nil, nil, err
		}
		switch kind {
		case "action":
			actions = append(actions, f)
		case "source":
			sources = append(sources, f)
		default:
			resources = append(resources, f)
		}
	}
	return actions, resources, sources, rows.Err()
}

// ListUserActivity returns up to 30 recent audit rows for a profile.
func ListUserActivity(ctx context.Context, q AdminQueryer, profileID string, ownerView bool, excludedActions []string) ([]LogRow, error) {
	const head = `
select seq_id, actor_profile_id::text, actor_email, actor_role, action, coalesce(resource, entity_name, ''), coalesce(record_id, entity_id), summary, ip_address, request_id, created_at
from kernel.audit_logs
`
	const tail = `
order by seq_id desc
limit 30`
	var rows pgx.Rows
	var err error
	if ownerView {
		rows, err = q.Query(ctx, head+`where actor_profile_id = $1::uuid or record_id = $2`+tail, profileID, profileID)
	} else {
		rows, err = q.Query(ctx, head+`where record_id = $1 and resource = 'profiles' and action <> all($2::text[])`+tail, profileID, excludedActions)
	}
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []LogRow{}
	for rows.Next() {
		var a LogRow
		if err := rows.Scan(&a.ID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action, &a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

// PriorXPAdjustment finds an earlier xp_adjust audit row with the same operation_ref.
func PriorXPAdjustment(ctx context.Context, q AdminQueryer, recordID, ref string) (delta, xp int, found bool, err error) {
	if ref == "" {
		return 0, 0, false, nil
	}
	err = q.QueryRow(ctx, `
select (after_json->>'delta')::int, (after_json->>'xp')::int
from kernel.audit_logs
where resource = 'profiles' and record_id = $1 and action = 'xp_adjust'
  and after_json->>'operation_ref' = $2
order by created_at
limit 1`, recordID, ref).Scan(&delta, &xp)
	if database.IsNoRows(err) {
		return 0, 0, false, nil
	}
	if err != nil {
		return 0, 0, false, err
	}
	return delta, xp, true, nil
}

// CompInviteExpiresAtByOpRef returns the recorded expires_at for an idempotent comp resend.
func CompInviteExpiresAtByOpRef(ctx context.Context, q AdminQueryer, recordID, opRef string) (string, bool, error) {
	if opRef == "" {
		return "", false, nil
	}
	var expiresAt string
	err := q.QueryRow(ctx, `
select coalesce(after_json->>'expires_at', '') from kernel.audit_logs
where resource = 'comp_invitations' and record_id = $1 and after_json->>'operation_ref' = $2
limit 1`, recordID, opRef).Scan(&expiresAt)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return expiresAt, true, nil
}

// WasCommentLastRemovedByModeration reports whether the latest moderation action on
// an orbit comment is deleteAction at or after deletedAt.
func WasCommentLastRemovedByModeration(ctx context.Context, q AdminQueryer, commentID, deleteAction, restoreAction string, deletedAt time.Time) (bool, error) {
	var moderated bool
	err := q.QueryRow(ctx, `
select coalesce((
  select action = $2 and created_at >= $4
  from kernel.audit_logs
  where resource = 'orbit_comments' and record_id = $1 and action in ($2, $3)
  order by seq_id desc
  limit 1
), false)`, commentID, deleteAction, restoreAction, deletedAt).Scan(&moderated)
	return moderated, err
}
