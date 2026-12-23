//go:build integration

package profile

import (
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/planaccess"
)

func TestReviewDigestViewerLibraryAccessMatchesPlanAccess(t *testing.T) {
	ctx, pool := integrationPool(t)
	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	past, future := now.Add(-time.Second), now.Add(time.Second)
	const source = "from public.profiles p\nwhere p.id = $1::uuid"
	query := strings.Replace(reviewDigestViewerSQL, source, `
from (values ($1::text, $3::text, $4::timestamptz, $5::boolean, $6::timestamptz, $2::timestamptz))
  as p(plan_id, subscription_status, current_period_end, is_admin, company_access_until, created_at)`, 1)
	if query == reviewDigestViewerSQL {
		t.Fatalf("the digest viewer query no longer reads %q", source)
	}
	for _, profile := range []struct {
		plan       string
		admin, pro bool
	}{
		{" Pro ", false, true}, {"starter", false, false}, {"free", false, false},
		{"free", true, false}, {"pro", true, true},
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
				// Only a company seat that has not ended yet adds access.
				for _, seat := range []*time.Time{nil, &past, &now, &future} {
					want := profile.admin || seat == &future || (profile.pro && tc.allowed[i])
					plan, status, until := planaccess.WithCompanySeat(profile.plan, tc.status, end, seat, now)
					learn := profile.admin || planaccess.EffectivePlanIDAt(plan, status, until, now) == planaccess.PlanPro
					var digest bool
					var createdAt time.Time
					if err := pool.QueryRow(ctx, query, profile.plan, now, tc.status, end, profile.admin, seat).Scan(&digest, &createdAt); err != nil {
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
