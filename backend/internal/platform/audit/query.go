package audit

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// ActivityQuery is satisfied by *pgxpool.Pool and pgx.Tx.
type ActivityQuery interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

// ActivityRow is one row from platform.audit_logs without joining identity.users.
type ActivityRow struct {
	CreatedAt      time.Time
	Action         string
	ActorProfileID string
	ActorEmail     string
	Summary        string
	BeforeJSON     []byte
	AfterJSON      []byte
}

// ListRecordActivity returns oldest-first audit rows for (resource, recordID).
func ListRecordActivity(
	ctx context.Context,
	q ActivityQuery,
	resource, recordID string,
	limit int,
) ([]ActivityRow, error) {
	if q == nil {
		return nil, nil
	}
	if limit <= 0 {
		limit = 500
	}
	rows, err := q.Query(ctx, `
select a.created_at, a.action, coalesce(a.actor_profile_id::text, ''), coalesce(a.actor_email, ''),
       coalesce(a.summary, ''), a.before_json, a.after_json
from platform.audit_logs a
where a.resource = $1 and a.record_id = $2
order by a.created_at
limit $3`, resource, recordID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ActivityRow, 0)
	for rows.Next() {
		var r ActivityRow
		if err := rows.Scan(&r.CreatedAt, &r.Action, &r.ActorProfileID, &r.ActorEmail, &r.Summary, &r.BeforeJSON, &r.AfterJSON); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
