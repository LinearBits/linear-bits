package reminders

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ProductUpdatePreference holds one opted-in learner's preference row for campaign fanout.
type ProductUpdatePreference struct {
	ProfileID        string
	UnsubscribeToken string
	Timezone         string
}

// EmailPreferenceTransitionRow holds per-profile, per-category transition counts.
type EmailPreferenceTransitionRow struct {
	ProfileID    string
	Category     string
	OptIns       int
	OptOuts      int
	Unsubscribes int
}

// ListProductUpdatePreferences returns up to limit profiles opted into product
// updates ordered by profile_id after cursor.
func ListProductUpdatePreferences(
	ctx context.Context,
	q database.DBTX,
	cursor *string,
	limit int,
) ([]ProductUpdatePreference, error) {
	rows, err := q.Query(ctx, `
select pref.profile_id::text, pref.unsubscribe_token, coalesce(nullif(btrim(pref.timezone), ''), 'UTC')
from public.learning_engagement_email_preferences pref
where pref.product_updates
  and ($1::uuid is null or pref.profile_id > $1::uuid)
order by pref.profile_id
limit $2`, cursor, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]ProductUpdatePreference, 0, limit)
	for rows.Next() {
		var r ProductUpdatePreference
		if err := rows.Scan(&r.ProfileID, &r.UnsubscribeToken, &r.Timezone); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}

// CountEngagementEmailSubscribers counts opted-in subscribers across the given
// eligibleProfileIDs for product_updates, progress_summary, and review_digest.
func CountEngagementEmailSubscribers(
	ctx context.Context,
	q database.DBTX,
	eligibleProfileIDs []string,
) (productUpdates, progressSummary, reviewDigest int, err error) {
	if len(eligibleProfileIDs) == 0 {
		return 0, 0, 0, nil
	}
	err = q.QueryRow(ctx, `
select
  (select count(*)::int from public.learning_engagement_email_preferences pref where pref.profile_id = any($1::uuid[]) and pref.product_updates),
  (select count(*)::int from public.learning_engagement_email_preferences pref where pref.profile_id = any($1::uuid[]) and pref.progress_summary),
  (select count(*)::int from public.learning_reminder_preferences pref where pref.profile_id = any($1::uuid[]) and pref.opted_in)`,
		eligibleProfileIDs).Scan(&productUpdates, &progressSummary, &reviewDigest)
	return productUpdates, progressSummary, reviewDigest, err
}

// ListEmailPreferenceTransitions aggregates preference change rows in [from, to)
// grouped by profile_id and category.
func ListEmailPreferenceTransitions(
	ctx context.Context,
	q database.DBTX,
	from, to time.Time,
) ([]EmailPreferenceTransitionRow, error) {
	rows, err := q.Query(ctx, `
select c.profile_id::text,
       c.category,
       count(*) filter (where c.opted_in)::int,
       count(*) filter (where not c.opted_in)::int,
       count(*) filter (where not c.opted_in and c.source = 'unsubscribe')::int
from public.learning_email_preference_changes c
where c.created_at >= $1 and c.created_at < $2
group by c.profile_id, c.category`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []EmailPreferenceTransitionRow{}
	for rows.Next() {
		var r EmailPreferenceTransitionRow
		if err := rows.Scan(&r.ProfileID, &r.Category, &r.OptIns, &r.OptOuts, &r.Unsubscribes); err != nil {
			return nil, err
		}
		out = append(out, r)
	}
	return out, rows.Err()
}
