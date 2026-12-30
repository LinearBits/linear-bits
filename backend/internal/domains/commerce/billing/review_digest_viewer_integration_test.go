//go:build integration

package billing

import (
	"context"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/shared/planaccess"
)

func TestReviewDigestViewerLibraryAccessMatchesPlanAccess(t *testing.T) {
	url := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	past, future := now.Add(-time.Second), now.Add(time.Second)
	const source = "from billing.accounts p\nwhere p.user_id = $1::uuid"
	query := strings.Replace(hasProDigestAccessSQL, source, `
from (values ($1::text, $3::text, $4::timestamptz, $5::timestamptz))
  as p(plan_id, subscription_status, current_period_end, company_access_until)`, 1)
	if query == hasProDigestAccessSQL {
		t.Fatalf("the digest viewer query no longer reads %q", source)
	}
	for _, profile := range []struct {
		plan string
		pro  bool
	}{
		{" Pro ", true}, {"starter", false}, {"free", false},
	} {
		for _, tc := range []struct {
			status  string
			allowed [4]bool
		}{
			{"active", [4]bool{true, true, true, true}},
			{" TRIALING ", [4]bool{true, true, true, true}},
			{"comp", [4]bool{true, false, false, true}},
			{"past_due", [4]bool{false, false, false, true}},
			{"unpaid", [4]bool{false, false, false, true}},
			{"canceled", [4]bool{}},
			{"unknown", [4]bool{}},
		} {
			for i, end := range []*time.Time{nil, &past, &now, &future} {
				for _, seat := range []*time.Time{nil, &past, &now, &future} {
					want := seat == &future || (profile.pro && tc.allowed[i])
					plan, status, until := planaccess.WithCompanySeat(profile.plan, tc.status, end, seat, now)
					learn := planaccess.EffectivePlanIDAt(plan, status, until, now) == planaccess.PlanPro
					var digest bool
					if err := pool.QueryRow(ctx, query, profile.plan, now, tc.status, end, seat).Scan(&digest); err != nil {
						t.Fatal(err)
					}
					if learn != want || digest != want {
						t.Errorf("profile=%+v status=%q end=%v seat=%v Learn=%t digest=%t want=%t", profile, tc.status, end, seat, learn, digest, want)
					}
				}
			}
		}
	}
}
