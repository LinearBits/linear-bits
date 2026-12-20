package planaccess

import (
	"testing"
	"time"
)

func TestEffectivePlanIDAt(t *testing.T) {
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	past, future := now.Add(-time.Hour), now.Add(time.Hour)
	cases := []struct {
		plan, status string
		end          *time.Time
		want         string
	}{
		{"pro", "active", nil, PlanPro},
		{" Starter ", "TRIALING", nil, PlanStarter},
		{"pro", "comp", nil, PlanPro},
		{"pro", "comp", &past, PlanFree},
		{"pro", "past_due", &future, PlanPro},
		{"pro", "unpaid", nil, PlanFree},
		{"pro", "canceled", &future, PlanFree},
		// Unknown plan ids never grant a paid plan, on the host or in Jobs.
		{"premium", "active", nil, PlanFree},
		{"enterprise", "active", nil, PlanFree},
	}
	for _, tc := range cases {
		if got := EffectivePlanIDAt(tc.plan, tc.status, tc.end, now); got != tc.want {
			t.Errorf("EffectivePlanIDAt(%q, %q) = %q, want %q", tc.plan, tc.status, got, tc.want)
		}
	}
}

func TestAllowancePeriodRef(t *testing.T) {
	now := time.Date(2026, 12, 9, 15, 0, 0, 0, time.UTC) // a Wednesday
	cases := map[string]string{
		"day":           "day:2026-12-09",
		"week":          "week:2026-W50",
		"month":         "month:2026-12",
		"billing_cycle": "month:2026-12",
		"never":         "life",
		"":              "life",
	}
	for period, want := range cases {
		if got, _ := AllowancePeriodRef(period, now); got != want {
			t.Errorf("AllowancePeriodRef(%q) = %q, want %q", period, got, want)
		}
	}
	if _, resets := AllowancePeriodRef("week", now); resets == nil || !resets.Equal(time.Date(2026, 12, 14, 0, 0, 0, 0, time.UTC)) {
		t.Errorf("week reset = %v, want next Monday", resets)
	}
}

func TestWithCompanySeat(t *testing.T) {
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	seat := now.AddDate(0, 1, 0)
	soon, past := now.AddDate(0, 0, 3), now.AddDate(0, 0, -1)
	for _, tc := range []struct {
		name       string
		plan       string
		status     string
		periodEnd  *time.Time
		seatUntil  *time.Time
		wantPlan   string
		wantStatus string
	}{
		{"no seat", PlanFree, "", nil, nil, PlanFree, ""},
		{"ended seat", PlanFree, "", nil, &past, PlanFree, ""},
		{"free person seated", PlanFree, "", nil, &seat, PlanPro, SeatStatus},
		{"own subscription wins", PlanPro, "active", &soon, &seat, PlanPro, "active"},
		{"seat outlasts a gift", PlanPro, "comp", &soon, &seat, PlanPro, SeatStatus},
		{"lapsed plan seated", PlanPro, "canceled", &past, &seat, PlanPro, SeatStatus},
	} {
		plan, status, until := WithCompanySeat(tc.plan, tc.status, tc.periodEnd, tc.seatUntil, now)
		if plan != tc.wantPlan || status != tc.wantStatus {
			t.Errorf("%s: %s/%s, want %s/%s", tc.name, plan, status, tc.wantPlan, tc.wantStatus)
		}
		if status == SeatStatus && (until == nil || !until.Equal(seat)) {
			t.Errorf("%s: seat Pro until %v, want %v", tc.name, until, seat)
		}
	}
}
