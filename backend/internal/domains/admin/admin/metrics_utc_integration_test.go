//go:build integration

package admin

import (
	"context"
	"testing"
	"time"
)

type stubUTCProfilePort struct {
	H1ProfilePort
	profiles []H1ProfileSummary
}

func (s stubUTCProfilePort) ListProfilesForMetrics(context.Context) ([]H1ProfileSummary, error) {
	return s.profiles, nil
}

// The signup sparkline is bucketed by UTC day like every other dashboard chart,
// so a profile timestamp in a far-from-UTC zone must still bucket onto its UTC day.
func TestSignupSeriesBucketsByUTCDay(t *testing.T) {
	todayUTC := time.Now().UTC().Truncate(24 * time.Hour)
	zone := time.FixedZone("UTC+14", 14*3600)
	h := &Handler{
		h1: H1Ports{
			Profiles: stubUTCProfilePort{
				profiles: []H1ProfileSummary{
					{ID: "u1", CreatedAt: todayUTC.Add(time.Hour).In(zone)},
				},
			},
		},
	}

	series, err := h.querySignupSeries(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	today := todayUTC.Format("2006-01-02")
	if len(series) != 14 {
		t.Fatalf("len(series)=%d, want 14", len(series))
	}
	last := series[len(series)-1]
	if last["date"] != today || last["count"] != 1 {
		t.Fatalf("last=%v, want date=%s count=1", last, today)
	}
}
