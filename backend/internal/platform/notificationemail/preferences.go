package notificationemail

import "context"

// The learning events ride the candidate-workspace outbox and worker, but
// their opt-in lives with internal/domains/learning/reminders, which answers
// for them as a PreferenceSource.
const (
	// EventReviewDigest is the outbox event for learning review reminders.
	EventReviewDigest    = "review_digest"
	EventProgressSummary = "progress_summary"
	EventProductUpdates  = "product_updates"
)

// The tokenized unsubscribe routes a learning email's List-Unsubscribe header
// must target: review digests use the first, progress summaries and product
// updates the second.
const (
	ReviewDigestUnsubscribePath = "/api/learning-reminders/unsubscribe"
	EngagementUnsubscribePath   = "/api/learning-email/unsubscribe"
)

// PreferenceSource answers for the events a domain keeps its own opt-in for.
// ok=false leaves the event to platform.notification_preferences.
type PreferenceSource interface {
	Preference(ctx context.Context, db DBTX, profileID, event string) (p Preference, ok bool, err error)
}

// resolveDeliveryPreference is the single place both the producer and the
// worker's delivery-time recheck ask "may we mail this person about this?".
func resolveDeliveryPreference(ctx context.Context, db DBTX, params Params, prefs PreferenceSource) (Preference, error) {
	if prefs != nil {
		if preference, ok, err := prefs.Preference(ctx, db, params.ProfileID, params.Event); ok || err != nil {
			return preference, err
		}
	}
	preferences, err := listEmailPreferences(ctx, db, params)
	if err != nil {
		return Preference{}, err
	}
	return selectEmailPreference(params.Workspace, params.Event, preferences), nil
}
