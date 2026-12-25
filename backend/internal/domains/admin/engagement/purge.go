package engagement

import (
	"context"
	"errors"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// PurgeProductEngagementEvents removes up to limit engagement event rows older
// than cutoff.
func PurgeProductEngagementEvents(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purgeRows(ctx, db, `
delete from public.product_engagement_events
where ctid in (
  select ctid from public.product_engagement_events
  where created_at < $1
  limit $2
)`, cutoff, limit)
}

// PurgeFeedbackDigestDeliveries removes up to limit finished feedback digest
// deliveries created before cutoff. crm_ops.admin_feedback_digest_deliveries is
// tenant-RLS-protected, so this purge runs on the RLS bypass pool.
func PurgeFeedbackDigestDeliveries(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purgeRowsBypass(ctx, db, `
delete from crm_ops.admin_feedback_digest_deliveries
where ctid in (
  select ctid from crm_ops.admin_feedback_digest_deliveries
  where status in ('sent','failed','suppressed') and created_at < $1
  limit $2
)`, cutoff, limit)
}

// PurgeProductUpdateCampaigns removes up to limit prepared or failed product
// update campaigns created before cutoff.
func PurgeProductUpdateCampaigns(ctx context.Context, db *database.DB, cutoff time.Time, limit int) (int64, error) {
	return purgeRows(ctx, db, `
delete from public.admin_product_update_campaigns
where ctid in (
  select ctid from public.admin_product_update_campaigns
  where status in ('prepared','failed') and created_at < $1
  limit $2
)`, cutoff, limit)
}

func purgeRows(ctx context.Context, db *database.DB, sql string, cutoff time.Time, limit int) (int64, error) {
	pool := db.Pool()
	if pool == nil {
		return 0, errors.New("database pool unavailable")
	}
	tag, err := pool.Exec(ctx, sql, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

func purgeRowsBypass(ctx context.Context, db *database.DB, sql string, cutoff time.Time, limit int) (int64, error) {
	pool, err := db.BypassPool(ctx)
	if err != nil {
		return 0, err
	}
	tag, err := pool.Exec(ctx, sql, cutoff, limit)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}
