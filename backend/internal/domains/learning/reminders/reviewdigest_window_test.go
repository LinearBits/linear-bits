package reminders

import (
	"testing"
	"time"
)

func TestReviewDigestWindowAtLocalBoundaries(t *testing.T) {
	cfg := reviewDigestConfig{DeliveryHour: 9, WindowHours: 3}
	locations := map[string]*time.Location{}
	for _, tc := range []struct {
		stamp, zone, cadence, day, skip string
	}{
		{"2026-03-08T13:00:00Z", "America/New_York", "daily", "2026-03-08", ""},
		{"2026-11-01T14:00:00Z", "America/New_York", "daily", "2026-11-01", ""},
		{"2026-11-01T14:00:00Z", "America/New_York", "weekly", "2026-11-01", "not_monday"},
		{"2026-11-02T17:00:00Z", "America/New_York", "weekly", "2026-11-02", "outside_window"},
		{"2026-11-01T19:00:00Z", "Pacific/Kiritimati", "weekly", "2026-11-02", ""},
	} {
		r := optedInDaily("learner")
		r.Cadence, r.Timezone = tc.cadence, tc.zone
		now, err := time.Parse(time.RFC3339, tc.stamp)
		if err != nil {
			t.Fatal(err)
		}
		w, err := reviewDigestWindowAt(r, now, cfg, locations, nil)
		if err != nil || w.skip != tc.skip || w.key.profileID != r.ProfileID || w.key.localDate != tc.day || w.localDate.Hour() != 0 {
			t.Fatalf("case %+v window=%+v err=%v", tc, w, err)
		}
	}
	r := optedInDaily("bad-zone")
	r.Timezone = "not/a-timezone"
	if _, err := reviewDigestWindowAt(r, digestNow(), cfg, locations, nil); err == nil {
		t.Fatal("expected invalid zone")
	}
	r.OptedIn = false
	if w, err := reviewDigestWindowAt(r, digestNow(), cfg, nil, nil); err != nil || w.skip != "opted_out" {
		t.Fatalf("opted out: %+v %v", w, err)
	}
}

func TestReviewDigestWindowRechecksHoldWithoutDoubleCounting(t *testing.T) {
	now := digestNow()
	cfg := reviewDigestConfig{DeliveryHour: 9, WindowHours: 3}
	r := optedInDaily("learner")
	ml := &reviewDigestMLPass{advisor: &reviewDigestAdvisor{plans: map[string]reviewDigestPlan{
		reviewDigestPlanKey(r.ProfileID, now): {day: now, sendHour: 10},
	}}}
	w, err := reviewDigestWindowAt(r, now, cfg, nil, ml)
	if err != nil || w.skip != "held" || ml.held != 0 {
		t.Fatalf("batch=%+v held=%d err=%v", w, ml.held, err)
	}
	deliverReviewDigestInWithDecided(t.Context(), nil, cfg, r, now, nil, ml, nil)
	if ml.held != 1 {
		t.Fatalf("held=%d", ml.held)
	}
	next, err := reviewDigestWindowAt(r, now.Add(time.Hour), cfg, nil, ml)
	if err != nil || next.skip != "" || next.key != w.key {
		t.Fatalf("delivery=%+v err=%v", next, err)
	}
}
