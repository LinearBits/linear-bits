package feedback

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// AdminTableTickets is the canonical schema-qualified table name.
const AdminTableTickets = "crm_ops.tickets"

// AdminQueryer is satisfied by *pgxpool.Pool and pgx.Tx.
type AdminQueryer interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

// ProductFeedbackStats summarizes non-internal, non-test product_feedback tickets.
type ProductFeedbackStats struct {
	OpenCount            int
	WaitingOnUs          int
	Unanswered           int
	OldestUnansweredDays *float64
	MedianFirstRespHours *float64
	New24h               int
	UrgentWaiting        int
}

// QueryProductFeedbackStats computes feedback ops KPIs excluding testProfileIDs.
func QueryProductFeedbackStats(ctx context.Context, q AdminQueryer, testProfileIDs []string) (ProductFeedbackStats, error) {
	var out ProductFeedbackStats
	err := q.QueryRow(ctx, `
with customer_feedback as (
  select f.*
  from crm_ops.tickets f
  where f.ticket_origin = 'product_feedback'
    and not f.is_internal
    and (f.reporter_profile_id is null or not (f.reporter_profile_id::text = any($1::text[])))
),
open_feedback as (
  select created_at, first_response_at, last_reply_role, priority
  from customer_feedback
  where status not in ('resolved', 'declined', 'duplicate')
)
select
  (select count(*) from open_feedback),
  (select count(*) from open_feedback where last_reply_role in ('', 'reporter')),
  (select count(*) from open_feedback where first_response_at is null),
  (select extract(epoch from (now()-min(created_at)))/86400.0
    from open_feedback where first_response_at is null),
  (select percentile_cont(0.5) within group (
    order by extract(epoch from (first_response_at-created_at))/3600.0)
    from customer_feedback where first_response_at is not null
      and created_at > now()-interval '30 days'),
  (select count(*) from customer_feedback where created_at > now()-interval '24 hours'),
  (select count(*) from open_feedback
    where last_reply_role in ('', 'reporter') and priority in ('high','urgent'))`,
		testProfileIDs).Scan(
		&out.OpenCount, &out.WaitingOnUs, &out.Unanswered,
		&out.OldestUnansweredDays, &out.MedianFirstRespHours,
		&out.New24h, &out.UrgentWaiting,
	)
	return out, err
}

// CountProductFeedbackBetween counts non-internal, non-test product_feedback tickets in [start, end).
func CountProductFeedbackBetween(ctx context.Context, q AdminQueryer, start, end time.Time, testProfileIDs []string) (int, error) {
	var n int
	err := q.QueryRow(ctx, `
select count(*) from crm_ops.tickets f
where f.ticket_origin = 'product_feedback'
  and not f.is_internal
  and (f.reporter_profile_id is null or not (f.reporter_profile_id::text = any($3::text[])))
  and f.created_at >= $1 and f.created_at < $2`,
		start, end, testProfileIDs).Scan(&n)
	return n, err
}
