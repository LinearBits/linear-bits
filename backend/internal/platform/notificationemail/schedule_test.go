package notificationemail

import (
	"strings"
	"testing"
	"time"
)

func TestScheduledAtDefersImmediateDeliveryUntilOvernightQuietHoursEnd(t *testing.T) {
	now := time.Date(2026, time.July, 28, 4, 30, 0, 0, time.UTC)

	got, err := ScheduledAt(now, "immediate", "America/Chicago", "22:00", "07:00")
	if err != nil {
		t.Fatal(err)
	}
	want := time.Date(2026, time.July, 28, 12, 0, 0, 0, time.UTC)
	if !got.Equal(want) {
		t.Fatalf("scheduled time = %s, want %s", got, want)
	}
}

func TestScheduledAtUsesNextLocalDailyAndWeeklyWindows(t *testing.T) {
	now := time.Date(2026, time.July, 28, 16, 0, 0, 0, time.UTC)

	daily, err := ScheduledAt(now, "daily", "America/Chicago", "", "")
	if err != nil {
		t.Fatal(err)
	}
	wantDaily := time.Date(2026, time.July, 29, 14, 0, 0, 0, time.UTC)
	if !daily.Equal(wantDaily) {
		t.Fatalf("daily time = %s, want %s", daily, wantDaily)
	}

	weekly, err := ScheduledAt(now, "weekly", "America/Chicago", "", "")
	if err != nil {
		t.Fatal(err)
	}
	wantWeekly := time.Date(2026, time.August, 3, 14, 0, 0, 0, time.UTC)
	if !weekly.Equal(wantWeekly) {
		t.Fatalf("weekly time = %s, want %s", weekly, wantWeekly)
	}
}

func TestScheduledAtRejectsIncompleteQuietHours(t *testing.T) {
	_, err := ScheduledAt(time.Now(), "immediate", "UTC", "22:00", "")
	if err == nil {
		t.Fatal("expected incomplete quiet hours to fail")
	}
}

func TestSelectEmailPreferenceUsesExactThenWildcardThenDefaults(t *testing.T) {
	preferences := []Preference{
		{Event: "*", Cadence: "weekly", Enabled: true, Timezone: "UTC"},
		{Event: "interview", Cadence: "off", Enabled: false, Timezone: "UTC"},
	}

	exact := selectEmailPreference(WorkspaceCandidate, "interview", preferences)
	if exact.Enabled || exact.Cadence != "off" {
		t.Fatalf("exact preference = %+v", exact)
	}
	wildcard := selectEmailPreference(WorkspaceCandidate, "reply", preferences)
	if !wildcard.Enabled || wildcard.Cadence != "weekly" {
		t.Fatalf("wildcard preference = %+v", wildcard)
	}
	defaultPreference := selectEmailPreference(WorkspaceCandidate, "job_match", nil)
	if !defaultPreference.Enabled || defaultPreference.Cadence != "daily" {
		t.Fatalf("default preference = %+v", defaultPreference)
	}
	unknown := selectEmailPreference(WorkspaceEmployer, "unrecognized", nil)
	if unknown.Enabled || unknown.Cadence != "off" {
		t.Fatalf("unknown default must fail closed, got %+v", unknown)
	}
}

func TestNormalizeParamsEnforcesWorkspaceScopeAndHeaderSafety(t *testing.T) {
	_, err := normalizeParams(Params{
		ProfileID:      "profile",
		OrganizationID: "organization",
		Workspace:      WorkspaceCandidate,
		Event:          "reply",
		DedupeKey:      "reply:1",
		Subject:        "Reply",
		Body:           "Body",
	})
	if err == nil {
		t.Fatal("candidate organization scope should fail")
	}

	_, err = normalizeParams(Params{
		ProfileID: "profile",
		Workspace: WorkspaceCandidate,
		Event:     "reply",
		DedupeKey: "reply:1",
		Subject:   "Reply\r\nBcc: attacker@example.com",
		Body:      "Body",
	})
	if err == nil {
		t.Fatal("header injection should fail")
	}
}

func TestNormalizeParamsRestrictsListUnsubscribeToTokenizedReviewDigests(t *testing.T) {
	valid := Params{
		ProfileID:          "profile",
		Workspace:          WorkspaceCandidate,
		Event:              EventReviewDigest,
		DedupeKey:          "review:2026-08-26",
		Subject:            "Your review",
		Body:               "One review is ready.",
		ListUnsubscribeURL: "https://api.example.com/api/learning-reminders/unsubscribe?token=opaque",
	}
	if _, err := normalizeParams(valid); err != nil {
		t.Fatalf("valid review digest rejected: %v", err)
	}

	for _, tc := range []struct {
		name   string
		mutate func(*Params)
	}{
		{name: "digest missing URL", mutate: func(p *Params) { p.ListUnsubscribeURL = "" }},
		{name: "non-digest with URL", mutate: func(p *Params) { p.Event = "reply" }},
		{name: "HTTP URL", mutate: func(p *Params) {
			p.ListUnsubscribeURL = "http://api.example.com/api/learning-reminders/unsubscribe?token=opaque"
		}},
		{name: "wrong path", mutate: func(p *Params) {
			p.ListUnsubscribeURL = "https://api.example.com/unsubscribe?token=opaque"
		}},
		{name: "extra query parameter", mutate: func(p *Params) {
			p.ListUnsubscribeURL += "&source=email"
		}},
		{name: "duplicate token", mutate: func(p *Params) {
			p.ListUnsubscribeURL += "&token=other"
		}},
		{name: "header injection", mutate: func(p *Params) {
			p.ListUnsubscribeURL += "\r\nBcc: attacker@example.com"
		}},
		{name: "overlong URL", mutate: func(p *Params) {
			p.ListUnsubscribeURL = "https://api.example.com/api/learning-reminders/unsubscribe?token=" + strings.Repeat("a", 2048)
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			params := valid
			tc.mutate(&params)
			if _, err := normalizeParams(params); err == nil {
				t.Fatalf("unsafe params accepted: %+v", params)
			}
		})
	}
}

func TestQuietHourDeadlineDuringClockChanges(t *testing.T) {
	for _, tc := range []struct{ now, end, want string }{
		{"2026-03-08T06:55:00Z", "02:30", "2026-03-08T07:00:00Z"},
		{"2026-11-01T06:10:00Z", "01:30", "2026-11-01T06:30:00Z"},
	} {
		now, _ := time.Parse(time.RFC3339, tc.now)
		when, err := ScheduledAt(now, "immediate", "America/New_York", "22:00", tc.end)
		if err != nil || when.Format(time.RFC3339) != tc.want {
			t.Errorf("%s: deadline=%v want %s err=%v", tc.now, when, tc.want, err)
		}
	}
}
