package admin

import (
	"context"
	"fmt"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

func (h *Handler) listAuditLogs(
	ctx context.Context,
	whereSQL string,
	args []any,
	start, limit int,
) ([]auditRow, int, error) {
	var total int
	out := make([]auditRow, 0, limit)
	err := database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		if err := tx.QueryRow(ctx,
			"select count(*) from kernel.audit_logs where "+whereSQL, args...,
		).Scan(&total); err != nil {
			return fmt.Errorf("count: %w", err)
		}

		listArgs := append(append([]any{}, args...), start, limit)
		q := fmt.Sprintf(`
select seq_id, source_domain, tenant_id::text, actor_profile_id::text,
       coalesce(actor_email, user_email), coalesce(actor_role, role_type),
       coalesce(action, ''), coalesce(resource, entity_type, entity_name, ''),
       coalesce(record_id, entity_id), summary, ip_address, request_id, created_at
from kernel.audit_logs
where %s
order by seq_id desc
offset $%d limit $%d`, whereSQL, len(args)+1, len(args)+2)

		rows, err := tx.Query(ctx, q, listArgs...)
		if err != nil {
			return fmt.Errorf("list: %w", err)
		}
		defer rows.Close()
		for rows.Next() {
			var a auditRow
			if err := rows.Scan(&a.ID, &a.SourceDomain, &a.TenantID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action,
				&a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt); err != nil {
				return fmt.Errorf("scan: %w", err)
			}
			out = append(out, a)
		}
		// Without this, a stream cut short by a reset connection or statement_timeout
		// is indistinguishable from a clean end, and the audit log renders short with
		// a 200 — the one table where a silently missing row is the actual problem.
		return rows.Err()
	})
	return out, total, err
}

func (h *Handler) loadAuditDetail(ctx context.Context, id int64) (auditDetail, error) {
	var a auditDetail
	var before, after []byte
	err := database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		return tx.QueryRow(ctx, `
select seq_id, source_domain, tenant_id::text, actor_profile_id::text,
       coalesce(actor_email, user_email), coalesce(actor_role, role_type),
       coalesce(action, ''), coalesce(resource, entity_type, entity_name, ''),
       coalesce(record_id, entity_id), summary, ip_address, request_id, created_at,
       user_agent, before_json, coalesce(after_json, case when changes <> '{}'::jsonb then changes end)
from kernel.audit_logs
where seq_id = $1`, id).Scan(&a.ID, &a.SourceDomain, &a.TenantID, &a.ActorID, &a.ActorEmail, &a.ActorRole, &a.Action,
			&a.Resource, &a.RecordID, &a.Summary, &a.IP, &a.RequestID, &a.CreatedAt,
			&a.UserAgent, &before, &after)
	})
	if err != nil {
		return a, err
	}
	if len(before) > 0 {
		a.Before = before
	}
	if len(after) > 0 {
		a.After = after
	}
	return a, nil
}

func (h *Handler) loadAuditFacets(ctx context.Context, visibility string) (actions, resources, sources []auditFacet, err error) {
	actions, resources, sources = []auditFacet{}, []auditFacet{}, []auditFacet{}
	err = database.WithBypassRLSTx(ctx, h.db, func(tx pgx.Tx) error {
		q := fmt.Sprintf(`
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
order by 1, 3 desc, 2`, visibility, visibility, visibility)
		rows, err := tx.Query(ctx, q)
		if err != nil {
			return err
		}
		defer rows.Close()
		for rows.Next() {
			var kind string
			var f auditFacet
			if err := rows.Scan(&kind, &f.Value, &f.Count); err != nil {
				return err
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
		return rows.Err()
	})
	return actions, resources, sources, err
}
