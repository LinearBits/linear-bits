package reminders

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/notificationemail"
)

type EngagementEmailHandler struct {
	pool              *pgxpool.Pool
	auth              Authenticator
	progressAvailable bool
}

func NewEngagementEmailHandler(pool *pgxpool.Pool, auth Authenticator, progressAvailable bool) *EngagementEmailHandler {
	return &EngagementEmailHandler{pool: pool, auth: auth, progressAvailable: progressAvailable}
}

func (h *EngagementEmailHandler) hasStore() bool {
	return h != nil && h.pool != nil
}

func (h *EngagementEmailHandler) get(ctx context.Context, profileID string) (engagementEmailPreferences, error) {
	// No row: the zone stays empty so the client fills in (and saves) the
	// browser's own. Answering "UTC" here put a learner who opted in from that
	// form on UTC, and the Monday summary landed at the wrong local hour.
	out := engagementEmailPreferences{ProgressAvailable: h.progressAvailable}
	err := h.pool.QueryRow(ctx, `
select product_updates, progress_summary, btrim(timezone)
from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID).Scan(
		&out.ProductUpdates, &out.ProgressSummary, &out.Timezone,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return out, nil
	}
	return out, err
}

func (h *EngagementEmailHandler) save(
	ctx context.Context,
	profileID string,
	productUpdates, progressSummary bool,
	timezone, token string,
) (engagementEmailPreferences, error) {
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		return engagementEmailPreferences{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	_, err = tx.Exec(ctx, `
insert into learn.learning_engagement_email_preferences
  (profile_id, product_updates, progress_summary, timezone, unsubscribe_token)
values ($1::uuid,false,false,'UTC',$2)
on conflict (profile_id) do nothing`, profileID, token)
	if err != nil {
		return engagementEmailPreferences{}, err
	}
	var beforeUpdates, beforeProgress bool
	err = tx.QueryRow(ctx, `
select product_updates, progress_summary from learn.learning_engagement_email_preferences
where profile_id=$1::uuid for update`, profileID).Scan(&beforeUpdates, &beforeProgress)
	if err != nil {
		return engagementEmailPreferences{}, err
	}
	_, err = tx.Exec(ctx, `
update learn.learning_engagement_email_preferences
set product_updates=$2, progress_summary=$3, timezone=coalesce(nullif($4, ''), timezone), updated_at=now()
where profile_id=$1::uuid`, profileID, productUpdates, progressSummary, timezone)
	if err != nil {
		return engagementEmailPreferences{}, err
	}
	for _, change := range []struct {
		category string
		before   bool
		after    bool
	}{
		{"product_updates", beforeUpdates, productUpdates},
		{"progress_summary", beforeProgress, progressSummary},
	} {
		if change.before == change.after {
			continue
		}
		if _, err = tx.Exec(ctx, `
insert into learn.learning_email_preference_changes (profile_id,category,opted_in,source)
values ($1::uuid,$2,$3,'profile')`, profileID, change.category, change.after); err != nil {
			return engagementEmailPreferences{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return engagementEmailPreferences{}, err
	}
	return h.get(ctx, profileID)
}

func (h *EngagementEmailHandler) optOutByToken(ctx context.Context, token string) (bool, error) {
	if !h.hasStore() {
		return false, fmt.Errorf("email preferences unavailable")
	}
	tx, err := h.pool.Begin(ctx)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	var profileID string
	var updates, progress bool
	err = tx.QueryRow(ctx, `
select profile_id::text, product_updates, progress_summary
from learn.learning_engagement_email_preferences
where unsubscribe_token=$1 for update`, token).Scan(&profileID, &updates, &progress)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if !updates && !progress {
		return false, nil
	}
	_, err = tx.Exec(ctx, `
update learn.learning_engagement_email_preferences
set product_updates=false, progress_summary=false, updated_at=now()
where profile_id=$1::uuid`, profileID)
	if err != nil {
		return false, err
	}
	for _, change := range []struct {
		category string
		wasOn    bool
	}{
		{"product_updates", updates},
		{"progress_summary", progress},
	} {
		if !change.wasOn {
			continue
		}
		if _, err = tx.Exec(ctx, `
insert into learn.learning_email_preference_changes (profile_id,category,opted_in,source)
values ($1::uuid,$2,false,'unsubscribe')`, profileID, change.category); err != nil {
			return false, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return false, err
	}
	return true, nil
}

func learningEngagementPreference(ctx context.Context, db notificationemail.DBTX, profileID, event string) (notificationemail.Preference, error) {
	preference := notificationemail.Preference{Event: event, Cadence: "off", Timezone: "UTC"}
	var updates, progress bool
	err := db.QueryRow(ctx, `
select product_updates, progress_summary, timezone
from learn.learning_engagement_email_preferences where profile_id=$1::uuid`, profileID).Scan(
		&updates, &progress, &preference.Timezone,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return preference, nil
	}
	if err != nil {
		return preference, err
	}
	preference.Enabled = (event == notificationemail.EventProductUpdates && updates) || (event == notificationemail.EventProgressSummary && progress)
	if preference.Enabled {
		preference.Cadence = "immediate"
	}
	return preference, nil
}
