package sqlcgen

import (
	"strings"
	"testing"
)

func TestUpsertActivityDayCannotUpdateAnotherOwnersEvent(t *testing.T) {
	for _, required := range []string{
		"learn.study_events.profile_id = excluded.profile_id",
		"learn.study_events.kind = 'activity_day'",
		"learn.study_events.payload->>'date' = excluded.payload->>'date'",
	} {
		if !strings.Contains(upsertActivityDay, required) {
			t.Fatalf("activity-day conflict update is missing %q", required)
		}
	}
}
