package billingkit

import (
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/shared/planaccess"
)

func TestAccessPlanCountsALiveSeat(t *testing.T) {
	now := time.Now()
	seat := now.Add(24 * time.Hour)
	state := BillingState{PlanID: PlanFree, CompanyAccessUntil: &seat}
	if plan, status, until := state.AccessPlan(now); plan != PlanPro || status != planaccess.SeatStatus || until == nil || !until.Equal(seat) {
		t.Fatalf("seated member: %s/%s until %v", plan, status, until)
	}
	state.CompanyAccessUntil = nil
	if plan, _, _ := state.AccessPlan(now); plan != PlanFree {
		t.Fatalf("member without a seat has %s", plan)
	}
}
