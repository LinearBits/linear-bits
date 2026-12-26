package notificationemail

import (
	"context"
	"time"
)

// CampaignDeliveryCounts holds recipient and delivered totals for one campaign dedupe key.
type CampaignDeliveryCounts struct {
	Recipients int
	Delivered  int
}

// EventDeliveryMetrics holds delivered, dead-lettered, and suppressed counts for one event.
type EventDeliveryMetrics struct {
	Delivered  int
	Failed     int
	Suppressed int
}

// ProductUpdateCampaignStats returns total queued and delivered counts per
// dedupe key for product_updates outbox rows.
func ProductUpdateCampaignStats(
	ctx context.Context,
	q DBTX,
	dedupeKeys []string,
) (map[string]CampaignDeliveryCounts, error) {
	out := make(map[string]CampaignDeliveryCounts, len(dedupeKeys))
	if len(dedupeKeys) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select o.dedupe_key,
       count(*)::int,
       count(*) filter (where o.delivered_at is not null)::int
from platform.notification_email_outbox o
where o.event = 'product_updates'
  and o.dedupe_key = any($1::text[])
group by o.dedupe_key`, dedupeKeys)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var key string
		var counts CampaignDeliveryCounts
		if err := rows.Scan(&key, &counts.Recipients, &counts.Delivered); err != nil {
			return nil, err
		}
		out[key] = counts
	}
	return out, rows.Err()
}

// DeliveryMetricsByEvent returns delivered, dead-lettered, and suppressed counts
// within [from, to) grouped by event name.
func DeliveryMetricsByEvent(
	ctx context.Context,
	q DBTX,
	events []string,
	from, to time.Time,
) (map[string]EventDeliveryMetrics, error) {
	out := make(map[string]EventDeliveryMetrics, len(events))
	if len(events) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select o.event,
       count(*) filter (where o.delivered_at >= $2 and o.delivered_at < $3)::int,
       count(*) filter (where o.dead_lettered_at >= $2 and o.dead_lettered_at < $3)::int,
       count(*) filter (where o.suppressed_at >= $2 and o.suppressed_at < $3)::int
from platform.notification_email_outbox o
where o.event = any($1::text[])
  and ((o.delivered_at >= $2 and o.delivered_at < $3)
    or (o.dead_lettered_at >= $2 and o.dead_lettered_at < $3)
    or (o.suppressed_at >= $2 and o.suppressed_at < $3))
group by o.event`, events, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var event string
		var m EventDeliveryMetrics
		if err := rows.Scan(&event, &m.Delivered, &m.Failed, &m.Suppressed); err != nil {
			return nil, err
		}
		out[event] = m
	}
	return out, rows.Err()
}
