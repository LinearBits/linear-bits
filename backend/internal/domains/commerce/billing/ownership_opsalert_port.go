package billing

import (
	"context"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// StuckWebhookRow is one Stripe webhook event stuck in processing or failed
// state past the backlog window and not dismissed by an operator.
type StuckWebhookRow struct {
	ID     string
	Type   string
	Status string
}

// ListStuckWebhooks returns the newest stuck Stripe webhook events (up to limit)
// and the total matching count.
func ListStuckWebhooks(
	ctx context.Context,
	q database.DBTX,
	olderThan time.Duration,
	limit int,
) (int, []StuckWebhookRow, error) {
	if q == nil {
		return 0, nil, nil
	}
	window := fmt.Sprintf("%d seconds", int(olderThan.Seconds()))
	rows, err := q.Query(ctx, `
select event_id, event_type, status, count(*) over ()
from billing.stripe_webhook_events
where status in ('processing', 'failed')
  and processed_at < now() - $1::interval
  and dismissed_at is null
order by processed_at desc
limit $2`, window, limit)
	if err != nil {
		return 0, nil, err
	}
	defer rows.Close()
	var (
		total  int
		events []StuckWebhookRow
	)
	for rows.Next() {
		var e StuckWebhookRow
		if err := rows.Scan(&e.ID, &e.Type, &e.Status, &total); err != nil {
			return 0, nil, err
		}
		events = append(events, e)
	}
	return total, events, rows.Err()
}
